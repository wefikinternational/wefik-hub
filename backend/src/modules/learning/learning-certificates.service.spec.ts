import { describe, it, expect } from '@jest/globals';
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
    const svc = new LearningCertificatesService({} as any);
    const pdf = await svc.renderPdf({
      code: 'WFK-7K3M-Q9TD', employeeName: 'Rahul Verma', courseTitle: 'Onboarding Basics',
      orgName: 'Acme Corp', completedAt: new Date('2026-12-06T10:00:00Z'),
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1500);
  });
  it('keeps one page for a very long name and title', async () => {
    const svc = new LearningCertificatesService({} as any);
    const pdf = await svc.renderPdf({
      code: 'WFK-7K3M-Q9TD', employeeName: 'Venkata Satya Narayana Murthy Subrahmanyam Chakravarthy',
      courseTitle: 'Advanced Workplace Safety, Fire Drill Procedures and Emergency Evacuation Planning for Multi-Storey Office Buildings (2026 edition)',
      orgName: 'Acme Corporation Private Limited', completedAt: new Date('2026-12-06T10:00:00Z'),
    });
    expect((pdf.toString('latin1').match(/\/Type \/Page(?!s)/g) ?? []).length).toBe(1);
  });
  it('makes a safe file name', () => {
    const svc = new LearningCertificatesService({} as any);
    expect(svc.fileName({ courseTitle: 'Excel: Basics & "Tips"/2026', code: 'WFK-7K3M-Q9TD' }))
      .toBe('certificate-excel-basics-tips-2026-WFK-7K3M-Q9TD.pdf');
  });
});
