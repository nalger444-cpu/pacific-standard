import type { NextConfig } from 'next';

/**
 * Security headers are set here rather than in middleware so they apply to
 * static assets too. CSP is deliberately strict; it will need `connect-src`
 * entries as Sentry and analytics are wired up in Phase 1.
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  experimental: {
    // Server Actions are the mutation path (docs/01). Keep the body limit low:
    // photo uploads go browser -> storage directly and never through an action.
    serverActions: { bodySizeLimit: '1mb' },
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Tokenized customer views must never be indexed (docs/07).
      {
        source: '/:prefix(e|i)/:token*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
      },
    ];
  },
};

export default nextConfig;
