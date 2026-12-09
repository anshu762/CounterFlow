import { ArrowLeft, Phone, Star } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import Spinner from '../components/ui/Spinner';
import { PaymentBadge, StatusBadge } from '../components/history/Badges';
import { card, chipBase, chipOff } from '../components/history/styles';
import { useOrderDetail } from '../hooks/useOrderHistory';
import { describeError } from '../lib/errors';
import { formatPrice } from '../lib/format';
import { isPaid, itemLine } from '../lib/orderBoard';
import {
  actorLabel,
  categoryLabel,
  formatBusinessDate,
  formatDateTime,
  timeline,
} from '../lib/orderHistory';

function Section({ title, children }) {
  return (
    <section aria-label={title} className={card}>
      <h2 className="text-base font-semibold text-stone-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Row({ label, value, strong = false }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <dt className="text-stone-600">{label}</dt>
      <dd className={strong ? 'font-semibold text-stone-900' : 'text-stone-800'}>{value}</dd>
    </div>
  );
}

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const q = useOrderDetail(orderId);
  const order = q.data;

  function goBack() {
    // "default" means this page was opened directly, so there is nothing to go back to.
    if (location.key === 'default') navigate('/history');
    else navigate(-1);
  }

  const backButton = (
    <button type="button" onClick={goBack} className={`${chipBase} ${chipOff}`}>
      <ArrowLeft size={16} aria-hidden="true" />
      Back
    </button>
  );

  if (q.isPending) {
    return (
      <>
        <PageHeader title="Order details" actions={backButton} />
        <div role="status" className="flex justify-center py-20 text-brand-600">
          <Spinner className="h-8 w-8" />
          <span className="sr-only">Loading order</span>
        </div>
      </>
    );
  }

  if (q.isError && !order) {
    return (
      <>
        <PageHeader title="Order details" actions={backButton} />
        <div className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
          <ErrorState
            title="Could not load this order"
            message={describeError(q.error).message}
            onRetry={() => q.refetch()}
          />
        </div>
      </>
    );
  }

  const paid = isPaid(order);
  const cancelled = order.status === 'cancelled';
  const steps = timeline(order.history);
  const feedback = order.feedback;

  return (
    <>
      <PageHeader
        title={`Order #${order.tokenNo}`}
        subtitle={`Bill no. ${order.billNo} \u00b7 ${formatBusinessDate(order.businessDate)}`}
        actions={backButton}
      />
      <div className="mx-auto max-w-3xl space-y-4">
        {q.isError && (
          <p
            role="alert"
            className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
          >
            Could not refresh. Showing the last details we received.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={order.status} />
          <PaymentBadge order={order} />
        </div>

        {cancelled && (
          <p
            role="note"
            className="rounded-2xl bg-red-50 p-4 text-sm text-red-900 ring-1 ring-red-200"
          >
            Cancelled by {actorLabel(order.cancelledBy)}
            {order.cancelledAt ? ` on ${formatDateTime(order.cancelledAt)}` : ''}. Reason:{' '}
            {order.cancelReason || 'none given'}.{paid ? ' This order was paid, refund manually.' : ''}
          </p>
        )}

        <Section title="Customer">
          {order.customer ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-800">
              <span className="font-medium">{order.customer.name}</span>
              {order.customer.phone && (
                <a
                  href={`tel:${order.customer.phone}`}
                  className="inline-flex items-center gap-1 text-brand-700 hover:underline"
                >
                  <Phone size={14} aria-hidden="true" />
                  {order.customer.phone}
                </a>
              )}
            </p>
          ) : (
            <p className="text-sm text-stone-600">Customer details are not available.</p>
          )}
        </Section>

        <Section title="Items">
          <ul className="divide-y divide-stone-200">
            {order.items.map((line) => (
              <li key={line.id} className="flex justify-between gap-3 py-2 text-sm">
                <div>
                  <span className="font-medium text-stone-900">{itemLine(line)}</span>
                  {line.note && <p className="text-xs italic text-stone-600">Note: {line.note}</p>}
                </div>
                <span className="shrink-0 text-stone-800">{formatPrice(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 border-t border-stone-200 pt-3">
            <Row label="Subtotal" value={formatPrice(order.subtotal)} />
            <Row label="GST" value={formatPrice(order.gstTotal)} />
            <Row label="Total" value={formatPrice(order.grandTotal)} strong />
            <Row
              label="Payment"
              value={paid ? `Paid ${formatDateTime(order.paidAt)}` : 'Not paid yet'}
            />
          </dl>
        </Section>

        <Section title="Timeline">
          <ol className="space-y-3">
            {steps.map((step) => (
              <li key={step.key} className="text-sm">
                <p className="font-medium text-stone-900">
                  {step.label}
                  <span className="font-normal text-stone-600"> by {step.who}</span>
                </p>
                <p className="text-xs text-stone-600">{formatDateTime(step.at)}</p>
                {step.reason && <p className="text-xs italic text-stone-700">Reason: {step.reason}</p>}
              </li>
            ))}
          </ol>
        </Section>

        {(feedback || order.status === 'completed') && (
          <Section title="Feedback">
            {feedback ? (
              <div className="space-y-2 text-sm">
                <div
                  className="flex items-center gap-1"
                  role="img"
                  aria-label={`Rating ${feedback.rating} out of 5`}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      size={18}
                      aria-hidden="true"
                      className={n <= feedback.rating ? 'fill-amber-400 text-amber-500' : 'text-stone-300'}
                    />
                  ))}
                </div>
                <p className="text-stone-700">Topic: {categoryLabel(feedback.category)}</p>
                {feedback.comment && <p className="text-stone-900">{feedback.comment}</p>}
                <p className="text-xs text-stone-600">{formatDateTime(feedback.createdAt)}</p>
              </div>
            ) : (
              <p className="text-sm text-stone-600">The customer has not left feedback yet.</p>
            )}
          </Section>
        )}
      </div>
    </>
  );
}