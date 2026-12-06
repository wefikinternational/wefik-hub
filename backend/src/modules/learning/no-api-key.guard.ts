import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { rejectApiKey } from './learning.utils';

/** API keys act as ORG_ADMIN with no user id; Learning is for people only. */
@Injectable()
export class NoApiKeyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    rejectApiKey(ctx.switchToHttp().getRequest().user);
    return true;
  }
}
