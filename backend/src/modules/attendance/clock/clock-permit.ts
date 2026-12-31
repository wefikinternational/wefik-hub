import * as crypto from 'crypto';
import type { Permission } from './clock-rules';

export const CODE_MINUTES = 15;
export const APPROVAL_MINUTES = 60;
export const CODE_TRIES = 5;

export type Permit = { id: string; kind: string; status: string; codeHash?: string | null; decidedAt?: Date | null; attempts: number };
export type PermitAnswer = {
  ok: boolean;
  /** The permission that is used up by starting now. */
  use?: string;
  reason?: 'CODE_NEEDED' | 'CODE_WRONG' | 'CODE_ENDED' | 'ASK_FIRST' | 'WAITING' | 'DECLINED';
  miss?: string;
};

export const makeCode = () => crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
export const codeHash = (permitId: string, code: string) => crypto.createHash('sha256').update(`${permitId}:${code}`).digest('hex');

const fresh = (p: Permit, minutes: number, now: Date) => !!p.decidedAt && now.getTime() - p.decidedAt.getTime() <= minutes * 60_000;

/** May this person start now? `permits` are today's, newest first. */
export function permitCheck(need: Permission, permits: Permit[], typed: string | undefined, now: Date): PermitAnswer {
  if (need === 'NONE' || permits.some((p) => p.status === 'USED')) return { ok: true };
  const approval = permits.find((p) => p.kind === 'APPROVAL' && p.status === 'APPROVED' && fresh(p, APPROVAL_MINUTES, now));
  if (approval) return { ok: true, use: approval.id };

  if (need === 'CODE') {
    const code = typed?.replace(/\s/g, '');
    if (!code) return { ok: false, reason: 'CODE_NEEDED' };
    const permit = permits.find((p) => p.kind === 'CODE' && p.status === 'APPROVED');
    if (!permit || permit.attempts >= CODE_TRIES || !fresh(permit, CODE_MINUTES, now)) return { ok: false, reason: 'CODE_ENDED' };
    return codeHash(permit.id, code) === permit.codeHash ? { ok: true, use: permit.id } : { ok: false, reason: 'CODE_WRONG', miss: permit.id };
  }
  const last = permits.find((p) => p.kind === 'APPROVAL');
  return { ok: false, reason: last?.status === 'PENDING' ? 'WAITING' : last?.status === 'DECLINED' ? 'DECLINED' : 'ASK_FIRST' };
}
