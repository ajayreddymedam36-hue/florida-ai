import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, XCircle, ShieldCheck, Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchClaims, reviewClaimByFinder } from '../services/apiClient.js';

/**
 * Allows any user who reported a Found Item to review incoming ownership claims
 * on THAT specific found item (approve/reject) without needing platform-wide admin role.
 */
export default function FinderClaimsReview({ foundItemId = '' }) {
  const { userProfile, getIdToken } = useAuth();
  const [finderClaims, setFinderClaims] = useState([]);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadClaims = useCallback(async () => {
    if (!userProfile?.uid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const token = await getIdToken();
      const res = await fetchClaims(token);
      const mineAsFinder = (res.claims || []).filter(
        (c) =>
          c.finderId === userProfile.uid &&
          (!foundItemId || c.foundItemId === foundItemId)
      );
      setFinderClaims(mineAsFinder);
    } catch (err) {
      setError(err.message || 'Unable to load claims for your found items.');
    } finally {
      setLoading(false);
    }
  }, [userProfile?.uid, foundItemId, getIdToken]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  async function handleDecision(claimId, decision) {
    setBusyId(claimId);
    setError('');
    setFeedback('');
    try {
      const token = await getIdToken();
      await reviewClaimByFinder(
        claimId,
        { decision, reviewNote: notes[claimId] || '' },
        token
      );
      setFeedback(
        decision === 'approve'
          ? 'Claim approved! Recovery workflow is now open for both you and the owner.'
          : 'Claim rejected.'
      );
      await loadClaims();
    } catch (err) {
      setError(err.message || 'Unable to submit review decision.');
    } finally {
      setBusyId('');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
        Checking incoming claims...
      </div>
    );
  }

  if (finderClaims.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-violet-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <ShieldCheck className="h-5 w-5 text-violet-600" />
            Claims on Your Found Item{foundItemId ? '' : 's'} ({finderClaims.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            You control approvals for items you found. Review the claimant’s answers before approving handover.
          </p>
        </div>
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

      <div className="mt-4 space-y-4">
        {finderClaims.map((claim) => {
          const verification = claim.verification;
          const isPendingReview = ['verification_pending', 'verification_requires_review'].includes(
            claim.status
          );

          return (
            <div key={claim.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                    {claim.status.replace(/_/g, ' ')}
                  </span>
                  {claim.hasCompetingClaims && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                      <AlertTriangle className="h-3 w-3" />
                      Multiple Claimants
                    </span>
                  )}
                  <h3 className="mt-1.5 text-sm font-bold text-navy-900">
                    {claim.foundItem?.itemName || 'Found Item Claim'}
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(claim.createdAt).toLocaleString()}
                </span>
              </div>

              {claim.claimantStatement && (
                <p className="mt-2 text-xs text-slate-700">
                  <strong>Claimant Note:</strong> {claim.claimantStatement}
                </p>
              )}

              {verification?.assessment?.summary && (
                <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-950">
                  <strong>Verification Summary:</strong> {verification.assessment.summary}
                </div>
              )}

              {verification?.questions?.length > 0 && (
                <div className="mt-3 space-y-2 text-xs">
                  {verification.questions.map((q) => {
                    const ans = verification.claimantAnswers?.find((a) => a.questionId === q.id);
                    return (
                      <div key={q.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                        <p className="font-semibold text-navy-900">{q.prompt}</p>
                        <p className="mt-1 text-slate-600">
                          <strong>Answer:</strong> {ans?.answer || 'Awaiting claimant answers'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {isPendingReview && verification?.claimantAnswers?.length > 0 && (
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={notes[claim.id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [claim.id]: e.target.value }))}
                    placeholder="Optional note for claimant..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyId === claim.id}
                    onClick={() => handleDecision(claim.id, 'approve')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Owner
                  </button>
                  <button
                    type="button"
                    disabled={busyId === claim.id}
                    onClick={() => handleDecision(claim.id, 'reject')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              )}

              {(claim.status === 'verified' || claim.status === 'recovered') && (
                <div className="mt-3">
                  <Link
                    to="/recovery"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
                  >
                    Open Recovery Tracking
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
