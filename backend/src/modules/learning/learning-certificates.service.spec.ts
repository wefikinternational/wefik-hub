import { describe, it, expect, jest } from '@jest/globals';
import { fetchPublicImage, isPrivateAddress } from './logo-fetch';
import { LearningCertificatesService, newCertificateCode, normalizeCertificateCode } from './learning-certificates.service';

describe('certificate codes', () => {
  it('look like WFK-XXXX-XXXX without confusable characters', () => {
    for (let i = 0; i < 200; i++) {
      const c = newCertificateCode();
      expect(c).toMatch(/^WFK-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    }
  });
  it('normalizes what people type', () => {
    expect(normalizeCertificateCode(' wfk 7k3m q9td ')).toBe('WFK-7K3M-Q9TD');
    expect(normalizeCertificateCode('7K3MQ9TD')).toBe('WFK-7K3M-Q9TD');
    expect(normalizeCertificateCode('WFK-7K3M-Q9T0')).toBeNull(); // 0 is not in the alphabet
    expect(normalizeCertificateCode('WFK-7K3M')).toBeNull();
    expect(normalizeCertificateCode("'; drop table x")).toBeNull();
  });
});

describe('certificate PDF', () => {
  it('renders a PDF with the details', async () => {
    const svc = new LearningCertificatesService({} as any, {} as any);
    const pdf = await svc.renderPdf({
      code: 'WFK-7K3M-Q9TD', employeeName: 'Rahul Verma', courseTitle: 'Onboarding Basics',
      orgName: 'Acme Corp', completedAt: new Date('2026-12-06T10:00:00Z'),
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1500);
  });
  it('keeps one page for a very long name and title', async () => {
    const svc = new LearningCertificatesService({} as any, {} as any);
    const pdf = await svc.renderPdf({
      code: 'WFK-7K3M-Q9TD', employeeName: 'Venkata Satya Narayana Murthy Subrahmanyam Chakravarthy',
      courseTitle: 'Advanced Workplace Safety, Fire Drill Procedures and Emergency Evacuation Planning for Multi-Storey Office Buildings (2026 edition)',
      orgName: 'Acme Corporation Private Limited', completedAt: new Date('2026-12-06T10:00:00Z'),
    });
    expect((pdf.toString('latin1').match(/\/Type \/Page(?!s)/g) ?? []).length).toBe(1);
  });
  it('makes a safe file name', () => {
    const svc = new LearningCertificatesService({} as any, {} as any);
    expect(svc.fileName({ courseTitle: 'Excel: Basics & "Tips"/2026', code: 'WFK-7K3M-Q9TD' }))
      .toBe('certificate-excel-basics-tips-2026-WFK-7K3M-Q9TD.pdf');
  });
});

describe('certificate extras', () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const cert = { orgId: 'o1', code: 'WFK-7K3M-Q9TD', employeeName: 'Rahul Verma', courseTitle: 'Onboarding', orgName: 'Acme', completedAt: new Date('2026-12-06T10:00:00Z') };

  it('puts the company logo on the PDF and still renders without one', async () => {
    const svc = new LearningCertificatesService({} as any, {} as any);
    jest.spyOn(svc as any, 'orgLogo').mockResolvedValue(PNG);
    const withLogo = await svc.renderPdf(cert);
    expect(withLogo.toString('latin1')).toMatch(/\/Subtype \/Image/);
    jest.spyOn(svc as any, 'orgLogo').mockResolvedValue(null);
    const without = await svc.renderPdf(cert);
    expect(without.toString('latin1')).not.toMatch(/\/Subtype \/Image/);
  });

  it('reports a revoked certificate as not valid, without the holder', async () => {
    const prisma: any = { certificate: { findUnique: async () => ({ ...cert, issuedAt: new Date(), revokedAt: new Date('2026-12-07') }) } };
    const out: any = await new LearningCertificatesService(prisma, {} as any).verify('WFK-7K3M-Q9TD');
    expect(out).toMatchObject({ valid: false, revoked: true, code: 'WFK-7K3M-Q9TD' });
    expect(out.employeeName).toBeUndefined();
  });

  it('refuses downloads of a revoked certificate', () => {
    const svc = new LearningCertificatesService({} as any, {} as any);
    expect(() => svc.assertNotRevoked({ revokedAt: new Date() })).toThrow();
    expect(() => svc.assertNotRevoked({ revokedAt: null })).not.toThrow();
  });
});

describe('logo fetch safety', () => {
  it('treats internal addresses as private', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ['8.8.8.8', '104.16.1.1', '2606:4700::1']) expect(isPrivateAddress(ip)).toBe(false);
  });

  it('refuses non-https and private hosts before connecting', async () => {
    await expect(fetchPublicImage('http://example.com/logo.png')).rejects.toThrow('https');
    await expect(fetchPublicImage('https://127.0.0.1/logo.png')).rejects.toThrow('private');
    await expect(fetchPublicImage('https://[::1]/logo.png')).rejects.toThrow('private');
  });
});
