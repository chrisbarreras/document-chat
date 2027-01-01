// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../lib/supabase/client', () => ({ createBrowserSupabaseClient: () => ({ auth: {} }) }));

import { AuthForm } from './auth-form';

afterEach(cleanup);

// Sign-up asks for the production password policy (docs/deploy.md: 12
// characters, letters and digits) before the round trip. Sign-in asks
// nothing, so passwords set under an older, shorter rule still work.
describe('AuthForm password rules', () => {
  it('sign-up states the rule and the browser enforces it', () => {
    const form = render(<AuthForm mode="signup" />);
    const input = form.getByLabelText('Password') as HTMLInputElement;
    expect(input.minLength).toBe(12);
    expect(input.getAttribute('pattern')).toBe('(?=.*[A-Za-z])(?=.*[0-9]).{12,}');
    const hint = document.getElementById(input.getAttribute('aria-describedby')!);
    expect(hint?.textContent).toBe('At least 12 characters, with letters and digits.');
    // The browser's pattern-mismatch message repeats it.
    expect(input.title).toBe('At least 12 characters, with letters and digits.');
  });

  it('sign-in enforces no rule, so existing passwords still work', () => {
    const input = render(<AuthForm mode="login" />).getByLabelText('Password') as HTMLInputElement;
    expect(input.minLength).toBe(-1);
    expect(input.hasAttribute('pattern')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('title')).toBe(false);
  });
});
