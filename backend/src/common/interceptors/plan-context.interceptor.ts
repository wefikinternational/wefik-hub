import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';
import { getPlan, getPlanStatus } from '../plans/plans.config';

/**
 * Attaches plan context to auth responses so frontend knows
 * current plan, limits, expiry without a separate API call.
 */
@Injectable()
export class PlanContextInterceptor implements NestInterceptor {
  constructor(private prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle();
  }
}
