import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { card } from '../components/history/styles';
import ErrorState from '../components/ui/ErrorState';
import WarningList from '../components/walkin/WarningList';
import { dangerButton, secondaryButton } from '../components/walkin/styles';
import { useDeleteBill, useWalkinBill } from '../hooks/useWalkin';
import { describeError } from '../lib/errors';
import { formatPrice } from '../lib/format';
import { PAYMENT_LABELS, formatBillDate, formatMoney } from '../lib/walkin';

const TOTAL_ROWS = [
  ['subtotal', 'Sub total'],
  ['discount', 'Discount'],
  ['serviceCharge', 'Service charge'],
  ['cgst', 'CGST'],
  ['sgst', 'SGST'],
  ['tax', 'Tax (GST)'],
  ['roundOff', 'Round off'],
];

function present(value) {
  return value !== null && value !== undefined && value !== '';
}

function BackLink() {
  return (
    <Link
      to="/walkin"
      className="mb-4 inline-flex min-h-[44px] items-center gap-2 text-sm font-medium underline-offset-2 hover:underline"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      All walk-in bills
    </Link>
  );
}

export default function WalkinBillPage() {
  const { billId } = useParams();
  const navigate = useNavigate();
  const query = useWalkinBill(billId);
  const remove = useDeleteBill();
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  if (query.isPending) {
    return (
      <div aria-busy="true">
        <BackLink />
        <div className="h-64 animate-pulse rounded-xl bg-black/5" />
      </div>
    );
  }

  if (query.isError) {
    const missing = query.error?.response?.status === 404;
    return (
      <div>
        <BackLink />
        <ErrorState
          title={missing ? 'Bill not found' : 'Could not load this bill'}
          message={missing ? 'It may have been deleted.' : describeError(query.error).message}
          onRetry={missing ? undefined : () => query.refetch()}
        />
      </div>
    );
  }

  const bill = query.data;
  const details = [
    ['Date', formatBillDate(bill.billDate)],
    ['Time', bill.billTime],
    ['Table', bill.tableNo],
    ['Served by', bill.serverName],
    ['Payment', bill.paymentMethod ? (PAYMENT_LABELS[bill.paymentMethod] ?? bill.paymentMethod) : null],
    ['Customer', bill.customerName],
    ['Phone', bill.customerPhone],
  ].filter(([, value]) => present(value));
  const totals = TOTAL_ROWS.filter(([key]) => present(bill[key]));
  const items = Array.isArray(bill.items) ? bill.items : [];

  function onDelete() {
    setDeleteError(null);
    remove.mutate(bill.id, {
      onSuccess: () => navigate('/walkin'),
      onError: (error) => {
        setConfirming(false);
        setDeleteError(
          error?.response?.status === 403
            ? 'Only the owner can delete a bill.'
            : describeError(error).message,
        );
      },
    });
  }

  return (
    <div>
      <BackLink />
      <section className={`${card} p-5`} aria-labelledby="walkin-bill-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="walkin-bill-heading" className="text-2xl font-semibold">
              Bill {bill.billNo}
            </h1>
            <p className="text-sm opacity-70">Walk-in bill</p>
          </div>
          <p className="text-3xl font-semibold tabular-nums">{formatMoney(bill.grandTotal, formatPrice)}</p>
        </div>

        <div className="mt-4">
          <WarningList warnings={bill.warnings} />
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {details.map(([label, value]) => (
                <div key={label} className="rounded-xl bg-black/5 p-3">
                  <dt className="text-xs font-medium opacity-60">{label}</dt>
                  <dd className="mt-0.5 break-words font-medium">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] text-left text-sm">
                <caption className="sr-only">Items on this bill</caption>
                <thead>
                  <tr className="border-b border-slate-300">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      Item
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      Qty
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      Price
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-semibold">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id ?? index} className="border-b border-slate-200">
                      <td className="py-2 pr-3">{item.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatMoney(item.unitPrice, formatPrice)}
                      </td>
                      <td className="py-2 pl-3 text-right tabular-nums">
                        {formatMoney(item.amount, formatPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="ml-auto max-w-xs space-y-1 text-sm">
              {totals.map(([key, label]) => (
                <div key={key} className="flex justify-between gap-4">
                  <dt className="opacity-70">{label}</dt>
                  <dd className="tabular-nums">{formatMoney(bill[key], formatPrice)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t border-slate-300 pt-1 text-base font-semibold">
                <dt>Grand total</dt>
                <dd className="tabular-nums">{formatMoney(bill.grandTotal, formatPrice)}</dd>
              </div>
            </dl>
          </div>

          {bill.imageUrl ? (
            <div>
              <a
                href={bill.imageUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Open the bill photo full size"
              >
                <img
                  src={bill.imageUrl}
                  alt={`Photo of bill ${bill.billNo}`}
                  loading="lazy"
                  className="max-h-[70vh] w-full rounded-lg bg-black/5 object-contain"
                />
              </a>
            </div>
          ) : null}
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          {deleteError ? (
            <p role="alert" className="mb-3 text-sm font-medium text-red-700">
              {deleteError}
            </p>
          ) : null}
          {confirming ? (
            <div role="alertdialog" aria-label="Confirm delete" className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-medium">Delete this bill and its photo? This cannot be undone.</p>
              <button type="button" onClick={onDelete} disabled={remove.isPending} className={dangerButton}>
                {remove.isPending ? 'Deleting...' : 'Yes, delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={remove.isPending}
                className={secondaryButton}
              >
                Keep it
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={secondaryButton}>
              Delete bill
            </button>
          )}
        </div>
      </section>
    </div>
  );
}