// SPDX-License-Identifier: Apache-2.0
//
// Shared ESLint flat config (ESLint 9, typescript-eslint 8).
// apps/web/eslint.config.mjs extends it with Next's rules. It replaces the
// legacy root `.eslintrc.cjs` rule for rule.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export const ignores = {
  ignores: [
    '**/node_modules/',
    '**/.next/',
    '**/.turbo/',
    '**/dist/',
    '**/coverage/',
    '**/playwright-report/',
    '**/test-results/',
    'packages/contracts/src/types.ts',
    '**/*.cjs',
  ],
};

export const base = [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'warn',
    },
  },
];

// No default export: this is not a config ESLint can find on its own. ESLint 9
// uses one flat config per run, so a root eslint.config.mjs would lint
// apps/web without Next's rules when run from the root.
