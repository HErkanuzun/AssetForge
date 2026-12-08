# Accounts and privacy

When a build of AssetForge is connected to an account server, it opens on a sign-in screen. **Sign up free**,
sign in, or choose **Try it free without an account** to look around first. A free account has no limits: it
backs up your projects so you can open them on another computer, and lets the
[web version](#use-assetforge-in-the-browser) send production to your desktop. Your files stay on your computer.

Builds made from the source code without an account server (`account.config.json` empty) never ask for an
account.

## Create an account and sign in

1. Open AssetForge and choose **Sign up**. Enter your name, email address and a password of at least 8
   characters.
2. We email you a **6-digit code**. Type it in and you are in. If the email has a link instead of a code,
   right-click the link, copy its address and paste it into the code box. (Already clicked it? Come back and
   press **I clicked the link in the email, sign me in**.) No email? Check the spam folder or choose
   **Send the code again**.
3. Next time AssetForge opens straight away: the session is stored on this computer, encrypted with Windows.

**Forgot password**: choose **Forgot password** on the sign-in screen, enter the code from the email (or paste
the email's link the same way) and pick a new password.

**No internet**: once signed in, AssetForge keeps opening for **14 days** without reaching the account server.
After that it asks you to connect and sign in again.

**Settings → My account** changes your name, password, usage sharing and cloud backup, signs you out or deletes
the account.

## Use AssetForge without an account

Choose **Try it free without an account** on the sign-in screen. Every page and studio opens and you can edit
and save your project, set up Unreal, ComfyUI and your tools as much as you like. **AI requests and starting
production are free 10 times**: each Workshop or assistant message, each AI fill-in or generation in a studio,
and each production you start (however many assets it has) uses one try. A request that fails does not count.
Next time AssetForge opens straight away.

- The bar at the top shows how many tries are left; click it to sign up. When they run out, AssetForge asks
  you to **Sign up free** (or sign in) to carry on without limits. Nothing you made is lost: browsing, editing
  and saving stay open.
- The count of tries is kept only on this computer and is never sent.
- Your projects live only on this computer. To back them up, open **Settings → My account** and choose
  **Sign up free** (or **I have an account, sign in**). Your projects stay where they are and are uploaded once
  you are signed in. After your first finished production AssetForge reminds you once; close the card and it
  does not come back.
- Without an account only an anonymous count of this install is sent (see [Privacy](#privacy)).
- Signing out of an account brings back the sign-in screen, with the same choice.

## First-run questions

The first time the app opens (with or without an account) it asks four short questions: what you will use
AssetForge for, how big your team is, your studio or team name, and where you heard about it. Every question
is optional and **Skip** closes the window. The answers are stored with this install's random id, never with
your name, email or account, and help decide what to improve first.

## Cloud backup

While **Back up my projects and preferences to my account** is on (Settings → My account, on by default), the
open project is uploaded a few seconds after each save, and AssetForge checks for changes when you sign in, when
you switch projects and every few minutes.

- **What is uploaded:** the project file (Project Bible, asset list, pipelines, game design, world, game data,
  release settings) and your preferences (language, model, commercial mode, concurrency, search and update
  choices).
- **What is never uploaded:** API keys and tokens (fields named like `api_key`, `token`, `secret`, `password`,
  values that look like keys, `Authorization` header lines), folder paths, server addresses, embedded files
  (`data:` content), generated models, images, sounds and the Unreal project. The card shows how many private
  fields were left out; they stay in the project on your computer.
- **Another computer:** sign in with the same account, open **Settings → My account → Projects in the cloud**
  and choose **Download** on a project. Pick an empty folder; it opens there and stays linked to the same cloud
  copy. Preferences come over once, on the first sign-in on that computer.
- **Reinstalled or moved?** The project folder keeps a small `.forge-cloud.json` file with the cloud copy's id,
  so after a reinstall the same folder links back to the same cloud project (both sides are merged). A copied
  folder becomes a separate cloud project. Delete the file to unlink a folder.
- **Changes in two places:** if the cloud copy changed since this computer last synced, the two are merged
  (different assets, pipelines and sections are kept from both sides; when both changed the same field, this
  computer wins). **Sync now** does it straight away.
- **Limits:** up to 50 projects per account and 4 MB per project file.
- **Delete from the cloud** (the bin icon) removes only the cloud copy. With backup on, the open project is
  uploaded again on its next save.
- **Turn it off** and nothing more is uploaded; what is already in the cloud stays until you delete it or your
  account.

## Use AssetForge in the browser

Open **[herkanuzun.github.io/AssetForge/app/](https://herkanuzun.github.io/AssetForge/app/)** in any browser
(a phone, a tablet, a Mac, Linux or another PC): nothing to install. It edits **Game Design, Story Room, World,
Game Data, Project Bible** and **Pipelines**. The other pages (Queue, Library and the studios) are in the menu
too, marked with a screen icon: they run in the desktop app, and opening one shows what it does. The
[home page](https://herkanuzun.github.io/AssetForge/) has the same link and the Windows download.

It opens on **Start**, a welcome page with three coloured lanes: what works in your browser right away, what a
free account opens (marked with an amber lock while you try it without one) and what runs in the desktop app.
The menu uses the same colours, with a short legend at the bottom.

- **With an account** it edits your cloud projects. Changes are saved to your account as you type, and a
  desktop with the same account picks them up within a few minutes (changes made in both places are merged).
- **Without an account** (**Try it free without an account** on the sign-in screen) your project is kept in
  that browser only and nothing is sent to the server: one project while you try it. Clearing the browser's
  site data deletes it. **Sign up free** later (the top bar, Settings or the project picker) and it moves to
  your account and opens in the cloud. Projects that don't fit (more than 50, or larger than 4 MB) stay in the
  browser.
- Click the project name at the top to open another project, start a new one or delete one.
- **Settings** has your account, password, usage sharing and interface language.
- Production runs on your desktop: see [Produce on your desktop from the web](#produce-on-your-desktop-from-the-web).
  Filling sections with AI, the Library, Animation and Release need files and tools on a computer, so they stay
  in the desktop app. Their buttons say so.
- Your session is kept in that browser. **Sign out** on shared computers.

## Produce on your desktop from the web

Production needs Blender, Unreal, local models and room for the files, so it always happens in AssetForge on a
computer. The web version sends it there:

1. Install AssetForge on your Windows computer and sign in with the same account. Leave it open (minimized is
   fine).
2. In the browser, open **Pipelines**, choose a pipeline and press **Produce on desktop**. Pick the assets
   (up to 50 at a time) and press **Send to desktop**. The window shows which computer will do it: one that is
   on starts within seconds; one that is off picks the queue up when AssetForge opens.
3. The desktop downloads the project if it isn't on that computer yet (into **Documents/AssetForge/**, named
   after the project) or first takes the latest changes from the cloud, then produces it like any other job:
   you see it in its **Jobs** page and get a notification. The files are saved in that project folder.
4. When it finishes, the assets are marked as produced and the project goes back to the cloud, so the web
   version shows it. The **Jobs sent to a desktop** list on the Pipelines page (and in **Settings → My
   account**) shows each job's status and how many assets are done.

- A job still in the queue can be cancelled from the web. A job that has started is stopped on the desktop's
  **Jobs** page.
- The desktop works through web jobs one at a time, next to its own queue and with its own settings, keys and
  budgets.
- **Turn it off** on a computer with **Settings → My account → Run production from the web on this computer**.
  With cloud backup off, the computer doesn't talk to the job queue at all.
- Only the job (project, pipeline and asset ids) and its status go through the server, with a short summary
  (asset names and how many finished). Models, images, sounds and folder paths never do.
- Without an account the web version can't send jobs: the desktop has to know whose jobs to take.


## Privacy

| Stored with your account | When |
|---|---|
| Email address, name | At sign-up |
| Sign-up time, last time the app was open, number of times it was opened, days it was open | Each start and once a day while open |
| AssetForge version, Windows version, interface language | Each start |
| Which pages you open (page name and time only) | Only if you turn on **Share which pages I open** (off by default) |
| Your project files and preferences, without keys, tokens, paths or media | While **cloud backup** is on (on by default); see [Cloud backup](#cloud-backup) |
| Each signed-in desktop: a random id, the computer's name, AssetForge version, Windows version, whether it takes web jobs, when it was last online | Every 15 seconds while signed in with cloud backup on; deleted after 90 days offline |
| Jobs sent from the web: project, pipeline, asset ids, which computer took it, status and a short summary (asset names, how many finished) | When you send one; deleted after 30 days |

| Stored for this install, with or without an account (not linked to the account) | When |
|---|---|
| A random install id, AssetForge version, Windows version, interface language, whether it is signed in, first and last time it was open | Each start and once a day, unless you turn off **Count this install** |
| Your first-run answers: what you use it for, team size, studio or team name, where you heard of it | Only if you fill them in |

How many free tries are left without an account is kept on this computer only (in `install.json`) and never
sent.

**Never sent:** API keys, tokens, folder paths, files on your computer, generated models, images and sounds,
assistant chats and prompts you type into AI boxes.

Only you can read your cloud projects: every request goes through a database function that touches the
caller's own rows only. The maintainer's admins can see their size and count in Supabase.

- **Usage sharing** can be turned on or off any time in **Settings → My account**. Turning it off also deletes
  your past page records.
- **Count this install** (Settings → My account, on by default) can be turned off any time. Turning it off
  deletes this install's record and first-run answers from the server and gives the install a new random id.
  An install that has not opened for 13 months is deleted by itself. Your network address is never stored: to
  stop one network from flooding the count, only a hash of it is kept for a day.
- **Delete account** (Settings → My account) removes your account and all its records from the server,
  including the cloud copies of your projects and preferences. Project folders on your computer stay.
- The data is stored in the maintainer's [Supabase](https://supabase.com) project and is only visible to its
  admins. It is not sold or shared.
- The session on your computer is encrypted with Windows (the same protection as the API keys).
- The sign-in screen downloads its announcements and plans from the documentation site (`news.json` on GitHub
  Pages) at most every 6 hours. The request carries nothing about you: no account, no cookies, no version.

## Set up the account server (maintainers)

Accounts use a free Supabase project: sign-up with email, the codes, password reset and the database. The
app talks to it directly, so there is no server of your own to run.

1. Create a project at [supabase.com](https://supabase.com) (the free plan is enough).
2. **SQL Editor** → paste and run [`server/accounts.sql`](../../server/accounts.sql). It creates the
   `af_profiles` and `af_usage` tables and the functions the app calls. Running it again is safe. The tables
   cannot be read or written directly: every call goes through a function that only touches the caller's own
   record, and only admins can list users.
   Then run [`server/cloud.sql`](../../server/cloud.sql) the same way: it adds `af_projects` and
   `af_user_settings` for cloud backup, with the same rules (each person reaches only their own rows). Until it
   runs, the app's cloud card says "Cloud storage is not set up on the server".
   Then run [`server/guests.sql`](../../server/guests.sql): the anonymous install count and first-run answers.
   Its tables sit in the private `af_private` schema, which the app cannot read at all; the app can only add
   its own install through three limited functions (at most 20 new installs a day from one network, 5000 in
   all), and only admins can read the summary.
   Then run [`server/remote.sql`](../../server/remote.sql): `af_devices` and `af_remote_jobs`, so the web version
   can send production to a desktop. Each person reaches only their own computers and jobs; a job can only be
   taken by one of the sender's own computers, and at most 20 can wait at a time. Until it runs, the desktop
   stays quiet and the web version says "Sending work to a desktop is not set up on the server".
3. **Authentication → Sign In / Providers → Email**: on. Leave **Confirm email** on so people verify their
   address with a code.
4. **Authentication → Emails → SMTP Settings**: set up your own email sender. Supabase's built-in sender only
   delivers to your project's team members and a few emails per hour: anyone else gets "The account server
   cannot send email to this address yet" at sign-up. Until then you can turn **Confirm email** off: people
   are in right after signing up, but nobody checks that the address is theirs, and password reset still
   needs email. With [Brevo](https://www.brevo.com) (free plan: 300 emails a day):
   1. In Brevo, **Senders, Domains & Dedicated IPs → Senders → Add a sender**: name `AssetForge` and the
      address emails come from. Brevo sends a code to that address to confirm it. An address on your own
      domain (with the domain authenticated under **Domains**) lands in spam less often than a free mailbox.
   2. **SMTP & API → SMTP → Generate a new SMTP key**. Keep the key to yourself: it can send email as you.
   3. In Supabase, turn on **Enable custom SMTP** and fill in: sender email = the address from step 1, sender
      name `AssetForge`, host `smtp-relay.brevo.com`, port `587`, username = the **Login** shown on Brevo's
      SMTP page (it ends in `@smtp-brevo.com`), password = the SMTP key.
   4. **Authentication → Rate Limits**: the email limit starts at 30 an hour; raise it if many people sign up
      at once. Keep it well under your daily quota (with Brevo's 300 a day, 50 an hour leaves room).
   5. So that one person can't use up the quota with throwaway accounts, run
      [`server/signup-limit.sql`](../../server/signup-limit.sql) in the **SQL Editor**, then under
      **Authentication → Auth Hooks → Before User Created** choose **Postgres** and the function
      `public.af_before_user_created`. Each network can then open at most 5 accounts a day (change
      `max_per_day` in the file and run it again for another number). The address is kept only as a hash and
      deleted after a day; on IPv6 the count is per /64 block, because one connection can switch addresses
      inside it. People behind one shared address (a school, an office) share the 5 too.
5. **Authentication → Emails → Templates** (editable once your own sender is set up): paste
   [`server/email/confirm-signup.html`](../../server/email/confirm-signup.html) into **Confirm signup** and
   [`server/email/reset-password.html`](../../server/email/reset-password.html) into **Reset password**
   (the subject line is in the comment at the top of each file). They show the 6-digit code in Turkish and
   English, with the link underneath for anyone who prefers to paste it. Under **Security** turn on
   **Password changed** and paste [`server/email/password-changed.html`](../../server/email/password-changed.html):
   it warns people when their password changes, so they notice if it wasn't them. The logo in the emails
   loads from this repository on GitHub. With Supabase's default link-only
   emails people paste the link into the code box instead, which works but is clumsier.
6. **Project Settings → API Keys**: copy the **Project URL** and the **Publishable key** (`sb_publishable_…`,
   or the legacy `anon` key). Never use the **secret** / `service_role` key: anything built into the app can be
   read by anyone, and that key opens the whole database. The setup command and the app refuse it.
7. Connect the build:

   ```
   npm run account:setup -- https://<project>.supabase.co sb_publishable_...
   ```

   It checks the address, the key, the sign-up settings and that the SQL ran, then writes
   `account.config.json`. Commit it; every build from then on asks for an account (`npm run dev` too).
8. Sign up in the app first: **the first account becomes the admin** by itself. To make someone else an admin
   later, in **SQL Editor**:

   ```sql
   update public.af_profiles set role = 'admin' where email = 'them@example.com';
   ```

   They see it after the next start. **Settings → My account → Users** lists everyone: when they joined, when they were last
   seen, version, opens, active days in the last 30 days and the most viewed pages, with search and CSV copy.
   **Installs and first-run questions** above it counts installs with and without an account, guests who later
   signed up, installs open in the last week, versions, and the first-run answers with the studio names people
   entered.
   The same data is in Supabase → **Table Editor** (`af_profiles`, `af_usage`, `af_projects`,
   `af_user_settings`).

**Remove someone's access**: Supabase → **Authentication → Users** → delete the user. Their app asks for
sign-in at the next start or within an hour.

**Free plan pause**: Supabase pauses a free project after a week without any requests. While people use
AssetForge it stays awake. If it is paused, signed-in people keep working offline for 14 days; restore the
project from the Supabase dashboard.

**Turn accounts off**: `npm run account:setup -- --off`, then build.

## Announcements and plans on the sign-in screen (maintainers)

The left half of the sign-in screen shows what AssetForge does, a rotating set of announcements and the
membership plans. They come from [`docs/news.json`](../news.json), which the documentation site publishes at
`https://herkanuzun.github.io/AssetForge/news.json`; edit the file and push to `main`, and installed apps pick
it up within 6 hours, without an update. Without internet the app shows the last copy it downloaded, or a
built-in set.

```json
{
  "items": [
    {
      "id": "spring-sale",
      "kind": "promo",
      "title": { "tr": "Bahar kampanyası", "en": "Spring offer" },
      "body": { "tr": "…", "en": "…" },
      "url": "https://example.com/offer",
      "cta": { "tr": "İncele", "en": "See the offer" },
      "from": "2027-03-01",
      "until": "2027-03-31"
    }
  ],
  "plans": [
    {
      "id": "pro",
      "name": "Pro",
      "price": { "tr": "Yakında", "en": "Coming soon" },
      "note": { "tr": "…", "en": "…" },
      "features": [{ "tr": "…", "en": "…" }],
      "highlight": false,
      "url": "https://example.com/pro",
      "cta": { "tr": "Haber ver", "en": "Notify me" }
    }
  ]
}
```

- `kind`: `news` (New), `promo` (Offer), `event` (Event) or `tip` (Tip). Any text can be a plain string or
  `{ "tr": …, "en": … }`.
- Plain text only, no HTML. Links must be `https://` and open in the browser.
- `from` / `until` (YYYY-MM-DD, inclusive) schedule an announcement. At most 8 announcements and 4 plans are
  shown; longer texts are cut (title 90, body 320 characters).
- `FORGE_NEWS_URL=<url>` points a development build at another feed, `FORGE_NEWS_URL=off` turns it off.

## Host the web version (maintainers)

The web version is a static site that talks to the same Supabase project directly; there is no server to run.
This repository's **Docs** workflow already builds it into the documentation site at `/app/`, next to the home
page (`scripts/landing.mjs`), on every push to `main` that touches the docs or the interface.

To host it somewhere else:

1. Run `server/cloud.sql` and `server/remote.sql` (see above) so projects can be stored and sent to a desktop.
2. Build it: `npm run build:cloud`. The site is written to `out/cloud` (an `index.html` and an `assets`
   folder; links are relative, so it works from any path). It uses the address and publishable key in
   `account.config.json`, and its content security policy only allows connections to that address.
3. Put `out/cloud` on any static host (Cloudflare Pages, Netlify, Vercel, GitHub Pages, your own web server).
4. In Supabase → **Authentication → URL Configuration**, set **Site URL** to the site's address so the links in
   emails point there.

`npm run dev:cloud` serves it locally at `http://localhost:5190` while you work on it.
