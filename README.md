# Ascend: personal fitness, nutrition & performance

One connected app for training, nutrition, hydration, recovery, habits, Apple Health and an AI accountability coach.
Built in stages; this README tracks what works today and what is next.

## Status

| Stage | Scope | State |
|---|---|---|
| 1 | Stack, design system, themes, navigation, dashboard, storage, accounts | **Done** |
| 2A | Training: workout logger, routines, exercise library, PRs, strength charts, cardio, calendar | **Done** |
| 2B | Nutrition: food database search, gram calculator, food log, saved foods/meals, my food list, label check (AI), grocery list, meal planning | Done |
| 3 | Apple Health / HealthKit via native iOS app | Planned |
| 4 | Progress, photos, body composition, recovery, habit calendar | Planned |
| 5 | AI Coach, check-ins, notifications | Planned |
| 6 | Weekly/monthly reports, Apple Watch companion | Planned |
| 7 | Full testing & refinement | Planned |

**Working in Stage 1:** onboarding, Black/Red and Blue/White themes (+ match-device), sidebar (desktop) / bottom nav (mobile),
customisable dashboard (show/hide/reorder cards), water tracking (quick-add sizes, custom amounts, undo, delete, 7-day trend),
habits (create/rename/reorder/delete, daily check-off), sleep & recovery check-ins (hours, quality, energy, soreness, notes),
weekly consistency grid, My WHY (autosaves; feeds the daily focus card), goals and units, reminder schedule,
JSON export/restore, delete-all, optional cloud sign-in + sync.

**Working in Stage 2A:** strength workout logger (sets × reps × weight, previous performance beside every exercise,
one-tap repeat of last session, edit/delete any workout), routines/splits with planned weekdays, 75-exercise library
(search, filter by muscle/type/equipment, favourites, custom exercises with optional demo link), automatic PR detection,
strength charts (est. 1RM / top set / volume, 7D–All), cardio logging (running, walking, cycling, custom) with pace,
HR and period-over-period comparison, weekly distance, training calendar (done + planned), full history.

**Working in Stage 2B:** food search over USDA FoodData Central (whole/generic foods first, packaged products separately),
any-amount gram calculator with live calories and macros (or pick a serving), food log by meal with edit/delete, copy
yesterday's meal, saved meals, custom foods (per serving or per 100 g), "My food list" (starts empty; only you fill it),
label check (photo → Claude explains each ingredient and reads the nutrition panel; also works on a database item's
ingredient list), weekly meal planner (only from your food list) → grocery list by aisle with check-off and reusable lists,
daily totals against your optional targets and weekly averages.

**Honestly not working yet:** Apple Health (Stage 3), AI Coach replies (Stage 5), notification delivery (Stage 5).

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
                                         └──── Edge Function: AI Coach (Stage 5, holds the AI API key)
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

1. **SQL Editor → New query →** paste all of `supabase/migrations/0001_init.sql` → **Run**.
2. **Authentication → URL Configuration:** set **Site URL** to the Vercel URL and add it under **Redirect URLs**,
   so confirmation emails link back to the live app.
3. Sign up in the app under **Profile → Account & sync**, confirm the email, sign in.

Never put a secret / `service_role` key in this repository.

## Server functions (Vercel → Settings → Environment Variables)

| Variable | Needed for | Notes |
|---|---|---|
| `USDA_API_KEY` | Food search (`api/food-search.ts`) | Free at fdc.nal.usda.gov/api-key-signup. Without it the shared `DEMO_KEY` is used, which is heavily rate-limited. |
| `ANTHROPIC_API_KEY` | Label check (`api/analyze-label.ts`) | From console.anthropic.com. Billed per use. |
| `ALLOWED_EMAILS` | Label check | Comma-separated Ascend sign-in emails allowed to use it. If empty, label check is off. |

Redeploy after changing variables. Keys live only on the server; the browser never sees them. Label photos are
processed in memory and not stored. Label check uses `claude-opus-5-5` with server-side refusal fallbacks enabled.

## Apple Health plan (Stage 3)

- Add Capacitor (`@capacitor/ios`) to wrap this app; enable the HealthKit capability and add
  `NSHealthShareUsageDescription` to Info.plist.
- A small Swift plugin (or a maintained HealthKit Capacitor plugin) requests read permission per category the user selects,
  then runs `HKAnchoredObjectQuery` per type so each sync fetches only new/changed samples (anchors stored locally),
  plus background delivery to refresh after Watch workouts.
- Imported data → `healthDaily` (daily aggregates via `HKStatisticsCollectionQuery`), `workouts` (with HK UUID, route, HR),
  and `sleep` (stages when present), all marked `source: 'apple_health'`.
- **Requirements you'll need:** a Mac with Xcode (or a cloud Mac build service), an iPhone, and an Apple Developer
  account ($99/year) to install on your phone beyond 7-day free provisioning and to use TestFlight.

## Project layout

```
src/lib/          db (Dexie schema), settings, sync, auth, backup, dates, units
src/components/   Layout (sidebar / bottom nav), CoachSheet, ui primitives
src/features/     water, sleep, habits, dashboard cards
src/pages/        Dashboard, Profile, Why, Onboarding, Upcoming (stage placeholders)
supabase/         SQL migration
```
