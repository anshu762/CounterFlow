import { z } from 'zod';
import { FEEDBACK_CATEGORIES } from '../orders/orders.schemas.js';

export const FEEDBACK_SORTS = ['newest', 'oldest', 'lowest', 'highest'];

export const feedbackListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  category: z.enum(FEEDBACK_CATEGORIES).optional(),
  sort: z.enum(FEEDBACK_SORTS).default('newest'),
});
