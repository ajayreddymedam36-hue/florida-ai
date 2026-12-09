import { useState } from 'react';
import { UploadCloud, X, AlertCircle } from 'lucide-react';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Reusable image upload & preview field with client-side MIME & size validation.
 */
export default function ImageUploadField({ file, onChange, label = 'Item Image' }) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileError, setFileError] = useState('');

  function handleFileChange(e) {
    setFileError('');
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (!ALLOWED_TYPES.includes(selected.type)) {
      setFileError('Unsupported image format. Please choose a JPEG, PNG, or WebP file.');
      return;
    }

    if (selected.size > MAX_BYTES) {
      setFileError('Image is larger than 5 MB. Please choose a smaller file.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(selected));
    onChange(selected);
  }

  function handleRemove() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setFileError('');
    onChange(null);
  }

  return (
    <div>
      <label className="block text-sm font-medium text-navy-900">
        {label} <span className="text-xs font-normal text-slate-400">(JPEG, PNG, WebP up to 5 MB)</span>
      </label>

      {file && previewUrl ? (
        <div className="mt-2 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <img src={previewUrl} alt="Selected item preview" className="h-20 w-20 rounded-lg object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-navy-900">{file.name}</p>
            <p className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
          </div>
          <button
            type="button"
            onClick={handleRemove}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-navy-900"
            aria-label="Remove selected image"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-7 text-center transition-colors hover:border-violet-400 hover:bg-violet-50/40">
          <UploadCloud className="h-8 w-8 text-violet-600" />
          <span className="mt-2 text-sm font-semibold text-navy-900">Click to upload an item photo</span>
          <span className="mt-1 text-xs text-slate-500">
            Photos help our Vision Agent extract visual traits accurately
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      )}

      {fileError && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {fileError}
        </p>
      )}
    </div>
  );
}
