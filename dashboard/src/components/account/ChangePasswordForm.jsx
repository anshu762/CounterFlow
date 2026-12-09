import { useState } from 'react';
import { primaryButton } from '../settings/styles';
import PasswordField, { ShowToggle } from '../staff/PasswordField';
import { useChangePassword } from '../../hooks/useChangePassword';
import { validateChangePassword } from '../../lib/account';
import { describeError } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { hasErrors, staffErrorMessage } from '../../lib/staff';

const EMPTY = { current: '', next: '', confirm: '' };
const ERROR_KEY = { current: 'currentPassword', next: 'newPassword', confirm: 'confirm' };

export default function ChangePasswordForm() {
  const change = useChangePassword();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [show, setShow] = useState(false);
  const pending = change.isPending;

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [ERROR_KEY[key]]: '' }));
  }

  function submit(event) {
    event.preventDefault();
    if (pending) return;
    setServerError('');
    const found = validateChangePassword(form);
    setErrors(found);
    if (hasErrors(found)) return;
    change.mutate(
      { currentPassword: form.current, newPassword: form.next },
      {
        onSuccess: () => {
          setForm(EMPTY);
          setErrors({});
          setShow(false);
          toast.success('Password changed. Your other devices have been signed out.');
        },
        onError: (err) => {
          const info = describeError(err);
          const message = staffErrorMessage(info);
          if (info.code === 'INVALID_CURRENT_PASSWORD') setErrors({ currentPassword: message });
          else setServerError(message);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-md space-y-4">
      <PasswordField
        label="Current password"
        value={form.current}
        onChange={(value) => set('current', value)}
        error={errors.currentPassword}
        autoComplete="current-password"
        show={show}
        disabled={pending}
      />
      <PasswordField
        label="New password"
        value={form.next}
        onChange={(value) => set('next', value)}
        error={errors.newPassword}
        hint="At least 10 characters, with a letter and a number."
        autoComplete="new-password"
        show={show}
        disabled={pending}
        actions={<ShowToggle checked={show} onChange={setShow} />}
      />
      <PasswordField
        label="Confirm new password"
        value={form.confirm}
        onChange={(value) => set('confirm', value)}
        error={errors.confirm}
        autoComplete="new-password"
        show={show}
        disabled={pending}
      />
      {serverError ? (
        <p role="alert" className="text-sm font-medium text-red-600">
          {serverError}
        </p>
      ) : null}
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Changing...' : 'Change password'}
      </button>
    </form>
  );
}