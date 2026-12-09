import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Crosshair, ShieldCheck, AlertCircle, Search } from 'lucide-react';
import { geocodePlace } from '../services/apiClient.js';

/**
 * Interactive Map Location Picker using free OpenStreetMap + Leaflet (zero billing required).
 * Allows clicking anywhere on the map, searching an area/city, or using browser geolocation.
 */
export default function LocationPicker({ coordinates, onChange }) {
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;

    const initialCenter =
      coordinates?.lat && coordinates?.lng
        ? [Number(coordinates.lat), Number(coordinates.lng)]
        : [20.5937, 78.9629];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: coordinates?.lat ? 13 : 3,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e) => {
      onChangeRef.current({
        lat: Number(e.latlng.lat.toFixed(4)),
        lng: Number(e.latlng.lng.toFixed(4)),
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const lat = Number(coordinates?.lat);
    const lng = Number(coordinates?.lng);
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      coordinates?.lat === '' ||
      coordinates?.lng === '' ||
      coordinates === null
    ) {
      return;
    }

    const pos = [lat, lng];
    if (!markerRef.current) {
      markerRef.current = L.circleMarker(pos, {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: '#7c3aed',
        fillOpacity: 1,
      }).addTo(map);

      circleRef.current = L.circle(pos, {
        radius: 450,
        color: '#7c3aed',
        weight: 1.5,
        fillColor: '#7c3aed',
        fillOpacity: 0.16,
      }).addTo(map);
    } else {
      markerRef.current.setLatLng(pos);
      circleRef.current.setLatLng(pos);
    }

    map.setView(pos, Math.max(map.getZoom(), 13));
  }, [coordinates]);

  async function handleFindPlace() {
    if (!placeQuery.trim()) return;
    setGeoError('');
    setSearchingPlace(true);
    try {
      const res = await geocodePlace(placeQuery.trim());
      const first = res.results?.[0];
      if (!first?.coordinates) {
        setGeoError('Could not find that location. Try a city or landmark name, or click the map directly.');
      } else {
        onChange({
          lat: Number(first.coordinates.lat.toFixed(4)),
          lng: Number(first.coordinates.lng.toFixed(4)),
        });
      }
    } catch {
      setGeoError('Location lookup failed. You can click the map directly.');
    } finally {
      setSearchingPlace(false);
    }
  }

  function handleUseCurrentArea() {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable. Click the map or enter coordinates manually.');
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGeoLoading(false);
      },
      () => {
        setGeoError('Location permission denied. You can click the map directly.');
        setGeoLoading(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  function handleCoordinateField(field, value) {
    if (value === '') {
      if (!coordinates) return;
      const updated = { ...coordinates, [field]: '' };
      if (updated.lat === '' && updated.lng === '') {
        onChange(null);
      } else {
        onChange(updated);
      }
      return;
    }
    const num = Number(value);
    onChange({
      lat: field === 'lat' ? (Number.isNaN(num) ? value : num) : (coordinates?.lat ?? ''),
      lng: field === 'lng' ? (Number.isNaN(num) ? value : num) : (coordinates?.lng ?? ''),
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-violet-600" />
          <span className="text-sm font-semibold text-navy-900">Map Location Picker (OpenStreetMap)</span>
        </div>

        <button
          type="button"
          onClick={handleUseCurrentArea}
          disabled={geoLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100 disabled:opacity-60"
        >
          <Crosshair className="h-3.5 w-3.5 text-violet-600" />
          {geoLoading ? 'Detecting...' : 'Use Approximate Area'}
        </button>
      </div>

      {/* Free Nominatim Place Search */}
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={placeQuery}
          onChange={(e) => setPlaceQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleFindPlace();
            }
          }}
          placeholder="Search city or landmark (e.g. Indiranagar Bengaluru)..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-navy-900 focus:border-violet-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleFindPlace}
          disabled={searchingPlace}
          className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
        >
          <Search className="h-3.5 w-3.5" />
          {searchingPlace ? 'Finding...' : 'Locate'}
        </button>
      </div>

      {/* Live Interactive Leaflet Map */}
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-300">
        <div ref={mapContainerRef} className="z-0 h-56 w-full bg-slate-200" />
        <p className="bg-white px-3 py-1.5 text-[11px] text-slate-500">
          Click anywhere on the map to set the approximate area (purple circle shows ~450 m privacy zone).
        </p>
      </div>

      {geoError && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {geoError}
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-600">Latitude (Optional)</label>
          <input
            type="number"
            step="any"
            min="-90"
            max="90"
            value={coordinates?.lat ?? ''}
            onChange={(e) => handleCoordinateField('lat', e.target.value)}
            placeholder="e.g. 12.9716"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">Longitude (Optional)</label>
          <input
            type="number"
            step="any"
            min="-180"
            max="180"
            value={coordinates?.lng ?? ''}
            onChange={(e) => handleCoordinateField('lng', e.target.value)}
            placeholder="e.g. 77.5946"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900 focus:border-violet-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-3 flex items-start gap-2 text-[11px] text-slate-500">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600" />
        <span>
          Privacy protection: public listings automatically blur coordinates (~300–500 m). Never enter your
          home address.
        </span>
      </div>
    </div>
  );
}
