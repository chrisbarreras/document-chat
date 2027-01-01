// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { allowedOrigins, refuseCrossSite } from './same-origin';

// The same-origin rule for cookie-authenticated writes, and the edges
// around it.
const APP = 'https://app.example.com';
const ORIGINS = [APP];
const SESSION = 'sb-abc123-auth-token=base64-eyJ';

function req(method: string, path: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(new URL(path, APP), { method, headers });
}

async function expectRefused(r: NextRequest) {
  const res = refuseCrossSite(r, ORIGINS);
  expect(res).not.toBeNull();
  expect(res!.status).toBe(403);
  expect(res!.headers.get('content-type')).toBe('application/problem+json');
  const body = (await res!.json()) as { code: string; status: number; request_id: string };
  expect(body.code).toBe('request.cross_origin');
  expect(body.status).toBe(403);
  expect(res!.headers.get('x-request-id')).toBe(body.request_id);
}

// Refusals are logged; keep the test output quiet.
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe('refuseCrossSite', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('allows %s from anywhere', (method) => {
    expect(
      refuseCrossSite(
        req(method, '/api/me', { origin: 'https://evil.example', cookie: SESSION }),
        ORIGINS,
      ),
    ).toBeNull();
  });

  it('allows /api/inngest, which Inngest signs', () => {
    expect(
      refuseCrossSite(req('PUT', '/api/inngest', { origin: 'https://evil.example' }), ORIGINS),
    ).toBeNull();
    expect(
      refuseCrossSite(req('POST', '/api/inngest/x', { origin: 'https://evil.example' }), ORIGINS),
    ).toBeNull();
  });

  it('allows a bearer token with no session cookie', () => {
    const r = req('POST', '/api/documents', {
      origin: 'https://evil.example',
      authorization: 'Bearer eyJ',
    });
    expect(refuseCrossSite(r, ORIGINS)).toBeNull();
  });

  it('refuses a bearer token that comes with a session cookie', async () => {
    await expectRefused(
      req('POST', '/api/documents', {
        origin: 'https://evil.example',
        authorization: 'Bearer eyJ',
        cookie: SESSION,
      }),
    );
  });

  it('refuses a bearer token with a chunked session cookie', async () => {
    await expectRefused(
      req('POST', '/api/documents', {
        origin: 'https://evil.example',
        authorization: 'Bearer eyJ',
        cookie: 'sb-abc123-auth-token.0=part',
      }),
    );
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('allows %s from the app origin', (method) => {
    expect(
      refuseCrossSite(req(method, '/api/chats', { origin: APP, cookie: SESSION }), ORIGINS),
    ).toBeNull();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('refuses %s from another origin', async (method) => {
    await expectRefused(
      req(method, '/api/chats', { origin: 'https://evil.example', cookie: SESSION }),
    );
  });

  it.each([
    ['a sibling subdomain', 'https://other.example.com'],
    ['the app over http', 'http://app.example.com'],
    ['another port', 'https://app.example.com:8443'],
    ['an opaque origin', 'null'],
  ])('refuses %s', async (_name, origin) => {
    await expectRefused(req('POST', '/api/chats', { origin, cookie: SESSION }));
  });

  it.each(['cross-site', 'same-site'])('refuses no Origin with Sec-Fetch-Site %s', async (site) => {
    await expectRefused(req('DELETE', '/api/chats/x', { 'sec-fetch-site': site, cookie: SESSION }));
  });

  it.each([
    ['same-origin', { 'sec-fetch-site': 'same-origin' }],
    ['none', { 'sec-fetch-site': 'none' }],
    ['absent (non-browser clients, old browsers)', {}],
  ])('allows no Origin with Sec-Fetch-Site %s', (_name, headers) => {
    expect(
      refuseCrossSite(req('POST', '/api/chats', { ...headers, cookie: SESSION }), ORIGINS),
    ).toBeNull();
  });

  it.each([
    ['sign-out, a cookie-authenticated POST outside /api', '/auth/signout'],
    ['a percent-encoded /api path', '/%61pi/chats'],
    ['an encoded slash', '/api%2Fchats%2Fx'],
    ['an encoded spelling of the Inngest path', '/api/%69nngest'],
  ])('refuses a cross-site write to %s', async (_name, path) => {
    await expectRefused(req('POST', path, { origin: 'https://evil.example', cookie: SESSION }));
  });

  it('allows a same-origin sign-out', () => {
    expect(
      refuseCrossSite(req('POST', '/auth/signout', { origin: APP, cookie: SESSION }), ORIGINS),
    ).toBeNull();
  });

  it('logs each refusal once, by its request id, with no cookies', async () => {
    const res = refuseCrossSite(
      req('POST', '/api/chats', {
        origin: 'https://evil.example',
        cookie: SESSION,
        'sec-fetch-site': 'cross-site',
      }),
      ORIGINS,
    );
    const { request_id } = (await res!.json()) as { request_id: string };
    expect(warn).toHaveBeenCalledOnce();
    const line = String(warn.mock.calls[0]![0]);
    expect(JSON.parse(line)).toEqual({
      event: 'request.cross_origin',
      request_id,
      method: 'POST',
      path: '/api/chats',
      origin: 'https://evil.example',
      sec_fetch_site: 'cross-site',
      rule: 'origin',
    });
    expect(line).not.toContain('auth-token');
  });

  it('logs the Sec-Fetch-Site rule when there is no Origin, and nothing when it allows', () => {
    refuseCrossSite(req('DELETE', '/api/chats/x', { 'sec-fetch-site': 'same-site' }), ORIGINS);
    expect(JSON.parse(String(warn.mock.calls[0]![0]))).toMatchObject({
      rule: 'sec-fetch-site',
      origin: null,
    });
    warn.mockClear();
    refuseCrossSite(req('POST', '/api/chats', { origin: APP }), ORIGINS);
    expect(warn).not.toHaveBeenCalled();
  });

  it('refuses everything with an Origin when no origin is allowed (fail closed)', async () => {
    const res = refuseCrossSite(req('POST', '/api/chats', { origin: APP, cookie: SESSION }), []);
    expect(res?.status).toBe(403);
  });
});

describe('allowedOrigins', () => {
  const request = (url: string) => new NextRequest(url, { method: 'POST' });

  it("is the request's own origin when APP_URL isn't set", () => {
    expect(allowedOrigins(request('https://app.example.com/api/chats'), {})).toEqual([APP]);
    expect(allowedOrigins(request('http://localhost:3000/api/chats'), {})).toEqual([
      'http://localhost:3000',
    ]);
  });

  it("is APP_URL's origin when set, whatever address the request reached", () => {
    expect(
      allowedOrigins(request('http://10.0.0.5:3000/api/chats'), {
        APP_URL: 'https://app.example.com/',
      }),
    ).toEqual([APP]);
  });

  it("adds a Vercel preview's own addresses to APP_URL, which Vercel sets", () => {
    expect(
      allowedOrigins(request('https://dc-abc.vercel.app/api/chats'), {
        APP_URL: APP,
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'dc-abc.vercel.app',
        VERCEL_BRANCH_URL: 'dc-git-x.vercel.app',
      }),
    ).toEqual([APP, 'https://dc-abc.vercel.app', 'https://dc-git-x.vercel.app']);
  });

  it('lists a preview address once, and skips a missing one', () => {
    expect(
      allowedOrigins(request('https://dc-abc.vercel.app/x'), {
        VERCEL_ENV: 'preview',
        APP_URL: 'https://dc-abc.vercel.app',
        VERCEL_URL: 'dc-abc.vercel.app',
        VERCEL_BRANCH_URL: ' ',
      }),
    ).toEqual(['https://dc-abc.vercel.app']);
  });

  it('adds no preview address in production', () => {
    expect(
      allowedOrigins(request('https://app.example.com/x'), {
        VERCEL_ENV: 'production',
        APP_URL: APP,
        VERCEL_URL: 'dc-abc.vercel.app',
      }),
    ).toEqual([APP]);
  });

  it('is empty, refusing every write with an Origin, when APP_URL is set but unusable', () => {
    expect(allowedOrigins(request('https://app.example.com/x'), { APP_URL: 'not a url' })).toEqual(
      [],
    );
  });
});
