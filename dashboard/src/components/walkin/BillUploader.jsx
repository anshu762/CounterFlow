import { useState } from 'react';
import { Camera, Plus, RefreshCw } from 'lucide-react';
import { card } from '../history/styles';
import { describeError } from '../../lib/errors';
import { useExtractBill, useWalkinStatus } from '../../hooks/useWalkin';
import { FALLBACK_MAX_BYTES, guessType, planUpload } from '../../lib/walkin';
import { shrinkImage } from '../../lib/walkinImage';
import { secondaryButton } from './styles';

export default function BillUploader({ onResult, onManual }) {
  const status = useWalkinStatus();
  const extract = useExtractBill();
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState(null);

  const maxBytes = status.data?.maxImageBytes ?? FALLBACK_MAX_BYTES;
  const readingOn = status.data?.extraction?.enabled === true;
  const busy = preparing || extract.isPending;

  async function onPick(event) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setProblem(null);

    const type = guessType(file);
    const plan = planUpload({ type, size: file.size }, maxBytes);
    if (plan === 'unsupported') {
      setProblem('Use a JPEG, PNG or WebP photo. On an iPhone, set the camera format to Most Compatible.');
      return;
    }

    let upload = file;
    let uploadType = type;
    if (plan === 'resize') {
      setPreparing(true);
      try {
        upload = await shrinkImage(file, maxBytes);
        uploadType = upload.type;
      } catch {
        setProblem('This photo is too large and could not be shrunk. Take a smaller photo and try again.');
        return;
      } finally {
        setPreparing(false);
      }
    }

    extract.mutate(
      { file: upload, type: uploadType },
      {
        onSuccess: (result) => onResult(result),
        onError: (error) => setProblem(describeError(error).message),
      },
    );
  }

  return (
    <section className={`${card} mb-4 p-5 lg:mb-6`} aria-labelledby="walkin-add-heading">
      <h2 id="walkin-add-heading" className="text-base font-semibold">
        Add a walk-in bill
      </h2>
      <p className="mt-1 text-sm opacity-70">
        {readingOn
          ? 'Take or choose a photo of the printed bill. It is read automatically, and you check it before it is saved.'
          : 'Automatic reading is off. You can still attach a photo and type the bill in.'}
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <label
          className={`${secondaryButton} cursor-pointer focus-within:ring-2 focus-within:ring-slate-900 ${
            busy ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          <Camera size={18} aria-hidden="true" />
          Photo of the bill
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="sr-only"
            disabled={busy}
            onChange={onPick}
          />
        </label>
        <button type="button" onClick={onManual} disabled={busy} className={secondaryButton}>
          <Plus size={18} aria-hidden="true" />
          Type a bill in by hand
        </button>
      </div>

      {busy ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm font-medium">
          <RefreshCw size={16} aria-hidden="true" className="animate-spin" />
          {preparing ? 'Preparing the photo...' : 'Reading the bill. This can take up to 30 seconds.'}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {problem}
        </p>
      ) : null}
    </section>
  );
}