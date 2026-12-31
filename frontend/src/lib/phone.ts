import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import api from './api';

/** Everything about using the site like an app: putting it on the home screen, and alerts. */
type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let offer: Prompt | null = null;
const seen = new Set<() => void>();

export function registerApp() {
	if (!('serviceWorker' in navigator)) return;
	void navigator.serviceWorker.register('/sw.js').catch(() => {});
	window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e as Prompt; seen.forEach(f => f()); });
	window.addEventListener('appinstalled', () => { offer = null; seen.forEach(f => f()); });
}

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function useInstall() {
	const [, again] = useState(0);
	useEffect(() => { const f = () => again(n => n + 1); seen.add(f); return () => { seen.delete(f); }; }, []);
	const install = async () => { if (!offer) return; await offer.prompt(); await offer.userChoice; offer = null; again(n => n + 1); };
	return { canInstall: !!offer, install };
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const send = (s: PushSubscription) => { const j = s.toJSON(); return api.post('/notifications/push', { endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, { quiet: true } as any); };
const current = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() ?? null;

export type Alerts = 'loading' | 'on' | 'off' | 'blocked' | 'needs-app' | 'impossible';
export function useAlerts() {
	const [state, setState] = useState<Alerts>('loading');
	const [busy, setBusy] = useState(false);
	const look = useCallback(async () => {
		if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState(isApple() && !isInstalled() ? 'needs-app' : 'impossible');
		if (Notification.permission === 'denied') return setState('blocked');
		setState(Notification.permission === 'granted' && (await current()) ? 'on' : 'off');
	}, []);
	useEffect(() => { void look(); }, [look]);
	const turnOn = async () => {
		setBusy(true);
		try {
			if ((await Notification.requestPermission()) !== 'granted') return;
			const reg = await navigator.serviceWorker.ready, key = bytes((await api.get('/notifications/push/key')).data.data.key);
			// A subscription made with an older key cannot be used any more.
			await (await reg.pushManager.getSubscription())?.unsubscribe();
			await send(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
			toast.success('Alerts are on');
		} catch { toast.error('Alerts could not be switched on. Try again later'); } finally { setBusy(false); void look(); }
	};
	const turnOff = async () => { setBusy(true); await dropAlerts(); setBusy(false); void look(); };
	return { state, busy, turnOn, turnOff };
}
/** After signing in: alerts of this phone now belong to this person. */
export const keepAlerts = async () => { try { const s = await current(); if (s) await send(s); } catch { /* next time */ } };
/** Before signing out: the next person on this phone must not get them. */
export const dropAlerts = async () => { try { const s = await current(); if (!s) return; await api.post('/notifications/push/remove', { endpoint: s.endpoint }, { quiet: true } as any).catch(() => {}); await s.unsubscribe(); } catch { /* nothing to drop */ } };
