// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';

test('homepage renders the hero heading', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: /Chat with your documents/ }),
  ).toBeVisible();
});
