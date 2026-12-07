# Ascend: how to use it

Your app lives at **https://ascend-ten-wheat.vercel.app**. Everything here is free.

## 1. Put it on your iPhone home screen

1. Open the link above in **Safari** (not Chrome).
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Open Ascend from the new icon. It now works like an app, including offline.

## 2. First-time setup (about 5 minutes)

**Profile** is the round initial in the top-right corner (or in the sidebar on a computer).

1. **Profile → Account & sync:** create an account and sign in. This backs your data up and keeps your
   phone and computer in step. (You can skip this; then data stays only on that device.)
2. **Profile → Goals and Units:** set your water, sleep, workouts per week and any nutrition targets you want.
3. **Home → the sliders icon:** choose which dashboard cards to show and in what order.
4. **Recommended:** once your own account works, turn off new sign-ups so strangers can't create
   accounts on your free Supabase plan: Supabase → **Authentication → Sign In / Providers → Allow new users
   to sign up** → off.

## 3. Everyday use

The round **+** button in the middle of the bottom bar opens **Quick log**: water, workout, cardio, food,
check-in, sleep and weight in one place.

| To… | Go to |
|---|---|
| Check in (mood, energy, focus) | Home → **Today** card, or the clipboard icon at the top |
| Log water | **+** → tap a water size, or Home → **Water** card |
| Start a workout | **Training** → Start a workout (or a routine planned for today) |
| Log a run, walk or ride | **Training → Cardio**, or Home → Today’s workout → Cardio |
| Log food | **Nutrition** → Add food (search, or pick from My Food List) |
| Log sleep | Home → **Sleep & recovery** card |
| Tick off habits | Home → **Habits** card |
| Weigh in / measurements / photos | **Progress → Body** and **Progress → Photos** |
| See your week or month | **Progress → Reports** (Share or Print / PDF from there) |

## 4. Phone notifications (one-time setup)

1. In Supabase → **SQL Editor**, paste and run `supabase/migrations/0004_push_notifications.sql` from GitHub.
2. In Vercel → your project → **Settings → Environment Variables**, add `VAPID_PRIVATE_KEY` with the value
   you saved, then **Deployments → ⋯ → Redeploy**.
3. In Ascend (opened from the home-screen icon), **Profile → Reminders & notifications**: add the reminders
   you want, then **Turn on notifications** → Allow → **Send a test**.

Notifications also appear on a paired Apple Watch automatically.

## 5. Apple Health

Steps, active energy, exercise minutes, heart rate, HRV and (optionally) sleep arrive through the iPhone
Shortcut you set up in Stage 3. See **Profile → Apple Health** for the connection code and steps.

## 6. Keeping your data safe

- **Profile → Your data → Export backup** saves everything to a file. Do this now and then.
- **Restore backup** loads that file back (on any device).
- Progress photo images aren't inside the backup file; when you're signed in they're backed up to your
  private cloud storage, and you can save any photo from the Photos page.

## 7. Checklist for things only your phone can test

Tick these off once on your iPhone. If anything doesn't work, tell me what you saw.

- [ ] Ascend opens from the home-screen icon and shows your data.
- [ ] Turn on Airplane mode, open Ascend: it still opens and you can log water. Turn Airplane mode off:
      the entry syncs (check on your computer).
- [ ] Notifications: **Send a test** arrives on the phone (and on the Watch if you wear one).
- [ ] A scheduled reminder arrives at its time (set one for a few minutes from now to try).
- [ ] Tapping a notification opens the right screen (e.g. check-in reminder → Daily check-in).
- [ ] Apple Health Shortcut: run it once by hand; today's steps appear on the Activity card within a minute.
- [ ] Progress photo: take one from the Photos page; it shows up on your computer after syncing.
- [ ] Reports → **Share**: the share sheet opens with your summary.
- [ ] Profile → Appearance: both themes look right; "Match device" follows your phone's dark/light mode.

## 8. Making changes later

Open a new session at claude.ai/code with the `alxanderHUSH/ascend` repository and describe what you want.
