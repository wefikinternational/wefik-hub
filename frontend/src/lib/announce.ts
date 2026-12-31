import { toast } from 'sonner';

type Note = { id: string; title: string; message: string; type: string; link: string | null; createdAt: string; ask?: boolean };
const KEY = 'wefik.shown', opened = Date.now();
/** Also after a reload: the same message must not come twice. */
const shown = new Set<string>((() => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '[]'); } catch { return []; } })());
const ASKS = ['LEAVE_APPLIED', 'EXPENSE_REQUEST'];

/**
 * A short message at the top for something new, once per notification. It comes over the live line, or from the
 * list that is fetched now and then when that line is down. HR gets requests as a card with buttons instead (HrAlerts).
 */
export function announce(n: Note, hr: boolean, go: (link: string) => void) {
	if (shown.has(n.id) || +new Date(n.createdAt) < opened - 5_000) return;
	shown.add(n.id);
	try { sessionStorage.setItem(KEY, JSON.stringify([...shown].slice(-100))); } catch { /* private mode */ }
	if (hr && (n.ask || ASKS.includes(n.type) || (n.type === 'QUESTION' && n.title !== 'HR answered you') || (n.type === 'CLOCK' && / asks /.test(n.title)))) return;
	toast(n.title, { id: n.id, description: n.message, duration: 7000, action: n.link ? { label: 'Open', onClick: () => go(n.link!) } : undefined, actionButtonStyle: { background: 'var(--pick)', color: 'var(--on-pick)', borderRadius: 999, height: 32, padding: '0 14px' } });
}
