export const WALKIN_TILE_POLL_MS = 30000;

const INDIA_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// YYYY-MM-DD for the given instant, on the India calendar.
export function indiaToday(date = new Date()) {
  return INDIA_DAY.format(date);
}

// formatMoney(rupees) -> string, injected so this stays pure and easy to test.
export function buildWalkinTile(summary, formatMoney) {
  const billsRaw = Math.trunc(Number(summary?.bills));
  const bills = Number.isFinite(billsRaw) && billsRaw > 0 ? billsRaw : 0;
  const totalRaw = Number(summary?.total);
  const total = Number.isFinite(totalRaw) && totalRaw > 0 ? totalRaw : 0;
  return {
    empty: bills === 0,
    billsLabel: String(bills),
    totalLabel: formatMoney(total),
    averageLabel: bills > 0 ? formatMoney(Math.round((total / bills) * 100) / 100) : '-',
  };
}