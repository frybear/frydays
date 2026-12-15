# Frydays

A minimal weekly planner built with Next.js and React, exported as a static site for GitHub Pages.

## Develop

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Build

```bash
npm run build   # static export into ./out
npm start       # serve ./out locally
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages.
One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

## Structure

- `app/` – Next.js App Router entry (`layout.tsx`, `page.tsx`, global styles)
- `components/WeekView.tsx` – week header, navigation and the day grid
- `components/DayColumn.tsx` – one day: date heading plus lined rows
- `components/Someday.tsx` – undated lists below the week
- `components/LinedList.tsx` – the empty notebook-style rows
- `lib/dates.ts` – date helpers (weeks start on Monday)
