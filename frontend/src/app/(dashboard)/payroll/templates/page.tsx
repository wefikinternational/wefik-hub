'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Copy, Pencil, Plus, Users } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import TemplateEditor from '@/components/payroll/TemplateEditor';
import { blank, type Draft, draftOf, says } from '@/components/payroll/template';
import { Btn, buttonClasses, EmptyState, Skeleton } from '@/components/ui/primitives';
import api from '@/lib/api';

const list = (url: string) => () => api.get(url).then(r => { const d = r.data.data || r.data; return Array.isArray(d) ? d : []; });

/** How salaries are built. The list first; one template opens in the editor. */
export default function SalaryTemplatesPage() {
    const [open, setOpen] = useState<{ id: string | null; start: Draft } | null>(null);
    const components = useQuery<any[]>({ queryKey: ['salary-components-master'], queryFn: list('/salary/components') });
    const templates = useQuery<any[]>({ queryKey: ['salary-templates-v2'], queryFn: list('/salary/templates') });
    const all = templates.data ?? [];
    const start = () => setOpen({ id: null, start: blank });
    const copy = (t: any) => setOpen({ id: null, start: { ...draftOf(t), name: `${t.name} copy` } });

    return (
        <div>
            <Topbar title="Salary templates" actions={!open && all.length > 0 && <>
                <Link href="/payroll/salaries" className={buttonClasses('ghost', 'lg')}><Users className="h-[18px] w-[18px]" />Give to people</Link>
                <Btn size="lg" onClick={start}><Plus className="h-[18px] w-[18px]" />New template</Btn>
            </>} />
            <div className="px-4 pb-6 pt-3 sm:px-6">
                {open ? (
                    <TemplateEditor key={open.id ?? 'new'} id={open.id} start={open.start} components={components.data ?? []} names={all.filter(t => t.id !== open.id).map(t => t.name)}
                        onSaved={() => setOpen(null)} onClose={() => setOpen(null)} />
                ) : templates.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : all.length === 0 ? (
                    <div className="rounded-2xl bg-surface"><EmptyState title="No salary templates yet" description="A template says what a salary is made of, for example basic pay and house rent. Make one, then give it to people with their own amount." action={<Btn size="lg" onClick={start}>Make the first template</Btn>} /></div>
                ) : (
                    <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                        {all.map(t => {
                            const d = draftOf(t), pay = d.parts.filter(p => p.type === 'EARNING');
                            const law = [d.pfEnabled && 'PF', d.esiEnabled && 'ESI', d.profTaxEnabled && 'professional tax'].filter(Boolean) as string[];
                            return (
                                <li key={t.id} className="flex flex-col rounded-2xl bg-surface p-6">
                                    <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-fg">{t.name}</h2>
                                    <p className="mt-0.5 text-[14px] text-fg-muted">{law.length ? `With ${law.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : 'Without PF, ESI or professional tax'}</p>
                                    <dl className="mt-4 flex-1 space-y-1.5 text-[15px]">
                                        {pay.slice(0, 5).map(p => <div key={p.code} className="flex justify-between gap-4"><dt className="truncate text-fg-2">{p.name}</dt><dd className="shrink-0 text-fg-muted">{says(p)}</dd></div>)}
                                        {pay.length > 5 && <p className="text-fg-muted">and {pay.length - 5} more</p>}
                                        {pay.length === 0 && <p className="text-fg-muted">Nothing in it yet.</p>}
                                    </dl>
                                    <div className="mt-5 flex gap-2"><Btn variant="secondary" onClick={() => setOpen({ id: t.id, start: d })}><Pencil className="h-4 w-4" />Edit</Btn><Btn variant="ghost" onClick={() => copy(t)}><Copy className="h-4 w-4" />Copy</Btn></div>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {!open && <p className="mt-5 px-1 text-[14px] text-fg-muted">Need a new part, such as a travel allowance? Add it under <Link href="/payroll/components" className="font-medium text-brand-600 underline underline-offset-2">Components</Link>.</p>}
            </div>
        </div>
    );
}
