import { HttpException, HttpStatus } from '@nestjs/common';
import { createHash } from 'crypto';

/** Only a SHA-256 of each refresh token is stored, so a database leak does not hand out sessions. */
export const hashRefreshToken = (token: string) => createHash('sha256').update(String(token)).digest('hex');

/** Wrong passwords in a row before an account is locked, and for how long. */
export const LOCKOUT = { maxFailures: 8, minutes: 15 };
export function lockedError(until: Date) {
  const mins = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  return new HttpException(
    `Too many wrong passwords. This account is locked for ${mins} minute${mins === 1 ? '' : 's'}; try again later or reset your password.`,
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
