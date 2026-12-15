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

## Attachments

Files attached to a task are stored in a private Supabase Storage bucket (`attachments`), under `<user id>/<task id>/`, and opened through links that expire after 5 minutes. Photos (JPEG, PNG, WebP) are scaled down to 2000px on their longer side before upload. Files are limited to 50 MB each, the free plan's maximum; the free plan includes 1 GB of storage in total. Deleting a task also deletes its files.

## Layouts

- **Desktop** (wider than 1000px): the full week in six columns, Saturday and Sunday sharing the last one. The arrows move a week.
- **Tablet** (700–1000px): the week in two rows of three columns.
- **Phone** (700px and narrower): a Day / Week switch in the header (remembered on the device). Day shows one day at a time; Week stacks the days with just one empty line each. Swipe left or right, or use the arrows, to move by a day or a week.

## Tasks

Click an empty line to add a task (Enter adds another, Escape stops). Click or tap a task to select it, which shows its ✓ (done) and ⋯ buttons; on desktop, hovering shows them too. Double-click or double-tap a task to edit its text; clearing it deletes the task. The ⋯ menu has **Notes & files** (longer details and attachments, kept out of the planner; a task with notes or files shows a small ≡ / 📎 icon that opens them), **Color**, **Move to…** (today, tomorrow, a week later, any date, or a Someday list) and **Delete**.

Drag a task to reorder it or move it to another day or list (on touch screens, press and hold first). Escape cancels a drag.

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
- `lib/attachments.ts` – photo shrinking, upload, open and remove
- `components/ColorSheet.tsx` – the task color picker (palette shades are in `app/globals.css`)
- `components/MoveSheet.tsx` – the Move to… panel
- `components/Selection.tsx` – which task is selected (tap to show its buttons)
- `components/TaskDnd.tsx` – drag-and-drop between and within lists (dnd-kit)
- `supabase/schema.sql` – database table and access rules
- `components/AuthProvider.tsx`, `AuthGate.tsx`, `LoginForm.tsx` – session state and the login screen

- `app/` – Next.js App Router entry (`layout.tsx`, `page.tsx`, global styles)
- `components/WeekView.tsx` – week header, navigation and the day grid
- `components/DayColumn.tsx` – one day: date heading plus lined rows
- `components/Someday.tsx` – undated lists below the week
- `lib/useMediaQuery.ts` – picks the phone layout
- `lib/dates.ts` – date helpers (weeks start on Monday)
