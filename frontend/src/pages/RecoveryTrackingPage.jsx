import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Handshake,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  confirmRecoveryCompletion,
  fetchRecoveries,
  updateRecoveryStatus,
} from '../services/apiClient.js';

export default function RecoveryTrackingPage() {
  const { userProfile, getIdToken } = useAuth();
  const [recoveries, setRecoveries] = useState([]);
  const [handoverInputs, setHandoverInputs] = useState({});
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const loadRecoveries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getIdToken();
      const res = await fetchRecoveries(token);
      setConfigured(res.configured !== false);
      setRecoveries(res.recoveries || []);
    } catch (err) {
      setError(err.message || 'Unable to load recovery records.');
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadRecoveries();
  }, [loadRecoveries]);

  async function handleArrangeHandover(recovery) {
    const chosenLocation =
      handoverInputs[recovery.id] || recovery.suggestedLocations?.[0]?.label || '';
    if (!chosenLocation) return;

    setBusyId(recovery.id);
    setError('');
    try {
      const token = await getIdToken();
      await updateRecoveryStatus(
        recovery.id,
        {
          status: 'Recovery Arranged',
          handoverLocation: chosenLocation,
          note: `Safe handover scheduled at ${chosenLocation}`,
        },
        token
      );
      await loadRecoveries();
    } catch (err) {
      setError(err.message || 'Unable to update handover arrangement.');
    } finally {
      setBusyId('');
    }
  }

  async function handleConfirmRecovery(recoveryId) {
    setBusyId(recoveryId);
    setError('');
    try {
      const token = await getIdToken();
      await confirmRecoveryCompletion(recoveryId, 'Confirmed safe handover inside Findora AI.', token);
      await loadRecoveries();
    } catch (err) {
      setError(err.message || 'Unable to confirm recovery.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          <Handshake className="h-3.5 w-3.5" />
          Recovery Coordinator Agent
        </div>
        <h1 className="mt-3 text-3xl font-bold text-navy-900">Recovery Tracking</h1>
        <p className="mt-1 text-sm text-slate-600">
          Coordinate safe public or authorised-desk handovers and confirm item return.
        </p>
      </div>

      {/* Safety Guardrail Banner */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50/70 p-4 text-xs text-navy-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
        <span>
          <strong>Safety Policy:</strong> Never meet at a stranger’s home or share private residential
          addresses. Use authorised lost-and-found desks or staffed public venues. Both owner and finder (or
          an admin) must confirm before an item is marked <strong>Recovered</strong>.
        </span>
      </div>

      {!configured && (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Supabase is not configured yet. Configure Supabase credentials to store and track recoveries.
        </div>
      )}

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex py-16 items-center justify-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
          Loading recovery workflows...
        </div>
      ) : recoveries.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <Handshake className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-base font-bold text-navy-900">No active recoveries yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Once a claim passes ownership verification, safe handover coordination starts here automatically.
          </p>
          <Link
            to="/matches"
            className="mt-5 inline-block rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white"
          >
            View AI Matches
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {recoveries.map((rec) => {
            const isOwner = userProfile?.uid === rec.ownerId;
            const userAlreadyConfirmed = isOwner ? rec.ownerConfirmed : rec.finderConfirmed;

            return (
              <div key={rec.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <span className="rounded-full bg-navy-900 px-3 py-1 text-xs font-semibold text-white">
                      {rec.status}
                    </span>
                    <h2 className="mt-2 text-lg font-bold text-navy-900">
                      {rec.foundItem?.itemName || 'Verified Item Recovery'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Your role: <strong>{isOwner ? 'Verified Owner' : 'Finder'}</strong> &middot; Custody:{' '}
                      {rec.custodyStatus}
                    </p>
                  </div>

                  <div className="flex gap-2 text-xs">
                    <span
                      className={`rounded-lg px-2.5 py-1 font-semibold ${
                        rec.ownerConfirmed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Owner: {rec.ownerConfirmed ? 'Confirmed' : 'Pending'}
                    </span>
                    <span
                      className={`rounded-lg px-2.5 py-1 font-semibold ${
                        rec.finderConfirmed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Finder: {rec.finderConfirmed ? 'Confirmed' : 'Pending'}
                    </span>
                  </div>
                </div>

                {/* Safe Handover Location Arrangement */}
                {rec.status !== 'Recovered' && rec.status !== 'Cancelled' && (
                  <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                      <MapPin className="h-3.5 w-3.5 text-violet-600" />
                      Safe Public Handover Point
                    </p>

                    {rec.handoverLocation && (
                      <p className="mt-1.5 text-xs text-emerald-800">
                        Scheduled Location: <strong>{rec.handoverLocation}</strong>
                      </p>
                    )}

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={handoverInputs[rec.id] ?? rec.handoverLocation ?? ''}
                        onChange={(e) =>
                          setHandoverInputs((prev) => ({ ...prev, [rec.id]: e.target.value }))
                        }
                        placeholder="Select or enter a safe public venue / authorised desk..."
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleArrangeHandover(rec)}
                        disabled={busyId === rec.id}
                        className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                      >
                        {busyId === rec.id ? 'Saving...' : 'Set Safe Handover'}
                      </button>
                    </div>

                    {rec.suggestedLocations?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {rec.suggestedLocations.map((loc, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setHandoverInputs((prev) => ({ ...prev, [rec.id]: loc.label }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 hover:border-violet-400"
                          >
                            + {loc.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                      <span className="flex items-center gap-1.5 text-xs text-slate-600">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        Confirm once the item has been physically returned.
                      </span>
                      <button
                        type="button"
                        disabled={userAlreadyConfirmed || busyId === rec.id}
                        onClick={() => handleConfirmRecovery(rec.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {userAlreadyConfirmed ? 'You Confirmed' : 'Confirm Item Returned'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Activity History */}
                <div className="mt-5">
                  <p className="text-xs font-bold text-navy-900">Recovery Activity History</p>
                  <ul className="mt-2 space-y-2">
                    {(rec.history || []).map((entry, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                        <div>
                          <span className="font-semibold text-navy-900">{entry.status}</span> &mdash;{' '}
                          {entry.note}{' '}
                          <span className="text-[11px] text-slate-400">
                            ({new Date(entry.timestamp).toLocaleString()})
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
