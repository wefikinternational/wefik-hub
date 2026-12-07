'use client';
import { Clock, Wallet, CalendarDays, GraduationCap, Sun, Moon } from 'lucide-react';
import { BrandMark } from '@/components/layout/AppHeader';
import { useTheme } from '@/lib/theme';

/**
 * Sign-in / password pages: a dark brand panel on the left (cloudflare.com style: dot grid,
 * orange "sunrise" glow, framed feature grid) and the form on the right, which follows the theme.
 */
export default function AuthShell({ eyebrow, title, subtitle, children, footer }: {
	eyebrow?: string;
	title: React.ReactNode;
	subtitle?: React.ReactNode;
	children: React.ReactNode;
	footer?: React.ReactNode;
}) {
	const { resolved, toggle } = useTheme();
	const features = [
		{ icon: Clock, title: 'Attendance', text: 'Check-ins, shifts and overtime' },
		{ icon: Wallet, title: 'Payroll', text: 'PF, ESI, PT and payslips' },
		{ icon: CalendarDays, title: 'Leave', text: 'Policies, balances, approvals' },
		{ icon: GraduationCap, title: 'Learning', text: 'Courses, exams, certificates' },
	];

	return (
		<div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-canvas">
			{/* Brand panel: always dark */}
			<aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#121110] text-[#f4eee4] p-12 xl:p-16">
				<div aria-hidden className="absolute inset-0 opacity-100"
					style={{ backgroundImage: 'radial-gradient(rgb(244 238 228 / 0.07) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
				<div aria-hidden className="absolute inset-x-0 bottom-0 h-[55%] pointer-events-none"
					style={{ background: 'radial-gradient(ellipse 55% 70% at 50% 100%, rgb(255 222 170 / 0.85), rgb(255 120 50 / 0.55) 35%, rgb(242 87 26 / 0.18) 62%, transparent 80%)' }} />

				<div className="relative flex items-center gap-2.5">
					<BrandMark />
					<span className="text-[15px] font-semibold tracking-[0.08em] uppercase">Wefik<span className="brand-script text-[#a3e635]">HR</span></span>
				</div>

				<div className="relative max-w-xl">
					<p className="font-mono text-[11px] tracking-[0.06em] uppercase text-[#9c958a] flex items-center gap-2">
						<span className="w-1.5 h-1.5 bg-[#ff6a2b]" />People platform
					</p>
					<h1 className="mt-4 text-[44px] xl:text-[52px] leading-[1.05] font-light tracking-[-0.03em]">
						Your whole workforce,<br />run from one place.
					</h1>
					<p className="mt-5 text-[16px] text-[#b9b1a5] max-w-md">
						Employees, attendance, leave, payroll and learning for Indian companies — with the statutory rules built in.
					</p>

					<div className="relative mt-10 border border-[#2b2926] bg-[#121110]/70 backdrop-blur-sm">
						{['-top-1 -left-1', '-top-1 -right-1', '-bottom-1 -left-1', '-bottom-1 -right-1'].map(p => (
							<span key={p} className={`absolute ${p} w-[7px] h-[7px] border border-[#3b3834] bg-[#121110]`} />
						))}
						<div className="grid grid-cols-2 gap-px bg-[#2b2926]">
							{features.map(f => (
								<div key={f.title} className="bg-[#161514] p-5">
									<f.icon className="w-4 h-4 text-[#ff6a2b]" strokeWidth={1.8} />
									<p className="mt-3 text-[15px]">{f.title}</p>
									<p className="mt-1 text-[13px] text-[#9c958a]">{f.text}</p>
								</div>
							))}
						</div>
					</div>
				</div>

				<p className="relative font-mono text-[11px] tracking-[0.06em] uppercase text-[#6c665e]">© {new Date().getFullYear()} WefikHR</p>
			</aside>

			{/* Form side */}
			<main className="relative flex flex-col min-h-screen lg:border-l border-line">
				<div className="flex items-center justify-between px-6 sm:px-10 h-16">
					<div className="flex items-center gap-2.5 lg:invisible">
						<BrandMark />
						<span className="text-[15px] font-semibold tracking-[0.08em] uppercase text-fg">Wefik<span className="brand-script text-[#51731a] dark:text-[#a3e635]">HR</span></span>
					</div>
					<button
						onClick={toggle}
						className="w-9 h-9 flex items-center justify-center rounded-full border border-line text-fg-muted hover:text-fg hover:border-line-strong transition-colors"
						aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
					>
						{resolved === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
					</button>
				</div>

				<div className="flex-1 flex items-center justify-center px-6 sm:px-10 pb-16">
					<div className="w-full max-w-[400px] animate-page-in">
						{eyebrow && (
							<p className="eyebrow flex items-center gap-2"><span className="w-1.5 h-1.5 bg-brand-500" />{eyebrow}</p>
						)}
						<h2 className="mt-3 text-[34px] leading-[1.1] font-light tracking-[-0.025em] text-fg">{title}</h2>
						{subtitle && <p className="mt-2 text-[15px] text-fg-muted">{subtitle}</p>}
						<div className="mt-8">{children}</div>
						{footer && <div className="mt-8 pt-6 border-t border-line">{footer}</div>}
					</div>
				</div>
			</main>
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
