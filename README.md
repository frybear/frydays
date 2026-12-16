# Frydays

A minimal weekly planner built with Next.js and React, exported as a static site for GitHub Pages.

## Develop

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Login (Supabase)

Sign-in uses [Supabase Auth](https://supabase.com/docs/guides/auth) with email + password, so it works on a static GitHub Pages site.

1. Create a free project at supabase.com.
2. **Authentication → Sign In / Providers**: keep Email enabled, turn **off** "Allow new users to sign up" (accounts are created only by you).
3. **Authentication → Users → Add user**: create your account with an email and password ("Auto confirm user" on).
4. **Project Settings → API**: copy the Project URL and the `anon` public key.
5. Local dev: copy `.env.example` to `.env.local` and fill both values in.
6. GitHub: **Settings → Secrets and variables → Actions → Variables**, add `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

7. **SQL Editor → New query**: paste and run `supabase/schema.sql`. It creates the `tasks` table with row-level security, so each account can only read and change its own tasks.

The anon (publishable) key is meant to be public; the row-level security policies are what protect the data.

## Timed tasks

A task on a day can have a start time and an optional end time: use **Set time** in its ⋯ menu, or type the time first ("9:30 Dentist", "3pm Call mom", "14:00 Gym"). Timed tasks sort to the top of their day in time order; untimed tasks stay below in the order you arrange them. Someday lists have no dates, so a task moved there loses its time.

## Reminders (push notifications)

In a timed task's **Time** panel, choose a **Reminder** (at the start time, or 5 min to 1 day before). A small bell shows on tasks with a reminder. Turn notifications on per device with the 🔔 button in the header; on iPhone/iPad this only works from the Home Screen app (Safari → Share → Add to Home Screen).

How it works: the app saves each reminder's due time (`remind_at`) with the task. The `send-reminders` Edge Function, run every minute by a `pg_cron` job, sends due reminders as Web Push notifications to the user's devices (`push_subscriptions`), and `public/sw.js` shows them. The function creates its signing (VAPID) keys on first use and keeps them in `push_keys`, which only it can read.

One-time setup in the Supabase dashboard:

1. **SQL Editor**: run the *Reminders* section of `supabase/schema.sql` (it also schedules the every-minute job; the URL in it is this project's).
2. **Edge Functions → Deploy a new function → Via Editor**: name it `send-reminders`, paste `supabase/functions/send-reminders/index.ts`, and deploy.
3. In that function's settings, turn **off** "Enforce JWT verification" (the cron job calls it without signing in; nothing it does is harmful to trigger).

With the Supabase CLI instead: `supabase functions deploy send-reminders` (uses `supabase/config.toml`).

## Ball of yarn

The pink yarn button in the header tosses out a ball of yarn (up to six; `components/Yarn.tsx`). As if the planner lay on a table, balls roll, slow down, bounce off the screen's edges and knock into each other, trailing a loose strand. Click or tap one to bat it away from where you hit it (or focus it and press Enter); Escape puts them all away. The animation stops while they're resting.

A task with the word *cat* in it ("cat", "cats", "cat's", but not "catalog") grows ears, a curly tail and, where there's room, a trail of paw prints. On hover the ears twitch and the tail swishes; check it off and the ears fold back for a nap.

## Repeating tasks

**⋯ → Repeat…** on a day's task: every day, every weekday, every week or 2 weeks (on that weekday), every month (the 31st falls on the last day of shorter months), every year, or a custom rule (every N days, weeks, months or years; weekly on any weekdays), ending never or on a date. Repeating tasks show a ↻.

Each day it falls on gets its own copy, an ordinary task, so it can be checked off, moved, edited, colored or deleted on its own; deleting one keeps that day empty. Copies are made when their week or month is shown, and always for the next two weeks so reminders go out. Changing or stopping the repeat applies from the copy you're on (earlier ones stay); **Use this version for later days** copies a copy's text, color, time, reminder and notes to the later copies, **Delete later…** removes the copies after it (keeping this one), and **Delete this and later…** removes this one too. The series live in the `task_series` table; the rules are in `lib/repeat.ts`. Run the *Repeating tasks* section of `supabase/schema.sql` once.

## Calendars

Like Tweek, calendars are read-only: events from Google Calendar, iCloud, Outlook or any other calendar with an iCal (`.ics`) link show above your tasks; change them in the calendar app. Add links in **⚙ Settings → Calendars**. The links are saved in the `calendars` table, and the `calendar-events` Edge Function downloads and expands them (repeating events included) for the week on screen.

1. **SQL Editor**: run the *Calendars* section of `supabase/schema.sql`.
2. **Edge Functions → Deploy a new function → Via Editor**: name it `calendar-events`, paste `supabase/functions/calendar-events/index.ts`, and deploy. Keep "Enforce JWT verification" **on**.

With the Supabase CLI instead: `supabase functions deploy calendar-events`.

## Attachments

Files attached to a task are stored in a private Supabase Storage bucket (`attachments`), under `<user id>/<task id>/`, and opened through links that expire after 5 minutes. Photos (JPEG, PNG, WebP) are scaled down to 2000px on their longer side before upload. Files are limited to 50 MB each, the free plan's maximum; the free plan includes 1 GB of storage in total. Deleting a task also deletes its files.

## Layouts

- **Desktop** (wider than 1000px): the full week in six columns, Saturday and Sunday sharing the last one. The arrows move a week.
- **Tablet** (700–1000px): the week in two rows of three columns.
- **Phone** (700px and narrower): by default all days of the week, stacked, each with just one empty line to add to. In **⚙ Settings → Phone layout** you can switch to *One day at a time*. Swipe left or right, or use the arrows, to move by a week (or a day).

## Tasks

**Completed tasks:** ⚙ Settings → *Completed tasks* picks how they look: *Green check* (the default: a check in front, struck-through text, faded color), *Circles* (every task gets a circle to tick, empty while open), *Faded* (the whole task turns pale) or *Classic* (struck-through gray text). *Show completed tasks → Hide* leaves them out of the days, lists and month calendar; one you check off lingers for a moment, then fades away.

The **lists below the week** (Someday, Ideas, Shopping and Notes to start with) are yours to change: **+ New list** adds one, and a list's ⋯ renames it, moves it earlier or later, or deletes it (with its tasks, after asking). They're stored in your account (the `lists` table), so every device shows the same ones. When there are more than fit, the row scrolls sideways (‹ › buttons, a trackpad, or a swipe); on a phone in the *All days* layout they're stacked instead.

**Backup:** ⚙ Settings → Backup → *Export or import…* downloads a JSON file with all your tasks, lists and this device's settings (optionally with the attached files, base64-encoded). Importing one either *adds what's missing* (nothing existing is changed) or *replaces everything* (after downloading a safety copy of the current data). Attached files are moved under the importing account. Code: `lib/backup.ts`, `components/BackupSheet.tsx`.

Click an empty line to add a task (Enter adds another, Escape stops). Click or tap a task to edit it; clearing its text deletes the task. Each task shows a ✓ (done) and a ⋯ button. In **⚙ Settings** (saved per device) you can switch to *Select it first*: a tap selects a task and shows its buttons (hovering shows them on desktop), and a double tap edits it; pick a **theme** (18 of them, from Match device, Light and Dark to Lavender, Lilac, Blossom, Twilight, Plum, Ocean and more; defined in `lib/appearance.ts`), a **wallpaper** (a built-in gradient or your own picture, which is shrunk and kept in this browser's IndexedDB by `lib/wallpaper.ts`, with a fade slider so text stays readable) and a **font** (System, or the rounded Nunito, Quicksand, Comfortaa and Fredoka, handwritten Patrick Hand, or the serif Lora), and the **cursor** (by default a gray tabby's leg reaching in: its toes spread over anything clickable and it clenches while you drag; in eight coats: orange, gray or brown tabby, black, white, tuxedo, Siamese or calico; drawn in `lib/appearance.ts`; or your computer's normal pointer). The ⋯ menu has **Notes & files** (longer details and attachments, kept out of the planner; a task with notes or files shows a small ≡ / 📎 icon that opens them), **Color** (each color has a name: Urgent, Important, Waiting, Health, Work, Personal and Optional by default, renamable in ⚙ Settings), **Move to…** (today, tomorrow, a week later, any date, or a Someday list) and **Delete**.

Drag a task to reorder it or move it to another day or list (on touch screens, press and hold first). The **📅 month calendar** button (in the header; remembered per device) shows the month above the week: each day has a short bar per calendar event in its calendar's color, then a dot per task in the task's color (hollow when done; "+N" past eight marks). Click a day to jump to its week, or drag a task onto a day to move it there (to the end of that day). To move it to another week, you can also hold it at the left or right edge of the screen: after a moment the page flips to the previous or next week (a day, in the phone's one-day layout), and keeps flipping while you hold it there. Escape cancels a drag.

Each task stores the list it belongs to (`list_key`: a date like `2026-12-15`, or `someday:ideas`) and a fractional `position`, so a drag only changes those two fields: the new position is the midpoint between the tasks it lands between.

## Build

```bash
npm run build   # static export into ./out
npm start       # serve ./out locally
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages.
One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

## Structure

- `lib/supabase.ts` – Supabase client (null when not configured)
- `lib/tasks.ts` – task loading and optimistic add / edit / delete (`useTasks`)
- `components/TaskList.tsx` – a list's lines, task rows and inline editing
- `components/TaskPanels.tsx` – opens a task's ⋯ menu (`TaskMenu.tsx`) and its panels
- `components/Sheet.tsx` – the shared panel frame
- `components/NotesSheet.tsx` – task notes and attachments
- `lib/time.ts` – time formatting and reading a typed time
- `components/TimeSheet.tsx` – the Set time panel
- `lib/settings.tsx`, `components/SettingsSheet.tsx` – per-device settings
- `lib/fonts.ts`, `lib/fontChoices.ts` – the optional fonts (Google Fonts via `next/font`, downloaded at build time and served from this site; the browser only fetches the one in use) and the head script that applies the saved font before the page draws
- `lib/push.ts`, `components/NotificationsSheet.tsx`, `public/sw.js` – turning notifications on and showing them
- `supabase/functions/send-reminders/` – the Edge Function that sends due reminders
- `lib/attachments.ts` – photo shrinking, upload, open and remove
- `components/ColorSheet.tsx` – the task color picker (base colors in `app/globals.css`; tints are mixed from them, and **⚙ Settings → Task colors** can change each base color, its name and the tint strength per device; default names are `DEFAULT_LABELS` in `lib/settings.tsx`)
- `components/MoveSheet.tsx` – the Move to… panel
- `components/Selection.tsx` – which task is selected (tap to show its buttons)
- `lib/repeat.ts` – repeating tasks: rules, making each day's copy, changing and stopping a series
- `components/RepeatSheet.tsx` – the Repeat… panel
- `components/MonthCalendar.tsx` – the month calendar (fetches the six-week grid's tasks, overridden by the tasks already on the page; its days are drop targets)
- `components/TaskDnd.tsx` – drag-and-drop between and within lists (dnd-kit), with edge zones that flip weeks mid-drag (the dragged task is pinned in `useTasks` while the new week loads)
- `supabase/schema.sql` – database table and access rules
- `components/AuthProvider.tsx`, `AuthGate.tsx`, `LoginForm.tsx` – session state and the login screen

- `app/` – Next.js App Router entry (`layout.tsx`, `page.tsx`, global styles)
- `components/WeekView.tsx` – week header, navigation and the day grid
- `components/DayColumn.tsx` – one day: date heading plus lined rows
- `lib/lists.tsx`, `components/Someday.tsx`, `components/ListSheet.tsx` – the undated lists below the week (stored in the `lists` table; tasks refer to a list by its unchanging `key`)
- `lib/useMediaQuery.ts` – picks the phone layout
- `lib/dates.ts` – date helpers (weeks start on Monday)
