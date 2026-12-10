import { useState } from 'react';
import { Link } from 'react-router-dom';
import BillList from '../components/walkin/BillList';
import BillReviewForm from '../components/walkin/BillReviewForm';
import BillUploader from '../components/walkin/BillUploader';
import WalkinSummary from '../components/walkin/WalkinSummary';
import { businessDateToday } from '../lib/walkin';

export default function WalkinPage() {
  const [session, setSession] = useState(null);
  const [saved, setSaved] = useState(null);

  function begin(result) {
    const reader = result.extraction?.status ?? null;
    const draft = { ...result.draft };
    // When nothing reliable was read, start on today so staff only change it if needed.
    if (!draft.billDate && reader !== 'ok') draft.billDate = businessDateToday();
    setSaved(null);
    setSession({
      id: Date.now(),
      draft,
      warnings: result.warnings ?? [],
      image: result.image ?? null,
      extraction: result.extraction ?? null,
    });
  }

  function beginManual() {
    begin({ draft: {}, warnings: [], image: null, extraction: null });
  }

  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Walk-in bills</h1>
      <WalkinSummary />

      {saved ? (
        <p
          role="status"
          className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-900 lg:mb-6"
        >
          Bill {saved.billNo} saved.{' '}
          <Link to={`/walkin/${saved.id}`} className="underline">
            View it
          </Link>
        </p>
      ) : null}

      {session ? (
        <BillReviewForm
          key={session.id}
          initial={session}
          onSaved={(bill) => {
            setSession(null);
            setSaved(bill);
          }}
          onCancel={() => setSession(null)}
        />
      ) : (
        <BillUploader onResult={begin} onManual={beginManual} />
      )}

      <BillList />
    </div>
  );
}