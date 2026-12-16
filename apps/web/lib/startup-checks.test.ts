// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect } from 'vitest';
import {
  assertSafeProductionConfig,
  isProductionDeployment,
  productionConfigProblems,
} from './startup-checks';

const SAFE_PROD = { VERCEL_ENV: 'production', INNGEST_SIGNING_KEY: 'signkey-prod-123' };

describe('isProductionDeployment', () => {
  it.each([
    [{ VERCEL_ENV: 'production' }, true],
    [{ DEPLOY_ENV: 'production' }, true],
    [{ VERCEL_ENV: 'preview' }, false],
    [{ NODE_ENV: 'production' }, false], // `next start` locally and in CI
    [{}, false],
  ])('%o → %s', (env, expected) => {
    expect(isProductionDeployment(env)).toBe(expected);
  });
});

describe('productionConfigProblems', () => {
  it('accepts a correctly configured production deployment', () => {
    expect(productionConfigProblems(SAFE_PROD)).toEqual([]);
    expect(productionConfigProblems({ ...SAFE_PROD, INNGEST_DEV: '0' })).toEqual([]);
    expect(productionConfigProblems({ ...SAFE_PROD, INNGEST_DEV: 'false' })).toEqual([]);
  });

  it.each(['1', 'true', 'http://localhost:8288'])('rejects INNGEST_DEV=%s in production', (v) => {
    const problems = productionConfigProblems({ ...SAFE_PROD, INNGEST_DEV: v });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('INNGEST_DEV');
  });

  it('rejects a missing or blank signing key in production', () => {
    for (const key of [undefined, '', '  ']) {
      const problems = productionConfigProblems({
        VERCEL_ENV: 'production',
        INNGEST_SIGNING_KEY: key,
      });
      expect(problems.join()).toContain('INNGEST_SIGNING_KEY');
    }
  });

  it('ignores dev settings outside production', () => {
    expect(productionConfigProblems({ INNGEST_DEV: '1' })).toEqual([]);
    expect(productionConfigProblems({ VERCEL_ENV: 'preview', INNGEST_DEV: '1' })).toEqual([]);
  });
});

describe('assertSafeProductionConfig', () => {
  it('throws with every problem listed', () => {
    expect(() =>
      assertSafeProductionConfig({ DEPLOY_ENV: 'production', INNGEST_DEV: '1' }),
    ).toThrow(/INNGEST_DEV[\s\S]*INNGEST_SIGNING_KEY/);
  });

  it('does not throw for a safe configuration', () => {
    expect(() => assertSafeProductionConfig(SAFE_PROD)).not.toThrow();
  });
});
