// SPDX-License-Identifier: Apache-2.0
//
// Next.js calls register() once when a server instance starts. We use it to
// refuse to serve traffic with an unsafe production configuration
// (lib/startup-checks.ts).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { assertSafeProductionConfig } = await import('./lib/startup-checks');
  assertSafeProductionConfig(process.env);
}
