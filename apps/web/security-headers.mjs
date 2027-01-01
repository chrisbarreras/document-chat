// SPDX-License-Identifier: Apache-2.0
//
// HTTP security headers. Kept out of
// next.config.mjs and middleware.ts so they can be unit-tested.
//
// - `securityHeaders`: the static headers next.config sends on every route.
// - `contentSecurityPolicy`: the enforced policy, which carries a per-request
//   nonce, so the middleware builds and sends it for each request. Scripts
//   run only by that nonce (Next.js puts it on its own scripts, and
//   'strict-dynamic' trusts what they load); no inline or eval scripts in
//   production. `img-src` is the second line of defense behind the chat
//   renderer's image block: even if model output reached an <img>, the
//   browser would refuse to send document text to an outside server.

const NONCE = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * @param {{ nonce: string, supabaseUrl?: string | undefined, isDev: boolean }} opts
 * @returns {string}
 */
export function contentSecurityPolicy({ nonce, supabaseUrl, isDev }) {
  // The nonce goes inside the policy: refuse anything that could end it.
  if (!NONCE.test(nonce)) throw new Error('contentSecurityPolicy: the nonce must be base64');
  const supabase = originOf(supabaseUrl);
  const supabaseWs = supabase ? supabase.replace(/^http/, 'ws') : null;
  return [
    "default-src 'self'",
    // The dev server needs eval for fast refresh.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Next and React inject styles; style injection is a much smaller risk.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // The browser PUTs uploads straight to Supabase Storage via signed URLs.
    ['connect-src', "'self'", supabase, supabaseWs, isDev ? 'ws:' : null].filter(Boolean).join(' '),
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/**
 * @param {{ isDev: boolean }} opts
 * @returns {Array<{ key: string, value: string }>}
 */
export function securityHeaders({ isDev }) {
  const headers = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ];
  if (!isDev) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=63072000; includeSubDomains',
    });
  }
  return headers;
}

/** @param {string | undefined} url */
function originOf(url) {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}
