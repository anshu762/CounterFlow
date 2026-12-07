// ETA = longest prep time among the items + open orders ahead x average prep slot.
export function computeEta({ prepTimes, ordersAhead, avgPrepSlotMinutes, now }) {
  if (!Array.isArray(prepTimes) || prepTimes.length === 0) {
    throw new RangeError('prepTimes must not be empty');
  }
  if (!Number.isInteger(ordersAhead) || ordersAhead < 0) {
    throw new RangeError('ordersAhead must be a whole number, 0 or more');
  }
  if (!Number.isFinite(avgPrepSlotMinutes) || avgPrepSlotMinutes < 0) {
    throw new RangeError('avgPrepSlotMinutes must be 0 or more');
  }
  const etaMinutes = Math.ceil(Math.max(...prepTimes) + ordersAhead * avgPrepSlotMinutes);
  return { etaMinutes, estimatedReadyAt: new Date(now.getTime() + etaMinutes * 60000) };
}
