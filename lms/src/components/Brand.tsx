'use client';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/format';

/** WEFIK logo mark (two-tone green "W"), traced from the brand file. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 648 373" className={cn('h-6 w-auto shrink-0', className)} role="img" aria-label="WEFIK">
      <path fill="#a3e635" d="M-10.6 -8.7Q-19.5 -31.0 -0.7 -16.0L484.5 371.0L313.4 272.9L147.4 362.0Q139.5 366.3 136.2 357.9Z" />
      <path fill="#51731a" d="M630.6 -2.2Q662.3 -19.2 648.5 14.0L509.5 348.5Q500.3 370.7 482.0 355.1L282.0 185.0Z" />
    </svg>
  );
}

/** `onDark`: for the always-dark sign-in panel, whatever the theme. */
export function BrandName({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cn('text-[15px] font-semibold tracking-[0.08em] uppercase', className)}>
      Wefik<span className={cn('brand-script', onDark ? 'text-[#a3e635]' : 'text-[#51731a] dark:text-[#a3e635]')}>Learning</span>
    </span>
  );
}

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      className="w-9 h-9 flex items-center justify-center rounded-full border border-line text-fg-muted hover:text-fg hover:border-line-strong transition-colors"
      aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={resolved === 'dark' ? 'Light theme' : 'Dark theme'}
    >
      {resolved === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
