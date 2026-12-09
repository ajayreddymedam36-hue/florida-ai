import crypto from 'crypto';
import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseAdmin, getSupabaseStatus, initSupabase } from '../config/supabase.js';
import { blurCoordinates } from '../utils/locationPrivacy.js';

/**
 * Optional demonstration data seeder for hackathons/local testing.
 * Clearly marks all inserted rows with `isDemo: true`.
 * Run manually via: npm run seed:demo
 */
async function seedDemoData() {
  initSupabase();
  const status = getSupabaseStatus();
  if (!status.configured) {
    console.error('[Seed Demo] Supabase credentials are not configured in backend/.env.');
    process.exit(1);
  }

  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  // Ensure demo user records exist to satisfy foreign keys
  const demoUsers = [
    {
      id: 'demo-user-owner',
      uid: 'demo-user-owner',
      fullName: 'Demo Owner',
      email: 'demo-owner@findora.example',
      country: 'India',
      city: 'Bengaluru',
      role: 'user',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-user-finder',
      uid: 'demo-user-finder',
      fullName: 'Demo Finder',
      email: 'demo-finder@findora.example',
      country: 'India',
      city: 'Bengaluru',
      role: 'user',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
  ];
  await supabase.from(COLLECTIONS.USERS).upsert(demoUsers, { onConflict: 'uid' });

  const lostId = `demo-lost-${crypto.randomUUID().slice(0, 8)}`;
  const foundId = `demo-found-${crypto.randomUUID().slice(0, 8)}`;
  const matchId = `${lostId}__${foundId}`;

  const lostDoc = {
    id: lostId,
    reportType: 'lost',
    userId: 'demo-user-owner',
    itemName: 'Demo: Black Samsung Galaxy S24',
    category: 'Mobile Phones',
    description: 'Demonstration sample report: black smartphone in a protective matte case.',
    imageUrl: '',
    brand: 'Samsung',
    color: 'Black',
    distinctiveFeatures: 'Visible scratch near bottom-left corner',
    privateVerificationNote: 'Lock screen wallpaper is a mountain sunrise',
    lostAt: now,
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'Indiranagar Metro Station',
    blurredCoordinates: blurCoordinates({ lat: 12.9784, lng: 77.6408 }),
    status: 'active',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  const foundDoc = {
    id: foundId,
    reportType: 'found',
    userId: 'demo-user-finder',
    itemName: 'Demo: Black Samsung Smartphone',
    category: 'Mobile Phones',
    description: 'Demonstration sample report: found black smartphone near metro exit.',
    imageUrl: '',
    brand: 'Samsung',
    color: 'Black',
    distinctiveFeatures: 'Small corner scratch on protective case',
    privateVerificationNote: 'Lock screen wallpaper shows a mountain sunrise',
    foundAt: now,
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'Indiranagar Metro Exit B',
    blurredCoordinates: blurCoordinates({ lat: 12.9789, lng: 77.6412 }),
    custodyStatus: 'Item has been submitted to an authorised lost-and-found desk.',
    custodyInstitution: 'Indiranagar Metro Station Help Desk',
    status: 'active',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  const matchDoc = {
    id: matchId,
    lostItemId: lostId,
    foundItemId: foundId,
    lostUserId: lostDoc.userId,
    foundUserId: foundDoc.userId,
    category: 'Mobile Phones',
    matchScore: 87,
    scoreBreakdown: {
      imageSimilarity: 82,
      descriptionSimilarity: 88,
      itemCharacteristics: 92,
      locationProximity: 90,
      timeCompatibility: 95,
    },
    reasons: [
      'Same item category',
      'Similar colour and appearance',
      'Matching distinctive characteristics',
      'Reported in a nearby location',
      'Compatible reporting dates',
    ],
    status: 'potential_match',
    aiEnhanced: false,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  await supabase.from(COLLECTIONS.LOST_ITEMS).insert(lostDoc);
  await supabase.from(COLLECTIONS.FOUND_ITEMS).insert(foundDoc);
  await supabase.from(COLLECTIONS.MATCHES).insert(matchDoc);

  console.log('[Seed Demo] Inserted demo records into Supabase:');
  console.log(`  - Lost Item:  ${lostId}`);
  console.log(`  - Found Item: ${foundId}`);
  console.log(`  - Match:      ${matchId}`);
}

seedDemoData().catch((err) => {
  console.error('[Seed Demo] Error:', err.message);
  process.exit(1);
});
