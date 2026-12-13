# RakTech Sports: football performance analytics platform

You are building a multi-tenant B2B web platform for football clubs. Read `docs/SRS.md` (full requirements) and look at `docs/mockup.pdf` (approved visual direction) before writing code. If they conflict with this file, ask me.

## How to work
- Repository: https://github.com/abdelmawla56/RAk_tech
- Build ALL phases below in order, without waiting for approval between them. Commit and push after each phase. After each one run typecheck, lint, tests and build, and fix failures before continuing.
- You have no Supabase, Google Cloud or Vercel accounts or keys yet. Do not ask for them. Build everything behind interfaces (`AuthProvider`, `DataRepository`, `FileStore`, `VideoProvider`) with two implementations: `mock` (in-memory, labelled demo data, local sample video, one demo login per role and two demo clubs) and `real` (Supabase, Google Drive). `APP_MODE=mock|real` selects it. The whole app must run and be clickable in mock mode.
- Still write the real implementation, SQL migrations and RLS policies, plus RLS tests that run once keys exist. In the final report say clearly what has NOT been tested against real services.
- Mock mode must be impossible to enable in a production deployment.
- When everything is done, write `SETUP.md` (step by step: Supabase, Google Cloud service account and Drive sharing, Vercel, every env variable), then stop and wait.
- Never commit secrets; keep `.env.example` complete. Never invent CSV column names: keep them in one mapping file marked as placeholder until real samples arrive. If something else is unknown, pick the simplest option and list it in `OPEN_QUESTIONS.md`.

## Stack
- Monorepo (pnpm): `apps/web`, `apps/api`, `packages/shared` (types, zod schemas, stat calculations).
- Web: React + TypeScript + Vite, React Router, Tailwind CSS (CSS variables for theming), TanStack Query, Motion (Framer Motion), Recharts, custom SVG components for the pitch, react-i18next.
- API: Node + TypeScript, written to run as Vercel Functions. Handles admin actions, CSV ingestion and video streaming.
- Data: Supabase (Auth, Postgres, Storage, Row Level Security), SQL migrations in `supabase/migrations`.
- Video: Google Drive API with a service account.
- Hosting: everything on Vercel (web as static build, API as Vercel Functions).
  - Request bodies are limited to 4.5 MB: upload files straight to Supabase Storage with signed URLs, then the API processes them.
  - Video: stream responses, and cap every Range response to about 4 MB so each function call stays short.

## Accounts and roles
- `ADMIN`: the single RakTech account. Manages clubs and users, uploads files and videos, reviews and publishes matches.
- `TECH_STAFF`: club technical staff. Matches, players, video, drawings and notes, exports. No boardroom.
- `BOARDROOM`: club president, manager, management. Boardroom dashboard and reports, read-only.
- No public sign-up. The admin invites each person by email (Supabase invite, called from the API only).
- One account per person, `max_users` per club, accounts can be disabled.
- RLS on every club table: a user reads only rows of their `club_id`. Write tests proving club A cannot read club B (database, API and video).
- The Supabase service role key lives only in the API.

## Branding
- Only two logos anywhere, including exports: RakTech Sports and the logged-in club. No Sam or PATA branding.
- Per-club config stored in the database, edited from an admin form, applied at login with no redeploy. Shape: `club.config.json` in `docs/`.
- Admin screens use RakTech colours only.
- Subtle RakTech "R" watermark behind the content (about 8% opacity, never blocking clicks or hurting readability).
- Light and dark modes. Arabic (RTL) and English (LTR), switched without reload. Football terms (xG, xGOT, Zone 14, Per 90) stay in English. Pitches always keep left-to-right attack direction.

## Look and motion: professional, not flashy
- Side navigation, clear cards, generous spacing, one accent colour from the club.
- Motion explains data: players glide between 15-minute intervals, passes and shots draw in, numbers count up once, panels slide in, filters cross-fade.
- 150 to 600 ms, no bouncing, no endless loops, respect `prefers-reduced-motion`.
- Every view has loading, empty and error states. Never show `nan`, `null` or `undefined`.
- Desktop and tablet first, usable on phones.

## Data model (starting point)
`clubs`, `users`, `players`, `matches` (draft / published), `match_videos` (drive_file_id, first and second half start offsets in seconds), `events` (match, player, half, minute, second, type, result, start/end/goal coordinates, xg, xgot, flags, raw jsonb), `player_match_stats`, `annotations`, `ai_insights`, `change_requests`. Index events by match, player and type.

## Ingestion
- Admin uploads `events.csv` and `metadata.csv` and links the Drive video.
- Required: club, date, competition, round, full-time score, half-time score. Block saving if empty.
- CSV column names go in ONE mapping file. I will give you real sample files; until then build the upload screen and mapping layer only, with a small labelled demo fixture.
- Normalize player names and numbers against the squad list.
- Validation report before publishing: attack direction per half, totals that match across sections, impossible values, unmatched players.
- Clubs never edit statistics; they send a change request.

## Video
- Private Drive folder per club, one per match, full match MP4 (H.264).
- Never use public share links or the Drive preview iframe.
- API endpoint streams the file through `drive.files.get(alt=media)`, forwarding HTTP Range requests (206), after checking the user's club.
- A `<video>` tag cannot send auth headers, so issue a short-lived signed URL per match and user.
- Clicking any event, shot, pass or stat row opens the player at `half offset + time in half - 5s` (padding configurable).
- Keep storage behind a `VideoProvider` interface so Drive can be replaced later.

## Screens
1. Login, set password, forgot password.
2. Admin: clubs, club config, users, upload match, review and publish, change requests.
3. Season dashboard: timeline and trends (pass accuracy, progressive passes, final third entries, xG, high recoveries, pressing); filter by season, last N, round range or chosen matches.
4. Match center: overview, average positions (half and 15 min, team depth, width, line distances), passing (network, matrix, progressive, key, Zone 14, half spaces, box, crosses), set pieces, shooting (map, goal frame, xG), defence (duels, tackles, interceptions, pressing, recoveries, losses, clearances), dribbles and fouls, physical (estimated distance, 18 zones).
5. Player side panel and full page: heatmap, radar, tabs for every category above.
6. Boardroom: performance stability, actual vs expected, squad efficiency.
7. Tactical drawing layer (arrows, zones, text) saved as JSON per user, with show/hide and export.
8. PDF export with RakTech and club branding.

Filters must update any chart in under 500 ms. All stat calculations are pure functions in `packages/shared` with unit tests.

## Phases
1. Repo, database, RLS and its tests, auth, roles, theming, i18n, app shell.
2. Admin: clubs, config, invites, upload, validation, publish.
3. Match center: overview, positions, passing, shooting.
4. Video streaming and click-to-play. First deliverable: a test with one full match and several viewers at once.
5. Remaining report sections and player profile.
6. Season dashboard, boardroom, PDF export.
7. Drawing layer and AI insights (admin approves before the club sees them; numbers must come from calculated stats).

Start now with phase 1 and continue to the end.
