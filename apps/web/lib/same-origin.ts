// SPDX-License-Identifier: Apache-2.0
//
// The same-origin rule for cookie-authenticated writes, alongside the
// SameSite=Lax session cookie: a write is accepted only when its Origin is
// the app's, on every path, so sibling subdomains count as other sites too.
// No Node imports: the middleware runs it on the edge.
import { NextResponse, type NextRequest } from 'next/server';
import type { components } from '@document-chat/contracts';

type Problem = components['schemas']['Problem'];
type Env = Record<string, string | undefined>;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// The Supabase session cookie, possibly split into numbered chunks.
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/**
 * The origins a write may come from.
 *
 * - With `APP_URL` set: its origin, plus, on a Vercel preview, the preview's
 *   own addresses, which Vercel sets. Self-hosters behind a proxy set it,
 *   since the address the server sees may not be the one users open.
 * - Without it: the origin the request was sent to. A page on another site
 *   can't change that; it can only set its own Origin, which won't match.
 *
 * Empty when `APP_URL` is set but unusable, so every write with an Origin is
 * refused rather than let through.
 */
export function allowedOrigins(request: NextRequest, env: Env = process.env): string[] {
  const configured = env.APP_URL?.trim();
  if (!configured) return [request.nextUrl.origin];
  const origins: string[] = [];
  try {
    origins.push(new URL(configured).origin);
  } catch {
    return [];
  }
  if (env.VERCEL_ENV === 'preview') {
    for (const host of [env.VERCEL_URL, env.VERCEL_BRANCH_URL]) {
      const origin = host?.trim() ? `https://${host.trim()}` : null;
      if (origin && !origins.includes(origin)) origins.push(origin);
    }
  }
  return origins;
}

/** A 403 problem for a cross-site write, or null to let the request on. */
export function refuseCrossSite(
  request: NextRequest,
  origins: readonly string[],
): NextResponse | null {
  if (SAFE_METHODS.has(request.method)) return null;
  // Every path, not only /api/**: the router decodes a percent-encoded path
  // (`/%61pi/chats`) that a prefix test on the raw one would miss, and
  // `/auth/signout` is a cookie-authenticated POST too. Inngest's calls,
  // signature-checked instead, are the one exemption; an encoded spelling
  // of its path is checked like any other.
  const path = request.nextUrl.pathname;
  if (path === '/api/inngest' || path.startsWith('/api/inngest/')) return null;
  // A bearer token with no session cookie: no ambient credential to abuse.
  const bearer = /^Bearer\s/i.test(request.headers.get('authorization') ?? '');
  const hasSession = request.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name));
  if (bearer && !hasSession) return null;

  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (origin !== null) {
    return origins.includes(origin) ? null : refusal(request, 'origin', origin, site);
  }
  // No Origin: browsers still say where the request came from.
  return site === 'cross-site' || site === 'same-site'
    ? refusal(request, 'sec-fetch-site', origin, site)
    : null;
}

function refusal(
  request: NextRequest,
  rule: 'origin' | 'sec-fetch-site',
  origin: string | null,
  site: string | null,
): NextResponse {
  // The middleware runs before the request gets its id; this one stands in.
  const requestId = crypto.randomUUID();
  // One line an operator can find by the id the user quotes. Only these
  // fields: no cookies or other headers.
  console.warn(
    JSON.stringify({
      event: 'request.cross_origin',
      request_id: requestId,
      method: request.method,
      path: request.nextUrl.pathname.slice(0, 200),
      origin: origin?.slice(0, 200) ?? null,
      sec_fetch_site: site?.slice(0, 40) ?? null,
      rule,
    }),
  );
  const body: Problem = {
    type: 'https://docs.knowledge-graph.dev/errors/request-cross_origin',
    title: 'Cross-site request refused',
    status: 403,
    code: 'request.cross_origin',
    request_id: requestId,
    detail: 'Changes are accepted only from pages of this app.',
  };
  return NextResponse.json(body, {
    status: 403,
    headers: { 'content-type': 'application/problem+json', 'x-request-id': requestId },
  });
}
