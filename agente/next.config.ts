import type { NextConfig } from 'next'

export default {
  poweredByHeader: false,
  serverExternalPackages: ['@composio/core', '@vercel/sandbox', 'web-push'],
  // Los guiones que se copian al ordenador del agente no se importan: hay que incluirlos a mano.
  outputFileTracingIncludes: { '/api/**': ['./computer/**'] },
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Robots-Tag', value: 'noindex' },
      ],
    },
  ],
} satisfies NextConfig
