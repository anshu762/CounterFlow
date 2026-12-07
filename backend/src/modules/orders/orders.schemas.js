import { z } from 'zod';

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

// No price fields exist here on purpose: prices always come from the database.
export const placeOrderSchema = z
  .object({
    customerId: z.uuid(),
    idempotencyKey: z
      .string()
      .min(8)
      .max(100)
      .regex(/^[\w.:-]+$/),
    items: z.array(lineSchema).min(1).max(MAX_LINES),
  })
  .strict();
