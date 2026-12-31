import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from './providers';
import { themeInitScript } from '@/lib/theme';
import ThemedToaster from '@/components/layout/ThemedToaster';

// Google Sans Flex (free licence, see fonts/OFL.txt), served from our own site. The second file holds the rupee sign and accents.
const main = localFont({ src: '../fonts/GoogleSansFlex.woff2', weight: '1 1000', variable: '--font-main', display: 'swap' });
const ext = localFont({ src: '../fonts/GoogleSansFlex-ext.woff2', weight: '1 1000', variable: '--font-main-ext', display: 'swap', preload: false, adjustFontFallback: false });

export const metadata: Metadata = {
  title: 'WEFIK HR',
  description: 'Clock in, leave, payslips and more for the WEFIK team.',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: 'WEFIK HR', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f5f7' },
    { media: '(prefers-color-scheme: dark)', color: '#121311' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${main.variable} ${ext.variable}`} suppressHydrationWarning>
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
