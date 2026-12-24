# Setting up Discussions (Supabase)

Discussions, accounts and moderation run on [Supabase](https://supabase.com),
a hosted Postgres database with sign-in built in. The website itself stays on
GitHub Pages; only Discussions need Supabase. Until it is set up, and until an
administrator switches posting on, the site shows no Discussions at all.

Nothing here has been run against a real Supabase project yet: the database
was tested in a local Postgres (PGlite) and the moderation prompts against the
real Claude models. Go through these steps on a **new, empty project** first.

## 1. Create the project

1. Create a free project at supabase.com. Pick a region near most readers
   (for example `us-east-1` or `ca-central-1`).
2. Note, from **Project Settings → API**:
   - the **Project URL** (`https://<ref>.supabase.co`),
   - the **anon public key**: safe to put in the website,
   - the **service_role key**: secret. It goes only into edge function
     secrets (step 4). Never put it in an `EXPO_PUBLIC_` variable, a GitHub
     Actions variable the site build reads, or the repository.

## 2. Apply the database migrations

With the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref <ref>
```

```bash
supabase db push
```

This applies `supabase/migrations/20261221000001_discussions.sql`,
`20261221000002_moderation.sql`, `20261224000003_topics.sql` (topics members
create), `20261224000004_community.sql` (joining, polls and the home feed) and
`20261224000005_worker_secret.sql` (the worker's password, kept in Vault) and
`20261224000006_worker_access.sql` (what the worker may read and set): the tables, row-level security, the
functions every action goes through, and `posting_mode = 'off'`. (Or paste the
six files, in order, into the SQL editor.)

## 3. Sign-in settings

In **Authentication**:

- **Email:** keep "Confirm email" **on**. Posting requires a confirmed email.
- **URL configuration:** set the Site URL to
  `https://surgingssh-gif.github.io/Sikhi-Search-/` and add
  `https://surgingssh-gif.github.io/Sikhi-Search-/account` (and
  `http://localhost:8090/account` for local testing) to the redirect URLs.
- **Google (optional):** create an OAuth client in Google Cloud Console
  (type "Web application"), add
  `https://<ref>.supabase.co/auth/v1/callback` as an authorised redirect URI,
  and paste the client ID and secret into **Authentication → Providers →
  Google**. Then set the repository variable `EXPO_PUBLIC_GOOGLE_SIGNIN` to `on`:
  the button stays hidden until then.
- **Rate limits and CAPTCHA:** Supabase's default sign-up and email rate limits
  are fine to start with. Turning on its hCaptcha/Turnstile protection for
  sign-up is recommended before an open launch.
- **Email sending:** Supabase's built-in email is for testing and sends only a
  few messages an hour. Before real readers sign up, add an SMTP provider in
  **Project Settings → Authentication → SMTP** (for example Resend or
  Postmark).

## 4. Deploy the edge functions

```bash
supabase functions deploy moderate --no-verify-jwt
```

```bash
supabase functions deploy delete-account
```

Set their secrets (Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` to functions itself):

```bash
supabase secrets set ANTHROPIC_API_KEY=<your key> SITE_ORIGIN=https://surgingssh-gif.github.io
```

`moderate` is deployed without JWT checking because the scheduler calls it;
it refuses any call without the password the fifth migration makes and keeps in
Vault. Nobody needs to see or copy that password.

## 5. Schedule the moderation worker

In the SQL editor, enable the `pg_cron` and `pg_net` extensions
(**Database → Extensions**), then:

```sql
select cron.schedule(
  'moderate-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<ref>.supabase.co/functions/v1/moderate',
    headers := jsonb_build_object('content-type', 'application/json', 'x-moderation-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'moderation_secret')),
    body := '{}'::jsonb
  );
  $$
);
```

Posts stay pending until the worker has checked them. If it can't reach
Claude, or the day's budget (`moderation_daily_budget_usd`, $2 by default) is
spent, posts wait for a person in the moderator desk; nothing is published
unchecked.

## 6. Make yourself the administrator

Sign up on the site (step 7 must be done first), confirm your email, then in
the SQL editor:

```sql
update public.profiles set role = 'admin', is_beta = true
where id = (select id from auth.users where email = '<your email>');
```

After that, the moderator desk at `/admin` can name other moderators and beta
testers, and change the posting mode.

## 7. Turn Discussions on in the website

Add three repository **variables** (Settings → Secrets and variables →
Actions → Variables), and pass them to the build step in
`.github/workflows/site.yml` under `env`:

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | the Project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | the anon public key |
| `EXPO_PUBLIC_DISCUSSIONS` | `beta` for a private beta, `on` when launched, `off` to hide |

```yaml
      EXPO_PUBLIC_SUPABASE_URL: ${{ vars.EXPO_PUBLIC_SUPABASE_URL }}
      EXPO_PUBLIC_SUPABASE_ANON_KEY: ${{ vars.EXPO_PUBLIC_SUPABASE_ANON_KEY }}
      EXPO_PUBLIC_DISCUSSIONS: ${{ vars.EXPO_PUBLIC_DISCUSSIONS }}
```

For local testing, put the same three in `apps/sikhe/.env` (git-ignored).

## 8. Open posting in stages

Posting has its own switch in the database, separate from the website's:

1. `off` (the default): everyone can read; nobody can post.
2. `beta`: only accounts marked as beta testers can post. Try every flow:
   sign-up, email confirmation, Google sign-in, posting, replying, voting,
   reporting, the moderator desk, appeals and account deletion.
3. `open`: anyone with a confirmed email can post.

Change it in `/admin → Settings`, or `select public.set_posting_mode('beta');`
as an administrator.

## Running costs

| Item | Cost |
| --- | --- |
| Supabase | Free tier: 500 MB database, 50,000 monthly active users, 500,000 edge function calls a month. The worker's once-a-minute schedule uses about 44,000 calls a month. Pro is $25 a month if you outgrow it, or to avoid free projects being paused after a week without activity. |
| Moderation (Claude) | About $0.0004 to screen an ordinary post with Haiku; about $0.01 when Sonnet gives a second opinion before blocking. 1,000 posts a day is roughly $0.50 to $1.50 a day. The daily budget caps it ($2 by default). |
| Email (SMTP) | Free tiers of Resend or Postmark cover early use. |
| Google sign-in | Free. |

## Checking it's safe

- The tests in `packages/core/test/discussions-db.test.ts` apply both
  migrations to a real Postgres and check row-level security, the posting
  modes, rate limits, duplicate article discussions, blocking, moderation
  permissions and account deletion. Run them with
  `cd packages/core && npx vitest run test/discussions-db.test.ts`.
- `scripts/moderation-eval.ts` runs 38 labelled posts (politics on every side,
  history, scripture, five languages, threats, hate, doxxing, spam and
  prompt-injection attempts) against the real models. Push to the
  `moderation-eval` branch or run the **Moderation eval** workflow; it needs
  the `ANTHROPIC_API_KEY` secret.
