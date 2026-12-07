'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { ChevronDown, LogOut } from 'lucide-react';
import { useLayout } from '@/lib/LayoutContext';
import { useNavGroups } from '@/lib/nav';
import { ConfirmAlertModal } from '../modal/ConfirmAlert';

export { BrandMark, isMac } from './AppHeader';

const COLLAPSE_KEY = 'wefik.sidebar.collapsed';

export default function Sidebar() {
	const { user, logout } = useAuth();
	const { visibleGroups, isActive, displayRole, itemLabel } = useNavGroups();
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
	const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
	const { sidebarOpen, setSidebarOpen } = useLayout();

	useEffect(() => {
		try { setCollapsed(JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}')); } catch { /* ignore */ }
	}, []);

	const toggle = (label: string) => setCollapsed(c => {
		const next = { ...c, [label]: !c[label] };
		try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
		return next;
	});

	return (
		<>
			{/* Mobile backdrop */}
			<div
				className={cn('fixed inset-0 top-14 bg-black/40 z-40 lg:hidden transition-opacity duration-200', sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none')}
				onClick={() => setSidebarOpen(false)}
			/>

			<aside className={cn(
				'fixed top-14 left-0 bottom-0 w-[260px] lg:w-[240px] bg-sidebar border-r border-line flex flex-col z-40 select-none transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
				sidebarOpen ? 'translate-x-0 shadow-lg' : '-translate-x-full lg:translate-x-0'
			)}>
				<nav className="flex-1 overflow-y-auto scrollbar-none px-3 py-4" aria-label="Main">
					{visibleGroups.map(group => {
						const isOpen = !collapsed[group.label];
						return (
							<div key={group.label} className="mb-4 last:mb-0">
								<button
									onClick={() => toggle(group.label)}
									className="w-full flex items-center justify-between px-3 h-7 eyebrow hover:text-fg transition-colors"
									aria-expanded={isOpen}
								>
									<span>{group.label}</span>
									<ChevronDown className={cn('w-3 h-3 transition-transform duration-200', !isOpen && '-rotate-90')} />
								</button>
								<div className={cn('grid transition-[grid-template-rows] duration-200 ease-out', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
									<div className="overflow-hidden">
										<div className="pt-1 space-y-0.5">
											{group.items.map(item => {
												const active = isActive(item.href);
												return (
													<Link key={item.href} href={item.href}
														onClick={() => setSidebarOpen(false)}
														aria-current={active ? 'page' : undefined}
														tabIndex={isOpen ? 0 : -1}
														className={cn('relative flex items-center gap-3 h-9 px-3 rounded-full text-[14px] transition-colors group',
															active
																? 'bg-surface text-fg border border-line font-medium'
																: 'text-fg-muted border border-transparent hover:text-fg hover:bg-surface-3')}>
														<item.icon className={cn('w-4 h-4 shrink-0 transition-colors', active ? 'text-brand-500' : 'text-fg-subtle group-hover:text-fg-muted')} strokeWidth={1.8} />
														<span className="flex-1 truncate">{itemLabel(item)}</span>
														{active && <span className="w-1.5 h-1.5 bg-brand-500 shrink-0" aria-hidden />}
													</Link>
												);
											})}
										</div>
									</div>
								</div>
							</div>
						);
					})}
				</nav>

				{/* Signed-in user */}
				<div className="border-t border-line p-3 pb-5 lg:pb-3 shrink-0">
					<div className="flex items-center gap-3 px-2">
						<div className="flex-1 min-w-0">
							<p className="text-[13px] text-fg truncate">{user?.name}</p>
							<p className="eyebrow mt-0.5 truncate">{displayRole}</p>
						</div>
						<button onClick={() => setShowLogoutConfirm(true)} title="Sign out" aria-label="Sign out"
							className="w-8 h-8 flex items-center justify-center rounded-full border border-line text-fg-muted hover:text-red-600 hover:border-red-200 transition-colors">
							<LogOut className="w-3.5 h-3.5" />
						</button>
					</div>
				</div>
			</aside>

			<ConfirmAlertModal
				isOpen={showLogoutConfirm}
				title="Sign Out?"
				message="Are you sure you want to sign out from WefikHR? You'll need to log in again to access your account."
				icon={
					<div className="w-12 h-12 bg-brand-50 rounded-full flex items-center justify-center">
						<LogOut className="w-5 h-5 text-brand-600" />
					</div>
				}
				confirmText="Sign Out"
				cancelText="Cancel"
				onConfirm={() => {
					setShowLogoutConfirm(false);
					logout();
				}}
				onCancel={() => setShowLogoutConfirm(false)}
				danger={true}
			/>
		</>
	);
}
