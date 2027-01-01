// SPDX-License-Identifier: Apache-2.0
import { test, expect } from './fixtures';

// API writes are accepted only from the app's own origin.
test('a write from another site is refused with 403 request.cross_origin', async ({ request }) => {
  const res = await request.post('/api/chats', {
    headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    data: { title: 'x' },
  });
  expect(res.status()).toBe(403);
  expect(res.headers()['content-type']).toContain('application/problem+json');
  expect((await res.json()).code).toBe('request.cross_origin');
});

test('a write from the app itself reaches the route', async ({ request, baseURL }) => {
  const res = await request.post('/api/chats', {
    headers: { origin: new URL(baseURL!).origin, 'content-type': 'application/json' },
    data: { title: 'x' },
  });
  // Signed out, so the route answers 401: the middleware let it through.
  expect(res.status()).toBe(401);
});
