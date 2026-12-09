import { useState } from 'react';
import Modal from '../ui/Modal';
import { primaryButton, secondaryButton } from '../settings/styles';
import PasswordField, { ShowToggle } from './PasswordField';
import { useResetStaffPassword } from '../../hooks/useStaff';
import { describeError } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { generatePassword, staffErrorMessage, validatePassword } from '../../lib/staff';

const FORM_ID = 'staff-reset-form';

export default function ResetPasswordModal({ user, onClose }) {
  const reset = useResetStaffPassword();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [serverError, setServerError] = useState('');
  const [show, setShow] = useState(false);
  const pending = reset.isPending;

  function change(value) {
    setPassword(value);
    setError('');
  }

  function fillGenerated() {
    change(generatePassword());
    setShow(true);
  }

  function submit(event) {
    event.preventDefault();
    if (pending) return;
    setServerError('');
    const problem = validatePassword(password);
    setError(problem);
    if (problem) return;
    reset.mutate(
      { id: user.id, newPassword: password },
      {
        onSuccess: () => {
          toast.success(`Password reset for ${user.name}. They have been signed out.`);
          onClose();
        },
        onError: (err) => setServerError(staffErrorMessage(describeError(err))),
      },
    );
  }

  return (
    <Modal
      title={`Reset password for ${user.name}`}
      description="They will be signed out on every device and must use the new password."
      onClose={onClose}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" form={FORM_ID} className={primaryButton} disabled={pending}>
            {pending ? 'Resetting...' : 'Reset password'}
          </button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate className="space-y-4">
        <PasswordField
          label="New password"
          value={password}
          onChange={change}
          error={error}
          hint="At least 10 characters, with a letter and a number. Share it privately."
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