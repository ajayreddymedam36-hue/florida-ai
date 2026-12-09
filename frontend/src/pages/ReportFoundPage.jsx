import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackagePlus, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { submitFoundReport } from '../services/apiClient.js';
import { CUSTODY_OPTIONS, ITEM_CATEGORIES } from '../utils/constants.js';
import ImageUploadField from '../components/ImageUploadField.jsx';
import LocationPicker from '../components/LocationPicker.jsx';

export default function ReportFoundPage() {
  const { userProfile, getIdToken } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    itemName: '',
    category: ITEM_CATEGORIES[0],
    description: '',
    brand: '',
    color: '',
    distinctiveFeatures: '',
    privateVerificationNote: '',
    foundAt: '',
    country: userProfile?.country || '',
    city: userProfile?.city || '',
    approximateLocation: '',
    custodyStatus: CUSTODY_OPTIONS[0],
    custodyInstitution: '',
    additionalInfo: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [coordinates, setCoordinates] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const token = await getIdToken();
      const formData = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, value);
        }
      });
      if (coordinates && coordinates.lat !== '' && coordinates.lng !== '') {
        formData.append('coordinates', JSON.stringify(coordinates));
      }
      if (imageFile) {
        formData.append('image', imageFile);
      }

      const res = await submitFoundReport(token, formData);
      navigate(`/reports/${res.report.id}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to submit found item report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <PackagePlus className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Report a Found Item</h1>
            <p className="text-xs text-slate-500">
              Help reconnect an item safely without ever publishing your home address.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="found-itemName" className="block text-sm font-medium text-navy-900">
                Item Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="found-itemName"
                name="itemName"
                type="text"
                required
                value={form.itemName}
                onChange={handleChange}
                placeholder="e.g. Leather Wallet or Silver Watch"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="found-category" className="block text-sm font-medium text-navy-900">
                Item Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="found-category"
                name="category"
                value={form.category}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="found-description" className="block text-sm font-medium text-navy-900">
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="found-description"
              name="description"
              required
              rows={3}
              minLength={10}
              value={form.description}
              onChange={handleChange}
              placeholder="Describe visible details while holding back one or two private proof traits..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <ImageUploadField file={imageFile} onChange={setImageFile} label="Item Image" />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="found-brand" className="block text-sm font-medium text-navy-900">
                Brand (If Visible)
              </label>
              <input
                id="found-brand"
                name="brand"
                type="text"
                value={form.brand}
                onChange={handleChange}
                placeholder="e.g. Fossil, Apple, Unknown"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="found-color" className="block text-sm font-medium text-navy-900">
                Colour <span className="text-rose-500">*</span>
              </label>
              <input
                id="found-color"
                name="color"
                type="text"
                required
                value={form.color}
                onChange={handleChange}
                placeholder="e.g. Brown, Silver"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="found-features" className="block text-sm font-medium text-navy-900">
              Distinctive Features
            </label>
            <input
              id="found-features"
              name="distinctiveFeatures"
              type="text"
              value={form.distinctiveFeatures}
              onChange={handleChange}
              placeholder="e.g. Keychain attached, worn edge"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4">
            <label htmlFor="found-privateNote" className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Lock className="h-4 w-4 text-violet-600" />
              Hidden Verification Secret (Private — Never Shown to Claimants)
            </label>
            <p className="mt-1 text-xs text-slate-600">
              Record a detail only the true owner would know (e.g., name on a card inside, sticker inside flap,
              serial suffix) so our Verification Agent can test claimants privately.
            </p>
            <input
              id="found-privateNote"
              name="privateVerificationNote"
              type="text"
              value={form.privateVerificationNote}
              onChange={handleChange}
              placeholder="Optional hidden proof detail"
              className="mt-2 w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="found-foundAt" className="block text-sm font-medium text-navy-900">
                Date &amp; Time Found <span className="text-rose-500">*</span>
              </label>
              <input
                id="found-foundAt"
                name="foundAt"
                type="datetime-local"
                required
                value={form.foundAt}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="found-country" className="block text-sm font-medium text-navy-900">
                Country <span className="text-rose-500">*</span>
              </label>
              <input
                id="found-country"
                name="country"
                type="text"
                required
                value={form.country}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="found-city" className="block text-sm font-medium text-navy-900">
                City <span className="text-rose-500">*</span>
              </label>
              <input
                id="found-city"
                name="city"
                type="text"
                required
                value={form.city}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="found-approxLoc" className="block text-sm font-medium text-navy-900">
              Approximate Location Found <span className="text-rose-500">*</span>
            </label>
            <input
              id="found-approxLoc"
              name="approximateLocation"
              type="text"
              required
              value={form.approximateLocation}
              onChange={handleChange}
              placeholder="e.g. City Library Park Bench or Airport Gate B4"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <LocationPicker coordinates={coordinates} onChange={setCoordinates} />

          {/* Current Custody Status */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <label htmlFor="found-custodyStatus" className="block text-sm font-semibold text-navy-900">
              Current Custody Status <span className="text-rose-500">*</span>
            </label>
            <select
              id="found-custodyStatus"
              name="custodyStatus"
              value={form.custodyStatus}
              onChange={handleChange}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            >
              {CUSTODY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>

            {(form.custodyStatus.includes('desk') || form.custodyStatus.includes('institution')) && (
              <div>
                <label htmlFor="found-custodyInst" className="block text-xs font-medium text-slate-700">
                  Authorised Desk / Institution Name (Optional)
                </label>
                <input
                  id="found-custodyInst"
                  name="custodyInstitution"
                  type="text"
                  value={form.custodyInstitution}
                  onChange={handleChange}
                  placeholder="e.g. Central Station Lost & Found Desk"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-start gap-2 text-xs text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>Never publish your home address or personal phone number in the description.</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-navy-800 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
            {submitting ? 'Submitting Found Report...' : 'Submit Found Item Report'}
          </button>
        </form>
      </div>
    </div>
  );
}
