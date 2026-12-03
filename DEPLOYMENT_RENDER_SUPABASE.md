# Tracker Deployment Guide — Render + Supabase (Free Tier, No Card)

This setup deploys the **Tracker** Laravel 13 API on **Render (Free Web Service via Docker)** backed by **Supabase (Free PostgreSQL + S3-compatible Storage)** with **GitHub Actions keep-alive** pings every 7 minutes. No credit card is required.

---

## 1. Create Supabase Project (Database + File Storage)

1. Sign in to [Supabase](https://supabase.com) and create a free project (e.g. `tracker-prod`).
2. **PostgreSQL connection string (IPv4 Session Pooler)**:
   - Open **Connect** → choose **Session pooler** (port `5432`, host looks like `aws-0-<region>.pooler.supabase.com`).
   - Do **not** use the Direct Connection host (`db.<ref>.supabase.co`), because it is IPv6-only and Render Free containers require IPv4.
   - Copy the URI, replace `[YOUR-PASSWORD]` with your database password, and keep it ready as `DATABASE_URL`.
3. **Storage buckets**:
   - Open **Storage → New bucket**:
     - Create `tracker-private` (**Private** bucket — stores receipts, settlement screenshots, refund receipts).
     - Create `tracker-public` (**Public** bucket — stores user avatars and trip cover photos).
4. **S3 Access Keys**:
   - Open **Project Settings → Storage → S3 Access Keys → New access key**.
   - Copy:
     - `AWS_ACCESS_KEY_ID` (Access Key ID)
     - `AWS_SECRET_ACCESS_KEY` (Secret Access Key)
     - `AWS_ENDPOINT` (e.g. `https://<project-ref>.storage.supabase.co/storage/v1/s3`)
     - `AWS_DEFAULT_REGION` (the region shown on that page, e.g. `ap-south-1` or `us-east-1`)
   - Set `AWS_PUBLIC_URL` to:
     - `https://<project-ref>.supabase.co/storage/v1/object/public/tracker-public`

---

## 2. Generate a Laravel `APP_KEY`

Run this locally once:

```bash
cd backend
php artisan key:generate --show
```

Copy the entire output (including the `base64:` prefix).

---

## 3. Deploy to Render via `render.yaml`

1. Push this repository to GitHub.
2. Open [Render Dashboard](https://dashboard.render.com) → **New → Blueprint** → select your GitHub repository.
3. Render reads root [`render.yaml`](./render.yaml), builds [`backend/Dockerfile`](./backend/Dockerfile), and prompts for the `sync: false` environment variables:
   - `APP_KEY` → output from `php artisan key:generate --show`
   - `APP_URL` → your Render URL (e.g. `https://tracker-api.onrender.com`)
   - `DATABASE_URL` → Supabase **Session pooler** URI (`postgresql://postgres.<ref>:<pass>@aws-0-<region>.pooler.supabase.com:5432/postgres`)
   - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_ENDPOINT`, `AWS_PUBLIC_URL`
   - `OCR_SPACE_API_KEY` → your free OCR.space API key (optional if OCR is disabled)
4. On container start, [`backend/docker/start.sh`](./backend/docker/start.sh) automatically runs `php artisan migrate --force`, caches config/routes/views, and boots Apache on Render's `$PORT`.
5. Verify health in browser or terminal:
   ```bash
   curl https://<your-service>.onrender.com/api/v1/health
   # Expected: {"ok":true,"service":"Tracker API","db":"ok","timestamp":"..."}
   ```

---

## 4. Enable the 7-Minute Keep-Alive Ping (Optional)

Render Free spins down services after 15 minutes of inactivity, and Supabase pauses inactive free databases after 7 days. Calling `/api/v1/health` runs a minimal `DB::select('select 1')` that keeps both warm (~8 requests/hour, negligible load).

1. Open your GitHub repository → **Settings → Secrets and variables → Actions → Variables** (or **Secrets**).
2. Add:
   - Name: `RENDER_HEALTH_URL`
   - Value: `https://<your-service>.onrender.com/api/v1/health`
3. Wait for [`.github/workflows/keep-alive.yml`](./.github/workflows/keep-alive.yml) to trigger on schedule (`*/7 * * * *`), or test it right away under **Actions → Keep Render & Supabase Awake → Run workflow**.

> Note: GitHub scheduled cron workflows can occasionally lag during high load on GitHub Actions runners. Keep that in mind if the service occasionally cold-starts (~30–50s); `mobile/src/config.ts` already uses a 60s request timeout (`REQUEST_TIMEOUT_MS`) and wakes `/api/v1/health` silently when the app opens.

---

## 5. Point the Mobile App at Production for Release Builds

In `mobile/src/config.ts`, set `PRODUCTION_API_ORIGIN` to your Render HTTPS URL (without trailing slash):

```ts
export const PRODUCTION_API_ORIGIN = 'https://<your-service>.onrender.com';
```

Debug builds (`__DEV__`) continue talking to your local dev API (`127.0.0.1:8001`), while release APKs (`./gradlew assembleRelease`) automatically use `PRODUCTION_API_ORIGIN`.
