'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Loader2, Search } from 'lucide-react';
import Shell from '@/components/Shell';
import { PageTitle, card } from '@/components/ui';
import api, { unwrap } from '@/lib/api';
import { cn, fmtDate } from '@/lib/format';

export default function NotesPage() {
  return <Shell><Notes /></Shell>;
}

function Notes() {
  const [find, setFind] = useState('');
  const q = useQuery({ queryKey: ['notes'], queryFn: async () => unwrap<any[]>(await api.get('/learning/me/notes')) });
  if (q.isLoading) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-fg-subtle" aria-label="Loading" /></div>;
  if (q.isError) return <p className="py-24 text-center text-fg-2">Your notes could not be loaded. Refresh the page to try again.</p>;
  const all = q.data ?? [];
  const f = find.trim().toLowerCase();
  const shown = all.filter((n) => `${n.text} ${n.lesson.title} ${n.lesson.course.title}`.toLowerCase().includes(f));
  return (
    <>
      <PageTitle title="My notes" subtitle="Everything you wrote down while learning. Only you can read it." actions={all.length > 3 && (
        <label className="relative block w-full sm:w-72"><Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find in my notes" aria-label="Find in my notes" className="h-11 w-full rounded-full bg-surface pl-11 pr-4 text-[15px] text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-brand-500" /></label>
      )} />
      {shown.length === 0 ? (
        <div className={cn(card, 'mt-8 px-6 py-16 text-center')}><p className="text-[19px] font-semibold text-fg">{f ? 'Nothing found' : 'No notes yet'}</p><p className="mx-auto mt-2 max-w-[44ch] text-[16px] text-fg-muted">{f ? 'Try another word.' : 'Open a lesson and write under the video. Your notes collect here.'}</p></div>
      ) : (
        <ul className="mt-8 grid items-start gap-5 md:grid-cols-2">
          {shown.map((n) => (
            <li key={n.lesson.id} className={cn(card, 'p-6 sm:p-7')}>
              <p className="text-[14px] text-fg-muted">{n.lesson.course.title}, {fmtDate(n.updatedAt)}</p>
              <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.012em] text-fg">{n.lesson.title}</h2>
              <p className="mt-3 max-h-64 overflow-y-auto whitespace-pre-line break-words text-[16px] leading-relaxed text-fg-2">{n.text}</p>
              <Link href={`/lessons/${n.lesson.id}`} className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-brand-600 hover:underline">Open the lesson <ArrowRight className="h-4 w-4" /></Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
