'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import {
	LayoutDashboard, Users, Building2, Briefcase, AlarmClock,
	Clock, Calendar, DollarSign, BarChart3, LogOut, Receipt,
	ChevronDown, Shield, Settings, FileText, Bell, Building, Key as KeyIcon, BookOpen, X as XIcon, User,
	Layers,
	Sliders,
	Database,
	DoorOpen,
	Package,
	CircleHelp,
	GraduationCap
} from 'lucide-react';
import { useLayout } from '@/lib/LayoutContext';
import { ConfirmAlertModal } from '../modal/ConfirmAlert';


type Role = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'HR_MANAGER' | 'REPORTING_MANAGER' | 'EMPLOYEE';

interface NavItem { href: string; label: string; icon: any; roles: Role[]; }
interface NavGroup { label: string; roles: Role[]; items: NavItem[]; }

const HR_ROLES: Role[] = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER'];
const ALL_ORG: Role[] = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'];
const ADMIN_HR: Role[] = ['ORG_ADMIN', 'HR_MANAGER'];

/** Learning admin pages (everything under /learning except the learner hand-off). */
const isLearningAdminHref = (href: string) => href.startsWith('/learning') && href !== '/learning/open';

const NAV_GROUPS: NavGroup[] = [
	{
		label: 'Overview',
		roles: ['SUPER_ADMIN', 'ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'],
		items: [
			{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['SUPER_ADMIN', 'ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
			{ href: '/profile', label: 'My Profile', icon: User, roles: ['HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
			{ href: '/organizations', label: 'Organizations', icon: Shield, roles: ['SUPER_ADMIN'] },
		],
	},
	{
		label: 'People',
		roles: ADMIN_HR,
		items: [
			{ href: '/employees', label: 'Employees', icon: Users, roles: ADMIN_HR },
			{ href: '/settings/org-structure', label: 'Org Structure', icon: Building2, roles: ['ORG_ADMIN', 'HR_MANAGER'] },
		],
	},
	{
		label: 'Attendance',
		roles: ALL_ORG,
		items: [
			{ href: '/shifts', label: 'Shifts', icon: AlarmClock, roles: ADMIN_HR },
			{ href: '/shifts/roster', label: 'Shift Roster', icon: Calendar, roles: ADMIN_HR },
			{ href: '/attendance', label: 'Attendance', icon: Clock, roles: ALL_ORG },
			{ href: '/attendance/overtime', label: 'Overtime', icon: FileText, roles: HR_ROLES },
		],
	},
	{
		label: 'Leave',
		roles: ALL_ORG,
		items: [
			{ href: '/leaves', label: 'My Leaves', icon: Calendar, roles: ['HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
			{ href: '/leaves/all-requests', label: 'All Requests', icon: FileText, roles: HR_ROLES },
			{ href: '/leaves/calendar', label: 'Team Calendar', icon: Bell, roles: ALL_ORG },
			{ href: '/leaves/holidays', label: 'Holidays', icon: FileText, roles: ADMIN_HR },
			{ href: '/leaves/policies', label: 'Policies', icon: Settings, roles: ADMIN_HR },
		],
	},
	{
		label: 'Learning',
		roles: ALL_ORG,
		items: [
			{ href: '/learning/open', label: 'My Learning', icon: GraduationCap, roles: ALL_ORG },
			{ href: '/learning', label: 'Courses', icon: BookOpen, roles: ADMIN_HR },
			{ href: '/learning/paths', label: 'Learning Paths', icon: Layers, roles: ADMIN_HR },
			{ href: '/learning/rules', label: 'Assignment Rules', icon: Sliders, roles: ADMIN_HR },
			{ href: '/learning/question-banks', label: 'Question Bank', icon: Database, roles: ADMIN_HR },
			{ href: '/learning/progress', label: 'Learning Progress', icon: BarChart3, roles: ADMIN_HR },
		],
	},
	{
		label: 'Workplace',
		roles: ALL_ORG,
		items: [
			{ href: '/conference-booking', label: 'Conference Booking', icon: DoorOpen, roles: ALL_ORG },
			{ href: '/assets', label: 'Asset Inventory', icon: Package, roles: ALL_ORG },
		],
	},
	{
		label: 'Finance',
		roles: ALL_ORG,
		items: [
			{ href: '/payroll', label: 'Payroll', icon: DollarSign, roles: ADMIN_HR },
			{ href: '/payroll/components', label: 'Salary Components', icon: Layers, roles: ADMIN_HR },
			{ href: '/payroll/templates', label: 'Salary Templates', icon: Sliders, roles: ADMIN_HR },
			{ href: '/payroll/my', label: 'My Payslips', icon: FileText, roles: ['HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
			{ href: '/expenses/my', label: 'My Expenses', icon: Receipt, roles: ['HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
			{ href: '/expenses/approvals', label: 'All Expense', icon: Receipt, roles: HR_ROLES },
			{ href: '/reports', label: 'Reports', icon: BarChart3, roles: ADMIN_HR },
			{ href: '/payroll/settings', label: 'Settings', icon: Settings, roles: ['ORG_ADMIN', 'HR_MANAGER'] },
		],
	},
	{
		label: 'Settings',
		roles: ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'],
		items: [
			{ href: '/profile/settings', label: 'Account Settings', icon: Settings, roles: ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
			{ href: '/settings/company', label: 'Company Profile', icon: Building, roles: ['ORG_ADMIN'] },
			{ href: '/settings/work-policy', label: 'Work Policy', icon: Calendar, roles: ['ORG_ADMIN', 'HR_MANAGER'] },
			{ href: '/settings/audit', label: 'Audit Log', icon: FileText, roles: ['ORG_ADMIN'] },
			{ href: '/settings/roles', label: 'Roles & Permissions', icon: Shield, roles: ['ORG_ADMIN'] },
			{ href: '/settings/custom-fields', label: 'Custom Fields', icon: Settings, roles: ['ORG_ADMIN'] },
			{ href: '/settings/billing', label: 'Plan & Billing', icon: DollarSign, roles: ['ORG_ADMIN'] },
			{ href: '/settings/api-keys', label: 'API Keys', icon: KeyIcon, roles: ['ORG_ADMIN'] },
			{ href: '/settings/api-docs', label: 'API Documentation', icon: BookOpen, roles: ['ORG_ADMIN'] },
			{ href: '/settings/users', label: 'Users & Access', icon: Users, roles: ['ORG_ADMIN'] },
		],
	},
	{
		label: 'Help',
		roles: ['SUPER_ADMIN', 'ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'],
		items: [
			{ href: '/help', label: 'User Guide', icon: CircleHelp, roles: ['SUPER_ADMIN', 'ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'] },
		],
	},
];

const ROLE_LABEL: Record<string, string> = {
	SUPER_ADMIN: 'Super Admin', ORG_ADMIN: 'Org Admin',
	HR_MANAGER: 'HR Manager', REPORTING_MANAGER: 'Manager', EMPLOYEE: 'Employee',
};

export default function Sidebar() {
	const pathname = usePathname();
	const { user, logout } = useAuth();
	const role = user?.role as Role;
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
	const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
	const { sidebarOpen, setSidebarOpen } = useLayout();
	const toggle = (label: string) => setCollapsed(c => ({ ...c, [label]: !c[label] }));
	// All nav item hrefs - used to avoid parent matching child
	const allNavHrefs = NAV_GROUPS.flatMap(g => g.items.map(i => i.href));

	const isActive = (href: string) => {
		if (pathname === href) return true;
		// Only prefix-match if no other nav item is a more specific match
		if (pathname.startsWith(href + '/')) {
			const moreSpecific = allNavHrefs.some(h => h !== href && h.startsWith(href) && pathname.startsWith(h));
			return !moreSpecific;
		}
		return false;
	};

	// Fetch custom role permissions for non-admin users
	const { data: myRole } = useQuery({
		queryKey: ['my-role-sidebar'],
		queryFn: () => api.get('/rbac/my-role').then(r => r.data.data || r.data),
		enabled: !!user && !['SUPER_ADMIN', 'ORG_ADMIN'].includes(user?.role ?? ''),
		staleTime: 5 * 60 * 1000,
		retry: false,
		throwOnError: false,
	});

	const customPerms: string[] = (myRole?.permissions ?? []) as string[];
	const customRoleName: string | null = myRole?.customRole?.name ?? null;

	// Build effective role set based on custom permissions
	const effectiveRoles = new Set<string>([role]);
	// We do NOT blindly add HR_MANAGER for any permission anymore, to avoid leaking menu items.
	// Instead, we evaluate specific permissions per item below.
	if (customPerms.length > 0) {
		if (customPerms.includes('employees:view') || customPerms.includes('employees:view_team')) effectiveRoles.add('REPORTING_MANAGER');
		if (customPerms.some(p => ['leaves:approve', 'leaves:manage'].includes(p))) effectiveRoles.add('REPORTING_MANAGER');
	}

	const visibleGroups = NAV_GROUPS
		.filter(g => {
			if (role === 'ORG_ADMIN') return true;
			// A group is visible if any of its items are visible
			return g.items.some(i => {
				if (i.roles.some(r => effectiveRoles.has(r))) return true;
				// Evaluate custom permissions for specific items
				if (customPerms.length === 0) return false;
				if (i.href === '/employees' && (customPerms.includes('employees:view') || customPerms.includes('employees:view_team'))) return true;
				if (i.href === '/settings/org-structure' && (customPerms.includes('departments:view') || customPerms.includes('designations:view') || customPerms.includes('org_structure:view'))) return true;
				if (i.href.startsWith('/shifts') && customPerms.includes('shifts:view')) return true;
				if (i.href === '/leaves/all-requests' && (customPerms.includes('leaves:view') || customPerms.includes('leaves:view_team'))) return true;
				if ((i.href === '/leaves/holidays' || i.href === '/leaves/policies') && customPerms.includes('leaves:manage')) return true;
				if ((i.href.startsWith('/payroll') && !i.href.includes('/settings')) && customPerms.includes('payroll:view')) return true;
				if (i.href === '/payroll/settings' && customPerms.includes('payroll:settings')) return true;
				if (i.href === '/reports' && customPerms.includes('reports:view')) return true;
				if (i.href === '/settings/company' && customPerms.includes('settings:company')) return true;
				if (i.href === '/settings/work-policy' && (customPerms.includes('settings:company') || customPerms.includes('leaves:manage') || role === 'HR_MANAGER')) return true;
				if (i.href === '/settings/audit' && customPerms.includes('settings:audit_log')) return true;
				if (i.href === '/settings/roles' && customPerms.includes('settings:roles')) return true;
				if (i.href === '/settings/users' && customPerms.includes('settings:users')) return true;
				if (isLearningAdminHref(i.href) && customPerms.some(p => p.startsWith('learning:'))) return true;
				return false;
			});
		})
		.map(g => ({
			...g,
			items: g.items.filter(i => {

				if (role === 'SUPER_ADMIN') {
					if (i.href === '/profile' || i.href === '/settings/work-policy' || i.href === '/conference-booking' || i.href === '/assets' || i.href.startsWith('/learning')) return false;
					return true;
				}
				if (i.roles.some(r => effectiveRoles.has(r)) && customPerms.length === 0) return true;

				// If they have custom permissions, strictly evaluate per item to prevent leaking
				if (customPerms.length > 0) {
					if (i.href === '/employees') return customPerms.includes('employees:view') || customPerms.includes('employees:view_team');
					if (i.href === '/settings/org-structure') return customPerms.includes('departments:view') || customPerms.includes('designations:view') || customPerms.includes('org_structure:view');
					if (i.href.startsWith('/shifts')) return customPerms.includes('shifts:view');
					if (i.href === '/leaves/all-requests') return customPerms.includes('leaves:view') || customPerms.includes('leaves:view_team');
					if (i.href === '/leaves/holidays' || i.href === '/leaves/policies') return customPerms.includes('leaves:manage');
					if (i.href === '/payroll' || i.href === '/payroll/runs') return customPerms.includes('payroll:view');
					if (i.href === '/payroll/settings') return customPerms.includes('payroll:settings');
					if (i.href === '/reports') return customPerms.includes('reports:view');
					if (i.href === '/settings/company') return customPerms.includes('settings:company');
					if (i.href === '/settings/work-policy') return customPerms.includes('settings:company') || customPerms.includes('leaves:manage') || role === 'HR_MANAGER';
					if (i.href === '/settings/audit') return customPerms.includes('settings:audit_log');
					if (i.href === '/settings/roles') return customPerms.includes('settings:roles');
					if (i.href === '/settings/users') return customPerms.includes('settings:users');
					if (isLearningAdminHref(i.href)) {
						if (i.href === '/learning/progress') return customPerms.some(p => ['learning:reports', 'learning:grade', 'learning:manage'].includes(p));
						return customPerms.some(p => ['learning:view', 'learning:manage'].includes(p));
					}

					// Fallback for default EMPLOYEE tier items like Dashboard, Attendance, My Leaves, Team Calendar
					return i.roles.includes('EMPLOYEE') || i.roles.some(r => effectiveRoles.has(r));
				}

				return i.roles.some(r => effectiveRoles.has(r));
			}),
		}))
		.filter(g => g.items.length > 0);

	const initials = user?.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) ?? 'U';
	const displayRole = customRoleName ?? ROLE_LABEL[role] ?? role;

	return (
		<>
			{/* Mobile backdrop */}
			{sidebarOpen && (
				<div
					className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
					onClick={() => setSidebarOpen(false)}
				/>
			)}

			<aside className={cn(
				"fixed top-0 h-[100dvh] w-[260px] lg:w-[240px] bg-gray-950 flex flex-col z-40 select-none shadow-xl transition-transform duration-300",
				"left-0 border-r border-gray-900",
				sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
			)}>
				{/* Logo */}
				<div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
					<div className="flex items-center gap-3">
						<div className="w-8 h-8 bg-gradient-to-br from-brand-500 to-brand-600 rounded-md flex items-center justify-center shrink-0 shadow-sm shadow-brand-500/20">
							<Users className="w-4 h-4 text-white" />
						</div>
						<div>
							<p className="text-white font-extrabold text-[15px] leading-none tracking-tight">WefikHR</p>
							<p className="text-gray-500 text-[10px] mt-1 font-bold leading-none uppercase tracking-widest">Enterprise</p>
						</div>
					</div>
					<button
						onClick={() => setSidebarOpen(false)}
						className="lg:hidden p-1.5 text-gray-400 hover:text-white rounded-md hover:bg-gray-800 transition-colors"
					>
						<XIcon className="w-5 h-5" />
					</button>
				</div>

				{/* Nav */}
				<nav className="flex-1 overflow-y-auto scrollbar-none py-2">
					{visibleGroups.map(group => {
						const isOpen = !collapsed[group.label];
						const hasActive = group.items.some(i => isActive(i.href));
						return (
							<div key={group.label} className="mb-0.5">
								<button onClick={() => toggle(group.label)}
									className={cn('w-full flex items-center justify-between px-5 py-2.5 transition-colors mt-2',
										hasActive ? 'text-white' : 'text-gray-500 hover:text-gray-300')}>
									<span className="text-[12px] font-semibold uppercase tracking-widest">{group.label}</span>
									<ChevronDown className={cn('w-3.5 h-3.5 transition-transform duration-200', isOpen ? 'rotate-0' : '-rotate-90')} />
								</button>
								{isOpen && (
									<div className="pb-1.5 space-y-0.5">
										{group.items.map(item => {
											const active = isActive(item.href);
											return (
												<Link key={item.href} href={item.href}
													onClick={() => setSidebarOpen(false)}
													className={cn('active:scale-95  flex items-center gap-3 mx-3 px-2 py-2 rounded text-[13px] font-semibold transition-all group',
														active ? 'bg-brand-600 text-white ' : 'text-gray-400 hover:bg-gray-600 hover:text-white')}>
													<item.icon className={cn('w-4 h-4 shrink-0 transition-colors', active ? 'text-white' : 'text-gray-500 group-hover:text-gray-300')} />
													<span className="flex-1">{item.href === '/assets' && role !== 'ORG_ADMIN' && role !== 'HR_MANAGER' ? 'My Assets' : item.label}</span>
												</Link>
											);
										})}
									</div>
								)}
							</div>
						);
					})}
				</nav>

				<div onClick={() => setShowLogoutConfirm(true)} className="border-t border-gray-800 pt-3 pb-6 lg:pb-3">
					<div className="flex items-center gap-3 px-3 transition-all group cursor-pointer">
						<div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-500 to-brand-600 flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm">
							{initials}
						</div>
						<div className="flex-1 min-w-0">
							<p className="text-white text-[13px] font-bold leading-none truncate">{user?.name}</p>
							<p className="text-gray-500 text-[10px] mt-1 font-medium leading-none truncate uppercase tracking-wide">{displayRole}</p>
						</div>
						<button title="Sign out"
							className="text-gray-500 group-hover:text-red-400 transition-colors p-1 shrink-0">
							<LogOut className="w-4 h-4" />
						</button>
					</div>
				</div>

			</aside>

			{/* Logout Confirmation Modal */}
			<ConfirmAlertModal
				isOpen={showLogoutConfirm}
				title="Sign Out?"
				message="Are you sure you want to sign out from WefikHR? You'll need to log in again to access your account."
				icon={
					<div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center">
						<LogOut className="w-8 h-8 text-amber-600" />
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