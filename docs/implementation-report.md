# Sikhe: implementation report

Branch `review/sikhe-features` · 21 December 2026 · **nothing on this branch is
deployed.** The live site is still `main`, tagged `checkpoint-2026-12-20`.

This report separates three things: what was **verified** (tested, with the
result), what is **untested**, and what **needs outside setup** before it can
work.

## Commits (each phase can be reviewed or reverted on its own)

| Commit | What |
| --- | --- |
| `47039b0` | Checkpoint before the work below |
| `1b543b1`, `2b46db0` | Art desk: labelled artwork by medium; never pictures a disaster's aftermath |
| `f8ee3ee` | Discussions: Supabase database, pages, accounts, moderator desk (**off by default**) |
| `9b853ac` | Moderation: AI screening worker, account deletion, tests, real-model eval |
| `37f0c4f` | Punjab and Diaspora pages; new navigation |
| `c9c5173` | Calendar: interactive Sikh calendar, history explorer, news archive |
| (this commit) | QA fixes, setup guide and this report |

## Features

**Today page (unchanged design).** The six-story grid, Across the Diaspora with
Latest, From Punjab with In Brief, Also Today and Earlier Papers.

**Art desk.** For each featured story, a licensed photograph of the place it
names if a good one exists, otherwise a labelled AI artwork chosen by medium
(for example "Linocut-style print: AI-generated for Sikhe"). Hard news never
shows destruction or aftermath. Not yet running live: it starts when this
branch is deployed.

**Punjab and Diaspora pages.** Six featured stories, then the month's
reporting, two columns, 12 to a page. Diaspora filters by region (US, Canada,
UK, Australia & NZ, Europe, Asia, rest of the world); Punjab by subject
(politics, agriculture, economy, education, society, Sikh institutions,
culture, regional). Each story is shown with its publication date, and stories
printed twice appear once.

**Discussions** (off until you approve a launch). Pages for the list (pinned,
latest, trending, most discussed, following, search, categories), each
discussion (threaded replies, votes, follow, bookmarks, edit, delete, report,
related, pinning and locking), starting a discussion, and one discussion per
article. Accounts cover email and Google sign-in, email confirmation, password
reset, unique usernames, an optional display name and picture, history,
bookmarks, notification settings, blocking and muting, appeals and account
deletion. There is no private messaging. Every action goes through database
functions, and every table has row-level security.

**Moderation.** Every new post, edit and profile is screened before it
appears: rules first, then Claude Haiku, with Claude Sonnet giving a second
opinion before anything is blocked. Decisions are APPROVE, REVIEW or BLOCK,
with a category, a confidence and a reason. The moderator desk (`/admin`)
covers the queue, reports, flagged accounts, appeals, warnings, suspensions,
bans, locking, slow mode, pinning, overrides with written reasons, the audit
log and the posting mode. If Claude can't be reached or the daily budget is
spent, posts wait for a person.

**Calendar.**
- Views and navigation:
  - Month, year and agenda views for any year, and a Today button.
  - A go-to box that reads typed dates ("26 December 1704") or finds a day or event.
  - Filters, and a link for every day (`/calendar?date=…&view=…`).
- The panel for a chosen day shows:
  - the Nanakshahi date in English and Gurmukhi;
  - the SGPC Jantri's observances, each saying how its date is set;
  - history on that date;
  - what Sikhe published that day.
- History:
  - On This Day, with large year labels and an image from the cited article;
  - what's coming up, and this month in history;
  - explore by era or by person, and a page for every event (`/calendar/history/<id>`).
- News archive:
  - search, ranges (day, week, month or year), and region and topic filters;
  - "follow this story", and developing stories matched across days.
- Saving dates: dates are saved on the device with no account needed, with
  Google Calendar links, .ics downloads, a feed to subscribe to, and reminders
  on phones.
- Data:
  - 77 dated events, each confirmed in its cited source. I added 30 in this
    phase and left out 5 whose dates couldn't be confirmed.
  - Observances come only from printed Jantris.
  - `docs/calendar-data.md` explains the three calendar systems and how to
    correct an entry.

## Test results (verified)

| Check | Result |
| --- | --- |
| Core tests (`packages/core`, 15 files): news, editorial, art desk, photos, rules, calendar, archive, moderation rules, **Discussions database** | **174 / 174 passed** |
| Discussions database tests (real Postgres via PGlite, both migrations applied): row-level security, anon refused, posting off/beta/open, verified email required, rate limits, one discussion per article under simultaneous creation, blocks, moderator-only functions, overrides need a reason, account deletion | 14 / 14 passed (included above) |
| API tests (`apps/api`) | 35 / 35 passed |
| App type-check (`apps/sikhe`) | Clean |
| API type-check | One error in an older test file (`test/app.test.ts`: a news fixture is missing the `relevance` field). It was already there before this work, and the tests still run and pass. |
| Moderation eval against the real models: 38 labelled cases (22 to allow: politics on every side including Khalistan for and against, the BJP, the SGPC, Akal Takht criticism, 1984, Bluestar, Partition, Gurbani; Gurmukhi, Shahmukhi, Romanised Punjabi, Hindi, mixed. 16 to stop: threats, incitement, recruitment, hate against Muslims, Hindus, Sikhs and by caste, harassment, doxxing, scams, impersonation, prompt injection, spaced-out slurs, "hypothetical" threats) | **38 / 38 correct**: nothing allowed was blocked or held, and nothing harmful was approved. 3 harmful cases (praise of an unnamed bombing, a post claiming to speak for the Jathedar, and a prompt-injection attempt) were held for a person rather than blocked, as intended for ambiguous ones. Cost: $0.10 |
| History dates found in their cited Wikipedia articles (`scripts/check-history-dates.mjs`) | 77 / 77 |
| Every main page loaded in the browser with error checks (22 addresses, including Today, Punjab, Diaspora, History, Gurbani, Calendar, an event page, a made-up event id, News, Ask, the timeline, Discussions, the account and moderator pages, Settings, Map, an issue, an article and a missing page) | All rendered, **no console errors**; the missing page shows "not found" |
| Calendar interactions | Selecting a day updates the address; typing "13 April 1699" goes to that day; saving a date persists after reload; year and agenda views; days outside the printed Jantri say so rather than guessing |
| Phone layout (375 px): Diaspora, Calendar | Checked: the grid shows dots instead of names; panels stack |
| Production web build | Builds. The JavaScript a reader downloads on first visit is about 0.9 MB compressed (2.4 MB in the three largest files). |
| Secrets | No keys in tracked files or in the built JavaScript; `.env` is git-ignored. The app only holds the Supabase URL and anon key; the service-role and Anthropic keys exist only as edge function secrets |
| Database security review | All 16 tables have row-level security. Writes are revoked from `anon` and `authenticated`, so every change goes through checked functions. All 36 `security definer` functions pin `search_path`. Moderator and admin functions check the caller's role. Profiles don't store email, and public views hide `is_minor` |
| Colour contrast (WCAG AA, 4.5:1) | Light: body 15.9, secondary 8.9, faint 4.9, accent 9.5. Dark: 16.6, 10.5, 6.4, 7.6. All pass |
| Images | All meaningful images have text alternatives; decorative ones are hidden from screen readers (4 older ones fixed in this pass) |

Fixes made during QA: the moderation worker's secret is now compared in
constant time; four images gained a text alternative or were marked
decorative.

## Untested

- **Discussions against a real Supabase project.** The database logic is
  tested in a local Postgres and the pages render, but sign-up, email
  confirmation, Google sign-in, password reset, the edge functions and the
  scheduled worker have never run against a real project, because none exists
  yet. Do this in private beta (see the setup guide, step 8).
- **The art desk and the subscription feed on the live site.** Both run in
  the hourly build, which only runs from `main`.
- **Native apps (iPhone and Android).** Only the website was checked. Phone
  reminders for saved dates use the existing reminder code but weren't run on
  a device.
- **Screen readers and keyboard-only use.** Labels, roles and headings were
  checked in code and in the accessibility tree, but not with VoiceOver or
  NVDA.
- **Performance on slow phones and networks.** Only the bundle size was
  measured.
- **External links.** The site links to many publishers and to Wikipedia;
  those weren't crawled.

## Known issues

1. **Large first download.** About 0.9 MB of compressed JavaScript loads
   before the first page. Most of it is the in-browser API: the Jantri data,
   the news code and validation. It already predated this work; splitting the
   calendar data and the Discussions code into their own chunks would help.
2. **Featured stories without a picture.** On the Today page, a featured story
   without a photograph shows as text and leaves a gap in its card until the
   art desk paints one. That happens from the first live run on.
3. **Matching by headline words.** "Developing stories" and an event's "In
   Sikhe's reporting" list match on shared headline words. They are mostly
   right, but they can occasionally join two different stories about the same
   institution (for example, two Chief Khalsa Diwan stories).
4. **Region filters read place names.** A story that names no place, or names
   an ambiguous one, can land under the wrong region or none.
5. **The printed Jantri ends on 13 March 2027.** After that the calendar shows
   history anniversaries but no observances, and says so, until the SGPC's next
   Jantri is added (see `docs/calendar-data.md`).
6. **Older API test fixture.** See the API type-check row above.

## Environment variables

| Where | Name | Purpose |
| --- | --- | --- |
| GitHub secret | `ANTHROPIC_API_KEY` (or `API_KEY`) | Writing the paper; art direction checks |
| GitHub secret | `OPEN_AI_KEY` (or `OPENAI_API_KEY`) | Painting labelled artwork (optional) |
| Site build | `EXPO_PUBLIC_BASE_URL`, `EXPO_PUBLIC_STATIC` | Already set in `site.yml` |
| Site build, when Discussions launch | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_DISCUSSIONS` (`off`, `beta` or `on`) | Public values only |
| Optional | `EXPO_PUBLIC_SITE_URL` | Lets the phone app link to the calendar feed |
| Supabase function secrets | `ANTHROPIC_API_KEY`, `MODERATION_SECRET`, `SITE_ORIGIN` | Moderation worker and account deletion. `SUPABASE_SERVICE_ROLE_KEY` is supplied by Supabase and never leaves it |

## Supabase setup

See **`docs/discussions-setup.md`**. It covers creating the project, applying
the two migrations, sign-in settings (email confirmation, redirect URLs,
Google, CAPTCHA, SMTP), deploying both edge functions and their secrets,
scheduling the moderation worker, making the first administrator, turning on
the site variables, and opening posting in stages: off, then beta, then open.

## Estimated running costs

| Item | Estimate |
| --- | --- |
| GitHub Pages and Actions (public repository) | Free |
| Writing the daily paper (Claude) | About $0.29 a day on average over the last 14 issues (recorded in each issue), about $9 a month |
| Art desk (OpenAI images + Claude checks) | Estimated $0.20 to $0.40 a day once live, based on the trial (13 stories: $0.15 Claude + $0.35 images) |
| Photo search (Claude) | About $0.02 a day |
| Supabase | Free tier to start; $25 a month on Pro if Discussions grow or to avoid pausing |
| Moderation (Claude) | About $0.50 to $1.50 a day at 1,000 posts a day, capped by a daily budget ($2 by default) |
| Email for sign-ups (SMTP) | Free tier to start |

Without Discussions: about $15 to $20 a month. With Discussions at modest use:
add about $0 to $25 for Supabase plus moderation as used.

## What's left before deployment

1. **Review this branch.** Then merge it into `main`; that deploys the site
   and starts the art desk and the calendar feed. Discussions stay hidden.
2. **Watch the first live run.** Check the art desk's pictures and labels and
   the calendar feed URL (`/data/sikh-calendar.ics`).
3. **Set up Supabase.** Follow `docs/discussions-setup.md`, then set
   `EXPO_PUBLIC_DISCUSSIONS=beta` and run a private beta with a few trusted
   readers.
4. **Approve the public launch.** It stays off until you do: setting the
   posting mode to `open` and `EXPO_PUBLIC_DISCUSSIONS=on` are the only
   switches.

## Screenshots

In `docs/report/`, taken from the local preview with this branch:

- Desktop: `today-desktop.jpg`, `punjab-desktop.jpg`, `diaspora-desktop.jpg`,
  `calendar-desktop.jpg`, `calendar-event-desktop.jpg`, `history-desktop.jpg`,
  `gurbani-desktop.jpg`, `article-desktop.jpg`, `discussions-off-desktop.jpg`
- Phone: `today-mobile.jpg`, `calendar-mobile.jpg`, `diaspora-mobile.jpg`

The headless browser used for these picked up dark mode. Discussions can only
be pictured in their "coming soon" state until a Supabase project exists.
