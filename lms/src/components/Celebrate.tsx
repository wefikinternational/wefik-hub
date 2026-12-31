'use client';
import { useEffect, useState } from 'react';

const COLOURS = ['#a3e635', '#5d9110', '#7db4ec', '#f3b13c', '#cdbef5', '#ef8f7a'];

/** Confetti, once, for a course finished within the last day. Nothing moves for people who asked for less motion. */
export default function Celebrate({ id, finishedAt }: { id: string; finishedAt: string | null }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!finishedAt || Date.now() - +new Date(finishedAt) > 86_400_000) return;
    const key = `lms.cheered.${id}`;
    if (localStorage.getItem(key) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    localStorage.setItem(key, '1');
    setOn(true);
    const t = setTimeout(() => setOn(false), 4500);
    return () => clearTimeout(t);
  }, [id, finishedAt]);
  if (!on) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {Array.from({ length: 70 }, (_, i) => (
        <span key={i} className="confetti absolute -top-4 block rounded-[2px]" style={{ left: `${(i * 37) % 100}%`, width: 7 + (i % 4) * 2, height: 11 + (i % 3) * 3, background: COLOURS[i % COLOURS.length], animationDelay: `${(i % 14) * 0.09}s`, animationDuration: `${2.4 + (i % 5) * 0.3}s`, ['--drift' as string]: `${((i * 53) % 160) - 80}px` }} />
      ))}
    </div>
  );
}
