'use client';
import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
	AlarmClock, BarChart3, Briefcase, ListTodo, Lock, MessagesSquare, UserPlus, UserSearch, Megaphone, NotebookPen, BookOpen, Building, Building2, Calendar, CalendarDays, CircleHelp, Clock, Database, DoorOpen,
	FileText, GraduationCap, House, Key as KeyIcon, Laptop, Layers, PartyPopper, Receipt, Settings, Shield, ShieldCheck, Sliders, User, Users, Wallet,
} from 'lucide-react';

/** Navigation shared by the menu, the tabs on top of each page and the search box. */
export type Role = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'HR_MANAGER' | 'REPORTING_MANAGER' | 'EMPLOYEE';

export interface NavItem { href: string; label: string; icon: any; roles: Role[]; }
/** One entry of the menu; its items are the tabs on top of its pages. `account` groups live in the menu under the person's picture. */
export interface NavGroup { label: string; icon: any; area: string; account?: boolean; items: NavItem[]; }

const HR_ROLES: Role[] = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER'];
const ALL_ORG: Role[] = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'];
const ADMIN_HR: Role[] = ['ORG_ADMIN', 'HR_MANAGER'];
const STAFF: Role[] = ['HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'];
const EVERYONE: Role[] = ['SUPER_ADMIN', ...ALL_ORG];
const ADMIN: Role[] = ['ORG_ADMIN'];

/** Learning admin pages (everything under /learning except the learner hand-off). */
const isLearningAdminHref = (href: string) => href.startsWith('/learning') && href !== '/learning/open';

export const NAV_GROUPS: NavGroup[] = [
	{ label: 'Home', icon: House, area: 'office', items: [{ href: '/dashboard', label: 'Home', icon: House, roles: EVERYONE }] },
	{ label: 'Companies', icon: Building, area: 'office', items: [{ href: '/organizations', label: 'Companies', icon: Building, roles: ['SUPER_ADMIN'] }] },
	{
		label: 'People', icon: Users, area: 'people', items: [
			{ href: '/employees', label: 'Employees', icon: Users, roles: ADMIN_HR },
			{ href: '/first-days', label: 'First days', icon: ListTodo, roles: ADMIN_HR },
			{ href: '/settings/org-structure', label: 'Departments and roles', icon: Building2, roles: ADMIN_HR },
		],
	},
	{
		label: 'Time', icon: Clock, area: 'time', items: [
			{ href: '/attendance', label: 'Attendance', icon: Clock, roles: ALL_ORG },
			{ href: '/attendance/rules', label: 'Clock-in rules', icon: ShieldCheck, roles: ADMIN_HR },
			{ href: '/attendance/overtime', label: 'Overtime', icon: AlarmClock, roles: HR_ROLES },
			{ href: '/shifts', label: 'Shifts', icon: Layers, roles: ADMIN_HR },
			{ href: '/shifts/roster', label: 'Roster', icon: CalendarDays, roles: ADMIN_HR },
		],
	},
	{
		label: 'Leave', icon: CalendarDays, area: 'leave', items: [
			{ href: '/leaves', label: 'My leave', icon: CalendarDays, roles: STAFF },
			{ href: '/leaves/all-requests', label: 'Requests', icon: FileText, roles: HR_ROLES },
			{ href: '/leaves/calendar', label: 'Team calendar', icon: Calendar, roles: ALL_ORG },
			{ href: '/leaves/holidays', label: 'Holidays', icon: PartyPopper, roles: ALL_ORG },
			{ href: '/leaves/policies', label: 'Policies', icon: Sliders, roles: ADMIN_HR },
		],
	},
	{
		label: 'Learning', icon: GraduationCap, area: 'learning', items: [
			{ href: '/learning', label: 'Courses', icon: BookOpen, roles: ADMIN_HR },
			{ href: '/learning/progress', label: 'Progress', icon: BarChart3, roles: ADMIN_HR },
			{ href: '/learning/paths', label: 'Paths', icon: Layers, roles: ADMIN_HR },
			{ href: '/learning/rules', label: 'Rules', icon: Sliders, roles: ADMIN_HR },
			{ href: '/learning/question-banks', label: 'Question bank', icon: Database, roles: ADMIN_HR },
			{ href: '/learning/open', label: 'My learning', icon: GraduationCap, roles: ALL_ORG },
		],
	},
	{
		label: 'Pay', icon: Wallet, area: 'pay', items: [
			{ href: '/payroll', label: 'Payroll', icon: Wallet, roles: ADMIN_HR },
			{ href: '/payroll/my', label: 'My payslips', icon: FileText, roles: STAFF },
			{ href: '/expenses/my', label: 'My expenses', icon: Receipt, roles: STAFF },
			{ href: '/expenses/approvals', label: 'Expense approvals', icon: Receipt, roles: HR_ROLES },
			{ href: '/payroll/components', label: 'Components', icon: Layers, roles: ADMIN_HR },
			{ href: '/payroll/templates', label: 'Templates', icon: Sliders, roles: ADMIN_HR },
			{ href: '/payroll/settings', label: 'Pay settings', icon: Settings, roles: ADMIN_HR },
		],
	},
	{
		label: 'News', icon: Megaphone, area: 'people', items: [
			{ href: '/notices', label: 'Notices', icon: Megaphone, roles: ALL_ORG },
			{ href: '/calendar', label: 'Calendar', icon: Calendar, roles: ALL_ORG },
			{ href: '/ask', label: 'Ask HR', icon: MessagesSquare, roles: ALL_ORG },
		],
	},
	{
		label: 'Jobs', icon: Briefcase, area: 'learning', items: [
			{ href: '/jobs', label: 'Jobs', icon: Briefcase, roles: ALL_ORG },
			{ href: '/jobs/referrals', label: 'My referrals', icon: UserPlus, roles: STAFF },
			{ href: '/jobs/candidates', label: 'Candidates', icon: UserSearch, roles: ADMIN_HR },
		],
	},
	{
		label: 'My space', icon: Lock, area: 'pay', items: [
			{ href: '/vault', label: 'Vault', icon: Lock, roles: ALL_ORG },
			{ href: '/notes', label: 'Notes', icon: NotebookPen, roles: ALL_ORG },
		],
	},
	{
		label: 'Office', icon: Laptop, area: 'office', items: [
			{ href: '/assets', label: 'Equipment', icon: Laptop, roles: ALL_ORG },
			{ href: '/conference-booking', label: 'Meeting rooms', icon: DoorOpen, roles: ALL_ORG },
		],
	},
	{ label: 'Reports', icon: BarChart3, area: 'reports', items: [{ href: '/reports', label: 'Reports', icon: BarChart3, roles: ADMIN_HR }] },
	{
		label: 'Settings', icon: Settings, area: 'office', items: [
			{ href: '/settings/company', label: 'Company', icon: Building, roles: ADMIN },
			{ href: '/settings/work-policy', label: 'Work policy', icon: Calendar, roles: ADMIN_HR },
			{ href: '/settings/users', label: 'Users', icon: Users, roles: ADMIN },
			{ href: '/settings/roles', label: 'Roles', icon: Shield, roles: ADMIN },
			{ href: '/settings/custom-fields', label: 'Custom fields', icon: Database, roles: ADMIN },
			{ href: '/settings/billing', label: 'Billing', icon: Receipt, roles: ADMIN },
			{ href: '/settings/audit', label: 'Audit log', icon: FileText, roles: ADMIN },
			{ href: '/settings/api-keys', label: 'API keys', icon: KeyIcon, roles: ADMIN },
			{ href: '/settings/api-docs', label: 'API guide', icon: BookOpen, roles: ADMIN },
		],
	},
	{
		label: 'Account', icon: User, area: 'office', account: true, items: [
			{ href: '/profile', label: 'My profile', icon: User, roles: STAFF },
			{ href: '/profile/settings', label: 'Account settings', icon: Settings, roles: ALL_ORG },
			{ href: '/help', label: 'Help', icon: CircleHelp, roles: EVERYONE },
		],
	},
];

export const ROLE_LABEL: Record<string, string> = {
	SUPER_ADMIN: 'Super Admin', ORG_ADMIN: 'Org Admin',
	HR_MANAGER: 'HR Manager', REPORTING_MANAGER: 'Manager', EMPLOYEE: 'Employee',
};


/** Visible groups for the signed-in user (same rules as before the redesign) plus active-route helpers. */
export function useNavGroups() {
	const pathname = usePathname();
	const { user } = useAuth();
	const role = user?.role as Role;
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
				if (i.href === '/leaves/policies' && customPerms.includes('leaves:manage')) return true;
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
					if (i.href === '/profile' || i.href === '/settings/work-policy' || i.href === '/conference-booking' || i.href === '/assets' || i.href.startsWith('/learning') || ['/notices', '/calendar', '/vault', '/notes', '/leaves/holidays', '/ask', '/first-days', '/jobs', '/jobs/referrals', '/jobs/candidates'].includes(i.href)) return false;
					return true;
				}
				if (i.roles.some(r => effectiveRoles.has(r)) && customPerms.length === 0) return true;

				// If they have custom permissions, strictly evaluate per item to prevent leaking
				if (customPerms.length > 0) {
					if (i.href === '/employees') return customPerms.includes('employees:view') || customPerms.includes('employees:view_team');
					if (i.href === '/settings/org-structure') return customPerms.includes('departments:view') || customPerms.includes('designations:view') || customPerms.includes('org_structure:view');
					if (i.href.startsWith('/shifts')) return customPerms.includes('shifts:view');
					if (i.href === '/leaves/all-requests') return customPerms.includes('leaves:view') || customPerms.includes('leaves:view_team');
					if (i.href === '/leaves/policies') return customPerms.includes('leaves:manage');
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

	const displayRole = customRoleName ?? ROLE_LABEL[role] ?? role;
	const itemLabel = (item: NavItem) => item.href === '/ask' && (role === 'ORG_ADMIN' || role === 'HR_MANAGER') ? 'Questions' : item.href === '/assets' && role !== 'ORG_ADMIN' && role !== 'HR_MANAGER' ? 'My equipment' : item.label;
	const activeGroup = visibleGroups.find(g => g.items.some(i => isActive(i.href)));
	const activeItem = activeGroup?.items.find(i => isActive(i.href));
	/** The menu without the account pages. */
	const menu = visibleGroups.filter(g => !g.account);
	const account = visibleGroups.find(g => g.account)?.items ?? [];
	return { visibleGroups, menu, account, isActive, role, displayRole, itemLabel, activeGroup, activeItem };
}
