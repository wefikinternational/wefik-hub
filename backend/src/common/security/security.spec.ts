import { describe, it, expect } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { assertPasswordPolicy, passwordProblem } from './password-policy';
import { generateTempPassword } from './temp-password';
import { redact } from '../interceptors/audit.interceptor';

describe('password policy', () => {
  it.each([
    [undefined, 'Password is required'],
    ['Ab1!', 'Password must be at least 8 characters'],
    ['abcdefg1!', 'Password must contain an uppercase letter'],
    ['ABCDEFG1!', 'Password must contain a lowercase letter'],
    ['Abcdefgh!', 'Password must contain a number'],
    ['Abcdefgh1', 'Password must contain a special character'],
  ])('%p -> %s', (pw, msg) => {
    expect(passwordProblem(pw)).toBe(msg);
  });
  it('rejects more than 128 characters', () => {
    expect(passwordProblem('Aa1!' + 'x'.repeat(125))).toMatch(/at most 128/);
  });
  it('accepts a strong password and throws 400 for a weak one', () => {
    expect(passwordProblem('Str0ng!Pass')).toBeNull();
    expect(() => assertPasswordPolicy('weak')).toThrow(BadRequestException);
  });
});

describe('generateTempPassword', () => {
  it('always passes the password policy', () => {
    for (let i = 0; i < 200; i++) expect(passwordProblem(generateTempPassword())).toBeNull();
  });
  it('honours the length and is random', () => {
    expect(generateTempPassword(20)).toHaveLength(20);
    expect(new Set(Array.from({ length: 50 }, () => generateTempPassword())).size).toBe(50);
  });
});

describe('audit redact', () => {
  it('hides secrets and identity / bank numbers at any depth', () => {
    const out = redact({
      name: 'A', password: 'x', newPassword: 'y', token: 't', apiKey: 'k', code: '123',
      aadhaarNumber: '1', panNumber: '2', bankAccountNumber: '3', ifscCode: '4', uanNumber: '5',
      nested: { refreshToken: 'r', list: [{ otp: '9', ok: 1 }] },
    });
    expect(out).toEqual({
      name: 'A', password: '[redacted]', newPassword: '[redacted]', token: '[redacted]', apiKey: '[redacted]', code: '[redacted]',
      aadhaarNumber: '[redacted]', panNumber: '[redacted]', bankAccountNumber: '[redacted]', ifscCode: '[redacted]', uanNumber: '[redacted]',
      nested: { refreshToken: '[redacted]', list: [{ otp: '[redacted]', ok: 1 }] },
    });
  });
  it('keeps ordinary fields such as employeeCode and leaves primitives alone', () => {
    expect(redact({ employeeCode: 'WFK-EMP-26-00001' })).toEqual({ employeeCode: 'WFK-EMP-26-00001' });
    expect(redact('text')).toBe('text');
  });
});
