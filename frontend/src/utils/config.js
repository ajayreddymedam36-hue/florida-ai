/**
 * Frontend public configuration values read from Vite environment variables.
 * Uses free OpenStreetMap (Leaflet) by default with zero billing required.
 */
export const appConfig = {
  apiBaseUrl:
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api'),
  supabaseConfigured: Boolean(
    import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  ),
  googleMapsConfigured: Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  mapsConfigured: true,
  mapsProvider: import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? 'Google Maps' : 'OpenStreetMap (Leaflet)',
};
