# Security policy

## Reporting a vulnerability

**Please don't open a public issue, discussion or pull request for a
security problem.** Report it privately instead:

1. Go to this repository's **Security** tab.
2. Choose **Report a vulnerability**. This uses GitHub's private vulnerability
   reporting, so only the maintainers can see the report.

Include what you found, how to reproduce it, and what an attacker could do
with it. A proof of concept helps but isn't required.

## What to expect

- We acknowledge reports within **3 business days**.
- We aim to confirm or rule out the issue within **10 business days**, and
  keep you updated until it's resolved.
- We fix confirmed critical and high-severity issues before disclosing them.
  We'll agree a disclosure date with you and credit you in the advisory
  unless you'd rather stay anonymous.

## Supported versions

Only the latest commit on `main` gets security fixes. If you run a fork or a
self-hosted deployment, update to the latest `main` to pick up fixes.

## Scope

In scope: the code in this repository, including the web app, API routes,
database migrations and row-level security policies, the ingestion pipeline,
and the CI configuration.

Especially interesting:

- reading or changing another user's documents, chats or account data;
- getting the chat to send document content to a third party (for example
  through prompt injection in an uploaded PDF);
- bypassing authentication, or calling the Inngest endpoint without a valid
  signature.

Out of scope: vulnerabilities in third-party services themselves (Supabase,
Vercel, Inngest, OpenAI, Anthropic, Mistral), which should go to those
vendors; denial of service by sheer request volume; and findings that need
a compromised device or browser extension.

## Safe harbor

We won't pursue legal action against good-faith research that follows this
policy, avoids privacy violations and data destruction, and only uses
accounts and data you own.

## How the project handles security

- Secret scanning (gitleaks) on every pull request and push to `main`.
- Dependency audit: CI blocks high and critical advisories in production
  dependencies, and a weekly job reports any published between pull
  requests.
- Static analysis with CodeQL on every pull request.
- Every GitHub Action is pinned to a commit SHA.
- Security headers, including a Content-Security-Policy, on every response.
- Model output is treated as untrusted: chat answers never load images, and
  outside links show their destination.
