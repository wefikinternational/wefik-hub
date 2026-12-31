'use client';
import { useSyncExternalStore } from 'react';
import api from '@/lib/api';
import { data } from './kit';

/** The key of the open vault stays in this tab's memory only: a reload or ten minutes close the vault. */
let key: string | null = null, timer: ReturnType<typeof setTimeout> | undefined;
const watchers = new Set<() => void>();
const set = (k: string | null) => { key = k; watchers.forEach(w => w()); };
export const lockVault = () => { clearTimeout(timer); set(null); };
export async function unlockVault(password: string) {
	const d = await api.post('/hub/vault/unlock', { password }).then(data);
	clearTimeout(timer);
	timer = setTimeout(lockVault, (d.seconds - 5) * 1000);
	set(d.key);
}
export const useVaultKey = () => useSyncExternalStore(f => { watchers.add(f); return () => { watchers.delete(f); }; }, () => key, () => null);
export const vaultHeaders = (): Record<string, string> => (key ? { 'x-vault': key } : {});

const SETS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '-_!@#%+?'];
/** A strong password with every kind of character and none that look alike. */
export function makePassword(length = 18): string {
	const r = (n: number) => { const max = Math.floor(0x100000000 / n) * n, b = new Uint32Array(1); do crypto.getRandomValues(b); while (b[0] >= max); return b[0] % n; };
	const all = SETS.join(''), out = [...SETS.map(s => s[r(s.length)]), ...Array.from({ length: length - SETS.length }, () => all[r(all.length)])];
	for (let i = out.length - 1; i > 0; i--) { const j = r(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
	return out.join('');
}
