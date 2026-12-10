import { useId } from 'react';
import { card } from '../history/styles';

// The picture of a chart. Screen readers get `summary`; the full numbers are in DataTable.
export function ChartFrame({ summary, height = 288, children }) {
  return (
    <div role="img" aria-label={summary} className="w-full min-w-0" style={{ height }}>
      {children}
    </div>
  );
}

export function ChartLegend({ items }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-700" aria-label="Legend">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 rounded-sm"
            style={{ background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

// The same numbers as text, tucked away until asked for.
export function DataTable({ title, columns, rows }) {
  return (
    <details className="mt-4">
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-1 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
        View data as a table
      </summary>
      <div className={`mt-2 overflow-auto rounded-xl ring-1 ring-stone-200 ${rows.length > 12 ? 'max-h-96' : ''}`}>
        <table className="w-full min-w-[420px] text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead className="sticky top-0 bg-stone-50 text-stone-700">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`px-3 py-2 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-stone-800">
            {rows.map((row) => (
              <tr key={row.key}>
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-3 py-2 ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}
                  >
                    {row[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default function ChartCard({ title, subtitle, actions, table, className = '', children }) {
  const headingId = useId();
  return (
    <section className={`${card} min-w-0 ${className}`} aria-labelledby={headingId}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-semibold text-stone-900">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-stone-600">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
      {table && <DataTable title={title} columns={table.columns} rows={table.rows} />}
    </section>
  );
}
