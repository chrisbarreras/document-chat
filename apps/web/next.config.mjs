// SPDX-License-Identifier: Apache-2.0
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { securityHeaders } from './security-headers.mjs';

// Next only auto-loads env files from this app directory (apps/web), but our
// `.env.local` lives at the monorepo root (see README / .env.example). Load the
// root `.env.local` and `.env` here — before the build reads NEXT_PUBLIC_* for
// client inlining — so the documented root-level setup works. `override: false`
// (dotenv's default) keeps real environment vars winning (Vercel / CI), and a
// missing file is a silent no-op.
for (const file of ['.env.local', '.env']) {
  loadEnv({ path: fileURLToPath(new URL(`../../${file}`, import.meta.url)) });
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The app doesn't use next/image. Turning the optimizer off removes the
  // /_next/image endpoint's attack surface (it has had remote-code-execution
  // advisories) and keeps sharp out of the request path.
  images: { unoptimized: true },
  // OpenAPI custom-method paths use Google AIP-136 colon syntax (e.g.
  // `/api/citations:resolve`). The colon can't appear in a filesystem path
  // on Windows, so the route handlers live at Windows-safe folder names and
  // we rewrite the spec URL to them here. Keep this list in sync with the
  // openapi.yaml `paths:` entries that contain a colon.
  async rewrites() {
    return [
      // `\\:` escapes the colon so it is matched LITERALLY rather than parsed
      // as the start of a path-to-regexp param. Without the escape, a bare
      // `:method` becomes a greedy param: `/api/documents/:document_id:reprocess`
      // split the id segment wrong (`document_id` captured only "b", so the
      // rewrite hit `/api/documents/b/reprocess` → 404), and it also loosely
      // matched plain `/api/documents/{id}` URLs — which, since these are
      // afterFiles rewrites evaluated before the dynamic `[document_id]` route,
      // would hijack normal document GET/PATCH/DELETE. Escaping makes each rule
      // match only its exact colon URL.
      { source: '/api/citations\\:resolve', destination: '/api/citations/resolve' },
      {
        source: '/api/documents/:document_id([^/:]+)\\:reprocess',
        destination: '/api/documents/:document_id/reprocess',
      },
    ];
  },
  // Security headers on every response. See security-headers.mjs.
  async headers() {
    return [
      {
        source: '/:path*',
        // The Content-Security-Policy carries a per-request nonce, so
        // middleware.ts sends it.
        headers: securityHeaders({ isDev: process.env.NODE_ENV !== 'production' }),
      },
    ];
  },
};

export default nextConfig;
