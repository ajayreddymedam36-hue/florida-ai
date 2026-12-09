import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  ShieldAlert,
  MapPin,
  Calendar,
  Filter,
  RefreshCw,
  Loader2,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchMatches, fetchReports, runMatchingForReport } from '../services/apiClient.js';
import { ITEM_CATEGORIES } from '../utils/constants.js';

export default function MatchesPage() {
  const { isAuthenticated, getIdToken, supabaseConfigured } = useAuth();

  const [matches, setMatches] = useState([]);
  const [myReports, setMyReports] = useState([]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [sortBy, setSortBy] = useState('score');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadMatches = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const token = await getIdToken();
      const [matchesRes, reportsRes] = await Promise.all([
        fetchMatches({ sortBy, category }, token),
        fetchReports({ mine: 'true', limit: 20 }, token),
      ]);
      setConfigured(matchesRes.configured !== false);
      setMatches(matchesRes.matches || []);
      const activeReports = (reportsRes.items || []).filter(
        (r) => !['closed', 'recovered', 'cancelled'].includes(r.status)
      );
      setMyReports(activeReports);
      if (activeReports.length > 0 && !selectedReportId) {
        setSelectedReportId(activeReports[0].id);
      }
    } catch (err) {
      setError(err.message || 'Unable to load AI matches.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, getIdToken, sortBy, category, selectedReportId]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  async function handleRunScan() {
    if (!selectedReportId) return;
    setScanning(true);
    setFeedback('');
    setError('');
    try {
      const token = await getIdToken();
      const res = await runMatchingForReport(selectedReportId, token);
      setFeedback(res.matching?.message || 'Matching scan completed.');
      await loadMatches();
    } catch (err) {
      setError(err.message || 'Unable to run Matching Agent.');
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">
            <Sparkles className="h-3.5 w-3.5" />
            Matching Agent Candidate Suggestions
          </div>
          <h1 className="mt-3 text-3xl font-bold text-navy-900">Potential AI Matches</h1>
          <p className="mt-1 text-sm text-slate-600">
            Transparent similarity scoring across visual traits, descriptions, location, and timestamps.
          </p>
        </div>

        {isAuthenticated && myReports.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedReportId}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
              aria-label="Select report to scan"
            >
              {myReports.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.reportType.toUpperCase()}] {r.itemName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRunScan}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {scanning ? 'Scanning...' : 'Run Matching Scan'}
            </button>
          </div>
        )}
      </div>

      {/* Required Disclaimer */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <p className="font-medium">
          AI-generated matches are suggestions only. Ownership must be verified before an item can be
          returned.
        </p>
      </div>

      {!isAuthenticated ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <Sparkles className="mx-auto h-9 w-9 text-violet-600" />
          <h2 className="mt-3 text-xl font-bold text-navy-900">Sign In to View Your AI Matches</h2>
          <p className="mt-2 text-sm text-slate-600">
            For privacy, candidate matches are only shown to authenticated report owners and admins.
          </p>
          {!supabaseConfigured && (
            <p className="mt-2 text-xs text-amber-700">
              Supabase credentials are required in <code>frontend/.env</code> and <code>backend/.env</code>.
            </p>
          )}
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/login"
              className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              Create Account
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Filter className="h-4 w-4 text-violet-600" />
              Filters:
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
            >
              <option value="score">Highest Match Score</option>
              <option value="nearest">Nearest Location</option>
              <option value="recent">Most Recent Reports</option>
            </select>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
            >
              <option value="">All Categories</option>
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {feedback && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              {feedback}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {!configured && (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              Supabase is not configured on the backend yet. Configure Supabase credentials to store and view
              live AI matches.
            </div>
          )}

          {loading ? (
            <div className="flex py-16 items-center justify-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
              Loading candidate matches...
            </div>
          ) : matches.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
              <p className="text-base font-bold text-navy-900">No potential matches found yet</p>
              <p className="mt-2 text-sm text-slate-600">
                When a lost item and found item share compatible visual traits, descriptions, location, and
                timeframes, they will appear here automatically.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <Link
                  to="/report-lost"
                  className="rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white"
                >
                  Report Lost Item
                </Link>
                <Link
                  to="/report-found"
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-navy-900"
                >
                  Report Found Item
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {matches.map((match) => (
                <div
                  key={match.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <span className="rounded-xl bg-violet-600 px-3.5 py-1.5 text-sm font-bold text-white">
                        {match.matchScore}% Match Score
                      </span>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {match.category}
                      </span>
                      {match.aiEnhanced && (
                        <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">
                          Gemini Refined
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/claims/new?matchId=${match.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
                    >
                      This may be my item
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {/* Lost vs Found comparison */}
                  <div className="mt-5 grid gap-5 md:grid-cols-2">
                    {[
                      { label: 'Lost Report', item: match.lostItem, tone: 'rose' },
                      { label: 'Found Report', item: match.foundItem, tone: 'emerald' },
                    ].map(({ label, item, tone }) => (
                      <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            tone === 'rose'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {label}
                        </span>
                        {item ? (
                          <div className="mt-3 flex gap-3.5">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.itemName}
                                className="h-20 w-20 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-[10px] text-slate-500">
                                No Photo
                              </div>
                            )}
                            <div className="min-w-0">
                              <Link
                                to={`/reports/${item.id}`}
                                className="font-bold text-navy-900 hover:text-violet-600"
                              >
                                {item.itemName}
                              </Link>
                              <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>
                              <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
                                <MapPin className="h-3 w-3 text-violet-500" />
                                {item.approximateLocation}, {item.city}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                                <Calendar className="h-3 w-3 text-violet-500" />
                                {new Date(item.eventDate).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-slate-500">Report details unavailable.</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Reasons & Score Breakdown */}
                  <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold text-navy-900">Why AI Suggested This Match</p>
                      <ul className="mt-2 space-y-1">
                        {match.reasons?.map((reason, idx) => (
                          <li key={idx} className="flex items-center gap-1.5 text-xs text-slate-600">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {match.scoreBreakdown && (
                      <div className="grid grid-cols-5 gap-2 text-center text-[11px]">
                        {[
                          { label: 'Image', val: match.scoreBreakdown.imageSimilarity },
                          { label: 'Desc', val: match.scoreBreakdown.descriptionSimilarity },
                          { label: 'Traits', val: match.scoreBreakdown.itemCharacteristics },
                          { label: 'Place', val: match.scoreBreakdown.locationProximity },
                          { label: 'Time', val: match.scoreBreakdown.timeCompatibility },
                        ].map((b) => (
                          <div key={b.label} className="rounded-lg bg-slate-50 p-2">
                            <p className="font-bold text-navy-900">{b.val}%</p>
                            <p className="text-slate-500">{b.label}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
