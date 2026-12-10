import { describe, expect, it } from 'vitest';
import { AppError } from '../src/utils/errors.js';
import { createExtractionService } from '../src/modules/walkin/walkin.extract.js';
import {
  DEFAULT_MODEL,
  ExtractionError,
  createExtractorFromEnv,
  createGeminiExtractor,
  parseModelJson,
} from '../src/modules/walkin/walkin.gemini.js';
import { JPEG, PNG, RAW_45115, WEBP, makePhotoStorage } from './helpers/walkinFixtures.js';

const geminiReply = (text, extra = {}) => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }], ...extra }),
});

function recordingFetch(response) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return typeof response === 'function' ? response() : response;
  };
  return { calls, fetchImpl };
}

describe('parseModelJson', () => {
  it.each([
    ['plain JSON', '{"a":1}', { a: 1 }],
    ['a fenced block', '```json\n{"a":1}\n```', { a: 1 }],
    ['text around it', 'Here you go: {"a":1} done', { a: 1 }],
  ])('reads %s', (_label, text, expected) => {
    expect(parseModelJson(text)).toEqual(expected);
  });

  it.each([['not json'], ['[1,2]'], ['{broken'], [''], [null], [undefined], [42]])(
    'returns null for %j',
    (text) => {
      expect(parseModelJson(text)).toBeNull();
    },
  );
});

describe('createGeminiExtractor', () => {
  it('needs an API key', () => {
    expect(() => createGeminiExtractor({ apiKey: '' })).toThrow();
  });

  it('sends the photo and prompt with the key in a header, and returns the parsed JSON', async () => {
    const { calls, fetchImpl } = recordingFetch(geminiReply(JSON.stringify(RAW_45115)));
    const extractor = createGeminiExtractor({ apiKey: 'secret-key', fetchImpl });
    const result = await extractor.extract(JPEG, 'image/jpeg');
    expect(result.billNo).toBe('45115');

    const { url, init } = calls[0];
    expect(url).toContain(`${DEFAULT_MODEL}:generateContent`);
    expect(url).not.toContain('secret-key');
    expect(init.method).toBe('POST');
    expect(init.headers['x-goog-api-key']).toBe('secret-key');
    const body = JSON.parse(init.body);
    expect(body.generationConfig).toEqual({ temperature: 0, responseMimeType: 'application/json' });
    expect(body.contents[0].parts[0].text).toContain('Return ONLY one JSON object');
    expect(body.contents[0].parts[1].inline_data).toEqual({
      mime_type: 'image/jpeg',
      data: JPEG.toString('base64'),
    });
  });

  it('uses the model it was given', async () => {
    const { calls, fetchImpl } = recordingFetch(geminiReply('{"a":1}'));
    await createGeminiExtractor({ apiKey: 'k', model: 'gemini-test', fetchImpl }).extract(
      JPEG,
      'image/jpeg',
    );
    expect(calls[0].url).toContain('gemini-test:generateContent');
  });

  it('reads JSON inside a code fence and skips thinking parts', async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: 'thinking...', thought: true }, { text: '```json\n{"a":2}\n```' }],
            },
          },
        ],
      }),
    };
    const { fetchImpl } = recordingFetch(response);
    const result = await createGeminiExtractor({ apiKey: 'k', fetchImpl }).extract(
      JPEG,
      'image/jpeg',
    );
    expect(result).toEqual({ a: 2 });
  });

  it('throws an ExtractionError carrying the status when Gemini refuses', async () => {
    const { fetchImpl } = recordingFetch({ ok: false, status: 429, json: async () => ({}) });
    const extractor = createGeminiExtractor({ apiKey: 'k', fetchImpl });
    await expect(extractor.extract(JPEG, 'image/jpeg')).rejects.toMatchObject({
      name: 'ExtractionError',
      status: 429,
    });
  });

  it('turns a network failure into an ExtractionError', async () => {
    const extractor = createGeminiExtractor({
      apiKey: 'k',
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      },
    });
    await expect(extractor.extract(JPEG, 'image/jpeg')).rejects.toBeInstanceOf(ExtractionError);
  });

  it('turns a timeout into an ExtractionError', async () => {
    const extractor = createGeminiExtractor({
      apiKey: 'k',
      fetchImpl: async () => {
        const err = new Error('timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    });
    await expect(extractor.extract(JPEG, 'image/jpeg')).rejects.toThrow('timed out');
  });

  it.each([
    [
      'a blocked prompt',
      { ok: true, status: 200, json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }) },
    ],
    ['no candidates', { ok: true, status: 200, json: async () => ({}) }],
    ['text with no JSON', geminiReply('I cannot read this')],
    [
      'an unreadable body',
      {
        ok: true,
        status: 200,
        json: async () => {
          throw new Error('bad body');
        },
      },
    ],
  ])('rejects %s', async (_label, response) => {
    const { fetchImpl } = recordingFetch(response);
    const extractor = createGeminiExtractor({ apiKey: 'k', fetchImpl });
    await expect(extractor.extract(JPEG, 'image/jpeg')).rejects.toBeInstanceOf(ExtractionError);
  });
});

describe('createExtractorFromEnv', () => {
  it.each([
    ['nothing set', {}],
    ['a key but no switch', { GEMINI_API_KEY: 'k' }],
    ['the switch but no key', { WALKIN_EXTRACTION_ENABLED: 'true' }],
    ['the switch set to false', { WALKIN_EXTRACTION_ENABLED: 'false', GEMINI_API_KEY: 'k' }],
    ['a blank key', { WALKIN_EXTRACTION_ENABLED: 'true', GEMINI_API_KEY: '   ' }],
  ])('is off with %s', (_label, source) => {
    expect(createExtractorFromEnv(source)).toBeNull();
  });

  it('is on with the switch and a key, ignoring case and spaces', () => {
    const extractor = createExtractorFromEnv({
      WALKIN_EXTRACTION_ENABLED: ' TRUE ',
      GEMINI_API_KEY: ' k ',
    });
    expect(typeof extractor.extract).toBe('function');
  });

  it('uses GEMINI_MODEL when set', async () => {
    const { calls, fetchImpl } = recordingFetch(geminiReply('{"a":1}'));
    const extractor = createExtractorFromEnv(
      { WALKIN_EXTRACTION_ENABLED: 'true', GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-custom' },
      { fetchImpl },
    );
    await extractor.extract(JPEG, 'image/jpeg');
    expect(calls[0].url).toContain('gemini-custom:generateContent');
  });
});

function build({ extractor, storage = makePhotoStorage(), options = {} } = {}) {
  const calls = [];
  const reader =
    extractor === undefined
      ? {
          async extract(buffer, mime) {
            calls.push({ size: buffer.length, mime });
            return RAW_45115;
          },
        }
      : extractor;
  return {
    calls,
    storage,
    service: createExtractionService({ extractor: reader, imageStorage: storage, ...options }),
  };
}

describe('extractFromImage', () => {
  it('stores the original photo, reads it, and returns a cleaned draft', async () => {
    const { service, storage, calls } = build();
    const result = await service.extractFromImage(JPEG, { userId: 'u1' });

    expect(result.extraction).toEqual({ status: 'ok' });
    expect(result.image.publicId).toMatch(/^walkin-bills\/[A-Za-z0-9_-]+$/);
    expect(storage.stored.get(result.image.publicId)).toBe(JPEG.length);
    expect(calls).toEqual([{ size: JPEG.length, mime: 'image/jpeg' }]);
    expect(result.draft).toMatchObject({
      billNo: '45115',
      billDate: '2026-09-14',
      tableNo: '58',
      serverName: 'SUBRAT',
      customerName: null,
      paymentMethod: 'cash',
      subtotal: 905,
      tax: 45,
      grandTotal: 950,
    });
    expect(result.draft.items).toEqual([
      { name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ['png', PNG, 'image/png'],
    ['webp', WEBP, 'image/webp'],
  ])('passes the right mime type for %s', async (_label, buffer, mime) => {
    const { service, calls } = build();
    await service.extractFromImage(buffer);
    expect(calls[0].mime).toBe(mime);
  });

  it('keeps a mismatch as a warning on an ok draft', async () => {
    const { service } = build({
      extractor: { extract: async () => ({ ...RAW_45115, grandTotal: 960 }) },
    });
    const result = await service.extractFromImage(JPEG);
    expect(result.extraction.status).toBe('ok');
    expect(result.warnings.map((w) => w.code)).toContain('TOTAL_MISMATCH');
  });

  it('returns the photo and an empty draft when extraction is off', async () => {
    const { service, storage } = build({ extractor: null });
    expect(service.enabled).toBe(false);
    const result = await service.extractFromImage(JPEG);
    expect(result.extraction.status).toBe('disabled');
    expect(result.draft.items).toEqual([]);
    expect(result.draft.grandTotal).toBeNull();
    expect(result.warnings).toEqual([]);
    expect(storage.stored.has(result.image.publicId)).toBe(true);
  });

  it('keeps the photo and says "busy" when Gemini is rate limited', async () => {
    const { service } = build({
      extractor: {
        extract: async () => {
          throw new ExtractionError('Gemini responded 429', { status: 429 });
        },
      },
    });
    const result = await service.extractFromImage(JPEG);
    expect(result.extraction.status).toBe('failed');
    expect(result.extraction.message).toContain('busy');
    expect(result.image.url).toContain('res.cloudinary.com');
  });

  it('keeps the photo and gives a generic message for any other reading failure', async () => {
    const { service } = build({
      extractor: {
        extract: async () => {
          throw new Error('boom');
        },
      },
    });
    const result = await service.extractFromImage(JPEG);
    expect(result.extraction.status).toBe('failed');
    expect(result.extraction.message).toContain('by hand');
    expect(result.draft.items).toEqual([]);
  });

  it('calls it a failure when nothing usable was read', async () => {
    const { service } = build({ extractor: { extract: async () => ({}) } });
    const result = await service.extractFromImage(JPEG);
    expect(result.extraction.status).toBe('failed');
    expect(result.extraction.message).toContain('No bill details');
  });

  it.each([
    ['nothing', undefined, 'IMAGE_REQUIRED'],
    ['an empty buffer', Buffer.alloc(0), 'IMAGE_REQUIRED'],
    ['a string', 'photo', 'IMAGE_REQUIRED'],
    ['text bytes', Buffer.from('this is not an image at all'), 'UNSUPPORTED_IMAGE'],
  ])('refuses %s', async (_label, input, code) => {
    const { service, storage } = build();
    await expect(service.extractFromImage(input)).rejects.toMatchObject({ code });
    expect(storage.stored.size).toBe(0);
  });

  it('answers 502 UPLOAD_FAILED when the photo store fails', async () => {
    const failing = {
      async upload() {
        throw new Error('network');
      },
      async destroy() {},
    };
    const { service } = build({ storage: failing });
    await expect(service.extractFromImage(JPEG)).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
  });

  it('passes a configuration error from the photo store straight through', async () => {
    const unconfigured = {
      async upload() {
        throw new AppError('Image uploads are not configured', 503, 'UPLOADS_NOT_CONFIGURED');
      },
      async destroy() {},
    };
    const { service } = build({ storage: unconfigured });
    await expect(service.extractFromImage(JPEG)).rejects.toMatchObject({
      code: 'UPLOADS_NOT_CONFIGURED',
    });
  });

  it('removes a photo whose stored reference looks wrong', async () => {
    const destroyed = [];
    const odd = {
      async upload() {
        return { url: 'https://evil.example/x.jpg', publicId: 'menu/x' };
      },
      async destroy(id) {
        destroyed.push(id);
      },
    };
    const { service } = build({ storage: odd });
    await expect(service.extractFromImage(JPEG)).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
    expect(destroyed).toEqual(['menu/x']);
  });

  it('limits readings per user per minute, and a refused photo is not stored', async () => {
    let t = 0;
    const { service, storage } = build({ options: { maxPerMinute: 2, clock: () => t } });
    await service.extractFromImage(JPEG, { userId: 'a' });
    await service.extractFromImage(JPEG, { userId: 'a' });
    await expect(service.extractFromImage(JPEG, { userId: 'a' })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
    expect(storage.stored.size).toBe(2);
    await expect(service.extractFromImage(JPEG, { userId: 'b' })).resolves.toBeDefined();
    t = 61000;
    await expect(service.extractFromImage(JPEG, { userId: 'a' })).resolves.toBeDefined();
  });

  it('does not limit uploads when extraction is off', async () => {
    const { service } = build({ extractor: null, options: { maxPerMinute: 1 } });
    for (let i = 0; i < 5; i += 1) {
      await expect(service.extractFromImage(JPEG, { userId: 'a' })).resolves.toBeDefined();
    }
  });
});
