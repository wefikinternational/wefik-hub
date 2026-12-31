import { Brand } from '@/components/Brand';

const SEALS = ['telecaller', 'cyber-safety', 'sales-executive', 'client-communication', 'marketing-executive'];

/** Sign-in pages: the form on a calm page, and the seals people can earn beside it. */
export default function AuthShell({ title, subtitle, children, footer }: { title: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="grid min-h-screen p-3 lg:grid-cols-[1fr_1.1fr]">
      <main className="flex flex-col px-4 sm:px-8">
        <div className="flex h-16 items-center"><Brand /></div>
        <div className="flex flex-1 items-center justify-center pb-16">
          <div className="w-full max-w-[400px] animate-page-in">
            <h1 className="text-[34px] font-semibold leading-[1.1] tracking-[-0.022em] text-fg sm:text-[40px]">{title}</h1>
            {subtitle && <p className="mt-2.5 text-[16px] text-fg-muted">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-6">{footer}</div>}
          </div>
        </div>
      </main>
      <aside className="relative hidden flex-col justify-between overflow-hidden rounded-3xl bg-focus p-12 lg:flex xl:p-16">
        <p className="max-w-[13ch] text-[44px] font-semibold leading-[1.06] tracking-[-0.028em] text-fg xl:text-[56px]">Learn it. Earn the seal.</p>
        <div className="flex -space-x-5 self-end" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {SEALS.map((s) => <img key={s} src={`/seals/${s}.webp`} alt="" className="h-32 w-32 rounded-full bg-[#1c2413] p-1.5 ring-4 ring-focus xl:h-40 xl:w-40" />)}
        </div>
      </aside>
    </div>
  );
}

/** Label and field, spaced the same on every sign-in page. */
export function AuthField({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[14px] font-medium text-fg-2">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[13px] text-fg-muted">{hint}</span>}
    </label>
  );
}
