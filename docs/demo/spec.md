# Read-only public demo: spec

- Status: approved by Tom, 2026-12-17; updated 2026-12-31 (Sonnet 5.5, hourly visitor notice)
- Date: 2026-12-17
- Setup guide for whoever hosts it: [setup-guide.md](./setup-guide.md)

## Goal

A public, read-only demo of this app that anyone can open from a link, with
no sign-up. Visitors chat with a fixed library of sample documents. It runs
on free plans (Vercel Hobby, Supabase Free, Inngest Free), costs little to
operate, and shows the hosts which visitors are real people.

Everything here is switched on by one environment variable, `DEMO_MODE=1`.
A deployment without it behaves exactly as today, and the database changes
are inert until a demo library is registered.

## Requirements

Each requirement is written as "WHEN … THE SYSTEM SHALL …" (EARS). IDs are
stable; tests cite them.

### DEMO-1: Visitors

| ID       | Requirement |
| -------- | ----------- |
| DEMO-1.1 | WHEN a visitor clicks "Try the demo" and passes the CAPTCHA THE SYSTEM SHALL sign them in to a new throwaway account, with no email or password. |
| DEMO-1.2 | WHEN a visitor fails or skips the CAPTCHA THE SYSTEM SHALL NOT create an account. |
| DEMO-1.3 | WHEN a visitor lists documents or chats with them THE SYSTEM SHALL use the shared demo library. Visitors SHALL see only their own chats, never another visitor's. |
| DEMO-1.4 | WHEN a throwaway account is more than 24 hours old THE SYSTEM SHALL delete it and its chats in the next daily run. |
| DEMO-1.5 | WHILE in demo mode THE SYSTEM SHALL show a banner on every page: read-only demo, questions are logged, accounts are deleted after 24 hours, don't enter personal information. |
| DEMO-1.6 | WHILE in demo mode THE SYSTEM SHALL hide email sign-up. The login page stays, for the curator. |

### DEMO-2: Read-only library

| ID       | Requirement |
| -------- | ----------- |
| DEMO-2.1 | WHEN anyone other than the curator (`DEMO_CURATOR_EMAIL`) tries to upload, delete, reprocess or version a document THE SYSTEM SHALL refuse with 403 `demo.read_only` and change nothing. The upload controls SHALL be hidden. |
| DEMO-2.2 | WHEN the curator signs in THE SYSTEM SHALL let them manage documents in their own workspace as usual. That workspace is the library. |
| DEMO-2.3 | Visitors SHALL be able to read the library's documents, chunks and stored PDFs, and SHALL NOT be able to write any of them, through the app **or directly through the Supabase API**. |
| DEMO-2.4 | WHEN no library is registered THE SYSTEM SHALL grant nobody any extra access (the database change is inert). |

### DEMO-3: Cost controls

| ID       | Requirement |
| -------- | ----------- |
| DEMO-3.1 | WHILE in demo mode THE SYSTEM SHALL answer with `DEMO_CHAT_MODEL` (default `claude-sonnet-5-5`, with the API's server-side refusal fallback on), ignoring any model the client requests, and SHALL cap retrieval at 8 chunks. |
| DEMO-3.4 | WHILE in demo mode THE SYSTEM SHALL bound every model call: questions of at most 1,000 characters (longer ones refused with 422 `message.content_too_long`), at most the 6 most recent prior messages as history, and at most 1,024 output tokens. |
| DEMO-3.2 | WHEN a visitor has asked `DEMO_VISITOR_DAILY_QUESTIONS` questions (default 20) in the last 24 hours THE SYSTEM SHALL refuse further questions with 429 `demo.limit_reached` and a friendly message, before any model call. |
| DEMO-3.3 | WHEN all visitors together have asked `DEMO_DAILY_QUESTIONS` questions (default 100) since midnight UTC THE SYSTEM SHALL refuse further questions the same way until the next day. |

The limits are a check-then-insert on the activity log, so concurrent
requests can overshoot by a few. That's acceptable for a demo; the real rate
limiter belongs to the multi-tenancy work.

### DEMO-4: Activity

| ID       | Requirement |
| -------- | ----------- |
| DEMO-4.1 | WHEN the demo's landing page is served THE SYSTEM SHALL log a `visit` with time, country, browser class (browser, known bot, unknown) and referral tag. |
| DEMO-4.2 | WHEN a visitor arrives with `?ref=<tag>` THE SYSTEM SHALL remember the tag (lowercase letters, digits and dashes, at most 32 characters) for that browser and attach it to the visitor's later events. |
| DEMO-4.3 | WHEN a throwaway account is created THE SYSTEM SHALL log `session_started`. WHEN a question is asked THE SYSTEM SHALL log `question` with its first 200 characters. WHEN a limit refuses a question THE SYSTEM SHALL log `limit_reached`. |
| DEMO-4.4 | Activity records SHALL survive the deletion of the visitor's account and SHALL be deleted after 90 days. |
| DEMO-4.5 | WHEN someone opens `/demo/stats` with the correct `DEMO_STATS_TOKEN` THE SYSTEM SHALL show, for the last 30 days: visits by browser class, sessions started, questions, limit hits, a breakdown by referral tag, and the 50 most recent questions. Without the token it SHALL show nothing but the token form. Search engines SHALL be told not to index it. |
| DEMO-4.6 | Visitors SHALL NOT be able to read or write activity records, through the app or the Supabase API. |
| DEMO-4.7 | WHEN `GET /api/demo/activity?hours=<n>` is called with `Authorization: Bearer <DEMO_STATS_TOKEN>` THE SYSTEM SHALL return JSON with, for the last `n` hours (default 24, at most 720): visits by browser class, sessions started, questions, limit hits, counts by referral tag, and the time of the latest session. It SHALL return counts only, never question text. Without a valid token it SHALL return 404. |
| DEMO-4.8 | A scheduled job outside the demo deployment SHALL call DEMO-4.7 every hour, for the last hour, and notify Tom WHEN someone started a session (a throwaway account was created) or asked a question in that hour, so he hears of each new visitor within about an hour; and WHEN the endpoint can't be reached or answers with an error (the job then fails, and GitHub emails Tom about the failed run). It SHALL NOT notify for hours with no sessions or questions, including hours with only crawler visits. |
| DEMO-4.9 | WHEN a visitor is about to start the demo THE SYSTEM SHALL show a short privacy note next to the "Try the demo" button: the demo's operator is the controller; the throwaway account is deleted within 24 hours; the first 200 characters of each question and the visitor's country are kept for 90 days to see how the demo is used; request logs at Vercel and Supabase and Cloudflare's Turnstile check also process the visit, for their own retention periods; please don't type personal information into questions. |

### DEMO-5: Staying awake

| ID       | Requirement |
| -------- | ----------- |
| DEMO-5.1 | THE SYSTEM SHALL run a job once a day that queries the database (so the free Supabase project never pauses for inactivity), deletes expired throwaway accounts (DEMO-1.4) and prunes old activity (DEMO-4.4). |
| DEMO-5.2 | WHEN the daily job is called without the correct `CRON_SECRET`, or outside demo mode, THE SYSTEM SHALL respond 404 and do nothing. |
| DEMO-5.3 | WHEN the database can't be reached THE SYSTEM SHALL show a "The demo is asleep or unavailable, please check back later" page, not an error. |

## Design

### 1. The library is a shared, read-only workspace

The curator is an ordinary email account, created by the host in the
Supabase dashboard. Their auto-provisioned workspace becomes the library,
registered by inserting its id into a new table:

```sql
create table public.demo_library (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade
);
```

A migration adds **SELECT-only** policies, alongside the existing
owner policies, on `documents`, `chunks` and the `documents` storage
bucket's objects, each of the form:

```sql
exists (select 1 from public.demo_library l where l.workspace_id = documents.workspace_id)
```

`search_chunks` is `security invoker`, so retrieval picks these up with no
change. There are no INSERT, UPDATE or DELETE policies, so a visitor calling
PostgREST directly still can't write the library (DEMO-2.3). In a normal
deployment the table is empty and the policies match nothing (DEMO-2.4).

**Rejected: copying the samples into each visitor's account.** Every copy
carries all the chunks and their embeddings, about 10 MB per visitor. A
hundred visitors a day would fill the free plan's 500 MB database.

### 2. Visitors are Supabase anonymous users

Supabase's anonymous sign-in creates a real `auth.users` row with
`is_anonymous = true`, with no email. The existing sign-up trigger gives
each one a workspace, which holds only their chats. Supabase's built-in
CAPTCHA support verifies a Cloudflare Turnstile token on every sign-in, so
a bot without a token never gets an account. Because CAPTCHA then applies
to all sign-ins, the login form also renders the Turnstile widget in demo
mode.

In demo mode, a chat turn retrieves from the library's workspace, not the
chat's. This is the one place the demo departs from "retrieval follows the
chat's workspace". It's safe because the library is the only other
workspace a visitor can read.

### 3. Server-side guards

A small `lib/demo.ts` reads the configuration once:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DEMO_MODE` | yes | off | `1` turns the demo on |
| `DEMO_CURATOR_EMAIL` | yes | — | The one account allowed to manage documents |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | yes | — | Public Turnstile key, for the widget |
| `DEMO_STATS_TOKEN` | yes | — | Opens `/demo/stats`; at least 32 characters |
| `CRON_SECRET` | yes | — | Vercel sends it to the daily job |
| `DEMO_CHAT_MODEL` | no | `claude-sonnet-5-5` | Model for all demo answers |
| `DEMO_VISITOR_DAILY_QUESTIONS` | no | 20 | Per-visitor cap |
| `DEMO_DAILY_QUESTIONS` | no | 100 | Cap across all visitors |

The Turnstile **secret** key is not an app variable; it's entered in the
Supabase dashboard, which does the verification.

In demo mode, the startup check (`lib/startup-checks.ts`) also refuses to
start if any required variable above is missing, or `DEMO_STATS_TOKEN` is
shorter than 32 characters. The Inngest checks stay: the curator's uploads
still go through Inngest.

The guards (DEMO-2.1, DEMO-3) live in the existing route handlers, behind
one `demoGuard()` helper, so the non-demo path is a single `if`.

### 4. Activity log

```sql
create table public.demo_events (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  event       text not null check (event in ('visit','session_started','question','limit_reached')),
  session_id  uuid,          -- the anonymous user's id; deliberately no foreign key
  browser     text not null check (browser in ('browser','bot','unknown')),
  ref         text,
  country     text,          -- from Vercel's x-vercel-ip-country header
  question    text check (char_length(question) <= 200)
);
alter table public.demo_events enable row level security;  -- and no policies
```

With RLS on and no policies, only the server's service-role client can
touch it (DEMO-4.6). `session_id` has no foreign key, so deleting the
account leaves the record (DEMO-4.4). Browser class comes from a short,
tested list of crawler user-agent patterns; anything without a normal
browser signature is `unknown`.

`session_started` is logged by a small `POST /api/demo/session` that the
client calls right after anonymous sign-in. It requires a valid session,
which requires the CAPTCHA, so bots can't inflate it.

**How to read it:** `visit` counts everyone who loaded the page.
`session_started` counts only those who passed the CAPTCHA. The gap between
the two, plus the browser-class split, plus whether sessions go on to ask
questions, is the "real people or bots" answer.

### 5. Stats page

`/demo/stats` is a server-rendered page. The token is entered in a form
once; the server compares it in constant time and sets an httpOnly,
SameSite=Strict cookie holding a hash of it, valid for 30 days. The page
sends `X-Robots-Tag: noindex` and isn't linked from anywhere. It's plain
tables, no charts.

**For machines (DEMO-4.7).** `GET /api/demo/activity` takes the same token
as a bearer header (constant-time compare, no cookie) and returns:

```json
{ "from": "2026-12-16T12:00:00Z", "to": "2026-12-17T12:00:00Z",
  "visits": { "browser": 14, "bot": 52, "unknown": 3 },
  "sessions_started": 2, "questions": 7, "limit_reached": 0,
  "by_ref": { "linkedin": 9, "(none)": 60 },
  "latest_session_at": "2026-12-17T09:41:12Z" }
```

Counts only: the recent questions stay on the token-gated page, so a
leaked token or a log of the watcher's output reveals no visitor text. A
wrong or missing token gets 404, the same as a path that doesn't exist.

### 5b. Activity watcher (DEMO-4.8)

A GitHub Actions workflow, `demo-watch.yml`, runs every hour (at five past) and asks for the last hour (`?hours=1`). It
lives in a repo Tom owns (`tombarreras/document-chat`, which is private),
not in this one, because only a repo's admin can set its secrets and the
token shouldn't sit in Chris's repo for Tom's use. It reads two secrets,
`DEMO_ACTIVITY_URL` and `DEMO_STATS_TOKEN`, and:

1. calls the endpoint with `curl --fail` (a 404, 5xx or timeout fails the
   run, and GitHub emails Tom about failed scheduled runs);
2. if `sessions_started + questions > 0`, adds a comment to an open issue
   titled "Demo activity" (creating it if missing) with the counts and a
   link to `/demo/stats`. GitHub emails Tom each comment, and the GitHub
   mobile app can push it to his phone. So a new throwaway account is
   reported within about an hour of its creation.

Hours with only bot visits (no sessions) produce no comment. GitHub may
delay or skip a scheduled run when it's busy; an hour missed this way
isn't counted later, which is acceptable for a demo. An hourly run of a
few seconds stays well inside the free Actions minutes. No model or
agent is involved: the rule is two numbers, and a deterministic script
can't be talked into anything by a visitor's question. A later version can
hand the JSON to an agent for a written summary; the JSON carries no
visitor text, so that sends nothing sensitive to a model provider.

The hourly call also keeps the Supabase project awake, in addition to
the Vercel cron.

### 6. Daily job

`apps/web/vercel.json` declares one cron, which Vercel's Hobby plan allows
(once a day, run some time within the named hour):

```json
{ "crons": [{ "path": "/api/demo/daily", "schedule": "0 12 * * *" }] }
```

Vercel calls it with `Authorization: Bearer $CRON_SECRET`. The handler:

1. Deletes anonymous users created more than 24 hours ago, through the
   Supabase admin API (their workspaces and chats cascade).
2. Deletes `demo_events` older than 90 days.
3. Returns the counts. Both steps are database activity, which keeps the
   project awake.

The same `vercel.json` also applies to non-demo deployments of `apps/web`.
There the job answers 404 and does nothing (DEMO-5.2). `docs/deploy.md`
currently says the repo has no `vercel.json`; that line gets updated.

### 7. Asleep page

The signed-out landing page and the app shell already call Supabase first.
In demo mode, a connection failure, timeout (5 seconds) or Supabase's
"project paused" response renders the asleep page with status 503, instead
of a crash.

### 8. What it costs

Hosting is on free plans. Model usage is billed to Tom's Anthropic and
OpenAI accounts, whose keys the host enters in Vercel, so that one person
sees and limits the spend.

Without DEMO-3.4 a single question could cost about $0.65 on Sonnet: a
32,000-character question, 30 messages of history at maximum length, and a
4,096-token answer add up to roughly 195,000 tokens in and 4,000 out. With
DEMO-3.4 the bound per question is:

| Part | Worst case |
| --- | --- |
| Instructions and 8 retrieved chunks | ~6,700 tokens |
| The question (1,000 characters) | ~250 tokens |
| History (3 questions + 3 answers) | ~3,800 tokens |
| **Input total** | **~11,000 tokens, ~$0.033** |
| **Output** (1,024 tokens) | **~$0.015** |
| **Per question** | **~$0.05** |

A typical question costs about $0.03. At the global cap of 100 questions a
day, the worst case is about $5 a day; the monthly spend limit set in the
Anthropic console is the hard ceiling. Embedding questions costs a
negligible amount.

## Out of scope

- Uploads by visitors.
- Real rate limiting (it belongs to multi-tenancy).
- A demo of the team features, which live in a separate codebase. It can
  reuse this demo mode later.
- Charts on the stats page.

## Tasks

Shipped as **one pull request**, with tests written first for each piece:

1. **Migration:** `demo_library`, the SELECT-only policies, `demo_events`.
   Integration tests: a visitor reads the library and can't write it
   directly through PostgREST or Storage; with no library registered,
   nothing changes; visitors can't touch `demo_events`.
2. **Demo config and guards:** `lib/demo.ts`, `demoGuard()`, startup check,
   read-only routes, model and top-k forcing, daily caps, library-scoped
   retrieval, event logging. Unit tests for each requirement.
3. **Visitor entry:** "Try the demo" with Turnstile, anonymous sign-in,
   `POST /api/demo/session`, the banner, hidden sign-up, Turnstile on login.
4. **Daily job, `vercel.json` and the asleep page.**
5. **Stats page and activity endpoint.** Tests: correct token returns the
   counts for the window; wrong, missing or short tokens return 404;
   `hours` outside 1–720 is refused; no question text in the response.
   The watcher workflow file is written here as
   `docs/demo/demo-watch.yml` and copied into Tom's repo by Tom.
6. **Docs:** README "Live demo" link (once the URL exists), deploy.md
   variables, and the setup guide.
