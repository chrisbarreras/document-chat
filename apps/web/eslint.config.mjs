// SPDX-License-Identifier: Apache-2.0
//
// ESLint flat config for the web app (ESLint 9). It replaces the legacy
// `.eslintrc.cjs` pair: the shared root rules, then Next's core-web-vitals
// config (eslint-config-next 15 ships only the legacy format, so FlatCompat
// translates it).
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';
import tseslint from 'typescript-eslint';
import { base, ignores } from '../../eslint.base.mjs';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  ignores,
  // Written by `next dev` and `next build`, and gitignored.
  { ignores: ['next-env.d.ts'] },
  ...base,
  ...compat.extends('next/core-web-vitals'),
  {
    // Next's config hands only .ts and .tsx to the TypeScript parser, so
    // `eslint .` would parse the .mts Vitest configs with Next's Babel
    // parser and fail. (`next lint` never reached them: it linted app/ and
    // lib/ only.)
    files: ['**/*.mts', '**/*.cts'],
    languageOptions: { parser: tseslint.parser },
  },
  {
    // Plain JavaScript (scripts): Next's parser gives no type information,
    // and there are no type imports to check.
    files: ['**/*.mjs'],
    rules: { '@typescript-eslint/consistent-type-imports': 'off' },
  },
];

export default config;
