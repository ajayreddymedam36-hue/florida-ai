-- ==============================================================================
-- FINDORA AI - SUPABASE POSTGRESQL SCHEMA, RLS POLICIES & STORAGE BUCKET
-- Run this entire script inside your Supabase Project -> SQL Editor.
-- ==============================================================================

-- 1. USERS
CREATE TABLE IF NOT EXISTS public.users (
  "id" TEXT PRIMARY KEY,
  "uid" TEXT UNIQUE NOT NULL,
  "fullName" TEXT NOT NULL,
  "email" TEXT UNIQUE NOT NULL,
  "phone" TEXT DEFAULT '',
  "country" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'user' CHECK ("role" IN ('user', 'admin')),
  "status" TEXT NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'suspended')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "lastLoginAt" TIMESTAMPTZ
);

-- 2. LOST ITEMS
CREATE TABLE IF NOT EXISTS public.lost_items (
  "id" TEXT PRIMARY KEY,
  "reportType" TEXT NOT NULL DEFAULT 'lost',
  "userId" TEXT NOT NULL REFERENCES public.users("uid") ON DELETE CASCADE,
  "itemName" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "imageUrl" TEXT DEFAULT '',
  "imageStoragePath" TEXT DEFAULT '',
  "brand" TEXT DEFAULT 'Unknown',
  "color" TEXT NOT NULL,
  "distinctiveFeatures" TEXT DEFAULT '',
  "privateVerificationNote" TEXT DEFAULT '',
  "lostAt" TIMESTAMPTZ NOT NULL,
  "country" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "approximateLocation" TEXT NOT NULL,
  "blurredCoordinates" JSONB,
  "exactCoordinatesPrivate" JSONB,
  "additionalInfo" TEXT DEFAULT '',
  "visionAnalysis" JSONB,
  "status" TEXT NOT NULL DEFAULT 'active',
  "isDemo" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. FOUND ITEMS
CREATE TABLE IF NOT EXISTS public.found_items (
  "id" TEXT PRIMARY KEY,
  "reportType" TEXT NOT NULL DEFAULT 'found',
  "userId" TEXT NOT NULL REFERENCES public.users("uid") ON DELETE CASCADE,
  "itemName" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "imageUrl" TEXT DEFAULT '',
  "imageStoragePath" TEXT DEFAULT '',
  "brand" TEXT DEFAULT 'Unknown',
  "color" TEXT NOT NULL,
  "distinctiveFeatures" TEXT DEFAULT '',
  "privateVerificationNote" TEXT DEFAULT '',
  "foundAt" TIMESTAMPTZ NOT NULL,
  "country" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "approximateLocation" TEXT NOT NULL,
  "blurredCoordinates" JSONB,
  "exactCoordinatesPrivate" JSONB,
  "custodyStatus" TEXT NOT NULL,
  "custodyInstitution" TEXT DEFAULT '',
  "custodyRecordId" TEXT,
  "additionalInfo" TEXT DEFAULT '',
  "visionAnalysis" JSONB,
  "status" TEXT NOT NULL DEFAULT 'active',
  "isDemo" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CUSTODY RECORDS
CREATE TABLE IF NOT EXISTS public.custody_records (
  "id" TEXT PRIMARY KEY,
  "foundItemId" TEXT NOT NULL REFERENCES public.found_items("id") ON DELETE CASCADE,
  "holderUserId" TEXT NOT NULL REFERENCES public.users("uid") ON DELETE CASCADE,
  "custodyType" TEXT NOT NULL,
  "institutionName" TEXT DEFAULT '',
  "notes" TEXT DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'recorded',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. MATCHES
CREATE TABLE IF NOT EXISTS public.matches (
  "id" TEXT PRIMARY KEY,
  "lostItemId" TEXT NOT NULL REFERENCES public.lost_items("id") ON DELETE CASCADE,
  "foundItemId" TEXT NOT NULL REFERENCES public.found_items("id") ON DELETE CASCADE,
  "lostUserId" TEXT,
  "foundUserId" TEXT,
  "category" TEXT NOT NULL,
  "matchScore" INTEGER NOT NULL,
  "scoreBreakdown" JSONB NOT NULL,
  "reasons" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "aiEnhanced" BOOLEAN NOT NULL DEFAULT FALSE,
  "disclaimer" TEXT,
  "status" TEXT NOT NULL DEFAULT 'potential_match',
  "isDemo" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. CLAIMS
CREATE TABLE IF NOT EXISTS public.claims (
  "id" TEXT PRIMARY KEY,
  "matchId" TEXT REFERENCES public.matches("id") ON DELETE SET NULL,
  "lostItemId" TEXT REFERENCES public.lost_items("id") ON DELETE SET NULL,
  "foundItemId" TEXT NOT NULL REFERENCES public.found_items("id") ON DELETE CASCADE,
  "claimantId" TEXT NOT NULL REFERENCES public.users("uid") ON DELETE CASCADE,
  "finderId" TEXT NOT NULL REFERENCES public.users("uid") ON DELETE CASCADE,
  "claimantStatement" TEXT DEFAULT '',
  "verificationId" TEXT,
  "hasCompetingClaims" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" TEXT NOT NULL DEFAULT 'verification_pending',
  "reviewedByAdminId" TEXT,
  "adminReviewNote" TEXT DEFAULT '',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. VERIFICATIONS (Strictly private — never publicly readable)
CREATE TABLE IF NOT EXISTS public.verifications (
  "id" TEXT PRIMARY KEY,
  "claimId" TEXT NOT NULL REFERENCES public.claims("id") ON DELETE CASCADE,
  "matchId" TEXT,
  "foundItemId" TEXT NOT NULL,
  "claimantId" TEXT NOT NULL,
  "questions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "claimantAnswers" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "assessment" JSONB,
  "status" TEXT NOT NULL DEFAULT 'questions_generated',
  "reviewedByAdminId" TEXT,
  "adminReviewNote" TEXT DEFAULT '',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users("uid") ON DELETE CASCADE,
  "type" TEXT NOT NULL DEFAULT 'info',
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "relatedId" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "read" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. RECOVERIES
CREATE TABLE IF NOT EXISTS public.recoveries (
  "id" TEXT PRIMARY KEY,
  "claimId" TEXT NOT NULL UNIQUE REFERENCES public.claims("id") ON DELETE CASCADE,
  "matchId" TEXT,
  "lostItemId" TEXT,
  "foundItemId" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "finderId" TEXT NOT NULL,
  "custodyRecordId" TEXT,
  "custodyStatus" TEXT DEFAULT '',
  "handoverType" TEXT DEFAULT 'authorized_desk',
  "handoverLocation" TEXT DEFAULT '',
  "suggestedLocations" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" TEXT NOT NULL DEFAULT 'Verified',
  "ownerConfirmed" BOOLEAN NOT NULL DEFAULT FALSE,
  "finderConfirmed" BOOLEAN NOT NULL DEFAULT FALSE,
  "adminConfirmed" BOOLEAN NOT NULL DEFAULT FALSE,
  "history" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.audit_logs (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL DEFAULT 'admin',
  "action" TEXT NOT NULL,
  "targetCollection" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Useful indexes
CREATE INDEX IF NOT EXISTS idx_lost_items_user ON public.lost_items("userId");
CREATE INDEX IF NOT EXISTS idx_lost_items_category ON public.lost_items("category");
CREATE INDEX IF NOT EXISTS idx_found_items_user ON public.found_items("userId");
CREATE INDEX IF NOT EXISTS idx_found_items_category ON public.found_items("category");
CREATE INDEX IF NOT EXISTS idx_matches_users ON public.matches("lostUserId", "foundUserId");
CREATE INDEX IF NOT EXISTS idx_claims_found ON public.claims("foundItemId");
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications("userId", "read");
CREATE INDEX IF NOT EXISTS idx_recoveries_parties ON public.recoveries("ownerId", "finderId");

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Backend uses SUPABASE_SERVICE_ROLE_KEY (which enforces business logic & RBAC).
-- Direct client access via anon/authenticated key is strictly locked down below.
-- ==============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custody_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recoveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Users can read/update only their own non-role profile fields
CREATE POLICY "Users read own profile" ON public.users
  FOR SELECT USING (auth.uid()::text = "uid");

-- Notifications: users can read their own notifications
CREATE POLICY "Users read own notifications" ON public.notifications
  FOR SELECT USING (auth.uid()::text = "userId");

-- ==============================================================================
-- SUPABASE STORAGE BUCKET FOR ITEM PHOTOS
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('item-images', 'item-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read item images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'item-images');
