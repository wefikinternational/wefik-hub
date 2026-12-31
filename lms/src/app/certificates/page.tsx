'use client';
import Shell from '@/components/Shell';
import { CertificateList } from '@/components/Certificates';
import { PageTitle } from '@/components/ui';

export default function CertificatesPage() {
  return (
    <Shell>
      <PageTitle title="Certificates" subtitle="Each one has its own number. Anyone can check it at wefik.in/verify." />
      <div className="mt-8"><CertificateList /></div>
    </Shell>
  );
}
