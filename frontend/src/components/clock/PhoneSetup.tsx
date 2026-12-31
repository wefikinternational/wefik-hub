'use client';
import { useEffect, useState } from 'react';
import { BellRing, Share, Smartphone, X } from 'lucide-react';
import { Btn } from '@/components/ui/primitives';
import { isApple, isInstalled, useAlerts, useInstall } from '@/lib/phone';

const LATER = 'wefik.setup-later';

/** Phones only: put WEFIK on the home screen, then switch on alerts. One step at a time; "x" hides it for two weeks. */
export default function PhoneSetup() {
	const [show, setShow] = useState(false);
	const { canInstall, install } = useInstall();
	const alerts = useAlerts();
	useEffect(() => { setShow(matchMedia('(pointer: coarse) and (max-width: 900px)').matches && Date.now() > Number(localStorage.getItem(LATER) ?? 0)); }, []);
	if (!show || alerts.state === 'loading') return null;
	const apple = isApple() && !isInstalled();
	const step = !isInstalled() && (canInstall || apple) ? 'install' : alerts.state === 'off' ? 'alerts' : null;
	if (!step) return null;
	const Icon = step === 'install' ? Smartphone : BellRing;
	return (
		<section className="relative rounded-3xl bg-surface p-5 pr-14 lg:hidden" aria-label="Set up your phone">
			<div className="flex gap-4">
				<span className="area area-people grid h-12 w-12 shrink-0 place-items-center rounded-2xl"><Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden /></span>
				<div><h2 className="text-[17px] font-semibold tracking-[-0.01em] text-fg">{step === 'install' ? 'Use WEFIK like an app' : 'Get alerts'}</h2>
					<p className="mt-0.5 text-[15px] text-fg-muted">{step === 'alerts' ? 'When HR answers you, or when you forget to clock out.' : apple ? <>Tap <Share aria-label="Share" className="mx-0.5 inline h-[18px] w-[18px] align-[-3px]" /> below, then “Add to Home Screen”. Alerts work after that.</> : 'It opens full screen from your home screen.'}</p>
					{step === 'alerts' ? <Btn className="mt-3.5" disabled={alerts.busy} onClick={alerts.turnOn}>Switch on</Btn> : canInstall && <Btn className="mt-3.5" onClick={install}>Add to home screen</Btn>}</div>
			</div>
			<button type="button" aria-label="Not now" onClick={() => { localStorage.setItem(LATER, String(Date.now() + 14 * 86_400_000)); setShow(false); }} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-fg-subtle hover:bg-surface-3"><X className="h-5 w-5" /></button>
		</section>
	);
}
