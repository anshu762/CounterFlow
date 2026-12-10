import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { card } from '../history/styles';
import { describeError } from '../../lib/errors';
import { formatPrice } from '../../lib/format';
import { useSaveBill } from '../../hooks/useWalkin';
import {
  PAYMENT_METHODS,
  draftToForm,
  emptyRow,
  formToPayload,
  itemsTotal,
  validateForm,
} from '../../lib/walkin';
import { SelectField, TextField } from './FormField';
import WarningList from './WarningList';
import { primaryButton, secondaryButton } from './styles';

const NO_PROBLEMS = { ok: true, errors: {}, rows: {} };

function saveMessage(error) {
  if (error?.response?.data?.error?.code === 'DUPLICATE_BILL') {
    return 'A bill with this number and date is already saved. Check the bill number and date.';
  }
  return describeError(error).message;
}

export default function BillReviewForm({ initial, onSaved, onCancel }) {
  const { draft, image, warnings, extraction } = initial;
  const [form, setForm] = useState(() => draftToForm(draft));
  const [attempted, setAttempted] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [serverError, setServerError] = useState(null);
  const save = useSaveBill();

  const check = useMemo(() => validateForm(form), [form]);
  const shown = attempted ? check : NO_PROBLEMS;
  const itemsSum = useMemo(() => itemsTotal(form.items), [form.items]);

  // An unsaved bill is lost on reload, so ask first.
  useEffect(() => {
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const field = (name) => ({
    id: `wk-${name}`,
    value: form[name],
    error: shown.errors[name],
    onChange: (event) => setForm((current) => ({ ...current, [name]: event.target.value })),
  });

  const setRow = (key, name, value) =>
    setForm((current) => ({
      ...current,
      items: current.items.map((row) => (row.key === key ? { ...row, [name]: value } : row)),
    }));
  const addRow = () => setForm((current) => ({ ...current, items: [...current.items, emptyRow()] }));
  const removeRow = (key) =>
    setForm((current) => {
      const left = current.items.filter((row) => row.key !== key);
      return { ...current, items: left.length > 0 ? left : [emptyRow()] };
    });

  function onSubmit(event) {
    event.preventDefault();
    setAttempted(true);
    setServerError(null);
    if (!check.ok || !reviewed) return;
    save.mutate(formToPayload(form, image), {
      onSuccess: (bill) => onSaved(bill),
      onError: (error) => setServerError(saveMessage(error)),
    });
  }

  const readingNote =
    extraction?.status === 'ok'
      ? 'Read from the photo. Machines make mistakes: check every field against the photo.'
      : (extraction?.message ?? null);

  return (
    <section className={`${card} mb-4 p-5 lg:mb-6`} aria-labelledby="walkin-review-heading">
      <h2 id="walkin-review-heading" className="text-base font-semibold">
        Check the bill
      </h2>
      {readingNote ? (
        <p role="status" className="mt-1 text-sm opacity-80">
          {readingNote}
        </p>
      ) : null}
      <div className="mt-3">
        <WarningList warnings={warnings} />
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {image?.url ? (
          <div className="lg:sticky lg:top-4 lg:self-start">
            <a href={image.url} target="_blank" rel="noreferrer" aria-label="Open the bill photo full size">
              <img
                src={image.url}
                alt="Photo of the printed bill"
                className="max-h-[70vh] w-full rounded-lg bg-black/5 object-contain"
              />
            </a>
            <p className="mt-1 text-xs opacity-60">Tap the photo to open it full size.</p>
          </div>
        ) : (
          <p className="text-sm opacity-70">No photo attached. This bill is typed in by hand.</p>
        )}

        <form onSubmit={onSubmit} noValidate className="space-y-6">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Bill details</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Bill number" {...field('billNo')} autoComplete="off" />
              <TextField label="Bill date" type="date" {...field('billDate')} />
              <TextField
                label="Time (optional)"
                {...field('billTime')}
                placeholder="HH:MM"
                autoComplete="off"
              />
              <TextField label="Table (optional)" {...field('tableNo')} autoComplete="off" />
              <TextField label="Served by (optional)" {...field('serverName')} autoComplete="off" />
              <SelectField label="Payment method" options={PAYMENT_METHODS} {...field('paymentMethod')} />
              <TextField label="Customer name (optional)" {...field('customerName')} autoComplete="off" />
              <TextField
                label="Customer phone (optional)"
                {...field('customerPhone')}
                inputMode="tel"
                autoComplete="off"
              />
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Items</legend>
            {shown.errors.items ? (
              <p role="alert" className="mb-2 text-sm font-medium text-red-700">
                {shown.errors.items}
              </p>
            ) : null}
            <ul className="space-y-3">
              {form.items.map((row, index) => (
                <li key={row.key} className="rounded-xl bg-black/5 p-3">
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-[minmax(0,1fr)_5rem_6rem_6rem_auto]">
                    <TextField
                      className="col-span-3 sm:col-span-1"
                      id={`wk-item-${row.key}-name`}
                      label={`Item ${index + 1} name`}
                      value={row.name}
                      onChange={(event) => setRow(row.key, 'name', event.target.value)}
                      autoComplete="off"
                    />
                    <TextField
                      id={`wk-item-${row.key}-quantity`}
                      label="Qty"
                      value={row.quantity}
                      onChange={(event) => setRow(row.key, 'quantity', event.target.value)}
                      inputMode="decimal"
                    />
                    <TextField
                      id={`wk-item-${row.key}-price`}
                      label="Price"
                      value={row.unitPrice}
                      onChange={(event) => setRow(row.key, 'unitPrice', event.target.value)}
                      inputMode="decimal"
                    />
                    <TextField
                      id={`wk-item-${row.key}-amount`}
                      label="Amount"
                      value={row.amount}
                      onChange={(event) => setRow(row.key, 'amount', event.target.value)}
                      inputMode="decimal"
                    />
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      aria-label={`Remove item ${index + 1}`}
                      className={`${secondaryButton} self-end px-3`}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                  {shown.rows[row.key] ? (
                    <p className="mt-2 text-sm font-medium text-red-700">{shown.rows[row.key]}</p>
                  ) : null}
                </li>
              ))}
            </ul>
            <button type="button" onClick={addRow} className={`${secondaryButton} mt-3`}>
              <Plus size={18} aria-hidden="true" />
              Add an item
            </button>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Totals</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <TextField
                label="Sub total"
                {...field('subtotal')}
                inputMode="decimal"
                hint={`The items above add up to ${formatPrice(itemsSum)}.`}
              />
              <TextField label="Discount" {...field('discount')} inputMode="decimal" />
              <TextField label="Tax rate (%)" {...field('taxRate')} inputMode="decimal" />
              <TextField label="Tax (GST)" {...field('tax')} inputMode="decimal" />
              <TextField label="CGST" {...field('cgst')} inputMode="decimal" />
              <TextField label="SGST" {...field('sgst')} inputMode="decimal" />
              <TextField label="Service charge" {...field('serviceCharge')} inputMode="decimal" />
              <TextField label="Round off" {...field('roundOff')} inputMode="decimal" />
              <TextField label="Grand total" {...field('grandTotal')} inputMode="decimal" />
            </div>
          </fieldset>

          <div>
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewed(event.target.checked)}
                className="mt-1 h-5 w-5"
              />
              <span className="text-sm">I have checked every field against the photo.</span>
            </label>
            {attempted && !reviewed ? (
              <p className="mt-1 text-sm font-medium text-red-700">Tick this box before saving.</p>
            ) : null}
          </div>

          {attempted && !check.ok ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              Some fields need attention. They are marked above.
            </p>
          ) : null}
          {serverError ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {serverError}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={save.isPending} className={primaryButton}>
              {save.isPending ? 'Saving...' : 'Save bill'}
            </button>
            <button type="button" onClick={onCancel} disabled={save.isPending} className={secondaryButton}>
              Discard
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}