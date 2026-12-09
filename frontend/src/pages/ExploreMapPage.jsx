import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Search,
  Crosshair,
  ShieldCheck,
  Calendar,
  Tag,
  Loader2,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchMatches, fetchReports } from '../services/apiClient.js';
import { ITEM_CATEGORIES, REPORT_STATUS_LABELS } from '../utils/constants.js';

function computeDateFrom(rangeKey) {
  if (!rangeKey) return '';
  const now = Date.now();
  const daysMap = { '24h': 1, '7d': 7, '30d': 30 };
  const days = daysMap[rangeKey];
  if (!days) return '';
  return new Date(now - days * 24 * 60 * 60 * 1000).toISOString();
}

export default function ExploreMapPage() {
  const { isAuthenticated, getIdToken } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateRange, setDateRange] = useState('');
  const [radiusKm, setRadiusKm] = useState('');
  const [centerCoord, setCenterCoord] = useState(null);
  const [showMatchesOnly, setShowMatchesOnly] = useState(false);

  const [reports, setReports] = useState([]);
  const [matchedReportIds, setMatchedReportIds] = useState(new Set());
  const [selectedReport, setSelectedReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [geoError, setGeoError] = useState('');

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);

  const loadMapReports = useCallback(async () => {
    setLoading(true);
    try {
      const token = isAuthenticated ? await getIdToken() : null;
      const params = {
        type: typeFilter,
        category: categoryFilter,
        search: searchQuery.trim(),
        excludeCancelled: 'true',
        dateFrom: computeDateFrom(dateRange),
        limit: 50,
      };
      if (centerCoord && radiusKm) {
        params.lat = centerCoord.lat;
        params.lng = centerCoord.lng;
        params.radiusKm = radiusKm;
      }

      const [reportsRes, matchesRes] = await Promise.allSettled([
        fetchReports(params, token),
        isAuthenticated && token ? fetchMatches({ limit: 50 }, token) : Promise.resolve({ matches: [] }),
      ]);

      if (reportsRes.status === 'fulfilled') {
        setConfigured(reportsRes.value.configured !== false);
        setReports(reportsRes.value.items || []);
      }

      if (matchesRes.status === 'fulfilled') {
        const ids = new Set();
        (matchesRes.value.matches || []).forEach((m) => {
          if (m.lostItemId) ids.add(m.lostItemId);
          if (m.foundItemId) ids.add(m.foundItemId);
        });
        setMatchedReportIds(ids);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, getIdToken, typeFilter, categoryFilter, searchQuery, dateRange, centerCoord, radiusKm]);

  useEffect(() => {
    loadMapReports();
  }, [loadMapReports]);

  const visibleReports = useMemo(() => {
    if (!showMatchesOnly) return reports;
    return reports.filter((r) => matchedReportIds.has(r.id));
  }, [reports, showMatchesOnly, matchedReportIds]);

  // Initialize free Leaflet + OpenStreetMap map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: [20.5937, 78.9629],
      zoom: 2,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Render color-coded markers on Leaflet map
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const latLngs = [];

    visibleReports.forEach((item) => {
      const coords = item.blurredCoordinates;
      if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number') return;

      const isMatched = matchedReportIds.has(item.id);
      const fillColor = isMatched ? '#7c3aed' : item.reportType === 'lost' ? '#e11d48' : '#059669';
      const pos = [coords.lat, coords.lng];

      const marker = L.circleMarker(pos, {
        radius: isMatched ? 10 : 8,
        color: '#ffffff',
        weight: 2,
        fillColor,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(`${item.reportType.toUpperCase()}: ${item.itemName}`, {
        direction: 'top',
      });

      marker.on('click', () => {
        setSelectedReport(item);
      });

      marker.addTo(layer);
      latLngs.push(pos);
    });

    if (latLngs.length > 0) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [40, 40], maxZoom: 13 });
    } else if (centerCoord) {
      map.setView([centerCoord.lat, centerCoord.lng], 11);
    }
  }, [visibleReports, matchedReportIds, centerCoord]);

  function handleUseMyLocation() {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenterCoord({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        if (!radiusKm) setRadiusKm('25');
      },
      () => {
        setGeoError('Unable to access your browser location.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">
            <MapPin className="h-3.5 w-3.5" />
            Privacy-Blurred OpenStreetMap Explorer
          </div>
          <h1 className="mt-3 text-3xl font-bold text-navy-900">Explore Lost &amp; Found Map</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search approximate public locations worldwide by city, country, category, date, and radius.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Lost Item
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Found Item
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-600" /> Potential Match
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-6">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search country, city, or location..."
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs text-navy-900 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
        >
          <option value="all">Lost &amp; Found</option>
          <option value="lost">Lost Only</option>
          <option value="found">Found Only</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
        >
          <option value="">All Categories</option>
          {ITEM_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
        >
          <option value="">Any Date</option>
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <div className="flex gap-2">
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
          >
            <option value="">Any Distance</option>
            <option value="5">Within 5 km</option>
            <option value="10">Within 10 km</option>
            <option value="25">Within 25 km</option>
            <option value="50">Within 50 km</option>
            <option value="100">Within 100 km</option>
          </select>

          <button
            type="button"
            onClick={handleUseMyLocation}
            title="Use my approximate area for distance filtering"
            className="shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-navy-900 hover:bg-slate-100"
          >
            <Crosshair className="h-4 w-4 text-violet-600" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-500">
          <ShieldCheck className="h-4 w-4 text-violet-600" />
          Public markers show blurred zones (~300–500 m) and never expose home addresses.
        </div>

        {isAuthenticated && (
          <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-navy-900">
            <input
              type="checkbox"
              checked={showMatchesOnly}
              onChange={(e) => setShowMatchesOnly(e.target.checked)}
              className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
            />
            <Sparkles className="h-3.5 w-3.5 text-violet-600" />
            Show My Potential Matches Only
          </label>
        )}
      </div>

      {geoError && <p className="mt-2 text-xs text-amber-700">{geoError}</p>}

      {/* Interactive Leaflet Map + Marker Details Panel */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div ref={mapContainerRef} className="z-0 h-[460px] w-full bg-slate-100" />
          </div>
        </div>

        {/* Selected Marker Details or Filtered Reports List */}
        <div className="space-y-4 lg:col-span-4">
          {selectedReport && (
            <div className="rounded-2xl border-2 border-violet-500 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    selectedReport.reportType === 'lost'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {selectedReport.reportType}
                </span>
                <span className="text-[11px] font-semibold text-violet-700">
                  {REPORT_STATUS_LABELS[selectedReport.status] || selectedReport.status}
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold text-navy-900">{selectedReport.itemName}</h3>
              <p className="mt-1 line-clamp-3 text-xs text-slate-600">{selectedReport.description}</p>
              <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                <p className="flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-violet-600" />
                  {selectedReport.category}
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-violet-600" />
                  {selectedReport.approximateLocation}, {selectedReport.city}, {selectedReport.country}
                </p>
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-violet-600" />
                  {new Date(selectedReport.eventDate).toLocaleDateString()}
                </p>
              </div>
              <Link
                to={`/reports/${selectedReport.id}`}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                View Details <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-navy-900">
                Matching Area Reports ({visibleReports.length})
              </h2>
            </div>

            {!configured && (
              <p className="mt-3 text-xs text-amber-700">
                Supabase is not configured yet; connect Supabase to query live reports.
              </p>
            )}

            {loading ? (
              <div className="flex py-10 items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                Searching reports...
              </div>
            ) : visibleReports.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No reports match your current location and filter criteria.
              </p>
            ) : (
              <div className="mt-3 max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
                {visibleReports.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedReport(item);
                      if (item.blurredCoordinates && mapRef.current) {
                        mapRef.current.setView(
                          [item.blurredCoordinates.lat, item.blurredCoordinates.lng],
                          13
                        );
                      }
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      selectedReport?.id === item.id
                        ? 'border-violet-500 bg-violet-50/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-navy-900">{item.itemName}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          matchedReportIds.has(item.id)
                            ? 'bg-violet-100 text-violet-700'
                            : item.reportType === 'lost'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {matchedReportIds.has(item.id) ? 'Match' : item.reportType}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-slate-500">
                      {item.approximateLocation}, {item.city}
                      {item.distanceKm !== undefined ? ` • ~${item.distanceKm} km` : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
