import { useState } from 'react';
import Modal from '../ui/Modal';
import Field from '../settings/Field';
import { inputClass, primaryButton, secondaryButton } from '../settings/styles';
import PasswordField, { ShowToggle } from './PasswordField';
import { useCreateStaff } from '../../hooks/useStaff';
import { describeError } from '../../lib/errors';
import { toast } from '../../lib/toast';
import {
  ROLE_OPTIONS,
  buildCreatePayload,
  generatePassword,
  hasErrors,
  staffErrorMessage,
  validateCreateStaff,
} from '../../lib/staff';

const FORM_ID = 'staff-create-form';
const EMPTY = { name: '', email: '', role: 'staff', password: '' };

export default function StaffCreateModal({ onClose }) {
  const create = useCreateStaff();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [show, setShow] = useState(false);
  const pending = create.isPending;

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  }

  function fillGenerated() {
    set('password', generatePassword());
    setShow(true);
  }

  function submit(event) {
    event.preventDefault();
    if (pending) return;
    setServerError('');
    const found = validateCreateStaff(form);
    setErrors(found);
    if (hasErrors(found)) return;
    create.mutate(buildCreatePayload(form), {
      onSuccess: (user) => {
        toast.success(`${user?.name ?? 'The account'} can now sign in.`);
        onClose();
      },
      onError: (err) => {
        const info = describeError(err);
        const message = staffErrorMessage(info);
        if (info.code === 'EMAIL_TAKEN') setErrors({ email: message });
        else setServerError(message);
      },
    });
  }

  return (
    <Modal
      title="Add staff member"
      description="They sign in to this dashboard with the email and password you set here."
      onClose={onClose}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" form={FORM_ID} className={primaryButton} disabled={pending}>
            {pending ? 'Adding...' : 'Add account'}
          </button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" error={errors.name}>
          {(a11y) => (
            <input
              {...a11y}
              type="text"
              value={form.name}
              onChange={(event) => set('name', event.target.value)}
              autoComplete="off"
              maxLength={80}
              disabled={pending}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Email" error={errors.email}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              value={form.email}
              onChange={(event) => set('email', event.target.value)}
              autoComplete="off"
              disabled={pending}
              className={inputClass}
            />
          )}
        </Field>
        <Field
          label="Role"
          error={errors.role}
          hint="Owners can also manage staff accounts and settings."
        >
          {(a11y) => (
            <select
              {...a11y}
              value={form.role}
              onChange={(event) => set('role', event.target.value)}
              disabled={pending}
              className={inputClass}
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <PasswordField
          label="Temporary password"
          value={form.password}
          onChange={(value) => set('password', value)}
          error={errors.password}
          hint="At least 10 characters, with a letter and a number. Share it privately; they can change it under Account."
          autoComplete="new-password"
          show={show}
          disabled={pending}
          actions={
            <>
              <ShowToggle checked={show} onChange={setShow} />
              <button
                type="button"
                onClick={fillGenerated}
                disabled={pending}
                className="text-sm font-medium underline underline-offset-2"
              >
                Generate a strong password
              </button>
            </>
          }
        />
        {serverError ? (
          <p role="alert" className="text-sm font-medium text-red-600">
            {serverError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}