import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  Users,
  FileText,
  AlertTriangle,
  Handshake,
  History,
  CheckCircle2,
  XCircle,
  Loader2,
  Ban,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  fetchAdminAuditLogs,
  fetchAdminClaims,
  fetchAdminDashboard,
  fetchAdminReports,
  fetchAdminUsers,
  moderateAdminReport,
  reviewAdminClaim,
  updateAdminUserStatus,
} from '../services/apiClient.js';
import { REPORT_STATUS_LABELS } from '../utils/constants.js';

const TABS = [
  { id: 'overview', label: 'Overview & Recoveries', icon: Shield },
  { id: 'claims', label: 'Claims & Disputes', icon: AlertTriangle },
  { id: 'reports', label: 'Reports Moderation', icon: FileText },
  { id: 'users', label: 'Accounts', icon: Users },
  { id: 'audit', label: 'Audit Logs', icon: History },
];

export default function AdminDashboardPage() {
  const { getIdToken } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [claims, setClaims] = useState([]);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [reviewNotes, setReviewNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getIdToken();
      const [dashRes, claimsRes, reportsRes, usersRes, logsRes] = await Promise.all([
        fetchAdminDashboard(token),
        fetchAdminClaims('', token),
        fetchAdminReports({ limit: 50 }, token),
        fetchAdminUsers(token),
        fetchAdminAuditLogs(token),
      ]);
      setOverview(dashRes);
      setClaims(claimsRes.claims || []);
      setReports(reportsRes.items || []);
      setUsers(usersRes.users || []);
      setAuditLogs(logsRes.auditLogs || []);
    } catch (err) {
      setError(err.message || 'Unable to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  async function handleClaimDecision(claimId, decision) {
    setBusyId(claimId);
    setFeedback('');
    setError('');
    try {
      const token = await getIdToken();
      await reviewAdminClaim(
        claimId,
        { decision, reviewNote: reviewNotes[claimId] || '' },
        token
      );
      setFeedback(`Claim ${decision === 'approve' ? 'approved' : 'rejected'} and recorded in audit log.`);
      await loadAllAdminData();
    } catch (err) {
      setError(err.message || 'Failed to apply claim decision.');
    } finally {
      setBusyId('');
    }
  }

  async function handleReportStatus(reportId, status) {
    setBusyId(reportId);
    setFeedback('');
    setError('');
    try {
      const token = await getIdToken();
      await moderateAdminReport(reportId, { status, reason: 'Admin moderation update' }, token);
      setFeedback(`Report status changed to "${status}".`);
      await loadAllAdminData();
    } catch (err) {
      setError(err.message || 'Failed to update report status.');
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleUserStatus(user) {
    const nextStatus = user.status === 'suspended' ? 'active' : 'suspended';
    setBusyId(user.uid);
    setFeedback('');
    setError('');
    try {
      const token = await getIdToken();
      await updateAdminUserStatus(
        user.uid,
        { status: nextStatus, reason: 'Admin account moderation' },
        token
      );
      setFeedback(`Account ${user.email} updated to "${nextStatus}".`);
      await loadAllAdminData();
    } catch (err) {
      setError(err.message || 'Failed to update user account status.');
    } finally {
      setBusyId('');
    }
  }

  const stats = overview?.stats;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            <Shield className="h-3.5 w-3.5" />
            Role-Protected Admin Console
          </span>
          <h1 className="mt-2 text-3xl font-bold text-navy-900">Findora AI Admin Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review verification disputes, moderate reports &amp; accounts, and inspect immutable audit logs.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAllAdminData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-navy-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <tab.icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex py-16 items-center justify-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
          Loading admin console...
        </div>
      ) : (
        <div className="mt-6">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Total Users', value: stats?.totalUsers ?? 0 },
                  { label: 'Lost / Found Reports', value: `${stats?.totalLostItems ?? 0} / ${stats?.totalFoundItems ?? 0}` },
                  { label: 'Claims Needing Review', value: stats?.claimsRequiringReview ?? 0 },
                  { label: 'Recovered Items', value: stats?.recoveredItems ?? 0 },
                ].map((c) => (
                  <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <p className="text-xs font-medium text-slate-500">{c.label}</p>
                    <p className="mt-2 text-2xl font-bold text-navy-900">{c.value}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                  <Handshake className="h-4 w-4 text-violet-600" />
                  Recent Recovery Activities ({overview?.recentRecoveries?.length || 0})
                </h2>
                {overview?.recentRecoveries?.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No recovery activities recorded yet.</p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {overview?.recentRecoveries?.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs"
                      >
                        <div>
                          <span className="font-bold text-navy-900">
                            {rec.foundItem?.itemName || rec.foundItemId}
                          </span>
                          <p className="text-slate-500">
                            Handover: {rec.handoverLocation || 'Not scheduled yet'}
                          </p>
                        </div>
                        <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-semibold text-violet-700">
                          {rec.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Claims & Disputes Tab */}
          {activeTab === 'claims' && (
            <div className="space-y-4">
              {claims.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                  No claims submitted yet.
                </div>
              ) : (
                claims.map(({ claim, verification, foundItem }) => (
                  <div key={claim.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-700">
                          {claim.status}
                        </span>
                        {claim.hasCompetingClaims && (
                          <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            Competing Claims
                          </span>
                        )}
                        <h3 className="mt-2 text-base font-bold text-navy-900">
                          {foundItem?.itemName || claim.foundItemId}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500">
                        Claimant: <code className="text-navy-900">{claim.claimantId}</code>
                      </p>
                    </div>

                    {verification?.assessment && (
                      <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                        <p>
                          <strong>Assessment:</strong> {verification.assessment.summary}
                        </p>
                        <p className="mt-1 text-slate-500">
                          Deterministic Score: {verification.assessment.deterministicScore ?? 'N/A'}% &middot; AI
                          Score: {verification.assessment.aiScore ?? 'N/A'}%
                        </p>
                      </div>
                    )}

                    {verification?.questions?.length > 0 && (
                      <div className="mt-3 space-y-1.5 text-xs">
                        {verification.questions.map((q) => {
                          const ans = verification.claimantAnswers?.find((a) => a.questionId === q.id);
                          return (
                            <div key={q.id} className="rounded-lg border border-slate-200 p-2.5">
                              <p className="font-semibold text-navy-900">{q.prompt}</p>
                              <p className="mt-1 text-slate-600">Answer: {ans?.answer || 'Not answered yet'}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={reviewNotes[claim.id] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [claim.id]: e.target.value }))
                        }
                        placeholder="Optional admin review note..."
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === claim.id}
                        onClick={() => handleClaimDecision(claim.id, 'approve')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Claim
                      </button>
                      <button
                        type="button"
                        disabled={busyId === claim.id}
                        onClick={() => handleClaimDecision(claim.id, 'reject')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject Claim
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Reports Moderation Tab */}
          {activeTab === 'reports' && (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div>
                    <Link to={`/reports/${rep.id}`} className="text-sm font-bold text-navy-900 hover:text-violet-600">
                      [{rep.reportType.toUpperCase()}] {rep.itemName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {rep.category} &middot; {rep.city}, {rep.country} &middot; Status:{' '}
                      <strong>{REPORT_STATUS_LABELS[rep.status] || rep.status}</strong>
                    </p>
                  </div>

                  <select
                    value={rep.status}
                    disabled={busyId === rep.id}
                    onChange={(e) => handleReportStatus(rep.id, e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-900"
                  >
                    {Object.entries(REPORT_STATUS_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {/* Accounts Moderation Tab */}
          {activeTab === 'users' && (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div>
                    <p className="text-sm font-bold text-navy-900">
                      {u.fullName}{' '}
                      <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] uppercase text-slate-600">
                        {u.role}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {u.email} &middot; {u.city}, {u.country} &middot; Status:{' '}
                      <strong className={u.status === 'suspended' ? 'text-rose-600' : 'text-emerald-700'}>
                        {u.status}
                      </strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === u.uid}
                    onClick={() => handleToggleUserStatus(u)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                      u.status === 'suspended'
                        ? 'bg-emerald-600 hover:bg-emerald-500'
                        : 'bg-rose-600 hover:bg-rose-500'
                    }`}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {u.status === 'suspended' ? 'Reactivate' : 'Suspend Account'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Audit Logs Tab */}
          {activeTab === 'audit' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-navy-900">Admin Audit Logs</h2>
              {auditLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No admin actions logged yet.</p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="rounded-xl bg-slate-50 px-4 py-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-navy-900">{log.action}</span>
                        <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="mt-1 text-slate-600">
                        Actor: <code>{log.actorId}</code> &middot; Target: <code>{log.targetCollection}/{log.targetId}</code>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
