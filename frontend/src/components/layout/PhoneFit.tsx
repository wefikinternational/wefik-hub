'use client';
import { useEffect } from 'react';

const PHONE = '(max-width: 639px)';

/**
 * On phones a table that does not fit is shown as a list of cards: each cell gets the name of its column
 * (see [data-cards] in globals.css). Tables that fit stay tables; data-keep leaves one alone.
 * Buttons that are only an icon are marked too, so that they get room for a finger.
 */
export default function PhoneFit() {
	useEffect(() => {
		const phone = matchMedia(PHONE);
		let frame = 0;
		const lay = () => {
			frame = 0;
			for (const b of document.querySelectorAll<HTMLButtonElement>('main button, .fixed button')) {
				const icon = phone.matches && !!b.querySelector('svg') && !b.textContent?.trim();
				if (icon !== b.hasAttribute('data-icon')) b.toggleAttribute('data-icon', icon);
			}
			for (const t of document.querySelectorAll<HTMLTableElement>('main table:not([data-keep]), [role="dialog"] table:not([data-keep]), .fixed table:not([data-keep])')) {
				if (!phone.matches) { t.removeAttribute('data-cards'); continue; }
				if (!t.hasAttribute('data-cards')) {
					const room = t.parentElement?.clientWidth ?? 0;
					if (!room || t.scrollWidth <= room + 1) continue;
					t.setAttribute('data-cards', '');
				}
				const names = [...(t.tHead?.rows[t.tHead.rows.length - 1]?.cells ?? [])].map(c => c.textContent?.trim() ?? '');
				for (const body of t.tBodies) for (const row of body.rows) {
					let i = 0;
					for (const c of row.cells) {
						const name = row.cells.length === 1 ? '' : names[i] ?? '';
						if (c.dataset.label !== name) c.dataset.label = name;
						i += c.colSpan;
					}
				}
			}
		};
		const soon = () => { frame ||= requestAnimationFrame(lay); };
		const watch = new MutationObserver(soon);
		watch.observe(document.body, { childList: true, subtree: true });
		window.addEventListener('resize', soon);
		soon();
		return () => { watch.disconnect(); window.removeEventListener('resize', soon); cancelAnimationFrame(frame); };
	}, []);
	return null;
}
