'use client';
import { useState, useEffect, useRef } from 'react';
import { Bell, Search, ChevronRight, Menu, LogOut, Settings } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import NotificationDropdown from '../ui/NotificationDropdown';
import { useLayout } from '@/lib/LayoutContext';

interface TopbarProps {
	title?: string;
	subtitle?: string;
	breadcrumb?: string[];
}

export default function Topbar({ title, subtitle, breadcrumb }: TopbarProps) {
	const { user, logout } = useAuth();
	const initials = user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) ?? 'U';
	const { setSidebarOpen } = useLayout();
	const [showProfileMenu, setShowProfileMenu] = useState(false);
	const profileRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
				setShowProfileMenu(false);
			}
		};
		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	}, []);

	return (
		<header className="h-16 z-40 bg-white/70 backdrop-blur-md border-b border-gray-200 flex items-center justify-between px-6 sticky top-0">
			<div className="flex items-center gap-1.5 min-w-0">
				<button
					onClick={() => setSidebarOpen(true)}
					className="lg:hidden p-2 -ml-2 mr-2 text-gray-500 hover:text-gray-900 rounded-lg hover:bg-gray-100 transition-colors"
				>
					<Menu className="w-5 h-5" />
				</button>
				{title && (
					<div className="flex items-center gap-1 md:gap-2 min-w-0">
						{breadcrumb?.map((b, i) => (
							<span key={i} className="flex items-center gap-1 md:gap-2 shrink-0 hidden sm:flex">
								<span className="text-sm text-gray-500 hover:text-gray-900 transition-colors cursor-pointer truncate">{b}</span>
								<ChevronRight className="w-3.5 h-3.5 text-gray-300" />
							</span>
						))}
						<h1 className="text-base md:text-lg font-bold text-gray-900 leading-tight tracking-tight truncate">{title}</h1>
						{subtitle && <span className="text-sm font-medium text-gray-400 hidden sm:inline ml-2 pl-2 border-l border-gray-300 truncate">{subtitle}</span>}
					</div>
				)}
			</div>
			<div className="flex items-center gap-2 sm:gap-3 shrink-0">
				<NotificationDropdown />
				<div className="h-8 w-px bg-gray-200 mx-1 hidden sm:block" />

				<div className="relative" ref={profileRef}>
					<button
						onClick={() => setShowProfileMenu(!showProfileMenu)}
						className="flex items-center gap-2 hover:bg-gray-50 p-1 pr-1 lg:pr-3 rounded-full border border-transparent hover:border-gray-200 transition-all"
					>
						{user?.profilePhoto ? (
							<img src={user.profilePhoto} alt={user.name || 'User'} className="w-8 h-8 rounded-full object-cover shadow-sm" />
						) : (
							<div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-600 to-brand-500 flex items-center justify-center text-white text-xs font-bold shadow-sm">
								{initials}
							</div>
						)}
						<span className="text-sm font-medium text-gray-700 hidden lg:block truncate max-w-[120px]">{user?.name || 'User'}</span>
					</button>

					{showProfileMenu && (
						<div className="absolute right-0 mt-2 w-56 bg-white rounded-md border border-gray-100 overflow-hidden z-[120]">
							<div className="px-4 py-3 border-b border-gray-50">
								<p className="text-sm font-bold text-gray-900 truncate">{user?.name}</p>
								<p className="text-xs text-gray-500 truncate">{user?.email}</p>
							</div>
							<Link
								href="/profile/settings"
								onClick={() => setShowProfileMenu(false)}
								className="w-full text-left px-4 py-3 text-sm text-gray-700 font-medium hover:bg-gray-50 transition-colors flex items-center gap-2"
							>
								<Settings className="w-4 h-4" />
								Account Settings
							</Link>
							<button
								onClick={() => { setShowProfileMenu(false); logout(); }}
								className="w-full text-left px-4 py-3 text-sm text-red-600 font-semibold hover:bg-red-50 hover:text-red-700 cursor-pointer transition-colors flex items-center gap-2"
							>
								<LogOut className="w-4 h-4" />
								Logout
							</button>
						</div>
					)}
				</div>
			</div>
		</header>
	);
}
