import { z } from 'zod';
import { REASON_MAX, STATUSES } from './orderStateMachine.js';

export const NOTE_MAX = 140;
export const MAX_LINES = 30;
export const MAX_QUANTITY = 50;

const lineSchema = z
  .object({
    itemId: z.uuid(),
    variantId: z.uuid().nullish(),
    quantity: z.number().int().min(1).max(MAX_QUANTITY),
    note: z
      .string()
      .trim()
      .max(NOTE_MAX)
      .nullish()
      .transform((v) => v || null),
  })
  .strict();

const orderFields = {
  idempotencyKey: z
    .string()
    .min(8)
    .max(100)
    .regex(/^[\w.:-]+$/),
  items: z.array(lineSchema).min(1).max(MAX_LINES),
};

// No price fields exist here on purpose: prices always come from the database.
export const placeOrderSchema = z.object({ customerId: z.uuid(), ...orderFields }).strict();

// What a customer may send over HTTP. The customer id comes from the token, never the body.
export const placeOrderBody = z.object(orderFields).strict();

export const orderIdParams = z.object({ id: z.uuid() });

export const cancelBody = z
  .object({ reason: z.string().trim().max(REASON_MAX).nullish() })
  .strict();

export const statusBody = z
  .object({
    status: z.enum(STATUSES),
    reason: z.string().trim().max(REASON_MAX).nullish(),
  })
  .strict();

const page = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
};

export const customerOrdersQuery = z.object(page);

const isRealDate = (text) => {
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
};

const statusList = z
  .string()
  .optional()
  .transform((v) =>
    v
      ? v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : null,
  )
  .refine(
    (list) => list === null || (list.length > 0 && list.every((s) => STATUSES.includes(s))),
    'Unknown status',
  );

export const staffOrdersQuery = z.object({
  ...page,
  status: statusList,
  // omitted = today (India); "all" = no date filter
  date: z
    .union([
      z.literal('all'),
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine(isRealDate),
    ])
    .optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
});

export const FEEDBACK_CATEGORIES = ['food', 'service', 'wait_time', 'billing', 'other'];
export const COMMENT_MAX = 300;

// A blank comment becomes null, because the database check rejects an empty string.
export const feedbackBody = z
  .object({
    rating: z.number().int().min(1).max(5),
    category: z.enum(FEEDBACK_CATEGORIES),
    comment: z
      .string()
      .trim()
      .max(COMMENT_MAX)
      .nullish()
      .transform((v) => v || null),
  })
  .strict();
