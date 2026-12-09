import { Link } from 'react-router-dom';
import { Layers, ArrowLeft } from 'lucide-react';

export default function PhaseNoticePage({ title, phase, description }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
          <Layers className="h-6 w-6" />
        </div>
        <span className="mt-4 inline-block rounded-full bg-navy-900 px-3 py-1 text-xs font-semibold text-white">
          Scheduled for Phase {phase}
        </span>
        <h1 className="mt-4 text-2xl font-bold text-navy-900">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{description}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
