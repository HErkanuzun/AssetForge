# Accounts and privacy

When a build of AssetForge is connected to an account server, it asks you to create a free account and sign
in before the app opens. The account lets the maintainer see how many people use AssetForge and which version
they run. Your projects stay on your computer.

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

**Settings → My account** changes your name, password and usage sharing, signs you out or deletes the account.

## Privacy

| Stored with your account | When |
|---|---|
| Email address, name | At sign-up |
| Sign-up time, last time the app was open, number of times it was opened, days it was open | Each start and once a day while open |
| AssetForge version, Windows version, interface language | Each start |
| Which pages you open (page name and time only) | Only if you turn on **Share which pages I open** (off by default) |

**Never sent:** your projects, files, prompts, generated assets, chats, API keys and anything you type into
the app.

- **Usage sharing** can be turned on or off any time in **Settings → My account**. Turning it off also deletes
  your past page records.
- **Delete account** (Settings → My account) removes your account and all its records from the server. Your
  projects stay on your computer.
- The data is stored in the maintainer's [Supabase](https://supabase.com) project and is only visible to its
  admins. It is not sold or shared.
- The session on your computer is encrypted with Windows (the same protection as the API keys).

## Set up the account server (maintainers)

Accounts use a free Supabase project: sign-up with email, the codes, password reset and the database. The
app talks to it directly, so there is no server of your own to run.

1. Create a project at [supabase.com](https://supabase.com) (the free plan is enough).
2. **SQL Editor** → paste and run [`server/accounts.sql`](../../server/accounts.sql). It creates the
   `af_profiles` and `af_usage` tables and the functions the app calls. Running it again is safe. The tables
   cannot be read or written directly: every call goes through a function that only touches the caller's own
   record, and only admins can list users.
3. **Authentication → Sign In / Providers → Email**: on. Leave **Confirm email** on so people verify their
   address with a code.
4. **Authentication → Emails → SMTP Settings**: set up your own email sender (for example Resend, Brevo or a
   Gmail app password). Supabase's built-in sender only delivers to your project's team members and a few
   emails per hour: anyone else gets "The account server cannot send email to this address yet" at sign-up.
   Until then you can turn **Confirm email** off: people are in right after signing up, but nobody checks
   that the address is theirs, and password reset still needs email.
5. **Authentication → Emails → Templates** (editable once your own sender is set up): in **Confirm signup**
   and **Reset password**, add the code, for example `Your AssetForge code: {{ .Token }}`. With the default
   link-only emails people paste the link into the code box instead, which works but is clumsier.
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
   The same data is in Supabase → **Table Editor** (`af_profiles`, `af_usage`).

**Remove someone's access**: Supabase → **Authentication → Users** → delete the user. Their app asks for
sign-in at the next start or within an hour.

**Free plan pause**: Supabase pauses a free project after a week without any requests. While people use
AssetForge it stays awake. If it is paused, signed-in people keep working offline for 14 days; restore the
project from the Supabase dashboard.

**Turn accounts off**: `npm run account:setup -- --off`, then build.
