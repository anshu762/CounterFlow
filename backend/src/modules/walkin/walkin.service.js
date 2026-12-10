import { z } from 'zod';
import { AppError } from '../../utils/errors.js';
import { confirmBillSchema, normalizeDraft, parseBillDate, reconcile } from './walkin.bill.js';

// Bill photos live under this Cloudinary folder (the extraction step in 4C uses it too).
export const IMAGE_FOLDER = 'walkin-bills';

const dateString = z
  .string()
  .refine((value) => parseBillDate(value) === value, 'Use a real date as YYYY-MM-DD');
const idSchema = z.uuid();

// Only photos this module uploaded may be attached to a bill.
export const imageRefSchema = z
  .strictObject({
    url: z
      .string()
      .max(500)
      .regex(/^https?:\/\/res\.cloudinary\.com\//),
    publicId: z.string().regex(new RegExp(`^${IMAGE_FOLDER}/[A-Za-z0-9_-]{1,80}$`)),
  })
  .nullish();

const listQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    q: z.string().trim().max(60).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).max(100000).default(0),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'from must not be after to',
    path: ['to'],
  });

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// A blank query value (?q=) means "not set".
function cleanQuery(query) {
  if (!isPlainObject(query)) return {};
  return Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => !(typeof value === 'string' && value.trim() === ''),
    ),
  );
}

const indiaDate = (date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);

const BILL_FIELDS = [
  'billNo',
  'billDate',
  'billTime',
  'tableNo',
  'serverName',
  'customerName',
  'customerPhone',
  'paymentMethod',
  'subtotal',
  'discount',
  'taxRate',
  'tax',
  'cgst',
  'sgst',
  'serviceCharge',
  'roundOff',
  'grandTotal',
];

const toBillFields = (parsed) =>
  Object.fromEntries(BILL_FIELDS.map((field) => [field, parsed[field] ?? null]));

const notFound = () => new AppError('Bill not found', 404, 'BILL_NOT_FOUND');

export function createWalkinService({ store, imageStorage = null, now = () => new Date() }) {
  async function saveBill(body, { userId = null } = {}) {
    const { image, ...rest } = isPlainObject(body) ? body : {};
    const parsed = confirmBillSchema.parse(rest);
    const imageRef = imageRefSchema.parse(image) ?? null;
    // Mismatches are warnings kept with the bill. They never block saving.
    const warnings = reconcile(normalizeDraft(parsed));
    return store.createBill({
      bill: toBillFields(parsed),
      items: parsed.items.map(({ name, quantity, unitPrice, amount }) => ({
        name,
        quantity,
        unitPrice,
        amount,
      })),
      image: imageRef,
      warnings,
      createdBy: userId,
    });
  }

  async function listBills(query = {}) {
    const { from, to, q, limit, offset } = listQuerySchema.parse(cleanQuery(query));
    const rows = await store.listBills({ from, to, q, limit: limit + 1, offset });
    return { bills: rows.slice(0, limit), hasMore: rows.length > limit };
  }

  async function getBill(id) {
    const bill = await store.getBill(idSchema.parse(id));
    if (!bill) throw notFound();
    return bill;
  }

  // Counted by the date printed on the bill (India calendar day by default), not the upload date.
  async function summaryForDate(date) {
    const day = date === undefined ? indiaDate(now()) : dateString.parse(date);
    const { bills, total } = await store.summary({ from: day, to: day });
    return { date: day, bills, total };
  }

  async function deleteBill(id) {
    const billId = idSchema.parse(id);
    const removed = await store.deleteBill(billId);
    if (!removed) throw notFound();
    if (removed.imagePublicId && imageStorage) {
      try {
        await imageStorage.destroy(removed.imagePublicId);
      } catch {
        // The bill is already gone; an orphaned photo is harmless.
      }
    }
    return { id: billId };
  }

  return { saveBill, listBills, getBill, summaryForDate, deleteBill };
}
