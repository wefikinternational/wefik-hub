'use client';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/primitives';
import api from '@/lib/api';

/** A clock-in or clock-out photo. It is private, so it is fetched with the person's sign-in, not by its address. */
export default function DayPhoto({ id, which, label }: { id: string; which: 'in' | 'out'; label: string }) {
	const q = useQuery({ queryKey: ['clock-photo', id, which], staleTime: Infinity, gcTime: 60_000, retry: false, queryFn: () => api.get(`/attendance/clock/photo/${id}/${which}`, { responseType: 'blob', quiet: true } as any).then(r => r.data as Blob) });
	const [url, setUrl] = useState('');
	useEffect(() => { if (!q.data) return; const u = URL.createObjectURL(q.data); setUrl(u); return () => URL.revokeObjectURL(u); }, [q.data]);
	return (
		<figure className="min-w-0 flex-1">
			{q.isLoading ? <Skeleton className="aspect-square rounded-2xl" /> : url ? <img src={url} alt={label} className="aspect-square w-full rounded-2xl object-cover" /> : <div className="grid aspect-square place-items-center rounded-2xl bg-surface-3 px-3 text-center text-[14px] text-fg-muted">The photo cannot be shown</div>}
			<figcaption className="mt-2 text-center text-[14px] text-fg-muted">{label}</figcaption>
		</figure>
	);
}
