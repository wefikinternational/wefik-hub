'use client';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './auth';
import api from './api';

export interface EffectiveRoleResult {
  loading: boolean;
  systemRole: string;
  isHR: boolean;        // can manage HR operations
  isPayroll: boolean;   // can access payroll
  isReports: boolean;   // can access reports
  isAttendance: boolean;
  isLeaveApprover: boolean;
  canManageEmployees: boolean;
  isOrgAdmin: boolean;
  isSuperAdmin: boolean;
  canViewAllAttendance: boolean;
  canViewDepartments: boolean;
  canViewDesignations: boolean;
  canApproveLeaves?: boolean;
  canApplyLeaveOnBehalf?: boolean;
  canViewAuditLog?: boolean;
  canEditEmployees?: boolean;
  canDeleteEmployees?: boolean;
  canEditAttendance?: boolean;
  canManageLeaves?: boolean;
  canRunPayroll?: boolean;
  canMarkPaid?: boolean;
  canManagePayrollSettings?: boolean;
  canViewPayrollReports?: boolean;
  canEditPayslip?: boolean;
  canManageShifts?: boolean;
  canViewShifts?: boolean;
  canViewAttendanceReports?: boolean;
  canViewLeaveReports?: boolean;
  canExportReports?: boolean;
}

export function useEffectiveRole(): EffectiveRoleResult & { permissions: string[] } {
  const { user } = useAuth();
  const systemRole = user?.role ?? 'EMPLOYEE';

  const { data: rbac, isLoading } = useQuery({
    queryKey: ['my-role', systemRole],
    queryFn: async () => {
      if (systemRole === 'ORG_ADMIN' || systemRole === 'SUPER_ADMIN') return null;
      const res = await api.get('/rbac/my-role');
      return res.data.data || res.data;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  const isOrgAdmin = systemRole === 'ORG_ADMIN';
  const isSuperAdmin = systemRole === 'SUPER_ADMIN';

  const permissions: string[] = rbac?.permissions || [];
  const hasPerm = (p: string) => isOrgAdmin || isSuperAdmin || permissions.includes(p);

  return {
    systemRole,
    loading: isLoading,
    isOrgAdmin,
    isSuperAdmin,
    permissions,
    isHR: hasPerm('settings:company'),
    isPayroll: hasPerm('payroll:view') || hasPerm('payroll:run'),
    canRunPayroll: hasPerm('payroll:run'),
    canMarkPaid: hasPerm('payroll:mark_paid'),
    canManagePayrollSettings: hasPerm('payroll:settings'),
    canViewPayrollReports: hasPerm('payroll:reports'),
    canEditPayslip: hasPerm('payroll:edit_payslip'),
    isReports: hasPerm('reports:view'),
    isAttendance: hasPerm('attendance:view') || hasPerm('attendance:view_team'),
    canViewAllAttendance: hasPerm('attendance:view'),
    isLeaveApprover: hasPerm('leaves:view') || hasPerm('leaves:view_team'),
    canApproveLeaves: hasPerm('leaves:approve'),
    canApplyLeaveOnBehalf: hasPerm('leaves:apply'),
    canManageLeaves: hasPerm('leaves:manage'),
    canManageEmployees: hasPerm('employees:view') || hasPerm('employees:view_team'),
    canEditEmployees: hasPerm('employees:edit'),
    canDeleteEmployees: hasPerm('employees:delete'),
    canEditAttendance: hasPerm('attendance:mark'),
    canViewDepartments: hasPerm('departments:view'),
    canViewDesignations: hasPerm('designations:view'),
    canViewAuditLog: hasPerm('settings:audit_log'),
    canManageShifts: hasPerm('shifts:manage'),
    canViewShifts: hasPerm('shifts:view') || hasPerm('shifts:manage'),
    canViewAttendanceReports: hasPerm('attendance:reports'),
    canViewLeaveReports: hasPerm('leaves:reports'),
    canExportReports: hasPerm('reports:export'),
  };
}
