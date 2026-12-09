import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { submitLostReport } from '../services/apiClient.js';
import { ITEM_CATEGORIES } from '../utils/constants.js';
import ImageUploadField from '../components/ImageUploadField.jsx';
import LocationPicker from '../components/LocationPicker.jsx';

export default function ReportLostPage() {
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
    lostAt: '',
    country: userProfile?.country || '',
    city: userProfile?.city || '',
    approximateLocation: '',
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

      const res = await submitLostReport(token, formData);
      navigate(`/reports/${res.report.id}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to submit lost item report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <Search className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Report a Lost Item</h1>
            <p className="text-xs text-slate-500">
              Our Vision &amp; Matching Agents will scan incoming found reports automatically.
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
              <label htmlFor="lost-itemName" className="block text-sm font-medium text-navy-900">
                Item Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="lost-itemName"
                name="itemName"
                type="text"
                required
                value={form.itemName}
                onChange={handleChange}
                placeholder="e.g. Black Samsung Galaxy S24"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
            </div>

            <div>
              <label htmlFor="lost-category" className="block text-sm font-medium text-navy-900">
                Item Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="lost-category"
                name="category"
                value={form.category}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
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
            <label htmlFor="lost-description" className="block text-sm font-medium text-navy-900">
              Item Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="lost-description"
              name="description"
              required
              rows={3}
              minLength={10}
              value={form.description}
              onChange={handleChange}
              placeholder="Describe appearance, size, case, or circumstances when lost..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            />
          </div>

          <ImageUploadField file={imageFile} onChange={setImageFile} label="Item Photo (Optional)" />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lost-brand" className="block text-sm font-medium text-navy-900">
                Brand
              </label>
              <input
                id="lost-brand"
                name="brand"
                type="text"
                value={form.brand}
                onChange={handleChange}
                placeholder="e.g. Apple, Samsung, Samsonite"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
            </div>

            <div>
              <label htmlFor="lost-color" className="block text-sm font-medium text-navy-900">
                Colour <span className="text-rose-500">*</span>
              </label>
              <input
                id="lost-color"
                name="color"
                type="text"
                required
                value={form.color}
                onChange={handleChange}
                placeholder="e.g. Matte Black, Navy Blue"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lost-features" className="block text-sm font-medium text-navy-900">
              Distinctive Features
            </label>
            <input
              id="lost-features"
              name="distinctiveFeatures"
              type="text"
              value={form.distinctiveFeatures}
              onChange={handleChange}
              placeholder="e.g. Small scratch on bottom-left corner, blue lanyard"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            />
          </div>

          <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4">
            <label htmlFor="lost-privateNote" className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Lock className="h-4 w-4 text-violet-600" />
              Private Verification Detail (Hidden from Public)
            </label>
            <p className="mt-1 text-xs text-slate-600">
              Add a non-public detail (e.g., lock-screen wallpaper, engraving, or contents inside a bag) to help
              verify ownership securely.
            </p>
            <input
              id="lost-privateNote"
              name="privateVerificationNote"
              type="text"
              value={form.privateVerificationNote}
              onChange={handleChange}
              placeholder="Optional private proof detail"
              className="mt-2 w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="lost-lostAt" className="block text-sm font-medium text-navy-900">
                Date &amp; Approx. Time Lost <span className="text-rose-500">*</span>
              </label>
              <input
                id="lost-lostAt"
                name="lostAt"
                type="datetime-local"
                required
                value={form.lostAt}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lost-country" className="block text-sm font-medium text-navy-900">
                Country <span className="text-rose-500">*</span>
              </label>
              <input
                id="lost-country"
                name="country"
                type="text"
                required
                value={form.country}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lost-city" className="block text-sm font-medium text-navy-900">
                City <span className="text-rose-500">*</span>
              </label>
              <input
                id="lost-city"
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
            <label htmlFor="lost-approxLoc" className="block text-sm font-medium text-navy-900">
              Approximate Location <span className="text-rose-500">*</span>
            </label>
            <input
              id="lost-approxLoc"
              name="approximateLocation"
              type="text"
              required
              value={form.approximateLocation}
              onChange={handleChange}
              placeholder="e.g. Near Central Station Terminal 2 or MG Road Metro"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <LocationPicker coordinates={coordinates} onChange={setCoordinates} />

          <div>
            <label htmlFor="lost-additionalInfo" className="block text-sm font-medium text-navy-900">
              Additional Information <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </label>
            <textarea
              id="lost-additionalInfo"
              name="additionalInfo"
              rows={2}
              value={form.additionalInfo}
              onChange={handleChange}
              placeholder="Any helpful context for recovery..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-navy-900 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-violet-500 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {submitting ? 'Submitting Lost Report...' : 'Submit Lost Item Report'}
          </button>
        </form>
      </div>
    </div>
  );
}
