import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const { detectImageType } = await import('../src/modules/uploads/imageType.js');
const { createExtractorFromEnv } = await import('../src/modules/walkin/walkin.gemini.js');
const { confirmBillSchema, normalizeDraft, reconcile } =
  await import('../src/modules/walkin/walkin.bill.js');

const args = process.argv.slice(2);
const withUpload = args.includes('--upload');
const file = args.find((arg) => !arg.startsWith('--'));
if (!file) {
  console.error('Usage: node backend/scripts/verify-walkin-extract.js "<photo path>" [--upload]');
  process.exit(1);
}

const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const results = [];
function check(name, ok, detail = '') {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`);
}

try {
  const buffer = await readFile(file);
  const type = detectImageType(buffer);
  if (!type) {
    console.error('That file is not a JPEG, PNG or WebP photo.');
    process.exit(1);
  }
  const extractor = createExtractorFromEnv(process.env);
  if (!extractor) {
    console.error(
      'Extraction is off. In backend/.env set WALKIN_EXTRACTION_ENABLED=true and GEMINI_API_KEY=<your key>.',
    );
    process.exit(1);
  }

  const started = Date.now();
  const raw = await extractor.extract(buffer, MIME[type]);
  console.log(`Gemini answered in ${((Date.now() - started) / 1000).toFixed(1)} s\n`);

  const draft = normalizeDraft(raw);
  const warnings = reconcile(draft);
  console.log(JSON.stringify(draft, null, 2));
  console.log('\nWarnings:', warnings.length === 0 ? 'none' : JSON.stringify(warnings));
  console.log('');

  check('bill number read', Boolean(draft.billNo), String(draft.billNo));
  check('bill date read', Boolean(draft.billDate), String(draft.billDate));
  check('at least one item read', draft.items.length > 0, 'no items');
  check('grand total read', draft.grandTotal !== null, 'no total');
  check('totals add up (no warnings)', warnings.length === 0, JSON.stringify(warnings));
  check(
    'draft passes the save schema',
    confirmBillSchema.safeParse(draft).success,
    'staff would need to fix fields',
  );

  if (withUpload) {
    const { createCloudinaryStorage } = await import('../src/modules/uploads/cloudinaryStorage.js');
    const { IMAGE_FOLDER, imageRefSchema } =
      await import('../src/modules/walkin/walkin.service.js');
    const storage = createCloudinaryStorage();
    const publicId = `${IMAGE_FOLDER}/verify-${Date.now()}`;
    const stored = await storage.upload(buffer, { publicId });
    const parsed = imageRefSchema.safeParse(stored);
    check(
      'upload returns a reference the save route accepts',
      parsed.success && Boolean(parsed.data),
      JSON.stringify(stored),
    );
    await storage.destroy(stored.publicId);
    check('uploaded test photo removed', true);
  }
} catch (err) {
  check('script ran without an error', false, err.stack || err.message);
}

const failed = results.filter((ok) => !ok).length;
console.log(
  failed === 0
    ? `\nAll ${results.length} checks passed.`
    : `\n${failed} of ${results.length} checks FAILED.`,
);
process.exit(failed === 0 ? 0 : 1);
