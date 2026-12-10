// Warnings come from the server's totals check. Shown as a plain list, never blocking.
export default function WarningList({ warnings }) {
  if (!Array.isArray(warnings) || warnings.length === 0) return null;
  return (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-semibold">Check these before you rely on this bill:</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {warnings.map((warning, index) => (
          <li key={`${warning?.code ?? 'warning'}-${index}`}>
            {warning?.message ?? warning?.code ?? 'Something does not add up.'}
          </li>
        ))}
      </ul>
    </div>
  );
}