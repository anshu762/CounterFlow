import { useId, useState } from 'react';
import Modal from '../ui/Modal';
import Spinner from '../ui/Spinner';
import { dangerButton } from '../ui/buttons';
import { secondaryButton } from '../settings/styles';
import { formatPrice } from '../../lib/format';
import { REASON_MAX, cancelReasonError, isPaid } from '../../lib/orderBoard';

export default function CancelOrderDialog({ order, pending, error, onConfirm, onClose }) {
  const formId = useId();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const problem = cancelReasonError(reason);
  const shown = touched ? problem : null;

  function submit(e) {
    e.preventDefault();
    setTouched(true);
    if (!problem) onConfirm(reason.trim());
  }

  return (
    <Modal
      title={`Cancel order #${order.tokenNo}?`}
      size="sm"
      onClose={() => {
        if (!pending) onClose();
      }}
      footer={
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} disabled={pending} className={secondaryButton}>
            Keep order
          </button>
          <button type="submit" form={formId} disabled={pending} className={dangerButton}>
            {pending && <Spinner className="h-4 w-4" />}
            Cancel order
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-3">
        {isPaid(order) && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
            Paid, refund manually. {formatPrice(order.grandTotal)} was already paid for this order.
            CounterFlow does not refund automatically, so return the money yourself.
          </p>
        )}
        <div>
          <label htmlFor={`${formId}-reason`} className="block text-sm font-medium text-stone-800">
            Reason (the customer will see this)
          </label>
          <textarea
            id={`${formId}-reason`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => setTouched(true)}
            rows={3}
            maxLength={REASON_MAX}
            aria-invalid={Boolean(shown)}
            aria-describedby={shown ? `${formId}-problem` : undefined}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <div className="mt-1 flex justify-between gap-3 text-xs">
            <span id={`${formId}-problem`} role={shown ? 'alert' : undefined} className="font-medium text-red-700">
              {shown}
            </span>
            <span className="text-stone-600">
              {reason.length}/{REASON_MAX}
            </span>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}