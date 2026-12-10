import { randomUUID } from 'node:crypto';
import { AppError } from '../../utils/errors.js';
import { detectImageType } from '../uploads/imageType.js';
import { normalizeDraft, reconcile } from './walkin.bill.js';
import { ExtractionError } from './walkin.gemini.js';
import { IMAGE_FOLDER, imageRefSchema } from './walkin.service.js';

const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const MESSAGE_FAILED = 'The photo could not be read automatically. Fill the bill in by hand.';
const MESSAGE_BUSY =
  'The reading service is busy. Try again in a minute, or fill the bill in by hand.';
const MESSAGE_EMPTY =
  'No bill details could be found in this photo. Check that the whole bill is in the frame, or fill it in by hand.';
const MESSAGE_DISABLED = 'Automatic reading is turned off. Fill the bill in by hand.';

// At most `max` extractions per key inside a sliding window.
function createRateGate({ max, windowMs, clock }) {
  const hits = new Map();
  return (key) => {
    const t = clock();
    const recent = (hits.get(key) ?? []).filter((time) => t - time < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(t);
    hits.set(key, recent);
    return true;
  };
}

export function createExtractionService({
  extractor = null,
  imageStorage,
  log = { warn() {} },
  clock = () => Date.now(),
  maxPerMinute = 8,
}) {
  const allow = createRateGate({ max: maxPerMinute, windowMs: 60000, clock });

  async function storePhoto(buffer) {
    const publicId = `${IMAGE_FOLDER}/${randomUUID()}`;
    let result;
    try {
      result = await imageStorage.upload(buffer, { publicId });
    } catch (err) {
      if (err instanceof AppError) throw err;
      log.warn({ err: err?.message }, 'walk-in photo upload failed');
      throw new AppError('The photo could not be stored. Try again.', 502, 'UPLOAD_FAILED');
    }
    const parsed = imageRefSchema.safeParse(result);
    if (!parsed.success || !parsed.data) {
      try {
        if (result?.publicId) await imageStorage.destroy(result.publicId);
      } catch {
        // Nothing more to do; the photo is not linked to anything.
      }
      throw new AppError('The photo could not be stored. Try again.', 502, 'UPLOAD_FAILED');
    }
    return parsed.data;
  }

  const emptyResult = (image, status, message) => ({
    image,
    draft: normalizeDraft({}),
    warnings: [],
    extraction: { status, message },
  });

  async function extractFromImage(buffer, { userId = null } = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new AppError('Attach a photo of the bill', 400, 'IMAGE_REQUIRED');
    }
    const type = detectImageType(buffer);
    if (!type) {
      throw new AppError(
        'Use a JPEG, PNG or WebP photo. On an iPhone set the camera format to "Most Compatible".',
        400,
        'UNSUPPORTED_IMAGE',
      );
    }
    if (extractor && !allow(userId ?? 'anonymous')) {
      throw new AppError(
        'Too many photos in a minute. Wait a moment and try again.',
        429,
        'RATE_LIMITED',
      );
    }

    // The original photo goes to the reader; the stored copy is only the archive.
    const [stored, read] = await Promise.allSettled([
      Promise.resolve().then(() => storePhoto(buffer)),
      extractor
        ? Promise.resolve().then(() => extractor.extract(buffer, MIME[type]))
        : Promise.resolve(null),
    ]);
    if (stored.status === 'rejected') throw stored.reason;
    const image = stored.value;

    if (!extractor) return emptyResult(image, 'disabled', MESSAGE_DISABLED);

    if (read.status === 'rejected') {
      log.warn({ err: read.reason?.message }, 'walk-in bill extraction failed');
      const busy = read.reason instanceof ExtractionError && read.reason.status === 429;
      return emptyResult(image, 'failed', busy ? MESSAGE_BUSY : MESSAGE_FAILED);
    }

    const draft = normalizeDraft(read.value);
    if (draft.items.length === 0 && draft.grandTotal === null) {
      return emptyResult(image, 'failed', MESSAGE_EMPTY);
    }
    return { image, draft, warnings: reconcile(draft), extraction: { status: 'ok' } };
  }

  return { enabled: Boolean(extractor), extractFromImage };
}
