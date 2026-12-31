'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Btn, Panel, Skeleton } from '@/components/ui/primitives';
import { NoticeForm, NoticeRow, NoticeSheet, isNew, useNotices } from '@/components/hub/Notices';

/** The newest notices on the home page. */
export default function DashboardNotices({ isManager }: { isManager: boolean }) {
	const { data } = useNotices();
	const [open, setOpen] = useState<string | null>(null), [form, setForm] = useState<string | true | null>(null);
	const list = (data ?? []).filter(n => !n.ended), fresh = list.filter(isNew).length, n = list.find(x => x.id === open), edit = list.find(x => x.id === form);
	return (
		<>
			<Panel bodyClassName="!px-0 !pb-2" title={<>Notices{fresh > 0 && <span className="ml-2 inline-flex h-6 items-center rounded-full bg-pick px-2.5 align-middle text-[13px] font-medium text-on-pick">{fresh} new</span>}</>}
				action={isManager ? <Btn size="sm" variant="secondary" onClick={() => setForm(true)}>Post a notice</Btn> : <Link href="/notices" className="text-[14px] font-medium text-brand-600 hover:underline">See all</Link>}>
				{!data ? <Skeleton className="mx-6 mb-4 h-24 rounded-2xl" /> : list.length === 0 ? <p className="px-5 pb-4 text-[15px] text-fg-muted sm:px-6">No notices yet.</p> : <ul className="divide-y divide-line">{list.slice(0, 4).map(x => <li key={x.id}><NoticeRow n={x} hr={isManager} onOpen={() => setOpen(x.id)} /></li>)}</ul>}
				{isManager && list.length > 0 && <Link href="/notices" className="mx-5 mb-3 mt-1 inline-block text-[14px] font-medium text-brand-600 hover:underline sm:mx-6">See all notices</Link>}
			</Panel>
			{n && !form && <NoticeSheet key={n.id} n={n} onClose={() => setOpen(null)} onEdit={() => setForm(n.id)} />}
			{(form === true || edit) && <NoticeForm start={edit} onClose={() => setForm(null)} />}
		</>
	);
}
