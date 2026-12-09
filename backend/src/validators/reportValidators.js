import { ITEM_CATEGORIES } from '../config/collections.js';

export const CUSTODY_OPTIONS = Object.freeze([
  'Item is safely with me temporarily.',
  'Item has been submitted to an authorised lost-and-found desk.',
  'Item is with an authorised institution or organisation.',
  'Other safe custody arrangement.',
]);

export const REPORT_STATUSES = Object.freeze([
  'active',
  'potential_match',
  'claim_submitted',
  'recovered',
  'cancelled',
  'closed',
]);

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function parseCoordinates(input) {
  if (!input) return null;
  let parsed = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return null;
    }
  }
  const lat = Number(parsed?.lat);
  const lng = Number(parsed?.lng);
  if (
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function validateImageFile(file) {
  if (!file) {
    return { valid: true };
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP image.',
    };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Image size exceeds the 5 MB limit.',
    };
  }
  return { valid: true };
}

function validateCommonReportFields(body = {}) {
  const errors = [];

  const itemName = typeof body.itemName === 'string' ? body.itemName.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
  const color = typeof body.color === 'string' ? body.color.trim() : '';
  const distinctiveFeatures =
    typeof body.distinctiveFeatures === 'string' ? body.distinctiveFeatures.trim() : '';
  const privateVerificationNote =
    typeof body.privateVerificationNote === 'string' ? body.privateVerificationNote.trim() : '';
  const country = typeof body.country === 'string' ? body.country.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const approximateLocation =
    typeof body.approximateLocation === 'string' ? body.approximateLocation.trim() : '';
  const additionalInfo =
    typeof body.additionalInfo === 'string' ? body.additionalInfo.trim() : '';
  const coordinates = parseCoordinates(body.coordinates);

  if (itemName.length < 2 || itemName.length > 120) {
    errors.push('Item name must be between 2 and 120 characters.');
  }
  if (!ITEM_CATEGORIES.includes(category)) {
    errors.push('Please select a valid item category.');
  }
  if (description.length < 10 || description.length > 2000) {
    errors.push('Description must be between 10 and 2000 characters.');
  }
  if (color.length < 2 || color.length > 60) {
    errors.push('Colour is required (2-60 characters).');
  }
  if (country.length < 2 || country.length > 80) {
    errors.push('Country is required.');
  }
  if (city.length < 2 || city.length > 80) {
    errors.push('City is required.');
  }
  if (approximateLocation.length < 3 || approximateLocation.length > 200) {
    errors.push('Approximate location is required (3-200 characters).');
  }

  return {
    errors,
    common: {
      itemName,
      category,
      description,
      brand: brand || 'Unknown',
      color,
      distinctiveFeatures,
      privateVerificationNote,
      country,
      city,
      approximateLocation,
      additionalInfo,
      coordinates,
    },
  };
}

export function validateLostReportInput(body = {}, file = null) {
  const { errors, common } = validateCommonReportFields(body);
  const lostAt = typeof body.lostAt === 'string' ? body.lostAt.trim() : '';

  if (!lostAt || Number.isNaN(Date.parse(lostAt))) {
    errors.push('Please provide a valid date and approximate time when the item was lost.');
  }

  const imageCheck = validateImageFile(file);
  if (!imageCheck.valid) {
    errors.push(imageCheck.error);
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      ...common,
      lostAt: lostAt ? new Date(lostAt).toISOString() : null,
    },
  };
}

export function validateFoundReportInput(body = {}, file = null) {
  const { errors, common } = validateCommonReportFields(body);
  const foundAt = typeof body.foundAt === 'string' ? body.foundAt.trim() : '';
  const custodyStatus = typeof body.custodyStatus === 'string' ? body.custodyStatus.trim() : '';
  const custodyInstitution =
    typeof body.custodyInstitution === 'string' ? body.custodyInstitution.trim() : '';

  if (!foundAt || Number.isNaN(Date.parse(foundAt))) {
    errors.push('Please provide a valid date and time when the item was found.');
  }

  if (!CUSTODY_OPTIONS.includes(custodyStatus)) {
    errors.push('Please select a valid current custody status.');
  }

  const imageCheck = validateImageFile(file);
  if (!imageCheck.valid) {
    errors.push(imageCheck.error);
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      ...common,
      foundAt: foundAt ? new Date(foundAt).toISOString() : null,
      custodyStatus,
      custodyInstitution,
    },
  };
}

export function validateReportPatchInput(body = {}) {
  const errors = [];
  const updates = {};

  if (body.itemName !== undefined) {
    const val = String(body.itemName).trim();
    if (val.length < 2 || val.length > 120) {
      errors.push('Item name must be 2-120 characters.');
    } else {
      updates.itemName = val;
    }
  }

  if (body.description !== undefined) {
    const val = String(body.description).trim();
    if (val.length < 10 || val.length > 2000) {
      errors.push('Description must be 10-2000 characters.');
    } else {
      updates.description = val;
    }
  }

  if (body.approximateLocation !== undefined) {
    const val = String(body.approximateLocation).trim();
    if (val.length < 3 || val.length > 200) {
      errors.push('Approximate location must be 3-200 characters.');
    } else {
      updates.approximateLocation = val;
    }
  }

  if (body.status !== undefined) {
    const val = String(body.status).trim();
    if (!REPORT_STATUSES.includes(val)) {
      errors.push('Invalid report status.');
    } else {
      updates.status = val;
    }
  }

  if (Object.keys(updates).length === 0 && errors.length === 0) {
    errors.push('No valid fields provided for update.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: updates,
  };
}
