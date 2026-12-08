import { z } from 'zod';
import { EMAIL_RE } from './auth.schemas.js';

const nameField = z.string().trim().min(2, 'Name is too short').max(80, 'Name is too long');

// A blank string or null removes the email.
const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .refine((v) => v === '' || EMAIL_RE.test(v), 'Enter a valid email address')
  .transform((v) => (v === '' ? null : v))
  .nullable();

export const updateProfileSchema = z
  .object({
    name: nameField.optional(),
    email: emailField.optional(),
  })
  .strict()
  .refine((b) => b.name !== undefined || b.email !== undefined, {
    message: 'Provide a name or an email to update',
  });

const newPasswordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password needs at least one letter')
  .regex(/\d/, 'Password needs at least one number');

export const changeCustomerPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(72),
    newPassword: newPasswordField,
  })
  .strict();
