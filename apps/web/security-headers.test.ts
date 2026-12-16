// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect } from 'vitest';
import { securityHeaders } from './security-headers.mjs';
import nextConfig from './next.config.mjs';

function header(list: Array<{ key: string; value: string }>, key: string) {
  return list.find((h) => h.key === key)?.value;
}

const SUPABASE = 'https://abc123.supabase.co';

describe('securityHeaders', () => {
  const prod = securityHeaders({ supabaseUrl: SUPABASE, isDev: false });

  it('enforces a CSP that blocks outside images, framing and plugins', () => {
    const csp = header(prod, 'Content-Security-Policy')!;
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    // The enforced policy must not restrict scripts or connections yet; that
    // lives in the report-only policy until it has been observed in use.
    expect(csp).not.toContain('script-src');
    expect(csp).not.toContain('connect-src');
  });

  it('reports (without blocking) a full lockdown that allows Supabase uploads', () => {
    const ro = header(prod, 'Content-Security-Policy-Report-Only')!;
    expect(ro).toContain("default-src 'self'");
    expect(ro).toContain(`connect-src 'self' ${SUPABASE} wss://abc123.supabase.co`);
    expect(ro).not.toContain('unsafe-eval');
  });

  it('allows eval and websocket HMR only in dev', () => {
    const dev = securityHeaders({ supabaseUrl: 'http://127.0.0.1:54321', isDev: true });
    const ro = header(dev, 'Content-Security-Policy-Report-Only')!;
    expect(ro).toContain("'unsafe-eval'");
    expect(ro).toContain('ws://127.0.0.1:54321');
    expect(header(dev, 'Strict-Transport-Security')).toBeUndefined();
  });

  it('sends the standard hardening headers', () => {
    expect(header(prod, 'X-Content-Type-Options')).toBe('nosniff');
    expect(header(prod, 'X-Frame-Options')).toBe('DENY');
    expect(header(prod, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(header(prod, 'Strict-Transport-Security')).toMatch(/max-age=\d+/);
  });

  it('tolerates a missing or malformed Supabase URL', () => {
    for (const supabaseUrl of [undefined, 'not a url']) {
      const ro = header(
        securityHeaders({ supabaseUrl, isDev: false }),
        'Content-Security-Policy-Report-Only',
      )!;
      expect(ro).toContain("connect-src 'self'");
      expect(ro).not.toContain('null');
    }
  });

  it('is applied to every route by next.config', async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === '/:path*');
    expect(header(all!.headers, 'Content-Security-Policy')).toContain("img-src 'self'");
  });
});

describe('next.config hardening', () => {
  it('disables the image optimizer, which the app does not use', () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
  });
});
