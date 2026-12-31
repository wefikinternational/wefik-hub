'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Award, BriefcaseBusiness, GraduationCap, NotebookPen } from 'lucide-react';
import { cn } from '@/lib/format';

const ITEMS = [{ href: '/', label: 'Courses', icon: GraduationCap }, { href: '/notes', label: 'My notes', icon: NotebookPen }, { href: '/certificates', label: 'Certificates', icon: Award }];

/** Phones: everything one thumb away, and the way back to the HR portal. */
export default function BottomBar() {
  const path = usePathname();
  const hr = process.env.NEXT_PUBLIC_HR_URL;
  const other = ITEMS.some((i) => i.href !== '/' && path.startsWith(i.href));
  const cell = 'flex flex-1 flex-col items-center gap-1 py-2 text-[12px] font-medium';
  const pill = 'grid h-8 w-14 place-items-center rounded-full transition-colors';
  return (
    <nav aria-label="Quick menu" className="fixed inset-x-0 bottom-0 z-30 flex bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--line)] sm:hidden">
      {ITEMS.map((i) => {
        const on = i.href === '/' ? !other : path.startsWith(i.href);
        return <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className={cn(cell, on ? 'text-fg' : 'text-fg-muted')}><span className={cn(pill, on && 'bg-pick text-on-pick')}><i.icon className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden /></span>{i.label}</Link>;
      })}
      {hr && <a href={hr} className={cn(cell, 'text-fg-muted')}><span className={pill}><BriefcaseBusiness className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden /></span>HR</a>}
    </nav>
  );
}
