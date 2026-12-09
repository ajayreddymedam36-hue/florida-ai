const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d\s().-]{6,24}$/;

/**
 * Validates user registration input.
 * Rejects empty required fields and normalizes strings cleanly.
 */
export function validateRegisterInput(body = {}, { requirePassword = true } = {}) {
  const errors = [];
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const country = typeof body.country === 'string' ? body.country.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';

  if (fullName.length < 2 || fullName.length > 100) {
    errors.push('Full name must be between 2 and 100 characters.');
  }

  if (!EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (requirePassword) {
    if (password.length < 8) {
      errors.push('Password must be at least 8 characters long.');
    }
  }

  if (phone && !PHONE_REGEX.test(phone)) {
    errors.push('Phone number format is invalid.');
  }

  if (country.length < 2 || country.length > 80) {
    errors.push('Country is required (2-80 characters).');
  }

  if (city.length < 2 || city.length > 80) {
    errors.push('City is required (2-80 characters).');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { fullName, email, password, phone, country, city },
  };
}

/**
 * Validates user profile update input (never allows role, uid, email, or status changes).
 */
export function validateProfileUpdateInput(body = {}) {
  const errors = [];
  const updates = {};

  if (body.fullName !== undefined) {
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    if (fullName.length < 2 || fullName.length > 100) {
      errors.push('Full name must be between 2 and 100 characters.');
    } else {
      updates.fullName = fullName;
    }
  }

  if (body.phone !== undefined) {
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (phone && !PHONE_REGEX.test(phone)) {
      errors.push('Phone number format is invalid.');
    } else {
      updates.phone = phone;
    }
  }

  if (body.country !== undefined) {
    const country = typeof body.country === 'string' ? body.country.trim() : '';
    if (country.length < 2 || country.length > 80) {
      errors.push('Country must be between 2 and 80 characters.');
    } else {
      updates.country = country;
    }
  }

  if (body.city !== undefined) {
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    if (city.length < 2 || city.length > 80) {
      errors.push('City must be between 2 and 80 characters.');
    } else {
      updates.city = city;
    }
  }

  if (Object.keys(updates).length === 0 && errors.length === 0) {
    errors.push('Provide at least one allowed profile field to update.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: updates,
  };
}
