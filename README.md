# Findora AI

**Lost Something? Let AI Help You Find It.**

Findora AI is a global, full-stack, AI-powered Lost and Found platform built with React (JSX), Tailwind CSS, Node.js, Express.js, Google Gemini API, **Supabase** (Auth, PostgreSQL, Storage — 100% free-tier compatible without billing upgrades), and Google Maps Platform.

---

## Multi-Agent Architecture

All 5 specialized AI agents live inside `backend/src/agents/` and are coordinated strictly through `backend/src/orchestrator/agentOrchestrator.js`:

1. **Vision Agent (`visionAgent.js`)** — validates uploaded images and uses Gemini multimodal JSON output to extract visible category, item type, color, brand, visible text, and distinctive traits without inventing unseen details or claiming proof of ownership.
2. **Matching Agent (`matchingAgent.js`)** — combines configurable weighted scoring (`30%` image traits, `25%` description, `20%` item characteristics, `15%` location proximity, `10%` time compatibility) with optional Gemini semantic refinement while excluding closed/recovered/cancelled/duplicate pairs.
3. **Verification Agent (`verificationAgent.js`)** — generates private ownership questions (stripping any leaked secrets), evaluates claimant answers with deterministic secret verification + Gemini assessment, blocks AI-only auto-approvals, and escalates competing or uncertain claims to admin review.
4. **Notification Agent (`notificationAgent.js`)** — persists in-app notifications in Supabase `notifications` across matches, claims, verification decisions, report status changes, and recovery milestones.
5. **Recovery Coordinator Agent (`recoveryAgent.js`)** — enforces safe public handover locations (blocking residential addresses), suggests authorised lost-and-found desks, tracks 10 recovery statuses, and requires dual-party (owner + finder) or admin confirmation before marking an item `Recovered`.

---

## Quick Start (Local Development)

### 1. Create Free Supabase Project & Run Schema
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard and paste & run [`supabase/schema.sql`](./supabase/schema.sql). This creates all 10 tables, indexes, Row-Level Security policies, and the `item-images` Storage bucket.
3. From **Project Settings -> API**, copy:
   - Project URL (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
   - `anon` public key (`VITE_SUPABASE_ANON_KEY`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY` — backend only!)

### 2. Configure Environment Variables
Never commit `.env` files or secret keys.

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 3. Install & Run Backend
```bash
cd backend
npm install
npm run dev
```
Health check: `GET http://localhost:5000/api/health`

### 4. Install & Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Open: `http://localhost:5173`

### 5. Optional Demo Data Seeder
Once Supabase is configured in `backend/.env`, populate clearly labelled demonstration records (`isDemo: true`):
```bash
cd backend
npm run seed:demo
```

---

## Testing

Run the automated backend test suite (`41` tests):
```bash
cd backend
npm test
```

Verify the frontend production bundle:
```bash
cd frontend
npm run build
```

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for GitHub preparation, Google Cloud Run backend deployment, and static frontend deployment (Vercel, Netlify, or Firebase Hosting).
