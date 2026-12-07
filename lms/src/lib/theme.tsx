'use client';
import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
const STORAGE_KEY = 'wefik.theme'; // same key as the HR app (different origin, separate storage)

/**
 * Inline script for <head>: applies the saved theme (or the system one) before first paint,
 * so there is no light flash in dark mode. Kept tiny; the CSP allows inline scripts.
 */
export const themeInitScript = `(function(){try{var p=localStorage.getItem('${STORAGE_KEY}');var d=p==='dark'||((!p||p==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

interface ThemeCtx {
	pref: ThemePref;
	resolved: 'light' | 'dark';
	setPref: (p: ThemePref) => void;
	toggle: () => void;
}

const Ctx = createContext<ThemeCtx>({ pref: 'system', resolved: 'light', setPref: () => {}, toggle: () => {} });

function systemDark() {
	return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function apply(dark: boolean) {
	document.documentElement.classList.toggle('dark', dark);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
	const [pref, setPrefState] = useState<ThemePref>('system');
	const [resolved, setResolved] = useState<'light' | 'dark'>('light');

	useEffect(() => {
		const saved = (localStorage.getItem(STORAGE_KEY) as ThemePref) || 'system';
		setPrefState(saved);
		const dark = saved === 'dark' || (saved !== 'light' && systemDark());
		apply(dark); // re-sync in case hydration touched the class list
		setResolved(dark ? 'dark' : 'light');
	}, []);

	// Follow the system while the preference is "system".
	useEffect(() => {
		if (pref !== 'system') return;
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = () => {
			apply(mq.matches);
			setResolved(mq.matches ? 'dark' : 'light');
		};
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	}, [pref]);

	const setPref = useCallback((p: ThemePref) => {
		setPrefState(p);
		try {
			if (p === 'system') localStorage.removeItem(STORAGE_KEY);
			else localStorage.setItem(STORAGE_KEY, p);
		} catch { /* storage blocked */ }
		const dark = p === 'dark' || (p === 'system' && systemDark());
		apply(dark);
		setResolved(dark ? 'dark' : 'light');
	}, []);

	const toggle = useCallback(() => setPref(resolved === 'dark' ? 'light' : 'dark'), [resolved, setPref]);

	return <Ctx.Provider value={{ pref, resolved, setPref, toggle }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
