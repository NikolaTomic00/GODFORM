# ASCENSION

Mobile-first workout tracker inspired by the focused logging flow of Strong, reimagined with a dark Olympus theme.

## Run locally

The app requires Supabase. For a new installation, apply
[`202612220001_ascension.sql`](supabase/migrations/202612220001_ascension.sql)
once in the Supabase SQL Editor, enable email authentication and allow the app URL
as a confirmation redirect. Set the two variables from [.env.example](.env.example)
in `.env.local` or the build environment. Use only the publishable key.
Apply migrations in filename order. Existing installations must also apply
[`202612230001_custom_exercises.sql`](supabase/migrations/202612230001_custom_exercises.sql)
before deploying the custom exercise UI. This adds a personal exercise library without changing existing workouts.

```bash
npm install
npm run dev
```

Sign up with email and password. Confirm the email if prompted and sign in.
Supabase Auth remembers the session in IndexedDB on this browser.
Use Profile to set a nickname or sign out. In a normal browser tab, keep the
tab open until Supabase confirms edits.

## Install on iPhone

Open the HTTPS site in Safari, choose Share → Add to Home Screen, enable
Open as Web App if offered, then tap Add. Launch ASCENSION from its icon
and sign in online first. The production service worker caches public assets.
The installed app also keeps an account-specific IndexedDB copy on this device.
Pending edits retry when the app is open and connectivity returns. Wait for
sync before switching devices or clearing site data. An expired session may
require reconnecting. Signing out removes the local workout copy.

## Tests

Run `npm test` to check the SQL migration with an isolated in-memory Postgres
database, row ownership, save retries and exercise history.

## Production build

```bash
npm run build
```

