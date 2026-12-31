import { CalendarDays, Clock, GraduationCap, Laptop, Users, Wallet } from 'lucide-react';
import { Brand } from '@/components/layout/AppHeader';

const AREAS = [['people', Users], ['time', Clock], ['leave', CalendarDays], ['learning', GraduationCap], ['pay', Wallet], ['office', Laptop]] as const;

/** Sign-in and password pages: the form on a calm page, and what the portal is for beside it. */
export default function AuthShell({ title, subtitle, children, footer }: {
	/** Kept for older pages. */
	eyebrow?: string;
	title: React.ReactNode;
	subtitle?: React.ReactNode;
	children: React.ReactNode;
	footer?: React.ReactNode;
}) {
	return (
		<div className="grid min-h-screen p-3 lg:grid-cols-[1fr_1.1fr]">
			<main className="flex flex-col px-4 sm:px-8">
				<div className="flex h-16 items-center"><Brand /></div>
				<div className="flex flex-1 items-center justify-center pb-16">
					<div className="w-full max-w-[400px] animate-page-in">
						<h1 className="text-[34px] font-semibold leading-[1.1] tracking-[-0.022em] text-fg sm:text-[40px]">{title}</h1>
						{subtitle && <p className="mt-2.5 text-[16px] text-fg-muted">{subtitle}</p>}
						<div className="mt-8">{children}</div>
						{footer && <div className="mt-6">{footer}</div>}
					</div>
				</div>
			</main>
			<aside className="hidden flex-col justify-between rounded-3xl bg-focus p-12 lg:flex xl:p-16">
				<p className="max-w-[12ch] text-[44px] font-semibold leading-[1.06] tracking-[-0.028em] text-fg xl:text-[56px]">Your workday, in one place.</p>
				<ul className="grid grid-cols-3 gap-4 self-end" aria-hidden>
					{AREAS.map(([area, Icon]) => <li key={area} className={`area area-${area} grid h-20 w-20 place-items-center rounded-full xl:h-24 xl:w-24`}><Icon className="h-9 w-9 xl:h-10 xl:w-10" strokeWidth={1.6} /></li>)}
				</ul>
			</aside>
		</div>
	);
}

/** Label + field spacing used on the auth pages. */
export function AuthField({ label, children, hint, aside }: { label: string; children: React.ReactNode; hint?: React.ReactNode; aside?: React.ReactNode }) {
	return (
		<div>
			<div className="flex items-center justify-between mb-1.5">
				<label className="text-[13px] font-medium text-fg-2">{label}</label>
				{aside}
			</div>
			{children}
			{hint && <p className="text-xs text-fg-subtle mt-1.5">{hint}</p>}
		</div>
	);
}
