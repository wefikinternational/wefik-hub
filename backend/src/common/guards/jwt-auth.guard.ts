import { Injectable, ExecutionContext, UnauthorizedException, ForbiddenException, SetMetadata } from '@nestjs/common';
import { SCOPE_KEY } from './api-scope.guard';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { lastValueFrom, Observable } from 'rxjs';

export const IS_PUBLIC_KEY = 'isPublic';
/** Handlers a user may call while they still have to replace a temporary password. */
export const ALLOW_TEMP_PASSWORD_KEY = 'allowTempPassword';
export const AllowWithTempPassword = () => SetMetadata(ALLOW_TEMP_PASSWORD_KEY, true);
export const PASSWORD_CHANGE_REQUIRED = 'Change your temporary password before continuing.';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const authHeader = req.headers.authorization;
    
    // Check for API Key
    if (authHeader && authHeader.startsWith('Bearer wfk_live_')) {
      const token = authHeader.split(' ')[1];
      const prefix = token.substring(0, 12);
      
      const keys = await this.prisma.apiKey.findMany({
        where: { keyPrefix: prefix, isActive: true }
      });
      
      for (const key of keys) {
        if (key.expiresAt && key.expiresAt < new Date()) continue;
        
        const valid = await bcrypt.compare(token, key.keyHash);
        if (valid) {
          // API keys only reach endpoints that declare a scope (@RequiresScope), and only
          // with that scope. Everything else (roles, users, keys, settings, deletes) is
          // off-limits even though the key is treated as ORG_ADMIN inside the handler.
          const scope = this.reflector.get<string>(SCOPE_KEY, context.getHandler());
          const scopes: string[] = Array.isArray(key.scopes) ? (key.scopes as string[]) : [];
          if (!scope) throw new ForbiddenException('This endpoint is not available to API keys');
          if (!scopes.includes(scope)) {
            throw new ForbiddenException(`API key missing required scope: ${scope}. Add this scope when creating the key.`);
          }
          req.user = { orgId: key.orgId, isApiKey: true, apiKeyScopes: scopes, role: 'ORG_ADMIN' };
          
          await this.prisma.apiKey.update({
            where: { id: key.id },
            data: { lastUsedAt: new Date() }
          }).catch(() => {});
          
          return true;
        }
      }
      throw new UnauthorizedException('Invalid API key');
    }

    // Default to JWT Guard
    let result = super.canActivate(context);
    if (result instanceof Observable) result = await lastValueFrom(result);
    else result = await result;
    // A temporary password must be replaced before anything else (the HR app shows a popup;
    // this makes the rule hold for any client).
    if (result && req.user?.mustChangePass) {
      const allowed = this.reflector.getAllAndOverride<boolean>(ALLOW_TEMP_PASSWORD_KEY, [context.getHandler(), context.getClass()]);
      if (!allowed) throw new ForbiddenException(PASSWORD_CHANGE_REQUIRED);
    }
    return result as boolean;
  }

  // Only throw if NOT a public route
  handleRequest(err: any, user: any) {
    if (err || !user) throw err || new UnauthorizedException('Invalid or missing token');
    return user;
  }
}
