'use client';
import { cn } from '@/lib/format';

/** WEFIK logo mark (two-tone green "W"), traced from the brand file. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 648 373" className={cn('w-auto shrink-0', className ?? 'h-[18px]')} role="img" aria-label="WEFIK">
      <path fill="#a3e635" d="M-10.6 -8.7Q-19.5 -31.0 -0.7 -16.0L484.5 371.0L313.4 272.9L147.4 362.0Q139.5 366.3 136.2 357.9Z" />
      <path fill="#51731a" d="M630.6 -2.2Q662.3 -19.2 648.5 14.0L509.5 348.5Q500.3 370.7 482.0 355.1L282.0 185.0Z" />
    </svg>
  );
}

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 whitespace-nowrap text-[17px] text-fg', className)}>
      <BrandMark /><span><b className="font-semibold">WEFIK</b> <span className="text-fg-muted">Learning</span></span>
    </span>
  );
}
