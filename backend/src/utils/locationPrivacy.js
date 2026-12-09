/**
 * Privacy helpers for geographic coordinates.
 * Public maps and listings must never expose exact home or personal coordinates.
 */

const BLUR_RADIUS_DEGREES = 0.0045; // ~450-500 meters at mid-latitudes

/**
 * Applies a bounded random offset to latitude/longitude so public markers
 * stay within the general neighborhood (~300-500m) without revealing exact spots.
 */
export function blurCoordinates(coordinates) {
  if (
    !coordinates ||
    typeof coordinates.lat !== 'number' ||
    typeof coordinates.lng !== 'number' ||
    Number.isNaN(coordinates.lat) ||
    Number.isNaN(coordinates.lng)
  ) {
    return null;
  }

  // Random angle and radius between 40% and 100% of BLUR_RADIUS_DEGREES
  const angle = Math.random() * 2 * Math.PI;
  const distance = (0.4 + Math.random() * 0.6) * BLUR_RADIUS_DEGREES;

  const lat = Number((coordinates.lat + Math.sin(angle) * distance).toFixed(4));
  const lng = Number((coordinates.lng + Math.cos(angle) * distance).toFixed(4));

  return {
    lat: Math.max(-90, Math.min(90, lat)),
    lng: Math.max(-180, Math.min(180, lng)),
    blurred: true,
  };
}

/**
 * Calculates Haversine great-circle distance in kilometers between two {lat, lng} points.
 */
export function calculateDistanceKm(coordA, coordB) {
  if (!coordA || !coordB) return null;
  const lat1 = Number(coordA.lat);
  const lng1 = Number(coordA.lng);
  const lat2 = Number(coordB.lat);
  const lng2 = Number(coordB.lng);
  if ([lat1, lng1, lat2, lng2].some((n) => Number.isNaN(n))) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}
