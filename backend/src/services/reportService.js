import crypto from 'crypto';
import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { blurCoordinates, calculateDistanceKm } from '../utils/locationPrivacy.js';

/**
 * Strips private verification notes and exact unblurred coordinates before sending
 * report data to other users or public listings.
 */
export function toPublicReport(reportDoc) {
  if (!reportDoc) return null;
  return {
    id: reportDoc.id,
    reportType: reportDoc.reportType,
    itemName: reportDoc.itemName,
    category: reportDoc.category,
    description: reportDoc.description,
    imageUrl: reportDoc.imageUrl || '',
    brand: reportDoc.brand || 'Unknown',
    color: reportDoc.color,
    distinctiveFeatures: reportDoc.distinctiveFeatures || '',
    eventDate: reportDoc.lostAt || reportDoc.foundAt || reportDoc.createdAt,
    country: reportDoc.country,
    city: reportDoc.city,
    approximateLocation: reportDoc.approximateLocation,
    blurredCoordinates: reportDoc.blurredCoordinates || null,
    custodyStatus: reportDoc.custodyStatus || null,
    visionAnalysis: reportDoc.visionAnalysis || null,
    status: reportDoc.status,
    createdAt: reportDoc.createdAt,
    updatedAt: reportDoc.updatedAt,
  };
}

/**
 * Includes ownership metadata for the creator of the report or an admin.
 */
export function toAuthorizedReport(reportDoc) {
  if (!reportDoc) return null;
  return {
    ...toPublicReport(reportDoc),
    userId: reportDoc.userId,
    additionalInfo: reportDoc.additionalInfo || '',
    hasPrivateVerificationNote: Boolean(reportDoc.privateVerificationNote),
    custodyInstitution: reportDoc.custodyInstitution || '',
    custodyRecordId: reportDoc.custodyRecordId || null,
  };
}

export async function createLostItemReport({ userId, data, imageInfo }) {
  const supabase = getSupabaseAdmin();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const blurredCoordinates = blurCoordinates(data.coordinates);

  const doc = {
    id,
    reportType: 'lost',
    userId,
    itemName: data.itemName,
    category: data.category,
    description: data.description,
    imageUrl: imageInfo?.imageUrl || '',
    imageStoragePath: imageInfo?.storagePath || '',
    brand: data.brand,
    color: data.color,
    distinctiveFeatures: data.distinctiveFeatures,
    privateVerificationNote: data.privateVerificationNote || '',
    lostAt: data.lostAt,
    country: data.country,
    city: data.city,
    approximateLocation: data.approximateLocation,
    blurredCoordinates,
    exactCoordinatesPrivate: data.coordinates || null,
    additionalInfo: data.additionalInfo || '',
    visionAnalysis: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const { data: inserted, error } = await supabase
    .from(COLLECTIONS.LOST_ITEMS)
    .insert(doc)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return inserted;
}

export async function createFoundItemReport({ userId, data, imageInfo }) {
  const supabase = getSupabaseAdmin();
  const id = crypto.randomUUID();
  const custodyRecordId = crypto.randomUUID();
  const now = new Date().toISOString();
  const blurredCoordinates = blurCoordinates(data.coordinates);

  const doc = {
    id,
    reportType: 'found',
    userId,
    itemName: data.itemName,
    category: data.category,
    description: data.description,
    imageUrl: imageInfo?.imageUrl || '',
    imageStoragePath: imageInfo?.storagePath || '',
    brand: data.brand,
    color: data.color,
    distinctiveFeatures: data.distinctiveFeatures,
    privateVerificationNote: data.privateVerificationNote || '',
    foundAt: data.foundAt,
    country: data.country,
    city: data.city,
    approximateLocation: data.approximateLocation,
    blurredCoordinates,
    exactCoordinatesPrivate: data.coordinates || null,
    custodyStatus: data.custodyStatus,
    custodyInstitution: data.custodyInstitution || '',
    custodyRecordId,
    additionalInfo: data.additionalInfo || '',
    visionAnalysis: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const { data: inserted, error: insertErr } = await supabase
    .from(COLLECTIONS.FOUND_ITEMS)
    .insert(doc)
    .select('*')
    .single();
  if (insertErr) throw new Error(insertErr.message);

  const custodyDoc = {
    id: custodyRecordId,
    foundItemId: id,
    holderUserId: userId,
    custodyType: data.custodyStatus,
    institutionName: data.custodyInstitution || '',
    notes: data.additionalInfo || '',
    status: 'recorded',
    createdAt: now,
    updatedAt: now,
  };

  const { error: custodyErr } = await supabase.from(COLLECTIONS.CUSTODY_RECORDS).insert(custodyDoc);
  if (custodyErr) throw new Error(custodyErr.message);

  return inserted;
}

/**
 * Pure filtering and pagination helper for reports (used by DB queries & map search).
 * Computes distance strictly against blurredCoordinates to preserve location privacy.
 */
export function filterAndPaginateReports(
  items = [],
  {
    type = 'all',
    category = '',
    country = '',
    city = '',
    search = '',
    status = '',
    excludeCancelled = false,
    dateFrom = '',
    dateTo = '',
    lat = null,
    lng = null,
    radiusKm = null,
    userId = '',
    page = 1,
    limit = 12,
  } = {}
) {
  let filtered = [...items];

  if (type === 'lost' || type === 'found') {
    filtered = filtered.filter((item) => item.reportType === type);
  }
  if (category) {
    filtered = filtered.filter((item) => item.category === category);
  }
  if (status) {
    filtered = filtered.filter((item) => item.status === status);
  }
  if (excludeCancelled) {
    filtered = filtered.filter((item) => item.status !== 'cancelled' && item.status !== 'closed');
  }
  if (country) {
    const target = country.trim().toLowerCase();
    filtered = filtered.filter((item) => (item.country || '').toLowerCase().includes(target));
  }
  if (city) {
    const target = city.trim().toLowerCase();
    filtered = filtered.filter((item) => (item.city || '').toLowerCase().includes(target));
  }
  if (search) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter((item) =>
      [item.itemName, item.description, item.country, item.city, item.approximateLocation, item.category]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }
  if (dateFrom) {
    const fromMs = Date.parse(dateFrom);
    if (!Number.isNaN(fromMs)) {
      filtered = filtered.filter((item) => {
        const eventMs = Date.parse(item.lostAt || item.foundAt || item.eventDate || item.createdAt);
        return !Number.isNaN(eventMs) && eventMs >= fromMs;
      });
    }
  }
  if (dateTo) {
    const toMs = Date.parse(dateTo);
    if (!Number.isNaN(toMs)) {
      filtered = filtered.filter((item) => {
        const eventMs = Date.parse(item.lostAt || item.foundAt || item.eventDate || item.createdAt);
        return !Number.isNaN(eventMs) && eventMs <= toMs;
      });
    }
  }

  const hasCenter =
    lat !== null &&
    lng !== null &&
    lat !== '' &&
    lng !== '' &&
    !Number.isNaN(Number(lat)) &&
    !Number.isNaN(Number(lng));
  const centerCoord = hasCenter ? { lat: Number(lat), lng: Number(lng) } : null;
  const maxRadius =
    radiusKm !== null && radiusKm !== '' && !Number.isNaN(Number(radiusKm)) ? Number(radiusKm) : null;

  if (centerCoord) {
    filtered = filtered
      .map((item) => {
        const dist = calculateDistanceKm(centerCoord, item.blurredCoordinates);
        return { ...item, _distanceKm: dist };
      })
      .filter((item) => {
        if (maxRadius !== null && maxRadius > 0) {
          return item._distanceKm !== null && item._distanceKm <= maxRadius;
        }
        return true;
      });
  }

  filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 12));
  const safePage = Math.max(1, Number(page) || 1);
  const start = (safePage - 1) * safeLimit;
  const paged = filtered.slice(start, start + safeLimit);

  return {
    total: filtered.length,
    page: safePage,
    limit: safeLimit,
    items: paged.map((item) => {
      const projected = userId ? toAuthorizedReport(item) : toPublicReport(item);
      if (item._distanceKm !== undefined && item._distanceKm !== null) {
        projected.distanceKm = item._distanceKm;
      }
      return projected;
    }),
  };
}

/**
 * Lists reports across lost_items and/or found_items with clean filtering and pagination.
 */
export async function listReports(filters = {}) {
  const { type = 'all', category = '', status = '', userId = '' } = filters;
  const supabase = getSupabaseAdmin();
  const tables = [];

  if (type === 'lost' || type === 'all') {
    tables.push(COLLECTIONS.LOST_ITEMS);
  }
  if (type === 'found' || type === 'all') {
    tables.push(COLLECTIONS.FOUND_ITEMS);
  }

  const responses = await Promise.all(
    tables.map((table) => {
      let query = supabase.from(table).select('*').limit(150);
      if (userId) query = query.eq('userId', userId);
      if (category) query = query.eq('category', category);
      if (status) query = query.eq('status', status);
      return query;
    })
  );

  const rawItems = responses.flatMap((r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data || [];
  });

  return filterAndPaginateReports(rawItems, filters);
}

export async function findReportById(id) {
  const supabase = getSupabaseAdmin();
  const { data: lostRow, error: lostErr } = await supabase
    .from(COLLECTIONS.LOST_ITEMS)
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (lostErr) throw new Error(lostErr.message);
  if (lostRow) return { collection: COLLECTIONS.LOST_ITEMS, doc: lostRow };

  const { data: foundRow, error: foundErr } = await supabase
    .from(COLLECTIONS.FOUND_ITEMS)
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (foundErr) throw new Error(foundErr.message);
  if (foundRow) return { collection: COLLECTIONS.FOUND_ITEMS, doc: foundRow };

  return null;
}

export async function updateReportById(collection, id, updates) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(collection)
    .update({
      ...updates,
      updatedAt: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteOrCancelReportById(collection, id) {
  return updateReportById(collection, id, { status: 'cancelled' });
}
