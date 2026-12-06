import {
  Injectable, NestInterceptor, ExecutionContext, CallHandler,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditService, AuditAction, AuditEntity } from '../../modules/audit/audit.service';

export interface AuditMeta {
  action: AuditAction;
  entity: AuditEntity;
  getLabel?: (result: any, req: any) => string;
  getEntityId?: (result: any, req: any) => string;
  /** Return true to skip logging this call (e.g. a dry run). */
  skip?: (result: any, req: any) => boolean;
}

export const AUDIT_META_KEY = 'audit_meta';

/** Field names whose values never go into the audit log (secrets and identity / bank numbers). */
const SENSITIVE = /pass(word)?|secret|token|api[-_]?key|otp|pin$|cvv|aadhaar|aadhar|^pan(number)?$|account(number|no)|bankaccount|ifsc|uan|esinumber|pfaccount|setupkey|^code$/i;

/** Deep copy with sensitive values replaced by '[redacted]' (depth-limited). */
export function redact(value: any, depth = 0): any {
  if (value === null || typeof value !== 'object') return value;
  if (depth > 5) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE.test(k) ? '[redacted]' : redact(v, depth + 1);
  }
  return out;
}
export const Audit = (meta: AuditMeta) => SetMetadata(AUDIT_META_KEY, meta);

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private reflector: Reflector,
    private auditService: AuditService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    const meta = this.reflector.get<AuditMeta>(AUDIT_META_KEY, ctx.getHandler());
    if (!meta) return next.handle();

    const req        = ctx.switchToHttp().getRequest();
    // req.ip already honours the trusted proxy count (main.ts); raw X-Forwarded-For can be forged.
    const ipAddress  = req.ip;
    const userAgent  = req.headers['user-agent'];

    return next.handle().pipe(
      tap(result => {
        const data = result?.data ?? result;

        // For @Public() routes like login, user context comes from the response
        const user = req.user ?? {
          id:    data?.user?.id    ?? data?.id,
          email: data?.user?.email ?? req.body?.email ?? 'unknown',
          role:  data?.user?.role  ?? 'UNKNOWN',
          orgId: data?.user?.orgId ?? null,
          sub:   data?.user?.id    ?? data?.id,
        };

        if (!user?.email || user.email === 'unknown') return; // skip if no user context
        if (meta.skip?.(data, req)) return;

        const entityId    = meta.getEntityId ? meta.getEntityId(data, req) : data?.id ?? req.params?.id;
        const entityLabel = meta.getLabel    ? meta.getLabel(data, req)    : data?.name ?? data?.firstName ?? data?.email;

        // For writes, capture body as newValues (exclude sensitive fields)
        const rawBody = ['POST','PUT','PATCH'].includes(req.method) ? req.body : null;
        const newValues = rawBody ? redact(rawBody) : null;

        this.auditService.log({
          orgId:       user.orgId ?? null,
          userId:      user.id ?? user.sub ?? 'unknown',
          userEmail:   user.email,
          userRole:    user.role,
          action:      meta.action,
          entity:      meta.entity,
          entityId,
          entityLabel,
          newValues,
          ipAddress,
          userAgent,
        }).catch(() => {});
      }),
    );
  }
}
