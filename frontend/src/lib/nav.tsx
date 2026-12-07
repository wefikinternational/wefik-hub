'use client';
import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
	LayoutDashboard, Users, Building2, AlarmClock,
	Clock, Calendar, DollarSign, BarChart3, Receipt,
	Shield, Settings, FileText, Bell, Building, Key as KeyIcon, BookOpen, User,
	Layers, Sliders, Database, DoorOpen, Package, CircleHelp, GraduationCap,
} from 'lucide-react';

/** Navigation shared by the sidebar, the top bar breadcrumb and the command palette. */
export type Role = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'HR_MANAGER' | 'REPORTING_MANAGER' | 'EMPLOYEE';

export interface NavItem { href: string; label: string; icon: any; roles: Role[]; }
export interface NavGroup { label: string; roles: Role[]; items: NavItem[]; }

const HR_ROLES: Role[] = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER'];
const ALL_ORG: Role[] = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER', 'EMPLOYEE'];
const ADMIN_HR: Role[] = ['ORG_ADMIN', 'HR_MANAGER'];

/** Learning admin pages (everything under /learning except the learner hand-off). */
const isLearningAdminHref = (href: string) => href.startsWith('/learning') && href !== '/learning/open';

export const NAV_GROUPS: NavGroup[] = [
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

	const displayRole = customRoleName ?? ROLE_LABEL[role] ?? role;
	const itemLabel = (item: NavItem) => item.href === '/assets' && role !== 'ORG_ADMIN' && role !== 'HR_MANAGER' ? 'My Assets' : item.label;
	const activeGroup = visibleGroups.find(g => g.items.some(i => isActive(i.href)));
	const activeItem = activeGroup?.items.find(i => isActive(i.href));
	return { visibleGroups, isActive, role, displayRole, itemLabel, activeGroup, activeItem };
}
