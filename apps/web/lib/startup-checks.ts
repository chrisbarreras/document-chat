// SPDX-License-Identifier: Apache-2.0
//
// Fail-closed configuration checks run once when the server starts (see
// instrumentation.ts).
//
// The main hazard: with INNGEST_DEV set, the Inngest SDK skips signature
// verification on /api/inngest, so anyone on the internet could invoke the
// ingestion functions, which run with the Supabase service role. That's
// required for local dev and fatal in production. The Supabase URL must
// also be https there.

type Env = Record<string, string | undefined>;

/** True when this deployment serves real users. */
export function isProductionDeployment(env: Env): boolean {
  // Vercel sets VERCEL_ENV; self-hosters set DEPLOY_ENV=production.
  return env.VERCEL_ENV === 'production' || env.DEPLOY_ENV === 'production';
}

function isTruthy(value: string | undefined): boolean {
  if (value === undefined) return false;
  const v = value.trim().toLowerCase();
  return v !== '' && v !== '0' && v !== 'false';
}

/**
 * Returns a list of configuration problems that make a production deployment
 * unsafe. Empty outside production, where dev settings are expected.
 */
export function productionConfigProblems(env: Env): string[] {
  if (!isProductionDeployment(env)) return [];
  const problems: string[] = [];
  if (isTruthy(env.INNGEST_DEV)) {
    problems.push(
      'INNGEST_DEV is set in production. It disables signature checks on /api/inngest. Remove it.',
    );
  }
  if (!env.INNGEST_SIGNING_KEY?.trim()) {
    problems.push(
      'INNGEST_SIGNING_KEY is missing in production. /api/inngest cannot verify that calls come from Inngest.',
    );
  }
  // Sessions, documents and answers travel over the Supabase URL, so it must
  // be https (Strict-Transport-Security covers only the app's own origin).
  if (!env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    problems.push(
      'NEXT_PUBLIC_SUPABASE_URL is missing in production. The app cannot reach Supabase.',
    );
  } else if (!isHttps(env.NEXT_PUBLIC_SUPABASE_URL)) {
    problems.push(
      'NEXT_PUBLIC_SUPABASE_URL is not an https URL in production. Use the https address from the Supabase dashboard.',
    );
  }
  return problems;
}

function isHttps(value: string): boolean {
  try {
    return new URL(value.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Throws if the deployment is unsafe to run. */
export function assertSafeProductionConfig(env: Env): void {
  const problems = productionConfigProblems(env);
  if (problems.length > 0) {
    throw new Error(
      `Refusing to start: unsafe production configuration.\n- ${problems.join('\n- ')}`,
    );
  }
}
