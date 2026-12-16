// SPDX-License-Identifier: Apache-2.0
//
// HTTP security headers for every response. Kept out of next.config.mjs so
// it can be unit-tested.
//
// Two Content-Security-Policy headers are sent:
//
// - An ENFORCED policy with directives that can't break the app: no framing,
//   no plugins, no <base> hijacking, and images only from our own origin.
//   `img-src` is the second line of defense behind the chat renderer's image
//   block: even if model output reached an <img>, the browser would refuse to
//   send document text to an outside server.
// - A REPORT-ONLY policy with the full lockdown (scripts, connections). It
//   logs violations to the browser console without blocking anything, so we
//   can confirm nothing legitimate trips it before enforcing it.

/**
 * @param {{ supabaseUrl?: string | undefined, isDev: boolean }} opts
 * @returns {Array<{ key: string, value: string }>}
 */
export function securityHeaders({ supabaseUrl, isDev }) {
  const supabase = originOf(supabaseUrl);
  const supabaseWs = supabase ? supabase.replace(/^http/, 'ws') : null;

  const enforced = [
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
  ];

  const full = [
    "default-src 'self'",
    // Next.js inlines bootstrap scripts; the dev server also needs eval.
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // The browser PUTs uploads straight to Supabase Storage via signed URLs.
    ['connect-src', "'self'", supabase, supabaseWs, isDev ? 'ws:' : null].filter(Boolean).join(' '),
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  const headers = [
    { key: 'Content-Security-Policy', value: enforced.join('; ') },
    { key: 'Content-Security-Policy-Report-Only', value: full.join('; ') },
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
