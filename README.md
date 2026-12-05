# The Watchdog Desk — The Boolean Bulletin

A newsroom-themed vocabulary game. Players act as copy editors: they fix words and spelling in
news-article paragraphs against a 120-second print deadline, earn points and ranks, practice in a
spaced-repetition glossary, and challenge other players to 1v1 "ghost" duels.

Built for Websys and HCI.

**Stack:** Next.js 16 (App Router, React 19, Turbopack), TypeScript, Tailwind CSS v4,
Supabase (Auth + Postgres + Row Level Security).

## Features

- **Newsroom:** three desks (Editorial, Feature Writing, Entertainment), three editions each. Finishing an edition unlocks the next.
- **Gameplay:** 3 paragraphs per edition (tap the word, proofread the spelling, type it in), 120-second timer, 5 lives, a Senior Desk Editor who reacts to every answer, pause menu, optional music and sound effects.
- **Press Glossary:** every word you meet, with a quick practice drill and mastery tiers (New, Familiar, Mastered).
- **Leaderboard and Duels:** beat another player's best round (their "ghost") in an edition you both unlocked. The database decides the result.
- **Profile (Press ID):** portrait picker and achievements.
- **Account recovery:** security-question reset that does not reveal whether an account exists.

## Getting started

Requirements: Node.js 20 or newer and a Supabase project.

```bash
git clone https://github.com/jerlynanyhn/The-Watchdog-Desk.git
cd The-Watchdog-Desk
npm install
```

Create a file named `.env.local` in the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=<your Supabase project URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your Supabase anon key>
SUPABASE_SERVICE_ROLE_KEY=<your Supabase service role key>
```

> **Never commit `.env.local` or share the service-role key.** It bypasses Row Level Security and is
> only used in server route handlers. `.env*` is already in `.gitignore`.

Run it:

```bash
npm run dev      # http://localhost:3000
npm run build    # production build
npm start        # serve the production build
npm run lint
```

## Database

The app uses Supabase tables for profiles, glossary progress, duels, notifications and account
recovery, plus the `email_for_username` RPC used for login by username. The base schema and
Row Level Security policies live in the Supabase project.

Duel rules are enforced in Postgres triggers, not in the browser. After creating the tables,
run **`supabase/duel-rules.sql`** once in the Supabase SQL editor. The script can be re-run safely.

Game content (editions, paragraphs, answers) is static in `src/data/editions.json`.

## Game rules

| Rule | Value |
|---|---|
| Round timer | 120 seconds (missing the deadline costs no life) |
| Lives | 5, one life returns every 10 minutes, a wrong answer costs 1 |
| Round score | 6 words x 100 + (5 - mistakes) x 50 + seconds left x 3 (max 1210) |
| Replaying a finished edition | 0 career points |
| Ranks | Proofreader Trainee 0, Junior Copy Editor 1200, Copy Desk Chief 3200, Managing Editor 5500, Editor-in-Chief 8000 |
| Duel ghost | rival's best round score, minimum 250 |
| Duel win | strictly higher score than the ghost |
| Duel bonus | +150, only if the ghost is 500 or more, maximum 4 in total |

All scoring numbers live in `src/lib/gameRules.ts`.

## Project structure

```
src/app/            pages: landing, auth, newsroom, play/[editionId], reward,
                    leaderboard, glossary, profile, api/recovery/*
src/components/     PaperPage (shared page frame), NavBar, NavActions, ...
src/lib/            supabase clients, gameRules, sound, auth helpers
src/data/           editions.json
supabase/           duel-rules.sql
public/             avatars, editor portraits, images, audio
```

## Branch workflow

`main` is production and `develop` is staging. Work happens on `feature/*` and `fix/*`
branches and is merged through pull requests. Nobody pushes directly to `main` or `develop`.

## Known limitations

We prefer to be upfront about these:

- Round scoring and most profile writes happen in the browser and depend on Supabase RLS policies. Duel results and bonuses are decided by the database; the career score itself is not server-verified.
- `profiles.email` is readable by signed-in users, and the notifications insert policy is open.
- There is no per-IP rate limit on login or recovery.
- Security-question recovery is weaker than an email reset.
- The glossary cooldown is checked in the browser only.
- Background music and sound effects were generated for this project. Music is off by default.

## Team

- Jerlyn: backend lead, database, gameplay, leaderboard and duels, landing page, frontend integration
- Kate: authentication, profile, notifications
- Jeily: newsroom and glossary
