'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Megaphone, Plus } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import { Btn, EmptyState, Skeleton } from '@/components/ui/primitives';
import { NoticeForm, NoticeRow, NoticeSheet, isNew, useNotices } from '@/components/hub/Notices';
import { useIsHr } from '@/components/hub/kit';

function Notices() {
	const hr = useIsHr(), router = useRouter(), params = useSearchParams();
	const { data } = useNotices();
	const [open, setOpen] = useState<string | null>(null), [form, setForm] = useState<string | true | null>(null);
	const asked = params.get('open');
	// An alert or an email opens its notice directly.
	useEffect(() => { if (asked) { setOpen(asked); router.replace('/notices', { scroll: false }); } }, [asked, router]);
	const n = data?.find(x => x.id === open), edit = typeof form === 'string' ? data?.find(x => x.id === form) : undefined;
	const fresh = data?.filter(isNew).length ?? 0;
	return (
		<div>
			<Topbar title="Notices" subtitle={!data ? undefined : fresh ? `${fresh} new for you.` : 'You have read everything.'} actions={hr && <Btn size="lg" onClick={() => setForm(true)}><Plus className="h-[18px] w-[18px]" />Post a notice</Btn>} />
			<div className="max-w-3xl px-4 pb-8 pt-3 sm:px-6">
				{!data ? <Skeleton className="h-72 rounded-2xl" /> : data.length === 0
					? <div className="rounded-2xl bg-surface"><EmptyState icon={<Megaphone className="h-6 w-6" />} title="No notices yet" description={hr ? 'Post the first one: news, a rule, or a question to everybody.' : 'News from WEFIK will be here.'} /></div>
					: <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{data.map(x => <li key={x.id}><NoticeRow n={x} hr={hr} onOpen={() => setOpen(x.id)} /></li>)}</ul>}
			</div>
			{n && !form && <NoticeSheet key={n.id} n={n} onClose={() => setOpen(null)} onEdit={() => setForm(n.id)} />}
			{(form === true || edit) && <NoticeForm start={edit} onClose={() => setForm(null)} />}
		</div>
	);
}
export default function NoticesPage() { return <Suspense><Notices /></Suspense>; }
