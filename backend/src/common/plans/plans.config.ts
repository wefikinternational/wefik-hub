/**
 * WefikHR SaaS Plan Configuration
 * Single source of truth for all plan limits and features.
 */

export type PlanName = 'STARTER' | 'GROWTH' | 'ENTERPRISE';

export type FeatureKey =
  | 'salary_templates'      // Component-based salary templates
  | 'advanced_payroll'      // Late deduction, min hours policies
  | 'payroll_reports'       // Full payroll reports + CSV export
  | 'full_reports'          // All report tabs + export
  | 'company_branding'      // Company profile, logo on payslips
  | 'audit_log'             // Audit trail of all actions
  | 'rbac'                  // Custom roles & permissions
  | 'multi_location'        // Multiple branches/locations
  | 'api_access'            // API key access
  | 'custom_fields';        // Custom field definitions

export interface PlanConfig {
  name: PlanName;
  displayName: string;
  employeeLimit: number;        // 0 = unlimited
  features: FeatureKey[];
  monthlyPrice: number;         // INR
  annualPrice: number;          // INR per month (billed annually)
  trialDays: number;
}

export const PLANS: Record<PlanName, PlanConfig> = {
  STARTER: {
    name: 'STARTER',
    displayName: 'Starter',
    employeeLimit: 25,
    monthlyPrice: 2999,
    annualPrice: 2499,
    trialDays: 14,
    features: [
      // Core HR, basic attendance, leaves, basic payroll — included
      // NO advanced features
    ],
  },
  GROWTH: {
    name: 'GROWTH',
    displayName: 'Growth',
    employeeLimit: 100,
    monthlyPrice: 7999,
    annualPrice: 6499,
    trialDays: 14,
    features: [
      'salary_templates',
      'advanced_payroll',
      'payroll_reports',
      'full_reports',
      'company_branding',
      'audit_log',
      'custom_fields',
    ],
  },
  ENTERPRISE: {
    name: 'ENTERPRISE',
    displayName: 'Enterprise',
    employeeLimit: 0, // unlimited
    monthlyPrice: 18999,
    annualPrice: 15999,
    trialDays: 30,
    features: [
      'salary_templates',
      'advanced_payroll',
      'payroll_reports',
      'full_reports',
      'company_branding',
      'audit_log',
      'rbac',
      'multi_location',
      'api_access',
      'custom_fields',
    ],
  },
};

export function getPlan(planName: string): PlanConfig {
  const name = (planName?.toUpperCase() ?? 'STARTER') as PlanName;
  return PLANS[name] ?? PLANS.STARTER;
}

export function hasFeature(planName: string, feature: FeatureKey): boolean {
  return getPlan(planName).features.includes(feature);
}

export function isWithinLimit(planName: string, currentCount: number): boolean {
  const limit = getPlan(planName).employeeLimit;
  return limit === 0 || currentCount < limit;  // < not <= (limit is max allowed)
}

export const GRACE_PERIOD_DAYS = 7; // days after expiry before hard lockout

export function getPlanStatus(org: {
  plan: string;
  planExpiresAt?: Date | null;
  trialEndsAt?: Date | null;
  active: boolean;
}): {
  status: 'active' | 'trial' | 'grace' | 'expired' | 'suspended';
  daysLeft?: number;
  graceDaysLeft?: number;
  isHardLocked: boolean;
} {
  if (!org.active) return { status: 'suspended', isHardLocked: true };

  const now = new Date();

  // Check trial
  if (org.trialEndsAt && org.trialEndsAt > now) {
    const daysLeft = Math.ceil((org.trialEndsAt.getTime() - now.getTime()) / 86400000);
    return { status: 'trial', daysLeft, isHardLocked: false };
  }

  // Check trial expired (no planExpiresAt set = was trial only)
  if (org.trialEndsAt && org.trialEndsAt <= now && !org.planExpiresAt) {
    const graceCutoff = new Date(org.trialEndsAt.getTime() + GRACE_PERIOD_DAYS * 86400000);
    if (now <= graceCutoff) {
      const graceDaysLeft = Math.ceil((graceCutoff.getTime() - now.getTime()) / 86400000);
      return { status: 'grace', graceDaysLeft, isHardLocked: false };
    }
    return { status: 'expired', isHardLocked: true };
  }

  // Check plan expiry
  if (org.planExpiresAt) {
    if (org.planExpiresAt >= now) {
      const daysLeft = Math.ceil((org.planExpiresAt.getTime() - now.getTime()) / 86400000);
      return { status: 'active', daysLeft, isHardLocked: false };
    }
    // Expired — check grace period
    const graceCutoff = new Date(org.planExpiresAt.getTime() + GRACE_PERIOD_DAYS * 86400000);
    if (now <= graceCutoff) {
      const graceDaysLeft = Math.ceil((graceCutoff.getTime() - now.getTime()) / 86400000);
      return { status: 'grace', graceDaysLeft, isHardLocked: false };
    }
    return { status: 'expired', isHardLocked: true };
  }

  return { status: 'active', isHardLocked: false };
}
