import type { NextConfig } from 'next';

/**
 * Security headers. The CSP limits where the page may connect (only this site and the API), so even
 * injected script cannot send a token elsewhere, blocks plugins and framing by other sites, and keeps
 * scripts to this site and YouTube (player API); lessons may frame YouTube and Google Drive/Docs. Inline scripts stay allowed because Next's bootstrap needs them without
 * a nonce; dev mode also needs eval and the hot-reload socket.
 */
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const apiWs = API.replace(/^http/, 'ws');
const dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''} https://www.youtube.com https://s.ytimg.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${API} ${apiWs}${dev ? ' ws://localhost:* http://localhost:*' : ''}`,
  "frame-src 'self' blob: https://www.youtube.com https://www.youtube-nocookie.com https://drive.google.com https://docs.google.com",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
];

// Same pattern as frontend/: the browser calls /api/* on lms.wefik.in and Next
// proxies it to the shared WefikHR API, so no CORS is needed for REST calls.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
