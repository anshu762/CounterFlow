export default function AnalyticsSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="h-32 animate-pulse rounded-2xl bg-stone-100" />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-stone-100" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-2xl bg-stone-100 lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-2xl bg-stone-100" />
      </div>
      <span className="sr-only">Loading analytics</span>
    </div>
  );
}
