'use client';

import { useEffect } from 'react';

/** Layers that cover the page: dialogs, and the menu's backdrop on phones. */
const LAYERS = ['z-40', 'z-50', 'z-[100]', 'z-[120]', 'z-[130]', 'z-[200]'].map(z => `.fixed.inset-0.${escapeClass(z)}`).join(',');
function escapeClass(s: string) { return s.replace(/[[\]]/g, '\\$&'); }

/**
 * Stops the page behind an open dialog from scrolling. The menu's backdrop is always in the page, even when
 * closed or hidden on wide screens, so a layer counts only while it is shown and can be clicked.
 */
export default function ModalScrollLock() {
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const open = Array.from(document.querySelectorAll(LAYERS)).some(el => {
        const s = getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && s.pointerEvents !== 'none';
      });
      const want = open ? 'hidden' : '';
      if (document.body.style.overflow !== want) document.body.style.overflow = want;
    };
    const soon = () => { frame ||= requestAnimationFrame(check); };

    check();
    const observer = new MutationObserver(soon);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', soon);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', soon);
      cancelAnimationFrame(frame);
      document.body.style.overflow = '';
    };
  }, []);

  return null;
}
