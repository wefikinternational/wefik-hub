import Link from 'next/link';
import { BrandMark, BrandName, ThemeToggle } from '@/components/Brand';

/** Public frame (no sign-in): used by the certificate check pages. */
export default function VerifyFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-16 border-b border-line bg-canvas/80 backdrop-blur">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <Link href="/verify" className="flex items-center gap-2.5 text-fg"><BrandMark /><BrandName /></Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="relative flex-1 flex flex-col items-center px-4 py-14 sm:py-20 overflow-hidden">
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[45%] pointer-events-none"
          style={{ background: 'radial-gradient(ellipse 45% 70% at 50% 100%, color-mix(in oklab, var(--color-brand-400) 30%, transparent), transparent 75%)' }} />
        <div className="relative w-full max-w-xl animate-page-in">{children}</div>
      </main>
    </div>
  );
}
