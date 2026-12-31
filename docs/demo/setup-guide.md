# Setting up the public demo

This walks you through hosting the read-only demo on free accounts, mostly
in the Vercel, Supabase and Cloudflare dashboards. Expect about an hour the
first time. Each part ends with a check, so you know it worked before moving
on. Dashboard labels drift a little over time; if a button has a slightly
different name, it's the same thing.

Along the way, "Worth noticing" notes point out what each screen tells you
about how the app runs. They're there in case you want to walk someone
through the architecture.

How it fits together: the **Vercel** project runs the Next.js app.
**Supabase** holds the database, logins and stored PDFs. **Inngest** runs
the background job that processes uploaded PDFs. **Cloudflare Turnstile**
is the CAPTCHA that keeps bots out. **Anthropic** answers questions, and
**OpenAI** turns text into embeddings for search. The design is in
[spec.md](./spec.md).

## Before you start

You'll need:

- Accounts on Vercel (you have one), Supabase, Cloudflare and Inngest. All
  free; sign up with GitHub where offered.
- Anthropic and OpenAI API keys, which Tom sends you (Part 5).
- The repo cloned locally with `pnpm install` done, and the Supabase CLI
  (`npx supabase` works without installing it).
- A password manager or a scratch file **outside the repo** for the values
  you'll collect. Several are secrets.

**Pick the demo's address first.** Vercel names projects
`<project-name>.vercel.app`. This guide uses `document-chat-demo`, so the
demo lives at `https://document-chat-demo.vercel.app`. If that name is
taken when you create the Vercel project, use the name Vercel gives you
everywhere this guide says `document-chat-demo.vercel.app`.

Generate two random secrets now and save them as `CRON_SECRET` and
`DEMO_STATS_TOKEN`:

```bash
openssl rand -hex 32   # run twice, one for each
```

## Part 1: Supabase project (10 minutes)

1. Go to <https://supabase.com/dashboard> and click **New project**.
2. Name it `document-chat-demo`. Set a **database password** and save it.
   Pick the region closest to most visitors (for example, *West US*).
   Plan: **Free**.
3. Wait a minute or two for it to finish provisioning.
4. Open **Project Settings → General** and save the **Project ID**
   (also called the reference, about 20 letters).
5. Open **Project Settings → API Keys** and save:
   - the **anon** (public) key, as `NEXT_PUBLIC_SUPABASE_ANON_KEY`;
   - the **service_role** (secret) key, as `SUPABASE_SERVICE_ROLE_KEY`.
     This one bypasses all access rules. Never paste it anywhere public.

   If the page shows new-style "publishable" and "secret" keys with a
   **Legacy API Keys** tab, use the anon and service_role keys from that tab.
6. Open **Project Settings → Data API** (or **API**) and save the
   **Project URL** (`https://<project-id>.supabase.co`) as
   `NEXT_PUBLIC_SUPABASE_URL`.

**Worth noticing:** the free plan pauses a project after a week with no
database activity. The demo runs a small job every day so that never
happens. The **Table Editor** will fill up once Part 2 runs; it's a good
place to show what the app stores.

## Part 2: Database schema (5 minutes)

From the repo root on your machine:

```bash
npx supabase login                              # opens a browser to authorize the CLI
npx supabase link --project-ref <project-id>    # asks for the database password
npx supabase db push                            # applies every migration in supabase/migrations
```

**Check:** in the dashboard, **Table Editor** lists `workspaces`,
`documents`, `chunks`, `chats`, `messages`, `citations`, `demo_library` and
`demo_events`. **Storage** shows a `documents` bucket.

**Worth noticing:** open **Authentication → Policies**. Every table has
row-level security, which is how the app keeps each user's data separate
inside the database itself, not just in the app code. The `demo_library`
policies are the read-only ones that let visitors see the sample documents.

## Part 3: Cloudflare Turnstile (5 minutes)

1. Go to <https://dash.cloudflare.com>, then **Turnstile** in the left menu
   (sometimes under *Application security*).
2. Click **Add widget**. Name it `document-chat-demo`. Add the hostname
   `document-chat-demo.vercel.app`. Widget mode: **Managed**.
3. Save the **Site Key** as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the
   **Secret Key** as `TURNSTILE_SECRET` (it goes into Supabase, not Vercel).

**Worth noticing:** most real visitors never see a puzzle. Turnstile decides
from browser signals, and only challenges suspicious traffic.

## Part 4: Supabase sign-in settings (5 minutes)

In the Supabase dashboard:

1. **Authentication → Sign In / Providers:** turn on **Allow anonymous
   sign-ins**. Save. Leave the other settings as they are.
2. **Authentication → Attack Protection:** turn on **Enable CAPTCHA
   protection**, choose **Turnstile by Cloudflare**, paste
   `TURNSTILE_SECRET`. Save.
3. **Authentication → URL Configuration:** set **Site URL** to
   `https://document-chat-demo.vercel.app`. Save.

**Worth noticing:** "anonymous" users are real accounts with no email. The
CAPTCHA is checked by Supabase itself, so a bot can't skip it by calling
the API directly.

## Part 5: Model API keys (2 minutes)

Tom pays for the model usage, so he creates the keys and sets the spend
limits in his own Anthropic and OpenAI accounts. He'll send you two keys
through a private channel:

- `ANTHROPIC_API_KEY` (answers questions);
- `OPENAI_API_KEY` (embeddings for search).

Keep them with your other values. You'll paste them into Vercel in Part 6.

## Part 6: Vercel project (10 minutes)

This is a **second** project alongside your existing `document-chat-web`,
deploying from the same repo.

1. In <https://vercel.com>, click **Add New… → Project** and import
   `chrisbarreras/document-chat`.
2. Name it `document-chat-demo`.
3. **Root Directory:** `apps/web`. Leave the build settings at their
   defaults. (The repo's [deploy guide](../deploy.md) explains why.)
4. Open **Environment Variables** before deploying and add these, for
   **Production**:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | from Part 1 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Part 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | from Part 1 (mark it **Sensitive**) |
   | `ANTHROPIC_API_KEY` | from Part 5 (Sensitive) |
   | `OPENAI_API_KEY` | from Part 5 (Sensitive) |
   | `OCR_PROVIDER` | `none` (the sample PDFs have real text, so no OCR account is needed) |
   | `DEMO_MODE` | `1` |
   | `DEMO_CURATOR_EMAIL` | the email you'll use in Part 8 |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | from Part 3 |
   | `CRON_SECRET` | from "Before you start" (Sensitive) |
   | `DEMO_STATS_TOKEN` | from "Before you start" (Sensitive) |

5. Click **Deploy**. The first deploy **will show errors at runtime**
   until Part 7 adds the Inngest keys: the app deliberately refuses to run
   in production without them.
6. Open **Settings → Domains** and confirm the production domain is
   `document-chat-demo.vercel.app`.

**Worth noticing:**

- **Deployments** shows a build for every push to `main`, in both this
  project and `document-chat-web`.
- **Logs** shows server output live.
- **Settings → Cron Jobs** lists the daily job from `apps/web/vercel.json`.
- **Settings → Deployment Protection:** the default (*Standard*) protects
  preview links but leaves the production domain public, which is what a
  demo needs. Share only the production domain; the long per-deployment
  URLs ask visitors to log in to Vercel.

## Part 7: Inngest (5 minutes)

Inngest runs the job that turns an uploaded PDF into searchable chunks.

1. In Vercel, open **Integrations** (or the Marketplace), find **Inngest**
   and click **Add Integration**. Sign in to Inngest when asked and give it
   access to the `document-chat-demo` project only.
2. The integration adds `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` to
   the project and tells Inngest where the app lives.
3. In Vercel, **Deployments → the latest → ⋯ → Redeploy**, so the app
   picks up the new keys.

**Check:**

- `https://document-chat-demo.vercel.app/api/health` returns
  `"status":"ok"`.
- In the Inngest dashboard, **Apps** shows the app with three functions:
  `extract-document`, `chunk-document` and `embed-chunks`.

If the integration route doesn't work, the manual steps are in the
[deploy guide](../deploy.md#inngest-cloud-connection).

**Worth noticing:** Inngest's **Runs** page will show every PDF moving
through extract → chunk → embed, step by step, with retries. It's the
clearest picture of the ingestion pipeline.

## Part 8: The sample library (15 minutes)

You're the curator: the one account that can add documents.

1. In Supabase, **Authentication → Users → Add user → Create new user**.
   Use the `DEMO_CURATOR_EMAIL` address and a strong password. Tick **Auto
   Confirm User**.
2. In Supabase, **SQL Editor → New query**, paste this, put in your email,
   and click **Run**. It marks your workspace as the library:

   ```sql
   insert into public.demo_library (workspace_id)
   select w.id
   from public.workspaces w
   join auth.users u on u.id = w.owner_id
   where u.email = 'you@example.com';
   ```

   It should report one row inserted.
3. Go to `https://document-chat-demo.vercel.app/login` and sign in as the
   curator.
4. Open **Documents** and upload 3–5 PDFs. Use documents anyone may
   republish, with real text, not scans. US government publications are
   public domain; for example, the NIST Cybersecurity Framework 2.0 or a
   short NASA or NTSB report. Keep each under 50 MB.
5. Watch each one go from *extracting* to *ready* (a minute or two).
6. Sign out.

## Part 9: Try it as a visitor (5 minutes)

1. Open `https://document-chat-demo.vercel.app/?ref=test` in a private
   browser window.
2. You should see the read-only banner. Click **Try the demo**, ask a few
   questions about the sample documents, and click a citation.
3. Open `https://document-chat-demo.vercel.app/demo/stats`, enter
   `DEMO_STATS_TOKEN`, and check that your visit, session and questions
   appear under the `test` tag.

**Worth noticing:** in Supabase **Authentication → Users**, your visit shows
up as an anonymous user. It will be gone after the next daily run.

## Part 10: Share it

- Link to `https://document-chat-demo.vercel.app/?ref=chris` from your page.
  The `ref` tag is how the stats page tells referrers apart.
- Tom will use `?ref=tombarreras` and `?ref=consulting`.
- Send Tom the demo URL and `DEMO_STATS_TOKEN` through a private channel
  (not GitHub), so he can watch the stats and set up the activity
  email.

## If something goes wrong

| Symptom | Likely cause |
| --- | --- |
| Every page errors right after deploying | Missing variable. The Vercel **Logs** line starting "Refusing to start" names it. |
| "Try the demo" does nothing or says verification failed | The Turnstile hostname doesn't match the address you're on, or the secret in Supabase doesn't match the site key. |
| Uploads stay in *pending* | Inngest isn't connected, or you didn't redeploy after adding it. Check Inngest's **Apps** page. |
| Visitors see no documents | The SQL in Part 8 step 2 didn't insert a row; re-run it with the exact curator email. |
| "The demo is asleep" page | Supabase paused the project or is down. Open the project in the Supabase dashboard; if it's paused, click **Resume project** (a few minutes). Then check **Settings → Cron Jobs** in Vercel, because the daily job should have prevented it. |
| Answers stop with a "come back tomorrow" message | The daily question cap was reached. Check with Tom before raising `DEMO_DAILY_QUESTIONS`, since he pays for the usage. |
| Every answer fails with an error | The Anthropic key hit Tom's spend limit or was revoked. Ask Tom. |

## For Tom: creating the keys

Give the demo its own keys rather than reusing a development key: Chris
will hold them, usage is reported per key, and you can revoke them without
breaking anything else. Spend limits are set per Anthropic *workspace* and
per OpenAI *project*, not per key, so put each key in its own workspace or
project to give the demo a limit of its own.

1. **Anthropic** (<https://console.anthropic.com>): **Settings →
   Workspaces → Create workspace**, named `document-chat-demo`. In that
   workspace's **Limits**, set a monthly spend limit (about $50 covers
   light traffic; the demo's own worst case is about $5 a day at its
   100-question cap). Then create an API key **in that workspace**, named
   `document-chat-demo`.
2. **OpenAI** (<https://platform.openai.com>): create a project named
   `document-chat-demo` (project menu → **Create project**). In the
   project's **Limits**, set a small monthly budget ($5 is plenty). Then
   create a secret key **in that project**, named `document-chat-demo`.
3. Send both keys to Chris privately (not through GitHub).

## For Tom: the activity email

Once the demo is live, ask Chris for the demo's address and the
`DEMO_STATS_TOKEN` (privately, not through GitHub). Then, in
`tombarreras/document-chat`:

1. **Settings → Secrets and variables → Actions → New repository
   secret**: add `DEMO_ACTIVITY_URL` (the demo address followed by
   `/api/demo/activity`) and `DEMO_STATS_TOKEN`.
2. Copy `docs/demo/demo-watch.yml` from the public repo to
   `.github/workflows/demo-watch.yml` and merge it.
3. **Actions → Demo watch → Run workflow** to try it once. A green run with
   no new issue comment means no visitor sessions in the last hour.

From then on, GitHub emails you a comment on the "Demo activity" issue
within about an hour of anyone starting a demo session or asking a
question, and emails you if the check itself fails. To get these on your
phone too, turn on notifications in the GitHub mobile app.
