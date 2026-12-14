import type { NextConfig } from 'next';

// Headers live in next.config so they apply to every route, including public
// assets and API routes. The auth middleware only matches protected pages.
// HSTS is left untouched.

const permissionsPolicy = [
  'accelerometer=()',
  'autoplay=()',
  'bluetooth=()',
  'browsing-topics=()',
  'camera=()',
  'clipboard-read=()',
  'clipboard-write=()',
  'display-capture=()',
  'encrypted-media=()',
  'fullscreen=()',
  'geolocation=()',
  'gyroscope=()',
  'interest-cohort=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'picture-in-picture=()',
  'publickey-credentials-get=()',
  'screen-wake-lock=()',
  'usb=()',
  'web-share=()',
  'xr-spatial-tracking=()',
].join(', ');

// Report-only. The enforced Content-Security-Policy below is frame-ancestors only.
const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'self'",
  "worker-src 'self'",
  "script-src 'self' 'unsafe-inline' https://*.fontawesome.com https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://*.fontawesome.com",
  "font-src 'self' data: https://*.fontawesome.com",
  "img-src 'self' data: https://*.fontawesome.com https://www.googletagmanager.com https://*.google-analytics.com",
  "media-src 'self'",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.fontawesome.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com",
].join('; ');

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: permissionsPolicy },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'Content-Security-Policy-Report-Only', value: contentSecurityPolicyReportOnly },
];

const nextConfig: NextConfig = {
  typedRoutes: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
