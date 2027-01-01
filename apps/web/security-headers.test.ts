// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from './security-headers.mjs';
import nextConfig from './next.config.mjs';

function header(list: Array<{ key: string; value: string }>, key: string) {
  return list.find((h) => h.key === key)?.value;
}

/** The directives of a policy, by name. */
function directives(policy: string): Record<string, string[]> {
  return Object.fromEntries(
    policy
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([name, ...values]) => [name, values]),
  );
}

const SUPABASE = 'https://abc123.supabase.co';
const NONCE = 'bm9uY2Utbm9uY2Utbm9uYw==';

describe('contentSecurityPolicy', () => {
  const prod = directives(contentSecurityPolicy({ nonce: NONCE, supabaseUrl: SUPABASE, isDev: false }));

  it('allows scripts only by the request’s nonce: no inline, no eval', () => {
    expect(prod['script-src']).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"]);
    expect(prod['script-src']).not.toContain("'unsafe-inline'");
    expect(prod['script-src']).not.toContain("'unsafe-eval'");
  });

  it('connects only to our origin and Supabase', () => {
    expect(prod['connect-src']).toEqual(["'self'", SUPABASE, 'wss://abc123.supabase.co']);
  });

  it('keeps the directives that block outside images, framing, plugins and base hijacking', () => {
    expect(prod['default-src']).toEqual(["'self'"]);
    expect(prod['img-src']).toEqual(["'self'", 'data:', 'blob:']);
    expect(prod['frame-ancestors']).toEqual(["'none'"]);
    expect(prod['object-src']).toEqual(["'none'"]);
    expect(prod['base-uri']).toEqual(["'self'"]);
    expect(prod['form-action']).toEqual(["'self'"]);
    // Styles keep inline: Next and React inject them.
    expect(prod['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it('allows eval and websocket HMR only in dev', () => {
    const dev = directives(contentSecurityPolicy({ nonce: NONCE, supabaseUrl: 'http://127.0.0.1:54321', isDev: true }));
    expect(dev['script-src']).toContain("'unsafe-eval'");
    expect(dev['script-src']).not.toContain("'unsafe-inline'");
    expect(dev['connect-src']).toEqual(["'self'", 'http://127.0.0.1:54321', 'ws://127.0.0.1:54321', 'ws:']);
  });

  it('tolerates a missing or malformed Supabase URL', () => {
    for (const supabaseUrl of [undefined, 'not a url']) {
      const policy = contentSecurityPolicy({ nonce: NONCE, supabaseUrl, isDev: false });
      expect(directives(policy)['connect-src']).toEqual(["'self'"]);
      expect(policy).not.toContain('null');
    }
  });

  it('refuses a nonce that could break out of the directive', () => {
    for (const nonce of ['', "abc' 'unsafe-inline", 'a; script-src *']) {
      expect(() => contentSecurityPolicy({ nonce, supabaseUrl: SUPABASE, isDev: false })).toThrow();
    }
  });
});

describe('securityHeaders', () => {
  const prod = securityHeaders({ isDev: false });

  it('sends the standard hardening headers', () => {
    expect(header(prod, 'X-Content-Type-Options')).toBe('nosniff');
    expect(header(prod, 'X-Frame-Options')).toBe('DENY');
    expect(header(prod, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(header(prod, 'Strict-Transport-Security')).toMatch(/max-age=\d+/);
    expect(header(securityHeaders({ isDev: true }), 'Strict-Transport-Security')).toBeUndefined();
  });

  // The policy carries a per-request nonce, so the middleware sends it; the
  // report-only policy is gone.
  it('leaves the Content-Security-Policy to the middleware', () => {
    expect(header(prod, 'Content-Security-Policy')).toBeUndefined();
    expect(header(prod, 'Content-Security-Policy-Report-Only')).toBeUndefined();
  });

  it('is applied to every route by next.config', async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === '/:path*');
    expect(header(all!.headers, 'X-Content-Type-Options')).toBe('nosniff');
    expect(header(all!.headers, 'Content-Security-Policy-Report-Only')).toBeUndefined();
  });
});

describe('next.config hardening', () => {
  it('disables the image optimizer, which the app does not use', () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
  });
});
