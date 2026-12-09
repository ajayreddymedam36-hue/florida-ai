/**
 * Canonical Cloud Firestore collection names for Findora AI.
 * Keeps collection references consistent across controllers, services, and agents.
 */
export const COLLECTIONS = Object.freeze({
  USERS: 'users',
  LOST_ITEMS: 'lost_items',
  FOUND_ITEMS: 'found_items',
  MATCHES: 'matches',
  CLAIMS: 'claims',
  VERIFICATIONS: 'verifications',
  NOTIFICATIONS: 'notifications',
  RECOVERIES: 'recoveries',
  CUSTODY_RECORDS: 'custody_records',
  AUDIT_LOGS: 'audit_logs',
});

export const USER_ROLES = Object.freeze({
  USER: 'user',
  ADMIN: 'admin',
});

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

export const ITEM_CATEGORIES = [
  'Electronics',
  'Mobile Phones',
  'Laptops',
  'Bags',
  'Wallets',
  'Documents',
  'Jewellery',
  'Clothing',
  'Accessories',
  'Books',
  'Keys',
  'Other',
];
