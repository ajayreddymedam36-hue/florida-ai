import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Tag,
  Palette,
  ShieldCheck,
  Loader2,
  Trash2,
  Sparkles,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { analyzeReportImage, cancelReportById, fetchReportById } from '../services/apiClient.js';
import FinderClaimsReview from '../components/FinderClaimsReview.jsx';
import { REPORT_STATUS_LABELS } from '../utils/constants.js';

export default function ItemDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { userProfile, getIdToken } = useAuth();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [visionStatusMessage, setVisionStatusMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await getIdToken();
        const res = await fetchReportById(id, token);
        if (active) setReport(res.report);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load report details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, getIdToken]);

  const isOwner = Boolean(report && userProfile && report.userId === userProfile.uid);

  async function handleCancel() {
    setCancelling(true);
    try {
      const token = await getIdToken();
      const res = await cancelReportById(id, token);
      setReport(res.report);
    } catch (err) {
      setError(err.message || 'Unable to cancel report.');
    } finally {
      setCancelling(false);
    }
  }

  async function handleRunVision() {
    setAnalyzing(true);
    setVisionStatusMessage('');
    try {
      const token = await getIdToken();
      const res = await analyzeReportImage(id, token);
      if (res.report) {
        setReport(res.report);
      } else if (res.vision?.message) {
        setVisionStatusMessage(res.vision.message);
      }
    } catch (err) {
      setVisionStatusMessage(err.message || 'Unable to run Vision Agent.');
    } finally {
      setAnalyzing(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
        Loading item details...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-semibold text-rose-700">{error || 'Report not found.'}</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid md:grid-cols-12">
          <div className="bg-slate-100 md:col-span-5">
            {report.imageUrl ? (
              <img src={report.imageUrl} alt={report.itemName} className="h-full max-h-96 w-full object-cover" />
            ) : (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400 md:h-full">
                No image uploaded
              </div>
            )}
          </div>

          <div className="p-6 sm:p-8 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${
                  report.reportType === 'lost'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {report.reportType} item
              </span>
              <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">
                {REPORT_STATUS_LABELS[report.status] || report.status}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold text-navy-900">{report.itemName}</h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{report.description}</p>

            <dl className="mt-6 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="flex items-center gap-1 font-medium text-slate-500">
                  <Tag className="h-3.5 w-3.5 text-violet-600" />
                  Category &amp; Brand
                </dt>
                <dd className="mt-1 font-semibold text-navy-900">
                  {report.category} &middot; {report.brand || 'Unknown'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="flex items-center gap-1 font-medium text-slate-500">
                  <Palette className="h-3.5 w-3.5 text-violet-600" />
                  Colour
                </dt>
                <dd className="mt-1 font-semibold text-navy-900">{report.color}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="flex items-center gap-1 font-medium text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-violet-600" />
                  Approximate Area
                </dt>
                <dd className="mt-1 font-semibold text-navy-900">
                  {report.approximateLocation}, {report.city}, {report.country}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="flex items-center gap-1 font-medium text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-violet-600" />
                  Date Reported
                </dt>
                <dd className="mt-1 font-semibold text-navy-900">
                  {new Date(report.eventDate).toLocaleString()}
                </dd>
              </div>
            </dl>

            {report.distinctiveFeatures && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs">
                <span className="font-semibold text-navy-900">Distinctive Features: </span>
                <span className="text-slate-600">{report.distinctiveFeatures}</span>
              </div>
            )}

            {report.custodyStatus && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <span className="font-semibold">Custody: </span>
                  {report.custodyStatus}
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
              {isOwner && report.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={cancelling}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {cancelling ? 'Cancelling...' : 'Cancel Report'}
                </button>
              )}

              {isOwner && report.imageUrl && !report.visionAnalysis && (
                <button
                  type="button"
                  onClick={handleRunVision}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-60"
                >
                  {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                  {analyzing ? 'Analyzing Image...' : 'Run Vision Agent'}
                </button>
              )}

              {!isOwner && report.reportType === 'found' && (
                <Link
                  to={`/claims/new?foundItemId=${report.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  This May Be My Item
                </Link>
              )}
            </div>

            {visionStatusMessage && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                {visionStatusMessage}
              </p>
            )}
          </div>
        </div>

        {/* AI Vision Agent Analysis Card */}
        {report.visionAnalysis && (
          <div className="border-t border-slate-200 bg-slate-50/70 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Eye className="h-4 w-4 text-violet-600" />
                Vision Agent Visual Analysis
              </h2>
              <span className="rounded-full bg-violet-100 px-3 py-0.5 text-xs font-semibold text-violet-700">
                Visual Confidence: {Math.round((report.visionAnalysis.confidence || 0) * 100)}%
              </span>
            </div>

            <p className="mt-2 text-sm text-slate-700">{report.visionAnalysis.description}</p>

            <div className="mt-4 grid gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <span className="text-slate-500">Item Type</span>
                <p className="mt-0.5 font-semibold text-navy-900">{report.visionAnalysis.itemType}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <span className="text-slate-500">Detected Category</span>
                <p className="mt-0.5 font-semibold text-navy-900">{report.visionAnalysis.category}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <span className="text-slate-500">Visible Colour</span>
                <p className="mt-0.5 font-semibold text-navy-900">{report.visionAnalysis.color}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <span className="text-slate-500">Visible Brand</span>
                <p className="mt-0.5 font-semibold text-navy-900">{report.visionAnalysis.brand}</p>
              </div>
            </div>

            {report.visionAnalysis.visibleFeatures?.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-navy-900">Visible Characteristics</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {report.visionAnalysis.visibleFeatures.map((feat, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-4 text-[11px] text-slate-500">
              {report.visionAnalysis.disclaimer ||
                'AI visual analysis describes visible traits only and never proves ownership.'}
            </p>
          </div>
        )}
      </div>

      {isOwner && report.reportType === 'found' && (
        <div className="mt-6">
          <FinderClaimsReview foundItemId={report.id} />
        </div>
      )}
    </div>
  );
}
