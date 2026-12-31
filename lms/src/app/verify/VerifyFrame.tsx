import Link from 'next/link';
import { Brand } from '@/components/Brand';

/** Public frame (no sign-in): used by the certificate check pages. */
export default function VerifyFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex h-16 w-full max-w-[1220px] items-center px-4 sm:px-6"><Link href="/verify"><Brand /></Link></header>
      <main className="flex flex-1 flex-col items-center px-4 py-12 sm:py-20"><div className="w-full max-w-xl animate-page-in">{children}</div></main>
    </div>
  );
}
