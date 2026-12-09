import { randomUUID } from 'node:crypto';
import { AppError } from '../../src/utils/errors.js';

export function createMemoryWalkinStore() {
  const bills = new Map();
  let seq = 0;

  const newestFirst = (a, b) =>
    b.billDate.localeCompare(a.billDate) ||
    (b.billTime ?? '').localeCompare(a.billTime ?? '') ||
    b.createdAt.localeCompare(a.createdAt) ||
    b.id.localeCompare(a.id);

  async function createBill({ bill, items, image, warnings, createdBy }) {
    if (bill.billNo) {
      for (const existing of bills.values()) {
        if (existing.billNo === bill.billNo && existing.billDate === bill.billDate) {
          throw new AppError(
            'A bill with this number and date is already saved',
            409,
            'DUPLICATE_BILL',
          );
        }
      }
    }
    seq += 1;
    const record = {
      id: randomUUID(),
      ...bill,
      imageUrl: image?.url ?? null,
      imagePublicId: image?.publicId ?? null,
      warnings: warnings ?? [],
      createdBy: createdBy ?? null,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString(),
      items: items.map((item, index) => ({ lineNo: index + 1, ...item })),
    };
    bills.set(record.id, record);
    return structuredClone(record);
  }

  async function getBill(id) {
    const record = bills.get(id);
    return record ? structuredClone(record) : null;
  }

  async function listBills({ from, to, q, limit, offset }) {
    const needle = q ? q.toLowerCase() : null;
    return [...bills.values()]
      .filter((b) => (!from || b.billDate >= from) && (!to || b.billDate <= to))
      .filter(
        (b) =>
          !needle ||
          [b.billNo, b.tableNo, b.serverName, b.customerName].some(
            (v) => v && v.toLowerCase().includes(needle),
          ),
      )
      .sort(newestFirst)
      .slice(offset, offset + limit)
      .map(({ items, ...rest }) => ({ ...structuredClone(rest), itemCount: items.length }));
  }

  async function summary({ from, to }) {
    const inRange = [...bills.values()].filter((b) => b.billDate >= from && b.billDate <= to);
    const cents = inRange.reduce((sum, b) => sum + Math.round(b.grandTotal * 100), 0);
    return { bills: inRange.length, total: cents / 100 };
  }

  async function deleteBill(id) {
    const record = bills.get(id);
    if (!record) return null;
    bills.delete(id);
    return { imagePublicId: record.imagePublicId };
  }

  return { createBill, getBill, listBills, summary, deleteBill };
}
