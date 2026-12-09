import OrderCard from './OrderCard';

export default function BoardColumn({ column, orders, nowMs }) {
  const headingId = `column-${column.status}`;
  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-2xl bg-stone-100/70 p-3">
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 id={headingId} className="text-base font-semibold">
          {column.title}
        </h2>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-200">
          {orders.length}
        </span>
      </div>
      {orders.length === 0 ? (
        <p className="px-1 py-6 text-center text-sm text-stone-600">No orders here.</p>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id}>
              <OrderCard order={order} nowMs={nowMs} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}