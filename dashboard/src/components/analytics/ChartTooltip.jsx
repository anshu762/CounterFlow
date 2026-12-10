// Recharts hands this the hovered row; each chart says how to title it and which lines to show.
export default function ChartTooltip({ active, payload, getTitle, getRows }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="max-w-64 rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-stone-200">
      <p className="mb-1 font-semibold text-stone-900">{getTitle(row)}</p>
      <ul className="space-y-0.5">
        {getRows(row).map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-stone-600">
              {r.color && (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: r.color }}
                />
              )}
              {r.label}
            </span>
            <span className="font-medium tabular-nums text-stone-900">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
