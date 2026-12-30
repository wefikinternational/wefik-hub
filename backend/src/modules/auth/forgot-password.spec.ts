import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AuthService } from './auth.service';
import { EmailService } from '../email/email.service';

// uuid ships ES modules only, which Jest can't load here; this flow doesn't use it.
jest.mock('uuid', () => ({ v4: () => 'id' }));

const setup = (recent: any) => {
  const user = { id: 'u1', email: 'ravi@wefik.in', active: true, employee: { firstName: 'Ravi' } };
  const create = jest.fn(async () => ({}));
  const prisma: any = {
    employee: { findFirst: async () => null, findUnique: async () => null },
    user: { findFirst: async () => user, findUnique: async () => user, findMany: async () => [user] },
    passwordResetToken: { findFirst: async () => recent, deleteMany: async () => ({}), create },
  };
  const send = jest.fn(async () => {});
  const service: any = Object.create(AuthService.prototype);
  service.prisma = prisma;
  service.emailService = { sendPasswordResetEmail: send };
  service.employeeMaySignIn = async () => true;
  return { service, send, create };
};

describe('forgot password', () => {
  it('emails one link, then waits before sending another to the same account', async () => {
    const first = setup(null);
    const a = await first.service.forgotPassword('Ravi@wefik.in');
    expect(first.send).toHaveBeenCalledTimes(1);
    const again = setup({ id: 't1' });
    expect(await again.service.forgotPassword('ravi@wefik.in')).toEqual(a);
    expect(again.send).not.toHaveBeenCalled();
    expect(again.create).not.toHaveBeenCalled();
  });
});

describe('email switch', () => {
  const saved = { ...process.env };
  beforeEach(() => Object.assign(process.env, { ENABLE_EMAILS: 'true', SMTP_HOST: 'smtp.resend.com' }));
  afterEach(() => { process.env = { ...saved }; });

  it('stays off without a mail password, so HR still sees temporary passwords', () => {
    delete process.env.SMTP_PASS;
    expect(new EmailService().enabled).toBe(false);
    process.env.SMTP_PASS = 'x';
    expect(new EmailService().enabled).toBe(true);
  });
});
