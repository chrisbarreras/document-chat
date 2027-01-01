'use client';
// SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createBrowserSupabaseClient } from '../lib/supabase/client';

type Mode = 'login' | 'signup';

// A letter, a digit, 12 characters or more: GoTrue's `letters_digits` rule.
const SIGNUP_PASSWORD_PATTERN = '(?=.*[A-Za-z])(?=.*[0-9]).{12,}';
const SIGNUP_PASSWORD_RULE = 'At least 12 characters, with letters and digits.';

const COPY: Record<
  Mode,
  {
    heading: string;
    subtitle: string;
    submit: string;
    altText: string;
    altHref: string;
    altLabel: string;
  }
> = {
  login: {
    heading: 'Sign in',
    subtitle: 'Welcome back. Continue where you left off.',
    submit: 'Sign in',
    altText: 'Need an account?',
    altHref: '/signup',
    altLabel: 'Create one',
  },
  signup: {
    heading: 'Create account',
    subtitle: 'Spin up a workspace and upload your first document.',
    submit: 'Sign up',
    altText: 'Already have an account?',
    altHref: '/login',
    altLabel: 'Sign in',
  },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const copy = COPY[mode];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);

    const supabase = createBrowserSupabaseClient();
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(error.message);
        setPending(false);
        return;
      }
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setError(error.message);
        setPending(false);
        return;
      }
      // With email confirmations enabled there is no session yet.
      if (!data.session) {
        setNotice('Check your email to confirm your account, then sign in.');
        setPending(false);
        return;
      }
    }

    router.push('/');
    router.refresh();
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <h1>{copy.heading}</h1>
        <p className="auth-card__subtitle">{copy.subtitle}</p>
        <form onSubmit={onSubmit}>
          <label className="field">
            <span className="field__label">Email</span>
            <input
              className="input"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Password</span>
            <input
              className="input"
              type="password"
              name="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              // Sign-up asks for the production password policy (docs/deploy.md)
              // before the round trip. Sign-in asks nothing: passwords set
              // under an older, shorter rule must still work.
              {...(mode === 'signup'
                ? {
                    minLength: 12,
                    pattern: SIGNUP_PASSWORD_PATTERN,
                    // Browsers add the title to their "match the format" message.
                    title: SIGNUP_PASSWORD_RULE,
                    'aria-describedby': 'password-rule',
                  }
                : {})}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {/* Outside the label, so it isn't part of the field's name. */}
          {mode === 'signup' ? (
            <p id="password-rule" className="field__hint">
              {SIGNUP_PASSWORD_RULE}
            </p>
          ) : null}
          <div className="form-actions">
            <button type="submit" className="btn" disabled={pending} style={{ width: '100%' }}>
              {pending ? '…' : copy.submit}
            </button>
          </div>
        </form>

        {error ? (
          <p role="alert" className="alert">
            {error}
          </p>
        ) : null}
        {notice ? <p className="form-status">{notice}</p> : null}

        <p className="auth-card__alt">
          {copy.altText} <Link href={copy.altHref}>{copy.altLabel}</Link>
        </p>
      </div>
    </div>
  );
}
