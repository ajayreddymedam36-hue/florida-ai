# Findora AI

**Lost Something? Let AI Help You Find It.**

Findora AI is a full-stack, multi-agent AI Lost and Found platform built with **React (JSX)**, **Tailwind CSS**, **Node.js / Express**, **Google Gemini API**, **Supabase (Auth, PostgreSQL, Storage)**, and **OpenStreetMap / Leaflet**.

---

## 1. Chosen Vertical

**Civic & Community Safety — Global AI-Powered Lost & Found Assistant**

Findora AI serves everyday individuals across any city, state, or country by connecting people who have lost belongings with people who have found items, automating visual extraction, candidate ranking, private ownership verification, and safe public recovery coordination.

---

## 2. Approach and Logic

Instead of a single generic chatbot, Findora AI uses a **Central Agent Orchestrator** ([`agentOrchestrator.js`](backend/src/orchestrator/agentOrchestrator.js)) that coordinates **5 specialized backend agents** with deterministic validation and strict security boundaries:

1. **Vision Agent (`visionAgent.js`)** — Validates image type/size (`<= 5 MB`, JPEG/PNG/WebP) and extracts visible item attributes (`category`, `itemType`, `color`, `brand`, `visibleText`, `visibleFeatures`, `description`, `confidence`) using Gemini structured JSON output. Never fabricates unseen details or claims proof of ownership.
2. **Matching Agent (`matchingAgent.js`)** — Combines **deterministic weighted scoring** across 5 configurable factors (`30%` image traits, `25%` description similarity, `20%` item characteristics, `15%` Haversine location proximity, `10%` time compatibility) with optional **Gemini semantic refinement** on the top 3 candidates. Excludes inactive/closed/recovered/cancelled items, avoids duplicates, and prevents self-matching.
3. **Verification Agent (`verificationAgent.js`)** — Generates 3 private ownership questions (stripping any leaked secret keywords) and evaluates claimant answers using **both** deterministic secret/trait checks and optional Gemini assessment.
   - **Zero-Trust Guardrail:** AI similarity alone can **never** auto-approve a claim. If no private verification secret exists, if deterministic secret matching is inconclusive, or if multiple claimants compete for the same found item, the claim escalates to `verification_requires_review` for Finder or Admin review.
4. **Notification Agent (`notificationAgent.js`)** — Stores real-time in-app alerts in PostgreSQL (`notifications`) for potential matches, claim submissions, verification outcomes, report status changes, and recovery updates.
5. **Recovery Coordinator Agent (`recoveryAgent.js`)** — Recommends safe public handover venues or authorised lost-and-found desks, explicitly blocks private/residential addresses, and requires **dual-party confirmation** (verified owner + finder, or admin) before marking an item `Recovered`.

---

## 3. How the Solution Works

```mermaid
flowchart LR
    A["Lost / Found Report + Photo"] --> B["Vision Agent (Gemini)"]
    B --> C["Matching Agent (Weights + Gemini)"]
    C --> D["Notification Agent (Alerts Both Users)"]
    D --> E["Claim Submitted ('This may be my item')"]
    E --> F["Verification Agent (Private Q&A + Guardrails)"]
    F -->|Secret Verified| G["Recovery Coordinator (Safe Public Desk)"]
    F -->|Needs Review / Disputed| H["Finder Review or Admin Console"]
    H -->|Approved| G
    G -->|Owner + Finder Confirm| I["Status: Recovered"]
```

1. **Authentication & Privacy:** Users sign up with Supabase Auth; the backend verifies every JWT (`authMiddleware.js`), forces new accounts to `role: 'user'`, and strips private fields (`email`, `phone`, `privateVerificationNote`, exact coordinates) from public responses.
2. **Reporting & Location Blurring:** Lost and Found forms upload photos to Supabase Storage (`item-images`), apply a ~300–500 m privacy offset (`blurCoordinates`) to public map markers, and record custody status for found items.
3. **Interactive Global Map (`/map`):** Uses free OpenStreetMap + Leaflet + Nominatim geocoding to filter reports worldwide by country, city, category, date range, and distance radius.
4. **AI Matches (`/matches`) & Claims (`/claims/new`):** Ranked match suggestions let a user click **"This may be my item"**, answer private questions, and undergo backend verification.
5. **Finder & Admin Review:** Finders can review and approve/reject claims for items **they** found directly on `/dashboard` or `/reports/:id`; Platform Admins oversee disputes, report moderation, user suspensions, and immutable `audit_logs` on `/admin`.
6. **Safe Recovery (`/recovery`):** Verified owners and finders schedule a public handover spot and both confirm return before all linked records transition to `recovered`.

---

## 4. Assumptions Made

- **Privacy over Precision:** Public map markers intentionally use blurred coordinates (~300–500 m) and never display residential addresses or user contact information.
- **Human-in-the-Loop Ownership:** AI match scores and semantic checks are treated strictly as candidate suggestions; ownership approval requires either matching a finder-recorded private secret or explicit Finder/Admin confirmation.
- **No Paid Map/Database Dependencies:** Built on **Supabase** (free tier Auth, PostgreSQL, Storage) and **OpenStreetMap / Leaflet / Nominatim** (free, no billing required).
- **Optional External Channels:** Email/SMS notifications are modeled as an optional future integration and are honestly reported as unconfigured rather than simulated.
- **Single-Admin Bootstrap:** Newly registered accounts always default to `role: 'user'`; the first platform-wide admin is promoted once in the `users` table (while any Finder automatically acts as reviewer for their own found items).

---

## 5. Quick Start & Testing

### Local Setup
1. Run [`supabase/schema.sql`](./supabase/schema.sql) in your Supabase **SQL Editor** to create all 10 tables, RLS policies, and the `item-images` bucket.
2. Copy `.env.example` files and fill in your credentials:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
3. Start backend (`http://localhost:5000`) and frontend (`http://localhost:5173`):
   ```bash
   cd backend && npm install && npm run dev
   cd frontend && npm install && npm run dev
   ```
4. *(Optional)* Seed clearly labelled demo data (`isDemo: true`): `cd backend && npm run seed:demo`

### Verification
- **Backend Automated Tests (`41/41` passing):**
  ```bash
  cd backend && npm test
  ```
- **Frontend Production Build:**
  ```bash
  cd frontend && npm run build
  ```

---

## 6. Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Google Cloud Run (`backend/Dockerfile`) and static frontend hosting instructions (`firebase.json`, Vercel, Netlify).
