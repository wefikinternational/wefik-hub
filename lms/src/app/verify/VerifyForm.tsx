'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { btnPrimary, input } from '@/components/ui';

export default function VerifyForm({ initial = '' }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  return (
    <form
      className="flex gap-2 mt-4"
      onSubmit={(e) => { e.preventDefault(); const c = code.trim(); if (c) router.push(`/verify/${encodeURIComponent(c)}`); }}
    >
      <input className={`${input} font-mono uppercase`} placeholder="WFK-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} aria-label="Certificate ID" />
      <button className={btnPrimary} type="submit">Check</button>
    </form>
  );
}
