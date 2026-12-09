import { env } from './env.js';

/**
 * Reports map & geocoding provider status.
 * Uses OpenStreetMap Nominatim for free global geocoding when no Google Maps key is set.
 */
export function getMapsStatus() {
  return {
    configured: true,
    provider: env.maps.serverApiKey ? 'google_maps' : 'openstreetmap_nominatim',
  };
}

/**
 * Geocodes a city/location string via Google Maps (if configured) or OpenStreetMap Nominatim (free, no billing).
 */
export async function geocodeLocation(address, { fetchImpl = fetch } = {}) {
  const clean = String(address || '').trim();
  if (!clean) {
    return {
      configured: true,
      provider: env.maps.serverApiKey ? 'google_maps' : 'openstreetmap_nominatim',
      results: [],
    };
  }

  if (env.maps.serverApiKey) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(clean)}&key=${encodeURIComponent(env.maps.serverApiKey)}`;
    const res = await fetchImpl(url);
    if (!res.ok) {
      throw new Error(`Geocoding request failed with status ${res.status}`);
    }
    const data = await res.json();

    const results = (data.results || []).slice(0, 5).map((item) => ({
      formattedAddress: item.formatted_address,
      coordinates: {
        lat: item.geometry?.location?.lat,
        lng: item.geometry?.location?.lng,
      },
    }));

    return {
      configured: true,
      provider: 'google_maps',
      status: data.status,
      results,
    };
  }

  // Free OpenStreetMap Nominatim geocoding (no API key or billing required)
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(clean)}`;
  const res = await fetchImpl(url, {
    headers: {
      'User-Agent': 'FindoraAI/1.0 (Lost and Found Platform)',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error(`OpenStreetMap geocoding failed with status ${res.status}`);
  }
  const data = await res.json();

  const results = (Array.isArray(data) ? data : []).slice(0, 5).map((item) => ({
    formattedAddress: item.display_name,
    coordinates: {
      lat: Number(item.lat),
      lng: Number(item.lon),
    },
  }));

  return {
    configured: true,
    provider: 'openstreetmap_nominatim',
    results,
  };
}
