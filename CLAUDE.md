# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Next.js version warning

`AGENTS.md` says this Next.js (16.x, React 19) has breaking changes versus common training data. Before writing Next-specific code, read the relevant guide in `node_modules/next/dist/docs/` (`01-app/` is the App Router docs). `AGENTS.md` is re-added by `next dev`, so leave it alone.

## Commands

- `npm run dev` — dev server (http://localhost:3000)
- `npm run build` / `npm start` — production build / serve
- `npm run lint` — ESLint (flat config, `eslint.config.mjs`)

There is no test runner configured. The `@/*` import alias maps to `src/*`.

## Environment

`.env.local` must define `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key is server-only.

## Architecture

Watchdog Desk is a copy-editing word game with a newsroom theme. Players fill vocabulary blanks in news-article paragraphs, earn score and rank, and spend lives. The stack is Next.js App Router, Supabase (auth + Postgres) and Tailwind v4.

- **Content is static.** `src/data/editions.json` holds every edition, keyed by id (e.g. `editorial-01`). Each edition has a headline and paragraphs with `segments` and `blanks`, and each blank carries its answer, definition and wrong-answer feedback. Editions chain through `nextEditionId`. `src/app/play/[editionId]/page.tsx` imports the JSON directly.
- **Game logic lives in the browser.** `src/app/play/[editionId]/page.tsx` (~750 lines, `'use client'`) runs a round and then writes the results straight to Supabase with the anon client. It updates `profiles` (score, unlocked and completed editions, lives), `press_duels`, `notifications` and `glossary_progress`. Expect these writes to depend on Supabase RLS policies, which aren't in this repo.
- **`src/lib/gameRules.ts` is the one place for game rules.** It holds `SCORING` constants, `scoreBreakdown` and `calculateRoundScore`, `calculateRank` thresholds, and `computeCurrentLives`. Lives cap at 5 and regenerate 1 per 10 minutes. Change scoring numbers here, not in pages.
- **Supabase clients.** `src/lib/supabase.ts` is the browser/anon client. `src/lib/supabaseAdmin.ts` exports `admin()`, a service-role client that bypasses RLS and must only be used in route handlers or server code. DB row types are in `src/types/database.ts` (`ProfileRow`).
- **Auth.** `src/lib/auth.ts` `signInWithIdentifier` accepts an email or a username. It resolves usernames through the `email_for_username` Postgres RPC. Every failure returns the same generic error so account existence isn't leaked.
- **Account recovery** (security questions) spans several files:
  - `src/app/api/recovery/{setup,question,reset}/route.ts` are the route handlers.
  - `src/lib/recoveryServer.ts` normalizes answers, hashes them with scrypt, compares them in constant time, and looks up users via `admin()`.
  - `src/lib/recoveryQuestions.ts` is the shared question list.
  - `src/lib/recoveryClient.ts`, `src/components/ForgotPassword.tsx` and `src/components/RecoveryFields.tsx` are the client side.
  - Unknown identifiers get a deterministic fake question (`fallbackQuestionId`), and locked and unknown accounts return the same status. Preserve this anti-enumeration behavior when editing.
- **Pages** (`src/app/`): `page.tsx` (landing/login), `newsroom` (edition select), `play/[editionId]`, `reward`, `leaderboard`, `profile`, `glossary`. Shared UI is in `src/components/`. Avatars and editor portraits are static assets in `public/`.

## Git

Branching follows a `develop` main branch with `feature/*` and `fix/*` branches merged through PRs.
