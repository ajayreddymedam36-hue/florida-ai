import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Send,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchClaimById, verifyClaimAnswers } from '../services/apiClient.js';

export default function OwnershipVerificationPage() {
  const { id } = useParams();
  const { getIdToken } = useAuth();

  const [claimData, setClaimData] = useState(null);
  const [answersMap, setAnswersMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await getIdToken();
        const res = await fetchClaimById(id, token);
        if (!active) return;
        setClaimData(res);
        const initial = {};
        (res.verification?.claimantAnswers || []).forEach((a) => {
          initial[a.questionId] = a.answer;
        });
        setAnswersMap(initial);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load verification session.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, getIdToken]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!claimData?.verification?.questions) return;

    setSubmitting(true);
    setError('');
    try {
      const token = await getIdToken();
      const answers = claimData.verification.questions.map((q) => ({
        questionId: q.id,
        answer: answersMap[q.id] || '',
      }));
      const res = await verifyClaimAnswers(id, answers, token);
      setClaimData(res);
    } catch (err) {
      setError(err.message || 'Unable to submit verification answers.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
        Loading private verification questions...
      </div>
    );
  }

  const claim = claimData?.claim;
  const verification = claimData?.verification;
  const assessment = verification?.assessment;
  const questions = verification?.questions || [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-violet-300">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Ownership Verification</h1>
            <p className="text-xs text-slate-500">
              Private answers are evaluated on our backend against the finder’s recorded details.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {claim?.hasCompetingClaims && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Another claimant has also submitted a claim for this item. For security, your submission will be
              reviewed by an administrator.
            </span>
          </div>
        )}

        {/* Evaluation Result Banner */}
        {assessment && (
          <div
            className={`mt-6 rounded-xl border p-5 ${
              assessment.decision === 'approved'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : assessment.decision === 'requires_admin_review'
                  ? 'border-amber-200 bg-amber-50 text-amber-950'
                  : 'border-rose-200 bg-rose-50 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {assessment.decision === 'approved' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : assessment.decision === 'requires_admin_review' ? (
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              ) : (
                <XCircle className="h-5 w-5 text-rose-600" />
              )}
              <span>
                {assessment.decision === 'approved'
                  ? 'Ownership Verified'
                  : assessment.decision === 'requires_admin_review'
                    ? 'Escalated for Admin Review'
                    : 'Verification Not Approved'}
              </span>
            </div>
            <p className="mt-2 text-sm">{assessment.summary}</p>

            {assessment.decision === 'approved' && (
              <div className="mt-4">
                <Link
                  to="/recovery"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  Proceed to Recovery Tracking
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Questions Form */}
        {!assessment && questions.length > 0 && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {questions.map((q, index) => (
              <div key={q.id}>
                <label htmlFor={`q-${q.id}`} className="block text-sm font-semibold text-navy-900">
                  {index + 1}. {q.prompt}
                </label>
                <textarea
                  id={`q-${q.id}`}
                  rows={2}
                  required
                  value={answersMap[q.id] || ''}
                  onChange={(e) =>
                    setAnswersMap((prev) => ({
                      ...prev,
                      [q.id]: e.target.value,
                    }))
                  }
                  placeholder="Provide specific details only the owner would know..."
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
                />
              </div>
            ))}

            <div className="flex items-start gap-2 text-xs text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
              <span>
                AI never auto-approves ownership based on similarity alone; deterministic private details or
                admin review are always required.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting ? 'Evaluating Answers...' : 'Submit Verification Answers'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
