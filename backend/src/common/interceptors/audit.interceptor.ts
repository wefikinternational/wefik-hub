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
}

export const AUDIT_META_KEY = 'audit_meta';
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
    const ipAddress  = req.ip || req.headers['x-forwarded-for']?.split(',')[0]?.trim();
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

        const entityId    = meta.getEntityId ? meta.getEntityId(data, req) : data?.id ?? req.params?.id;
        const entityLabel = meta.getLabel    ? meta.getLabel(data, req)    : data?.name ?? data?.firstName ?? data?.email;

        // For writes, capture body as newValues (exclude sensitive fields)
        const rawBody = ['POST','PUT','PATCH'].includes(req.method) ? req.body : null;
        const newValues = rawBody
          ? Object.fromEntries(Object.entries(rawBody).filter(([k]) => !['password','passwordHash','token'].includes(k)))
          : null;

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
