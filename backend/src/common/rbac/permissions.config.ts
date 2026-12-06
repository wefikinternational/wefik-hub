export const PERMISSIONS = {
  employees:    { view: 'employees:view', view_team: 'employees:view_team', create: 'employees:create', edit: 'employees:edit', delete: 'employees:delete' },
  departments:  { view: 'departments:view', manage: 'departments:manage' },
  designations: { view: 'designations:view', manage: 'designations:manage' },
  shifts:       { view: 'shifts:view', manage: 'shifts:manage' },
  attendance:   { view: 'attendance:view', view_team: 'attendance:view_team', mark: 'attendance:mark', regularize: 'attendance:regularize', reports: 'attendance:reports' },
  leaves:       { view: 'leaves:view', view_team: 'leaves:view_team', apply: 'leaves:apply', approve: 'leaves:approve', manage: 'leaves:manage', reports: 'leaves:reports' },
  payroll:      { view: 'payroll:view', run: 'payroll:run', mark_paid: 'payroll:mark_paid', settings: 'payroll:settings', reports: 'payroll:reports', edit_payslip: 'payroll:edit_payslip' },
  reports:      { view: 'reports:view', export: 'reports:export' },
  settings:     { company: 'settings:company', audit_log: 'settings:audit_log', roles: 'settings:roles', users: 'settings:users' },
  learning:     { view: 'learning:view', manage: 'learning:manage', grade: 'learning:grade', reports: 'learning:reports' },
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS][keyof typeof PERMISSIONS[keyof typeof PERMISSIONS]];

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS)
  .flatMap(group => Object.values(group)) as Permission[];

export const PERMISSION_MODULES = [
  { key: 'employees',   label: 'Employees',   permissions: [
    { key: 'employees:view',      label: 'View employees' },
    { key: 'employees:view_team', label: 'View team employee' },
    { key: 'employees:create',    label: 'Add employees' },
    { key: 'employees:edit',      label: 'Edit employees' },
    { key: 'employees:delete',    label: 'Delete employees' },
  ]},
  { key: 'attendance',  label: 'Attendance',  permissions: [
    { key: 'attendance:view',       label: 'View attendance' },
    { key: 'attendance:view_team',  label: 'View team attendance' },
    { key: 'attendance:mark',       label: 'Mark / correct attendance' },
    { key: 'attendance:regularize', label: 'Approve regularizations' },
    { key: 'attendance:reports',    label: 'Attendance reports' },
  ]},
  { key: 'leaves',      label: 'Leave',       permissions: [
    { key: 'leaves:view',       label: 'View leave requests' },
    { key: 'leaves:view_team',  label: 'View team leave requests' },
    { key: 'leaves:apply',      label: 'Apply leave on behalf' },
    { key: 'leaves:approve',    label: 'Approve / reject leaves' },
    { key: 'leaves:manage',     label: 'Manage policies & holidays' },
    { key: 'leaves:reports',    label: 'Leave reports' },
  ]},
  { key: 'payroll',     label: 'Payroll',     permissions: [
    { key: 'payroll:view',      label: 'View payroll & payslips' },
    { key: 'payroll:run',       label: 'Run payroll' },
    { key: 'payroll:mark_paid', label: 'Mark as paid' },
    { key: 'payroll:settings',  label: 'Payroll settings' },
    { key: 'payroll:reports',   label: 'Payroll reports' },
    { key: 'payroll:edit_payslip', label: 'Edit payslips' },
  ]},
  { key: 'reports',     label: 'Reports',     permissions: [
    { key: 'reports:view',   label: 'View reports' },
    { key: 'reports:export', label: 'Export CSV' },
  ]},
  { key: 'settings',    label: 'Settings',    permissions: [
    { key: 'settings:company',   label: 'Edit company profile' },
    { key: 'settings:audit_log', label: 'View audit log' },
    { key: 'settings:users',     label: 'Manage user access' },
  ]},
  { key: 'learning',    label: 'Learning',    permissions: [
    { key: 'learning:view',    label: 'View courses, paths & rules' },
    { key: 'learning:manage',  label: 'Build courses, paths, rules & enrollments' },
    { key: 'learning:grade',   label: 'Approve proofs & unlock quizzes' },
    { key: 'learning:reports', label: 'Learning progress reports' },
  ]},
] as const;

/** Learning permissions every system HR_MANAGER gets, even when the org's stored
 *  default "HR Manager" role was seeded before the Learning module existed. */
export const LEARNING_PERMISSIONS = ['learning:view', 'learning:manage', 'learning:grade', 'learning:reports'] as Permission[];

export const ROLE_PRESETS: Record<string, Permission[]> = {
  HR_MANAGER: [
    'employees:view','employees:create','employees:edit',
    'departments:view','departments:manage','designations:view','designations:manage',
    'shifts:view','shifts:manage',
    'attendance:view','attendance:mark','attendance:regularize','attendance:reports',
    'leaves:view','leaves:approve','leaves:manage','leaves:reports',
    'payroll:view','payroll:run','payroll:mark_paid','payroll:settings','payroll:reports','payroll:edit_payslip',
    'reports:view','reports:export',
    'settings:company','settings:audit_log','settings:users',
    'learning:view','learning:manage','learning:grade','learning:reports',
  ] as Permission[],
  PAYROLL_EXECUTIVE: [
    'employees:view','attendance:view','attendance:reports',
    'leaves:view','leaves:reports',
    'payroll:view','payroll:run','payroll:mark_paid','payroll:reports','payroll:edit_payslip',
    'reports:view','reports:export',
  ] as Permission[],
  LEAVE_ADMIN: [
    'employees:view','attendance:view',
    'leaves:view','leaves:approve','leaves:manage','leaves:reports',
    'reports:view',
  ] as Permission[],
  REPORTING_MANAGER: [
    'employees:view_team','attendance:view_team','attendance:reports',
    'leaves:view_team','leaves:approve','leaves:reports',
    'reports:view',
  ] as Permission[],
  READ_ONLY: [
    'employees:view','attendance:view','leaves:view','payroll:view','reports:view',
    'learning:view',
  ] as Permission[],
  // Builds and runs training. Not mapped to a system role: a Trainer stays EMPLOYEE
  // for everything outside Learning (see PermissionsGuard / RolesGuard).
  TRAINER: [
    'employees:view',
    'learning:view','learning:manage','learning:grade','learning:reports',
  ] as Permission[],
};
