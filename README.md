# Ascend: personal fitness, nutrition & performance

One connected app for training, nutrition, hydration, recovery, habits, Apple Health, daily check-ins and phone reminders. Everything runs on free plans; no paid services or AI APIs.
Built in stages; this README tracks what works today and what is next.

## Status

| Stage | Scope | State |
|---|---|---|
| 1 | Stack, design system, themes, navigation, dashboard, storage, accounts | **Done** |
| 2A | Training: workout logger, routines, exercise library, PRs, strength charts, cardio, calendar | **Done** |
| 2B | Nutrition: food database search, gram calculator, food log, saved foods/meals, my food list, grocery list, meal planning | Done |
| 3 | Apple Health via an iPhone Shortcut (daily steps, active energy, exercise minutes, resting HR, HRV) | Done |
| 4 | Progress, photos, body composition, recovery, habit calendar | Done |
| 5 | Check-ins, notifications | Done (notifications need the setup below) |
| 6 | Weekly/monthly reports (Apple Watch app skipped: it needs a paid Apple developer account) | Done |
| 7 | Full testing & refinement | Done |

**Working in Stage 1:** onboarding, Midnight/Blue and Blue/White themes (+ match-device), sidebar (desktop) / bottom nav (mobile),
customisable dashboard (show/hide/reorder cards), water tracking (quick-add sizes, custom amounts, undo, delete, 7-day trend),
habits (create/rename/reorder/delete, daily check-off), sleep & recovery check-ins (hours, quality, energy, soreness, notes),
weekly consistency grid, goals and units, reminder schedule,
JSON export/restore, delete-all, optional cloud sign-in + sync.

**Working in Stage 2A:** strength workout logger (sets × reps × weight, previous performance beside every exercise,
one-tap repeat of last session, edit/delete any workout), routines/splits with planned weekdays, 75-exercise library
(search, filter by muscle/type/equipment, favourites, custom exercises with optional demo link), automatic PR detection,
strength charts (est. 1RM / top set / volume, 7D–All), cardio logging (running, walking, cycling, custom) with pace,
HR and period-over-period comparison, weekly distance, training calendar (done + planned), full history.

**Working in Stage 2B:** food search over USDA FoodData Central (whole/generic foods first, packaged products separately),
any-amount gram calculator with live calories and macros (or pick a serving), food log by meal with edit/delete, copy
yesterday's meal, saved meals, custom foods (per serving or per 100 g), "My food list" (starts empty; only you fill it),
ingredient lists shown for packaged foods, weekly meal planner (only from your food list) → grocery list by aisle with check-off and reusable lists,
daily totals against your optional targets and weekly averages.

**Working in Stage 4:** Progress section with Trends (workout frequency, strength, cardio distance, sleep, nutrition
and hydration consistency, body weight / body-fat; 7D–All), optional body check-ins (weight, body-fat and muscle
estimates, seven tape measurements, notes; one per day, edit/delete), private progress photos (organised by week,
pose filter, side-by-side compare, edit date/pose/note, save to device, delete; never analysed), Recovery (sleep
check-ins for any morning, sleep/feel/resting HR/HRV charts, sleep vs training comparison once there's enough data),
Habits (weekly grid with back-fill, monthly calendar, streaks, 30-day consistency, milestone celebrations), and a
Progress dashboard card. Optional sleep total from the Apple Health Shortcut.

**Working in Stage 5:** optional daily check-ins (mood, energy, stress, focus, note) with a history page, a
dashboard "Today" card that shows your check-in and highlights computed from your own logs with plain rules
(workouts this week vs goal, best habit streak, water today), and phone push notifications for reminders (check-in,
workout, water, meals, grocery, motivation, weekly review, wind-down) with per-reminder times, days and on/off,
several per type, max 8 a day. The AI coach was removed so nothing in the app can incur charges. The personal WHY
section was removed at the user's request.

**Working in Stage 6:** Progress → Reports, a weekly (Monday–Sunday) or monthly report for any past period, each
compared with the period before: training (workouts, time, strength volume, cardio distance, personal records),
nutrition (days logged, average calories/protein on logged days), water, sleep, Apple Health activity, habits,
check-ins and body changes. Sections with no data are hidden, and highlights only call out what went well. Share
sends a plain-text summary; Print / PDF uses paper-friendly colours. The weekly-review notification opens it.

**Stage 7 (testing & refinement):** every screen checked on phone and desktop in both themes with automated
accessibility checks (axe, WCAG 2 AA): no errors, no sideways scrolling, no violations. Fixes: colour contrast
(separate red for text vs. buttons), page headings for screen readers, larger-text layouts on small iPhones, settings
changes that could undo each other when tapped quickly, a stale Reminders note, sleep average now includes Apple
Health nights, restoring a backup now survives an earlier deletion, clearer message for a wrong backup file.
Tested with a year of data (~7,500 records): every screen ready in under 0.4 s. Offline use, export → delete →
restore, unit switching and push sending were tested. Security: database rules reviewed, no secrets in the repo or
its history, and security headers added (Content-Security-Policy, no framing, nosniff, referrer policy). Everyday
instructions and an on-phone checklist are in [GUIDE.md](GUIDE.md).

**Apple Watch:** a native watch app needs Xcode on a Mac and a paid Apple Developer account, so it is not built.
Free paths already cover the Watch: Ascend notifications show on the Watch automatically, and steps, active energy,
exercise minutes, heart rate and sleep recorded by the Watch reach Ascend through Apple Health and the Shortcut.

**Honestly not working until configured:** notifications need `VAPID_PRIVATE_KEY` and the `0004` database update
(see below). Without them the app says so plainly.

## Architecture

```
            ┌─────────────────────────── one React + TypeScript codebase ───────────────────────────┐
            │                                                                                       │
 Desktop / laptop browser          iPhone home-screen PWA            iPhone native app (Capacitor, Stage 3)
            │                                │                                │  + HealthKit plugin (Swift)
            └───────────── IndexedDB (Dexie) local-first store on each device ┘          │
                                         │   ▲                                           │ writes Apple Health
                               sync.ts   ▼   │  (when signed in)                         │ records locally,
                         Supabase: Auth · Postgres `records` (RLS) · private Storage     │ then they sync
                                         ▲                                               │
                                         └──── Vercel functions: food search, push sender (hold server keys)
```

- **Frontend:** React 19, TypeScript, Vite, Tailwind v4 (theme tokens as CSS variables), lucide icons,
  Inter + Manrope bundled locally (no Google requests), Recharts for the trend charts in later stages.
- **Storage:** IndexedDB via Dexie is the source of truth on each device: instant, offline, persistent.
  All writes go through `save()`/`remove()` in `src/lib/db.ts`, which stamp `updatedAt` and record deletions.
- **Cloud (optional):** Supabase Auth (email + password) and one `records` table. Row-level security restricts every row to its owner.
  Sync is two-way and last-write-wins. The pull cursor is a server-side timestamp, so device clock drift can't lose changes.
- **De-duplication:** Apple Health rows will use ids derived from HealthKit UUIDs (`hk_<uuid>`), and habit logs use
  `<habitId>_<date>`, so re-imports and multiple devices converge on one record.
- **Units:** stored metric, converted for display.

### Why this stack
HealthKit is only reachable from native iOS code. A web-first codebase wrapped with **Capacitor** gives:
the full desktop experience, an installable phone app today (PWA), and a real App-Store-style iOS app
later that runs the *same* UI plus a native HealthKit bridge, with no second app to maintain. The Apple Watch companion
(Stage 6) must be SwiftUI/watchOS regardless of stack; it shares data via the iOS app.

## Run locally

```bash
npm install
```
```bash
npm run dev
```
Open http://localhost:5173.

## Put it on your phone (now)

The app is a Progressive Web App. Deploy the `dist/` folder to any HTTPS static host (Vercel, Netlify and Cloudflare Pages
all have free tiers). For example, with Vercel:

```bash
npm run build
```
```bash
npx vercel deploy dist --prod
```

Then on iPhone open the URL in **Safari → Share → Add to Home Screen**. Ascend opens full-screen with its own icon and works offline.
Note: data in a home-screen app lives on that phone. Turn on cloud sync (below) to share it with your computer.

## Cloud sync setup

The deployed app is already pointed at the project's Supabase instance (`.env.production`; the publishable key is public by design).
One-time steps in the Supabase dashboard:

1. **SQL Editor → New query →** paste all of `supabase/migrations/0001_init.sql` → **Run**. This also creates the
   private `progress-photos` storage bucket and its owner-only policies.
2. **Authentication → URL Configuration:** set **Site URL** to the Vercel URL and add it under **Redirect URLs**,
   so confirmation emails link back to the live app.
3. Sign up in the app under **Profile → Account & sync**, confirm the email, sign in.

Never put a secret / `service_role` key in this repository.

## Server functions (Vercel → Settings → Environment Variables)

| Variable | Needed for | Notes |
|---|---|---|
| `USDA_API_KEY` | Food search (`api/food-search.ts`) | Free at fdc.nal.usda.gov/api-key-signup. If it is missing or rejected, the shared, heavily rate-limited `DEMO_KEY` is used. |
| `VAPID_PRIVATE_KEY` | Notifications (`api/push-send.ts`) | Private half of the Web Push key pair whose public half is `VITE_VAPID_PUBLIC_KEY` in `.env.production`. Never commit it. |

Redeploy after changing variables. The key lives only on the server; the browser never sees it.

## Apple Health (Stage 3)

A website can't read HealthKit, and a native app needs a Mac and a developer account, so Ascend uses an iPhone
Shortcut instead:

1. Run `supabase/migrations/0002_health_shortcut.sql` once in the Supabase SQL editor (Database mode).
2. In Ascend: **Profile → Apple Health → Create connection code** (requires being signed in). Only a SHA-256 hash of
   the code is stored; creating a new code invalidates the old one.
3. The Shortcut reads today's totals with *Find Health Samples* and POSTs them to
   `<SUPABASE_URL>/rest/v1/rpc/ingest_health` with the `apikey` header (the public publishable key) and a JSON body:
   `token, day (yyyy-MM-dd), steps, active_kcal, exercise_min, resting_hr, hrv_ms` (all metrics optional).
4. `ingest_health` (security definer) resolves the owner from the code, validates the date and value ranges and
   upserts `healthDaily` rows with ids `hk_<day>_<metric>`, so re-sending a day updates it instead of duplicating.
   The app pulls them through normal sync. Values are labelled "Apple Health" and never estimated.
5. A Personal Automation runs the Shortcut a few times a day. Health data is unreadable while the iPhone is locked,
   so a run that happens while locked is simply skipped.

**Sleep (optional, Stage 4):** run `supabase/migrations/0003_health_sleep.sql`, then add a `sleep_hours` Number
field to the Shortcut's JSON body. It's stored as `hk_<day>_sleep_hours`, dated the morning you woke up. A manual
sleep check-in for the same morning always wins, and a new check-in is pre-filled from it.

A native HealthKit app (Capacitor + Xcode) remains possible later for workouts and sleep stages.

## Notifications (Stage 5)

1. Run `supabase/migrations/0004_push_notifications.sql` once in the Supabase SQL editor. It enables `pg_cron` and
   `pg_net`, creates the push subscription/schedule tables and a random server secret, and schedules `push_tick()`
   every 5 minutes.
2. Set `VAPID_PRIVATE_KEY` in Vercel and redeploy.

All of this fits the free plans (Supabase Free, Vercel Hobby). Free plans don't bill for overages; at worst a
service pauses. Check-ins are stored like other records (on device, synced privately).

**Notifications:** iPhone delivers Web Push to home-screen apps on iOS 16.4+. Turning notifications on (Profile →
Reminders & notifications) subscribes the device and uploads the reminder schedule and time zone. Every 5 minutes
the database finds reminders due in local time (sent once per day each, max 8 per day) and posts them to
`/api/push-send` with the secret from `app_config`; the function checks the secret with `push_check_secret`, signs
with the VAPID key and removes subscriptions the push service reports as expired.

## Progress photos

Images are re-encoded on the device (max 1600 px JPEG + 480 px thumbnail), which also strips EXIF/GPS metadata. They
live in a local IndexedDB table (`photoBlobs`, never synced as records). When signed in, each sync first uploads
pending photos to the private `progress-photos` bucket at `<user id>/<photo id>.jpg` (storage policies allow only the
owner), then syncs the small metadata record. Other devices download and cache images on view. Deleting a photo
removes the cloud files too (retried on the next sync if offline); **Delete cloud data** also empties the user's folder.

## Project layout

```
src/lib/          db (Dexie schema), settings, sync, auth, backup, dates, units
src/components/   Layout (sidebar / bottom nav), ui primitives
src/features/     water, sleep, habits, dashboard cards, training, nutrition, health, progress, checkin
src/pages/        Dashboard, Profile, Why, Onboarding, Upcoming (stage placeholders)
supabase/         SQL migration
```
