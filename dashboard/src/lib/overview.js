export const OVERVIEW_POLL_MS = 15000;

const DAY_FORMAT = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
});

const TIME_FORMAT = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return '-';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function formatRating(feedback) {
  if (!feedback || !feedback.count || feedback.average === null || feedback.average === undefined) {
    return '-';
  }
  return `${feedback.average.toFixed(1)} / 5`;
}

export function formatDayLabel(dateText) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateText ?? ''))) return '';
  const date = new Date(`${dateText}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return '';
  return DAY_FORMAT.format(date);
}

export function formatUpdated(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `Updated ${TIME_FORMAT.format(date)}`;
}

// formatMoney(rupees) -> string, injected so this stays pure and easy to test.
export function buildStats(summary, formatMoney) {
  const { orders, sales, feedback } = summary;
  const waiting = orders.byStatus.placed;
  const reviews = feedback.count;
  return [
    {
      key: 'orders',
      label: 'Orders today',
      value: String(orders.total),
      hint: `${orders.completed} completed`,
      to: '/history',
    },
    {
      key: 'active',
      label: 'In progress',
      value: String(orders.active),
      hint: waiting > 0 ? `${waiting} waiting to be accepted` : 'Nothing waiting',
      to: '/orders',
    },
    {
      key: 'sales',
      label: 'Sales',
      value: formatMoney(sales.total),
      hint: `${formatMoney(sales.collected)} collected`,
    },
    {
      key: 'pending',
      label: 'To collect',
      value: formatMoney(sales.pending),
      hint: 'Unpaid orders, not cancelled',
    },
    {
      key: 'average',
      label: 'Average order',
      value: sales.averageOrder === null ? '-' : formatMoney(sales.averageOrder),
      hint: 'Excluding cancelled',
    },
    {
      key: 'prep',
      label: 'Avg. prep time',
      value: formatMinutes(summary.prepMinutes),
      hint: 'Placed to ready',
    },
    {
      key: 'cancelled',
      label: 'Cancelled',
      value: String(orders.cancelled),
      hint: 'Not counted in sales',
    },
    {
      key: 'rating',
      label: 'Rating today',
      value: formatRating(feedback),
      hint: reviews > 0 ? `${reviews} ${reviews === 1 ? 'review' : 'reviews'}` : 'No ratings yet',
      to: '/feedback',
    },
  ];
}