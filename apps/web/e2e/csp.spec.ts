// SPDX-License-Identifier: Apache-2.0
import { test, expect } from './fixtures';

// The enforced policy carries a fresh
// nonce, Next.js puts it on its scripts, and a script without it is refused.
test.use({ allowCspViolations: true });

test('pages carry an enforced policy with a nonce, which their scripts use', async ({ page }) => {
  const res = await page.goto('/login');
  const policy = res!.headers()['content-security-policy']!;
  // The whole directive: nothing else may sneak in ('unsafe-eval' only
  // when the suite runs against the dev server).
  const scriptSrc = policy.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src '));
  expect(scriptSrc).toMatch(/^script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'( 'unsafe-eval')?$/);
  expect(res!.headers()['content-security-policy-report-only']).toBeUndefined();
  const nonce = /'nonce-([^']+)'/.exec(policy)![1]!;
  // Every script tag the server writes carries it. (Scripts those load later
  // need none: 'strict-dynamic' trusts them.)
  const tags = (await res!.text()).match(/<script\b[^>]*>/g) ?? [];
  expect(tags.length).toBeGreaterThan(0);
  expect(tags.filter((t) => !t.includes(`nonce="${nonce}"`))).toEqual([]);
  // A second load gets a different nonce.
  const again = (await page.goto('/login'))!.headers()['content-security-policy']!;
  expect(/'nonce-([^']+)'/.exec(again)![1]).not.toBe(nonce);
});

test('injected markup with inline script is refused, and the fixture sees it', async ({ page, cspViolations }) => {
  await page.goto('/login');
  // The usual XSS shape: markup written into the page with an inline handler.
  // (A script element added by script would pass: 'strict-dynamic' trusts
  // what trusted scripts load, which is how Next loads its chunks.)
  await page.evaluate(() => {
    const div = document.createElement('div');
    div.innerHTML = '<img src="/x-not-there.png" onerror="window.__injected = true">';
    document.body.appendChild(div);
  });
  await expect.poll(() => cspViolations.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
});
