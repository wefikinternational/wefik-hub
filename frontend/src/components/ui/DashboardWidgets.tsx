'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Panel, Skeleton } from '@/components/ui/primitives';
import Select from '@/components/ui/Select';
import api from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';

const DAY = 86_400_000;

/** Birthdays in the next 60 days. */
export function UpcomingBirthdaysWidget({ birthdays, isLoading }: { birthdays?: any[]; isLoading: boolean }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events = (birthdays ?? [])
    .map((b) => {
      const born = new Date(b.dob || b.dateOfBirth || b.birthday || NaN);
      const next = new Date(today.getFullYear(), born.getMonth(), born.getDate());
      if (next < today) next.setFullYear(next.getFullYear() + 1);
      const name = `${b.firstName || ''} ${b.lastName || ''}`.trim() || b.name || 'Employee';
      const place = [b.department, b.designation].map((x) => (typeof x === 'string' ? x : x?.name)).find(Boolean);
      return { id: b.id ?? name, name, place, next, photo: b.profilePhoto || getAvatarUrl(name) };
    })
    .filter((e) => !isNaN(+e.next) && +e.next - +today <= 60 * DAY)
    .sort((a, b) => +a.next - +b.next)
    .slice(0, 6);
  return (
    <Panel title="Birthdays">
      {isLoading ? <Skeleton className="h-24" /> : events.length === 0 ? <p className="text-[15px] text-fg-muted">None in the next 60 days.</p> : (
        <ul className="space-y-1">
          {events.map((e) => (
            <li key={e.id} className="flex min-h-11 items-center gap-3">
              <img src={e.photo} alt="" className="h-9 w-9 rounded-full object-cover" />
              <span className="min-w-0 flex-1 truncate text-[19px] font-semibold tracking-[-0.012em] text-fg">{e.name}{e.place && <span className="font-normal text-fg-muted">, {e.place}</span>}</span>
              {+e.next === +today ? <span className="area area-reports inline-flex h-7 items-center rounded-full px-3 text-[13px] font-medium">Today</span> : <span className="text-[14px] text-fg-muted">{format(e.next, 'd MMMM')}</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

/** What one month's payroll came to. */
export function PayrollOverviewWidget() {
  const now = new Date();
  const months = [1, 0, 2].map((i) => new Date(now.getFullYear(), now.getMonth() - i, 1));
  const [picked, setPicked] = useState(format(months[0], 'yyyy-M'));
  const [year, month] = picked.split('-').map(Number);
  const { data: stats, isLoading } = useQuery({
    queryKey: ['payroll-stats', String(month), year],
    queryFn: () => api.get(`/payroll/stats?month=${month}&year=${year}`).then((r) => r.data.data ?? r.data),
  });
  const people = stats?.employeesOnPayroll || 0;
  return (
    <Panel title="Payroll" action={<Link href="/payroll" className="text-[14px] font-medium text-brand-600 hover:underline">Open payroll</Link>}>
      <div className="mb-4 max-w-44">
        <Select value={picked} onChange={setPicked} required options={[...months].sort((a, b) => +b - +a).map((d) => ({ value: format(d, 'yyyy-M'), label: format(d, 'MMMM yyyy') }))} />
      </div>
      {isLoading ? <Skeleton className="h-24" /> : !people ? <p className="text-[15px] text-fg-muted">Payroll has not been run for this month.</p> : (
        <>
          <p className="text-[15px] text-fg-muted"><b className="mr-1.5 text-[34px] font-semibold tracking-[-0.03em] text-fg">{inr(stats.totalNet || 0)}</b>to {people} {people === 1 ? 'person' : 'people'}</p>
          <dl className="mt-4 space-y-2 text-[15px]">
            <div className="flex justify-between"><dt className="text-fg-muted">Before deductions</dt><dd className="font-medium text-fg">{inr(stats.totalGross || 0)}</dd></div>
            <div className="flex justify-between"><dt className="text-fg-muted">Deductions</dt><dd className="font-medium text-fg">{inr(stats.totalDeductions || 0)}</dd></div>
          </dl>
        </>
      )}
    </Panel>
  );
}
