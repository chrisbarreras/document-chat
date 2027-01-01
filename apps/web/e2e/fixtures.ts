// SPDX-License-Identifier: Apache-2.0
//
// Every Playwright spec imports `test` and `expect` from here: a test fails when any page it opens logs a Content-Security-Policy
// violation, including pages in browser contexts the test creates itself.
// e2e-fixtures.test.ts checks every spec imports this file.
import { test as base, expect, type BrowserContext } from '@playwright/test';

const VIOLATION = /Content Security Policy/i;

export const test = base.extend<{ allowCspViolations: boolean; cspViolations: string[] }>({
  /** Set with `test.use({ allowCspViolations: true })` by a spec that provokes one on purpose. */
  allowCspViolations: [false, { option: true }],
  cspViolations: [
    async ({ browser, context, allowCspViolations }, use) => {
      const seen: string[] = [];
      const watch = (ctx: BrowserContext) =>
        ctx.on('console', (msg) => {
          if (VIOLATION.test(msg.text())) seen.push(msg.text());
        });
      watch(context);
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (...args: Parameters<typeof newContext>) => {
        const ctx = await newContext(...args);
        watch(ctx);
        return ctx;
      };
      try {
        await use(seen);
      } finally {
        browser.newContext = newContext;
      }
      if (!allowCspViolations) expect(seen, 'Content-Security-Policy violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
