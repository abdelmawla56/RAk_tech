# RakTech Sports — Production Setup Guide

This guide walks step by step through connecting **Supabase**, **Google Cloud & private Google Drive**, and **Vercel** to run RakTech Sports in `APP_MODE=real`.

---

## 0. Local Demo Mode (Zero External Accounts Needed)

To run the full platform locally using labelled demo data:

```bash
pnpm install
pnpm dev
```

- Web app: `http://localhost:5173`
- API server: `http://localhost:3001` (`APP_MODE=mock` by default in local dev)
- Optional local video playback: place any H.264 MP4 at `apps/api/assets/sample-match.mp4` (or set `MOCK_SAMPLE_VIDEO_PATH`).
- **Production safety**: `APP_MODE=mock` is automatically blocked whenever `NODE_ENV=production` or `VERCEL_ENV=production`.

---

## 1. Supabase Setup (Auth, Postgres, RLS, Storage)

1. Create a new Supabase project at [supabase.com](https://supabase.com).
2. **Run SQL Migrations** in the Supabase SQL Editor (or via `supabase db push`), in exact order:
   1. `supabase/migrations/0001_initial_schema.sql` — creates all 10 tables, enums, indexes (`events` indexed by `match_id`, `player_id`, `type`), and `max_users` trigger.
   2. `supabase/migrations/0002_rls_policies.sql` — enables & forces Row Level Security on every table so Club A can never read Club B rows.
3. **Create Private Storage Bucket**:
   - Go to **Storage → New Bucket**.
   - Name: `raktech-uploads` (or your custom value for `SUPABASE_STORAGE_BUCKET`).
   - Keep the bucket **Private** (uploads use short-lived signed URLs issued by the API).
4. **Configure Auth (Invitation-Only)**:
   - Go to **Authentication → Providers → Email**.
   - **Disable** public sign-ups ("Allow new users to sign up" = OFF). All users are invited via the Admin API using `SUPABASE_SERVICE_ROLE_KEY`.
   - Go to **Authentication → URL Configuration**:
     - Set **Site URL** to your production Vercel URL (e.g., `https://raktech.yourdomain.com`).
     - Add `https://raktech.yourdomain.com/set-password` to **Redirect URLs**.
5. **Create the Initial `ADMIN` Account**:
   - In **Authentication → Users → Add User**, create the single RakTech Admin user (e.g., `admin@raktech.sports`) and copy its `id` (UUID).
   - Run in the SQL Editor:
     ```sql
     insert into public.users (id, email, full_name, role, club_id, is_active)
     values ('<ADMIN_AUTH_UUID>', 'admin@raktech.sports', 'RakTech Admin', 'ADMIN', null, true);
     ```
6. **Collect Keys** from **Project Settings → API**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (**API ONLY — never expose to `VITE_` or client code**)
7. **Run Live RLS Verification Tests**:
   ```bash
   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... pnpm test:rls
   ```

---

## 2. Google Cloud Service Account & Private Google Drive Setup

Videos are stored in private Google Drive folders (one folder per club, one H.264 MP4 per match) and streamed through the API via `drive.files.get(alt=media)` with HTTP `206` Range requests capped at ~4 MB. **Never use public share links or Drive preview iframes.**

1. Open [Google Cloud Console](https://console.cloud.google.com) and create/select a project.
2. **Enable the Google Drive API**:
   - Go to **APIs & Services → Library**, search **Google Drive API**, and click **Enable**.
3. **Create a Service Account**:
   - Go to **IAM & Admin → Service Accounts → Create Service Account**.
   - Name: `raktech-video-streamer` (no project-wide IAM role required).
   - Open the created service account → **Keys → Add Key → Create new key (JSON)** and download the JSON file.
   - Extract:
     - `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`
     - `private_key` → `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (keep literal `\n` escapes when pasting into Vercel)
4. **Create Private Drive Folders & Share with Service Account**:
   - In Google Drive, create a root private folder (e.g., `RakTech Sports Videos`) and copy its folder ID from the URL (`.../folders/<FOLDER_ID>`) → `GOOGLE_DRIVE_ROOT_FOLDER_ID`.
   - Click **Share** on the root folder and add `GOOGLE_SERVICE_ACCOUNT_EMAIL` with **Viewer** permission (keep general access set to **Restricted**).
   - Inside it, create one subfolder per club and record each club's subfolder ID in **Admin → Clubs & Config**.
   - Upload each full match H.264 MP4 into the club's subfolder, copy the file ID (`.../file/d/<FILE_ID>/view`), and paste it into **Admin → Upload Match**.

---

## 3. Vercel Deployment

1. Push the repository (`https://github.com/abdelmawla56/RAk_tech`) to GitHub and import it in [Vercel](https://vercel.com).
2. Vercel reads `vercel.json` automatically:
   - Install command: `pnpm install --frozen-lockfile`
   - Build command: `pnpm build`
   - Output directory: `apps/web/dist`
   - Serverless API entrypoint: `api/[...route].ts`
3. In **Vercel Project Settings → Environment Variables**, configure all variables listed below for **Production** (and Preview if desired).
4. Redeploy. Verify `GET https://<your-domain>/api/health` returns `{"ok":true,"mode":"real"}`.

---

## 4. Complete Environment Variable Reference

| Variable | Scope | Required in Prod | Description |
| --- | --- | --- | --- |
| `APP_MODE` | API | Yes (`real`) | Selects `mock` or `real` providers. `mock` is blocked in production. |
| `VITE_APP_MODE` | Web | Yes (`real`) | Client-side mode indicator (`real` in production). |
| `VITE_API_BASE_URL` | Web | No (empty on Vercel) | Base URL for API calls; leave empty for same-origin `/api` on Vercel. |
| `API_PORT` | API (local) | No (`3001`) | Local dev server port. |
| `APP_BASE_URL` | API | Yes | Public URL of the web app (used for invite & password reset redirects). |
| `VIDEO_URL_SIGNING_SECRET` | API ONLY | Yes | Random secret (≥ 32 chars) signing short-lived video streaming tokens. |
| `VIDEO_URL_TTL_SECONDS` | API | No (`300`) | Expiry in seconds for short-lived signed video URLs. |
| `SUPABASE_URL` | API | Yes | Supabase project URL. |
| `SUPABASE_ANON_KEY` | API | Yes | Supabase public anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | **API ONLY** | Yes | Supabase service role key (invites, admin queries). **Never prefix with `VITE_`.** |
| `SUPABASE_STORAGE_BUCKET` | API | No (`raktech-uploads`) | Private Supabase Storage bucket for direct signed-URL CSV uploads. |
| `VITE_SUPABASE_URL` | Web | Yes | Supabase project URL for client auth recovery flows. |
| `VITE_SUPABASE_ANON_KEY` | Web | Yes | Supabase public anon key for client auth recovery flows. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | **API ONLY** | Yes | Google Cloud service account email with Viewer access to Drive folders. |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | **API ONLY** | Yes | PEM private key from the service account JSON (`\n` escaped). |
| `GOOGLE_DRIVE_ROOT_FOLDER_ID` | **API ONLY** | Optional | Root private Google Drive folder ID for club subfolders. |

---

## 5. Updating CSV Column Names Once Real Samples Arrive

All CSV column names are isolated in a single placeholder file:
- `packages/shared/src/csvMapping.ts`

Update `EVENTS_CSV_COLUMNS` and `METADATA_CSV_COLUMNS` to match the real vendor headers, then run `pnpm test` and `pnpm build`.
