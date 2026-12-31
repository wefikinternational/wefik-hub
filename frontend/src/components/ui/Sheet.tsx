'use client';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A dialog that comes up from the bottom on phones, where the thumb is, and stands in the middle on computers. */
export default function Sheet({ title, text, onClose, children, footer, wide }: { title: React.ReactNode; text?: React.ReactNode; onClose: () => void; children?: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
	const box = useRef<HTMLDivElement>(null);
	const id = useId();
	const close = useRef(onClose);
	close.current = onClose;
	useEffect(() => {
		const before = document.activeElement as HTMLElement | null;
		if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Escape') { e.stopPropagation(); close.current(); return; }
			if (e.key !== 'Tab' || !box.current) return;
			const all = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]')].filter(x => x.offsetParent);
			if (!all.length) return;
			const first = all[0], last = all[all.length - 1];
			if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus(); }
			else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
		};
		document.addEventListener('keydown', key, true);
		return () => { document.removeEventListener('keydown', key, true); before?.focus?.({ preventScroll: true }); };
	}, []);
	return createPortal(
		<div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/45 animate-fade-in sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
			<div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
				className={cn('sheet flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-surface outline-none sm:rounded-3xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
				<span aria-hidden className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line-strong sm:hidden" />
				<div className="flex items-start gap-3 px-5 pb-3 pt-4 sm:px-7 sm:pt-6">
					<div className="min-w-0 flex-1"><h2 id={id} className="text-[22px] font-semibold tracking-[-0.018em] text-fg">{title}</h2>{text && <p className="mt-1 text-[15px] text-fg-muted">{text}</p>}</div>
					<button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-3"><X className="h-5 w-5" /></button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-7">{children}</div>
				{footer && <div className="flex shrink-0 gap-2.5 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1 sm:px-7 sm:pb-7 [&>*]:flex-1">{footer}</div>}
			</div>
		</div>,
		document.body,
	);
}
