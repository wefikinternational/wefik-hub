import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Geist_Mono, Great_Vibes } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { themeInitScript } from '@/lib/theme';
import ThemedToaster from '@/components/ThemedToaster';

// Self-hosted at build time by next/font (no request to Google from the browser).
const grotesk = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-grotesk', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono-face', display: 'swap' });
// Fountain-pen script, used only for the "HR" / "Learning" part of the logo.
const script = Great_Vibes({ subsets: ['latin'], weight: '400', variable: '--font-script-face', display: 'swap' });

export const metadata: Metadata = {
  title: 'WEFIK Learning',
  description: 'Courses, quizzes and training for WEFIK employees',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f4f0' },
    { media: '(prefers-color-scheme: dark)', color: '#121110' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grotesk.variable} ${mono.variable} ${script.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Providers>
          {children}
          <ThemedToaster />
        </Providers>
      </body>
    </html>
  );
}
