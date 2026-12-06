'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, Info, AlertTriangle, Lightbulb, ArrowUpRight, BookOpen, X } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import {
    ROLE_GUIDES, ROLE_ORDER, visibleRolesFor,
    type GuideBlock, type GuideRole, type GuideSection,
} from '@/components/help/guideContent';

/** **bold** inline markup. */
function Inline({ text }: { text: string }) {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return (
        <>
            {parts.map((part, i) =>
                part.startsWith('**') && part.endsWith('**')
                    ? <strong key={i} className="font-semibold text-gray-900">{part.slice(2, -2)}</strong>
                    : <span key={i}>{part}</span>,
            )}
        </>
    );
}

function Block({ b }: { b: GuideBlock }) {
    switch (b.type) {
        case 'p':
            return <p className="text-[13px] leading-relaxed text-gray-700"><Inline text={b.text} /></p>;
        case 'steps':
            return (
                <ol className="space-y-2">
                    {b.items.map((it, i) => (
                        <li key={i} className="flex gap-3 text-[13px] leading-relaxed text-gray-700">
                            <span className="mt-0.5 w-5 h-5 shrink-0 rounded-full bg-brand-100 text-brand-700 text-[11px] font-bold flex items-center justify-center">{i + 1}</span>
                            <span><Inline text={it} /></span>
                        </li>
                    ))}
                </ol>
            );
        case 'bullets':
            return (
                <ul className="space-y-1.5">
                    {b.items.map((it, i) => (
                        <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-gray-700">
                            <span className="mt-2 w-1.5 h-1.5 shrink-0 rounded-full bg-gray-400" />
                            <span><Inline text={it} /></span>
                        </li>
                    ))}
                </ul>
            );
        case 'tip':
        case 'warn':
        case 'note': {
            const cfg = {
                tip: { cls: 'bg-emerald-50 border-emerald-200 text-emerald-900', Icon: Lightbulb, icon: 'text-emerald-600', label: 'Tip' },
                warn: { cls: 'bg-amber-50 border-amber-200 text-amber-900', Icon: AlertTriangle, icon: 'text-amber-600', label: 'Important' },
                note: { cls: 'bg-blue-50 border-blue-200 text-blue-900', Icon: Info, icon: 'text-blue-600', label: 'Note' },
            }[b.type];
            return (
                <div className={cn('flex gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed', cfg.cls)}>
                    <cfg.Icon className={cn('w-4 h-4 shrink-0 mt-0.5', cfg.icon)} />
                    <p><span className="font-semibold">{cfg.label}: </span><Inline text={b.text} /></p>
                </div>
            );
        }
        case 'table':
            return (
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="w-full text-[12px] text-left">
                        <thead className="bg-gray-50 text-gray-600">
                            <tr>{b.head.map((h, i) => <th key={i} className="px-3 py-2 font-semibold whitespace-nowrap">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {b.rows.map((r, ri) => (
                                <tr key={ri} className="align-top">
                                    {r.map((c, ci) => <td key={ci} className="px-3 py-2 text-gray-700 leading-relaxed"><Inline text={c} /></td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
        case 'link':
            return (
                <Link href={b.href} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600 hover:text-brand-700 hover:underline">
                    {b.label} <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
            );
        default:
            return null;
    }
}

const blockText = (b: GuideBlock): string => {
    switch (b.type) {
        case 'p': case 'tip': case 'warn': case 'note': return b.text;
        case 'steps': case 'bullets': return b.items.join(' ');
        case 'table': return [...b.head, ...b.rows.flat()].join(' ');
        case 'link': return b.label;
        default: return '';
    }
};

const sectionMatches = (s: GuideSection, q: string) =>
    `${s.title} ${s.summary} ${s.blocks.map(blockText).join(' ')}`.toLowerCase().includes(q);

export default function HelpPage() {
    const { user } = useAuth() as any;
    const myRoles = useMemo(() => visibleRolesFor(user?.role), [user?.role]);
    const [showAll, setShowAll] = useState(false);
    const [active, setActive] = useState<GuideRole | null>(null);
    const [query, setQuery] = useState('');
    const pendingScroll = useRef<string | null>(null);

    const tabs: GuideRole[] = showAll ? ROLE_ORDER : myRoles;
    // Default tab = the user's own (highest) role
    const current: GuideRole = active && tabs.includes(active) ? active : myRoles[myRoles.length - 1];
    const guide = ROLE_GUIDES[current];

    const q = query.trim().toLowerCase();
    const results = useMemo(() => {
        if (!q) return [];
        return tabs.flatMap(r => ROLE_GUIDES[r].sections.filter(s => sectionMatches(s, q)).map(s => ({ role: r, section: s })));
    }, [q, tabs]);

    const scrollTo = (id: string) => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // open a section from the URL hash, e.g. /help#hr-templates
    useEffect(() => {
        if (!user) return;
        const id = window.location.hash.replace('#', '');
        if (!id) return;
        const hit = ROLE_ORDER.find(r => ROLE_GUIDES[r].sections.some(s => s.id === id));
        if (hit) {
            if (!myRoles.includes(hit)) setShowAll(true);
            setActive(hit);
            pendingScroll.current = id;
        }
    }, [user, myRoles]);

    useEffect(() => {
        if (pendingScroll.current) {
            const id = pendingScroll.current;
            pendingScroll.current = null;
            setTimeout(() => scrollTo(id), 50);
        }
    });

    const openFromSearch = (role: GuideRole, id: string) => {
        setQuery('');
        setActive(role);
        pendingScroll.current = id;
    };

    return (
        <div>
            <Topbar title="User Guide" breadcrumb={['Help', 'User Guide']} />
            <div className="px-4 sm:px-5 py-4 space-y-4">

                {/* Header + search */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0">
                            <BookOpen className="w-5 h-5 text-brand-600" />
                        </div>
                        <div>
                            <h1 className="text-base font-bold text-gray-900">WefikHR User Guide</h1>
                            <p className="text-xs text-gray-500 mt-0.5 max-w-xl">Step-by-step help for your role. HR will find the setup checklist, Excel imports, salary templates, PF / ESI and payroll here.</p>
                        </div>
                    </div>
                    <div className="relative w-full lg:w-80">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Search the guide (e.g. PF, import, payslip)"
                            className="w-full pl-9 pr-8 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                        {query && (
                            <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600" aria-label="Clear search">
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Role tabs */}
                <div className="flex flex-wrap items-center gap-2">
                    {tabs.map(r => (
                        <button
                            key={r}
                            onClick={() => { setActive(r); setQuery(''); }}
                            className={cn(
                                'px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer',
                                !q && current === r ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300',
                            )}
                        >
                            {ROLE_GUIDES[r].label}
                        </button>
                    ))}
                    {tabs.length < ROLE_ORDER.length || showAll ? (
                        <button onClick={() => setShowAll(v => !v)} className="text-xs text-brand-600 hover:underline ml-1 cursor-pointer">
                            {showAll ? 'Show only my guides' : 'Show guides for all roles'}
                        </button>
                    ) : null}
                </div>

                {q ? (
                    <div className="space-y-3">
                        <p className="text-xs text-gray-500">{results.length} section{results.length !== 1 ? 's' : ''} match &ldquo;{query}&rdquo;</p>
                        {results.length === 0 && (
                            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
                                Nothing found. Try a different word, or <button className="text-brand-600 hover:underline" onClick={() => setShowAll(true)}>search all role guides</button>.
                            </div>
                        )}
                        {results.map(({ role, section }) => (
                            <button
                                key={`${role}-${section.id}`}
                                onClick={() => openFromSearch(role, section.id)}
                                className="w-full text-left bg-white border border-gray-200 hover:border-brand-300 rounded-xl p-4 transition-colors cursor-pointer"
                            >
                                <p className="text-[10px] font-bold uppercase tracking-wider text-brand-600">{ROLE_GUIDES[role].label}</p>
                                <p className="text-sm font-bold text-gray-900 mt-0.5">{section.title}</p>
                                <p className="text-xs text-gray-500 mt-0.5">{section.summary}</p>
                            </button>
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-4 items-start">
                        {/* Contents */}
                        <nav className="bg-white border border-gray-200 rounded-xl p-3 lg:sticky lg:top-3 max-h-[70vh] overflow-y-auto">
                            <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">{guide.label} guide</p>
                            <ul className="space-y-0.5">
                                {guide.sections.map(s => (
                                    <li key={s.id}>
                                        <button onClick={() => scrollTo(s.id)} className="w-full text-left px-2 py-1.5 rounded-md text-[12.5px] text-gray-600 hover:bg-brand-50 hover:text-brand-700 transition-colors cursor-pointer">
                                            {s.title}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </nav>

                        {/* Content */}
                        <div className="space-y-4 min-w-0">
                            <div className="bg-brand-50/60 border border-brand-100 rounded-xl px-4 py-3 text-[13px] text-brand-900 leading-relaxed">{guide.intro}</div>
                            {guide.sections.map(s => (
                                <section key={s.id} id={s.id} className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 scroll-mt-4">
                                    <h2 className="text-[15px] font-bold text-gray-900">{s.title}</h2>
                                    <p className="text-xs text-gray-500 mt-0.5 mb-3">{s.summary}</p>
                                    <div className="space-y-3">
                                        {s.blocks.map((b, i) => <Block key={i} b={b} />)}
                                    </div>
                                </section>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}