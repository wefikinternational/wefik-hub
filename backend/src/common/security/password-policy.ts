import { BadRequestException } from '@nestjs/common';

/**
 * The one password rule for every place a password is set (change, reset,
 * HR-created accounts, super-admin setup). Keep frontend/src/lib/password.ts in step.
 */
export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string') return 'Password is required';
  if (pw.length < 8) return 'Password must be at least 8 characters';
  if (pw.length > 128) return 'Password must be at most 128 characters';
  if (!/[a-z]/.test(pw)) return 'Password must contain a lowercase letter';
  if (!/[A-Z]/.test(pw)) return 'Password must contain an uppercase letter';
  if (!/[0-9]/.test(pw)) return 'Password must contain a number';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Password must contain a special character';
  return null;
}

export function assertPasswordPolicy(pw: unknown): void {
  const problem = passwordProblem(pw);
  if (problem) throw new BadRequestException(problem);
}
