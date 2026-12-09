export default function StatusBadge({ ok, labelOk = 'Configured', labelPending = 'Setup Required' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        ok ? 'bg-emerald-500/15 text-emerald-700' : 'bg-amber-500/15 text-amber-800'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      {ok ? labelOk : labelPending}
    </span>
  );
}
