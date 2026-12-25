# How stories are published

Sikhe publishes by itself. Nobody has to approve anything.

1. Each morning the first build after 5 a.m. New York time writes the day's
   stories (about five) from its sources.
2. Each story goes through the checks: numbers and quotations must be in the
   sources, a fact checker compares every paragraph with them, and a last read
   repairs what the cuts left behind.
3. An AI editor then reads the finished story against its sources and decides
   whether it can go out. It holds back a story that says something important
   the sources don't support, states an accusation as fact, names a victim or a
   child, praises violence, or is really two events. If the fact check or this
   read can't be done, the story is held back too.
4. What passes is on the site in the same build, with its photograph or artwork.
   In Brief, the Weekly Briefing and the ongoing stories go out the same way,
   after their own checks.

If every story is held back, no new issue appears that day.

## If you want to step in

**Account → Admin → Stories** lists what was published, each with **Take
down**, and what was held back, with the reason and **Publish anyway**. The next
build (usually within an hour or two) makes the change.

Held stories are kept only in Supabase, where only administrators can read
them. The build logs are public, so they give counts, not words.

## Setting it up

1. Apply `supabase/migrations/20261225000008_newsroom.sql` to the project.
2. On the site, open **Admin → Stories → Newsroom key → Make a key**, and copy it.
3. In GitHub: **Settings → Secrets and variables → Actions → New repository
   secret**, named `NEWSROOM_KEY`.

The key lets the build save its stories and read what an administrator decided.
It can't reach accounts or discussions, and only its fingerprint is stored.
Making a new one stops the old one. Without it, no new stories are written.
