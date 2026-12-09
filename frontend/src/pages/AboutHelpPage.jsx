import { ShieldCheck, HelpCircle, Cpu, Lock } from 'lucide-react';

export default function AboutHelpPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
          <HelpCircle className="h-4 w-4" />
          About &amp; Help
        </div>
        <h1 className="mt-4 text-3xl font-bold text-navy-900">About Findora AI</h1>
        <p className="mt-3 text-slate-600 leading-relaxed">
          Findora AI is a global, AI-assisted Lost and Found platform designed to help people reunite with
          lost belongings across cities, states, and countries safely.
        </p>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <Cpu className="h-5 w-5 text-violet-600" />
            <h2 className="mt-3 font-bold text-navy-900">How AI Assists (Without Guessing)</h2>
            <p className="mt-2 text-sm text-slate-600">
              Our Vision and Matching Agents rank candidate lost-and-found pairs using transparent criteria,
              while our Verification Agent requires private proof before recovery begins.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <Lock className="h-5 w-5 text-violet-600" />
            <h2 className="mt-3 font-bold text-navy-900">Safe Handover Policy</h2>
            <p className="mt-2 text-sm text-slate-600">
              Never share private home addresses. Always arrange handovers at authorized lost-and-found
              desks or well-lit public locations.
            </p>
          </div>
        </div>

        <div className="mt-8 rounded-xl border border-violet-200 bg-violet-50/60 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-700" />
            <p className="text-sm text-navy-900">
              <strong>Important Notice:</strong> AI-generated matches are suggestions only. Ownership must
              always be verified through private questions and, when disputed, reviewed by an admin.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
