// SPDX-License-Identifier: Apache-2.0
import { type NextRequest } from 'next/server';
import { updateSession } from './lib/supabase/middleware';
import { allowedOrigins, refuseCrossSite } from './lib/same-origin';
import { contentSecurityPolicy } from './security-headers.mjs';

/**
 * Every request gets a fresh nonce and the enforced Content-Security-Policy
 * that allows scripts only by it. The policy goes on the request too:
 * Next.js reads the nonce from there and puts it on its own scripts. Then
 * the same-origin rule for writes, then the Supabase session step.
 */
export async function middleware(request: NextRequest) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const policy = contentSecurityPolicy({
    nonce,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isDev: process.env.NODE_ENV !== 'production',
  });
  // Replaces anything the client sent under these names. Next reads the
  // nonce from the policy; `x-nonce` is for server code that needs it itself
  // (`headers().get('x-nonce')`, e.g. for next/script). Nothing reads it yet,
  // but setting it means a client can never supply one.
  request.headers.set('x-nonce', nonce);
  request.headers.set('content-security-policy', policy);
  // Cross-site writes stop here, before the session step.
  const response =
    refuseCrossSite(request, allowedOrigins(request)) ?? (await updateSession(request));
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = {
  // Run on everything except Next's build assets and the favicon, so every
  // page gets the policy and a fresh session. No exclusion by file
  // extension: a page URL like /chats/x.svg would then go without the policy
  // (the app serves no public/ images).
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
