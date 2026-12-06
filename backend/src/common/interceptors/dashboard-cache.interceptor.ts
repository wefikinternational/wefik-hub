import { CacheInterceptor } from '@nestjs/cache-manager';
import { Injectable, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class DashboardCacheInterceptor extends CacheInterceptor {
  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    try {
      return await super.intercept(context, next);
    } catch (err) {
      // If Redis connection fails or is unavailable in production, bypass cache seamlessly
      return next.handle();
    }
  }

  trackBy(context: ExecutionContext): string | undefined {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    
    if (!user) {
      return request.url;
    }

    const orgId = user.orgId || 'no-org';
    const empId = user.employeeId || user.id || 'no-emp';
    
    return `${request.url}-${orgId}-${empId}`;
  }
}
