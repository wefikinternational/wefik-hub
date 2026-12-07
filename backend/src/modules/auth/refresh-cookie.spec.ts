import { describe, it, expect } from '@jest/globals';
import { lastValueFrom, of } from 'rxjs';
import { RefreshCookieInterceptor, refreshCookieName, refreshTokenFrom } from './refresh-cookie';
import { LOCKOUT, hashRefreshToken, lockedError } from './session-security';

const ctx = (headers: Record<string, string>, cookies: Record<string, string> = {}) => {
  const set: any[] = [];
  const req: any = { headers, cookies };
  const res: any = { cookie: (...a: any[]) => set.push(a) };
  return { set, req, ctx: { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) } as any };
};

describe('refresh token cookie', () => {
  it('moves the refresh token from the body into an httpOnly cookie for our apps', async () => {
    const { ctx: c, set } = ctx({ 'x-wefik-app': 'lms' });
    const out: any = await lastValueFrom(new RefreshCookieInterceptor().intercept(c, { handle: () => of({ accessToken: 'a', refreshToken: 'r', refreshExpiresIn: 60 }) }));
    expect(out).toEqual({ accessToken: 'a', refreshInCookie: true });
    expect(set[0][0]).toBe('wfk_rt_lms');
    expect(set[0][1]).toBe('r');
    expect(set[0][2]).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/api/v1/auth', maxAge: 60_000 });
  });

  it('leaves other clients (no or unknown app header) unchanged', async () => {
    for (const h of [{}, { 'x-wefik-app': 'evil' }]) {
      const { ctx: c, set } = ctx(h);
      const body = { accessToken: 'a', refreshToken: 'r' };
      expect(await lastValueFrom(new RefreshCookieInterceptor().intercept(c, { handle: () => of(body) }))).toBe(body);
      expect(set).toHaveLength(0);
    }
  });

  it('reads the token from the body first, else from the app cookie', () => {
    expect(refreshTokenFrom(ctx({ 'x-wefik-app': 'hr' }, { wfk_rt_hr: 'c' }).req, 'b')).toBe('b');
    expect(refreshTokenFrom(ctx({ 'x-wefik-app': 'hr' }, { wfk_rt_hr: 'c' }).req)).toBe('c');
    // the LMS cookie is never used for the HR app
    expect(refreshTokenFrom(ctx({ 'x-wefik-app': 'hr' }, { [refreshCookieName('lms')]: 'c' }).req)).toBeUndefined();
    expect(refreshTokenFrom(ctx({}, { wfk_rt_hr: 'c' }).req)).toBeUndefined();
  });

  it('stores only a hash of refresh tokens', () => {
    expect(hashRefreshToken('abc')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRefreshToken('abc')).not.toBe(hashRefreshToken('abd'));
  });
});

describe('account lockout', () => {
  it('answers 429 with the minutes left', () => {
    const e = lockedError(new Date(Date.now() + 14.2 * 60_000));
    expect(e.getStatus()).toBe(429);
    expect(e.message).toContain('15 minutes');
    expect(LOCKOUT.maxFailures).toBeGreaterThanOrEqual(5);
  });
});
