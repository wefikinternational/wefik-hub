import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { map } from 'rxjs';

/**
 * Refresh tokens for the web apps live in an httpOnly cookie, out of reach of page scripts.
 * The apps say who they are with `x-wefik-app: hr | lms` (their own cookie each, so the HR app
 * and the LMS keep separate sign-ins even on one host). The browser reaches the API through the
 * app's own `/api` rewrite, so the cookie belongs to the app's domain, is SameSite=Strict and is
 * sent only to `/api/v1/auth`. Clients without the header (API tools, older tabs) keep getting the
 * refresh token in the response body as before.
 */
export const APP_HEADER = 'x-wefik-app';
const APPS = new Set(['hr', 'lms']);
export const COOKIE_PATH = '/api/v1/auth';

export function appOf(req: Request): 'hr' | 'lms' | null {
  const v = String(req.headers?.[APP_HEADER] ?? '').toLowerCase();
  return APPS.has(v) ? (v as 'hr' | 'lms') : null;
}

export const refreshCookieName = (app: 'hr' | 'lms') => `wfk_rt_${app}`;

export function refreshCookieOptions(maxAgeMs?: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: COOKIE_PATH,
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
  };
}

/** The refresh token sent by this request: the body (older clients) or the app's cookie. */
export function refreshTokenFrom(req: Request, bodyToken?: unknown): string | undefined {
  if (typeof bodyToken === 'string' && bodyToken) return bodyToken;
  const app = appOf(req);
  const c = app ? (req as any).cookies?.[refreshCookieName(app)] : undefined;
  return typeof c === 'string' && c ? c : undefined;
}

export function clearRefreshCookie(req: Request, res: Response) {
  const app = appOf(req);
  if (app) res.clearCookie(refreshCookieName(app), refreshCookieOptions());
}

/** Moves `refreshToken` from a response body into the cookie when the caller is one of our apps. */
@Injectable()
export class RefreshCookieInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const app = appOf(req);
    if (!app) return next.handle();
    return next.handle().pipe(
      map((data: any) => {
        if (!data || typeof data !== 'object' || typeof data.refreshToken !== 'string') return data;
        const { refreshToken, refreshExpiresIn, ...rest } = data;
        res.cookie(refreshCookieName(app), refreshToken, refreshCookieOptions((Number(refreshExpiresIn) || 30 * 86400) * 1000));
        return { ...rest, refreshInCookie: true };
      }),
    );
  }
}
