// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The CSP-violation check only runs for specs that take `test` from
// e2e/fixtures.ts, so every spec must.
const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Every spec file under `dir`, in subfolders too. */
function specs(dir: string, root = ROOT): string[] {
  return readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter((n) => /\.spec\.tsx?$/.test(n))
    .map((n) => join(dir, n));
}

/** The names a file imports from `source`, across lines and type-only or not. */
function importedFrom(src: string, source: RegExp): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
    if (!source.test(m[3]!)) continue;
    names.push(...m[1]!.split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!).filter(Boolean));
  }
  return names;
}

/** Whether a file could take `test` straight from Playwright. */
function takesPlaywrightTest(src: string): boolean {
  // A namespace import (`pw.test(...)`) would get round the named check.
  return (
    importedFrom(src, /^@playwright\/test$/).includes('test') ||
    /import\s+\*\s+as\s+\w+\s+from\s*['"]@playwright\/test['"]/.test(src)
  );
}

describe('Playwright specs', () => {
  it('all import test from e2e/fixtures', () => {
    const offenders: string[] = [];
    for (const file of specs('e2e')) {
      const src = readFileSync(join(ROOT, file), 'utf8');
      const fromFixtures = importedFrom(src, /^(\.\.?\/)+(e2e\/)?fixtures$/).includes('test');
      if (!fromFixtures || takesPlaywrightTest(src)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it('reads imports across lines, and sees through aliases', () => {
    const multi = "import {\n  test,\n  expect,\n} from '../e2e/fixtures';";
    expect(importedFrom(multi, /fixtures$/)).toEqual(['test', 'expect']);
    expect(importedFrom("import { test as it } from '@playwright/test';", /^@playwright\/test$/)).toEqual(['test']);
    expect(importedFrom("import type { Page } from '@playwright/test';", /^@playwright\/test$/)).toEqual(['Page']);
    expect(importedFrom('import { test } from "@playwright/test";', /^@playwright\/test$/)).toEqual(['test']);
  });

  it('flags test from Playwright however it is imported, but not its types', () => {
    expect(takesPlaywrightTest("import * as pw from '@playwright/test';")).toBe(true);
    expect(takesPlaywrightTest('import { expect, test } from "@playwright/test";')).toBe(true);
    expect(takesPlaywrightTest("import type { Page } from '@playwright/test';")).toBe(false);
  });

  it('finds specs in subfolders, .tsx ones too', () => {
    const root = mkdtempSync(join(tmpdir(), 'specs-'));
    try {
      mkdirSync(join(root, 'e2e', 'deep'), { recursive: true });
      for (const f of ['a.spec.ts', 'deep/b.spec.tsx', 'deep/helper.ts']) writeFileSync(join(root, 'e2e', f), '');
      expect(specs('e2e', root).sort()).toEqual([join('e2e', 'a.spec.ts'), join('e2e', 'deep', 'b.spec.tsx')]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
