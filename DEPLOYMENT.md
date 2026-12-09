# Findora AI — GitHub, Supabase & Deployment Guide

Follow these steps to set up Supabase (free tier, no credit card required), deploy the Express backend to **Google Cloud Run**, and host the React frontend on **Vercel**, **Netlify**, or **Firebase Hosting**.

---

## 1. Supabase Setup (Free Tier)

1. Sign in at [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor -> New query**, paste [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
   - This creates all 10 tables (`users`, `lost_items`, `found_items`, `custody_records`, `matches`, `claims`, `verifications`, `notifications`, `recoveries`, `audit_logs`), enables Row-Level Security (RLS), and creates the `item-images` Storage bucket.
3. In **Project Settings -> API**, copy:
   - `Project URL` -> `SUPABASE_URL` (backend) and `VITE_SUPABASE_URL` (frontend)
   - `anon public` key -> `VITE_SUPABASE_ANON_KEY` (frontend)
   - `service_role` key -> `SUPABASE_SERVICE_ROLE_KEY` (backend only — never expose in frontend!)

---

## 2. GitHub Security Checklist (Before Pushing)

Verify that **no secrets** are tracked by git:
1. Ensure `.env`, `backend/.env`, `frontend/.env`, `frontend/.env.production`, `.firebaserc`, and any JSON credential files are ignored by [`.gitignore`](./.gitignore).
2. Run `git status` before committing and confirm only safe source files and `*.example` templates appear.

```bash
git init
git add .
git status
git commit -m "Findora AI full-stack app with Supabase"
```

---

## 3. Deploy Backend to Google Cloud Run

The backend includes [`backend/Dockerfile`](./backend/Dockerfile) configured for port `8080`, health checks (`/api/health`), and non-root execution.

```bash
cd backend
gcloud run deploy findora-ai-backend \
  --source . \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,CORS_ORIGIN=https://your-frontend-domain.com,SUPABASE_URL=https://YOUR_PROJECT.supabase.co,SUPABASE_STORAGE_BUCKET=item-images,GEMINI_MODEL=gemini-2.5-flash"
```

> **Secrets Best Practice:** Store `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` in Google Cloud Secret Manager and mount them with `--set-secrets`.

Verify `/api/health`:
```bash
curl https://your-cloud-run-url.a.run.app/api/health
```

---

## 4. Deploy Frontend (Vercel / Netlify / Firebase Hosting)

1. Copy `frontend/.env.production.example` to `frontend/.env.production`.
2. Set `VITE_API_BASE_URL=https://your-cloud-run-url.a.run.app/api`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_GOOGLE_MAPS_API_KEY`.
3. Build:
   ```bash
   cd frontend
   npm run build
   ```
4. Deploy `frontend/dist` to **Vercel**, **Netlify**, or **Firebase Hosting** (`firebase deploy --only hosting` works on Firebase's free Spark plan).

---

## 5. Creating Your First Admin Account

Normal user registration always enforces `role: "user"`. To promote an administrator:
1. Register a regular account on `/register`.
2. Open **Supabase Dashboard -> Table Editor -> `users`**.
3. Change `role` from `user` to `admin` for your account row.
4. Refresh the app and navigate to `/admin`.
