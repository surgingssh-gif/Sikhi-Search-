# Approving stories

Nothing the model writes goes on the site until an administrator approves it:
stories, In Brief, the Weekly Briefing and updates to the ongoing stories.

1. Each morning the first build after 5 a.m. New York time writes the day's
   drafts (about five stories) and saves them in Supabase.
2. An administrator opens **Account → Admin → Stories**, reads each one, and
   approves it, edits it or turns it down. Notes under "Check before approving"
   say what the desk was unsure of: a paragraph cut by the checker, somebody
   not introduced, no Sikh voice, one outlet's report only, a second event.
3. The next build (usually within an hour or two) prints what was approved,
   and then finds its photograph or artwork.

If nothing is approved, nothing new appears. The code, its build logs and its
caches are public, so drafts are kept only in Supabase, where only
administrators can read them; the logs give counts, not words.

## Setting it up

1. Apply `supabase/migrations/20261225000008_newsroom.sql` to the project.
2. On the site, open **Admin → Stories → Newsroom key → Make a key**, and copy it.
3. In GitHub: **Settings → Secrets and variables → Actions → New repository
   secret**, named `NEWSROOM_KEY`.

The key lets the build save drafts and collect approved ones. It can't approve
anything or reach accounts or discussions, and only its fingerprint is stored.
Making a new one stops the old one. Without it, no new stories are written.
