import { z } from 'zod';
import { countDays, isYmd } from './analytics.dates.js';

export const MAX_RANGE_DAYS = 366;
export const GROUPS = ['day', 'week', 'month'];

const ymd = z.string().refine(isYmd, 'Use a valid date written as YYYY-MM-DD');

// Cross-field checks only run when both dates are valid; the field errors cover the rest.
const bothValid = (value) => isYmd(value.from) && isYmd(value.to);
const inOrder = (value) => !bothValid(value) || value.from <= value.to;
const shortEnough = (value) =>
  !bothValid(value) || value.from > value.to || countDays(value.from, value.to) <= MAX_RANGE_DAYS;

const orderIssue = { message: 'The start date must not be after the end date', path: ['from'] };
const lengthIssue = { message: `Pick at most ${MAX_RANGE_DAYS} days`, path: ['to'] };

export const reportQuery = z
  .object({ from: ymd, to: ymd, group: z.enum(GROUPS).default('day') })
  .refine(inOrder, orderIssue)
  .refine(shortEnough, lengthIssue);

export const recomputeBody = z
  .object({ from: ymd, to: ymd })
  .refine(inOrder, orderIssue)
  .refine(shortEnough, lengthIssue);
