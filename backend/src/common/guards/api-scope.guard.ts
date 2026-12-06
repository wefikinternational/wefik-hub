import {
  Injectable, CanActivate, ExecutionContext,
  ForbiddenException, SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const SCOPE_KEY = 'required_scope';
export const RequiresScope = (scope: string) => SetMetadata(SCOPE_KEY, scope);

@Injectable()
export class ApiScopeGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.get<string>(SCOPE_KEY, ctx.getHandler());
    if (!required) return true;

    const req = ctx.switchToHttp().getRequest();
    if (!req.user?.isApiKey) return true; // JWT users pass through — RolesGuard handles them

    const scopes: string[] = req.user.apiKeyScopes ?? [];
    if (!scopes.includes(required)) {
      throw new ForbiddenException(
        `API key missing required scope: ${required}. Add this scope when creating the key.`
      );
    }
    return true;
  }
}
