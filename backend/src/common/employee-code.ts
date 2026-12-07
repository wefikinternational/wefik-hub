import { BadRequestException } from '@nestjs/common';

/** Prefix used before every new employee code, e.g. IB_PK092026001. Kept as IB_ unless the company sets its own. */
export const DEFAULT_EMPLOYEE_CODE_PREFIX = 'IB_';
const PREFIX_RE = /^[A-Za-z0-9_-]{0,10}$/;

export function employeeCodePrefix(settings: unknown): string {
  const p = (settings as any)?.employeeCodePrefix;
  return typeof p === 'string' && PREFIX_RE.test(p) ? p : DEFAULT_EMPLOYEE_CODE_PREFIX;
}

/** Validates (and trims) a prefix sent by the company settings page. Empty is allowed: codes then start with the type letter. */
export function cleanEmployeeCodePrefix(value: unknown): string {
  const p = String(value ?? '').trim().toUpperCase();
  if (!PREFIX_RE.test(p)) throw new BadRequestException('Employee code prefix: up to 10 letters, digits, "_" or "-"');
  return p;
}
