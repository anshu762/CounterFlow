// Reads a bill photo with Google Gemini (REST). Returns the raw JSON the model produced;
// walkin.bill.js (normalizeDraft + reconcile) cleans and checks it afterwards.

export const DEFAULT_MODEL = 'gemini-2.5-flash';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 45000;

export const EXTRACTION_PROMPT = `You read photos of restaurant bills printed in India (tax invoices from a billing machine) and return the printed data as JSON.

Return ONLY one JSON object with exactly these keys. Use null for anything that is not printed or cannot be read. Never guess and never calculate.

{
  "billNo": string (the bill or invoice number),
  "billDate": string (the date exactly as printed, for example 14-09-2026),
  "billTime": string (the time as printed, or null when no time is printed),
  "tableNo": string,
  "serverName": string (the staff, steward, waiter or cashier name; labels such as "ST. Name", "Steward", "Staff"),
  "customerName": string (only a real customer name),
  "customerPhone": string,
  "paymentMethod": string (cash, upi, card or other, as printed),
  "items": [ { "name": string, "quantity": number, "unitPrice": number, "amount": number } ],
  "subtotal": number (the "Sub Total" before tax),
  "discount": number,
  "taxRate": number (percent, for example 5),
  "tax": number (the GST or tax amount in rupees when it is printed as one line),
  "cgst": number,
  "sgst": number,
  "serviceCharge": number,
  "roundOff": number (positive or negative, null when not printed),
  "grandTotal": number (the final amount to pay: Grand Total, Net Amount or Rounded total)
}

Rules:
- Copy numbers exactly as printed. Plain numbers only: no currency signs and no commas.
- Every row of the item table is one entry in items, in the same order. If an item name continues on the next line with no quantity or amount, join the lines into one name (for example "Blueberry Cheese Pastry").
- Never put header lines, GSTIN, address, table, tax or total lines into items.
- Text after the word "Name:" such as "Cash" or "UPI" is the payment method, not a customer name. Put it in paymentMethod and set customerName to null.
- Keep tax exactly as printed even when it is not the tax rate times the sub total. Do not recompute it.
- If a value is hidden by glare, a shadow or a fold and you cannot read it, use null instead of guessing.`;

export class ExtractionError extends Error {
  constructor(message, { status = null } = {}) {
    super(message);
    this.name = 'ExtractionError';
    this.status = status;
  }
}

// The model sometimes wraps JSON in a code fence or adds a sentence around it.
export function parseModelJson(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export function createGeminiExtractor({
  apiKey,
  model = DEFAULT_MODEL,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (!apiKey) throw new Error('A Gemini API key is required');

  async function extract(buffer, mimeType) {
    const url = `${ENDPOINT}/${encodeURIComponent(model)}:generateContent`;
    let res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        // The key goes in a header so it never appears in a URL or a log line.
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: EXTRACTION_PROMPT },
                { inline_data: { mime_type: mimeType, data: buffer.toString('base64') } },
              ],
            },
          ],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        }),
        signal: globalThis.AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new ExtractionError(timedOut ? 'Gemini timed out' : 'Could not reach Gemini');
    }

    if (!res.ok)
      throw new ExtractionError(`Gemini responded ${res.status}`, { status: res.status });

    let data;
    try {
      data = await res.json();
    } catch {
      throw new ExtractionError('Gemini sent an unreadable response');
    }
    if (data?.promptFeedback?.blockReason) throw new ExtractionError('Gemini blocked this image');

    const parts = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
      ? parts
          .filter((part) => part && typeof part.text === 'string' && !part.thought)
          .map((part) => part.text)
          .join('')
      : '';
    const parsed = parseModelJson(text);
    if (!parsed) throw new ExtractionError('Gemini did not return bill data');
    return parsed;
  }

  return { extract };
}

// Extraction is off unless WALKIN_EXTRACTION_ENABLED=true AND a key is set.
export function createExtractorFromEnv(source = process.env, options = {}) {
  const enabled =
    String(source.WALKIN_EXTRACTION_ENABLED ?? '')
      .trim()
      .toLowerCase() === 'true';
  const apiKey = String(source.GEMINI_API_KEY ?? '').trim();
  if (!enabled || !apiKey) return null;
  const model = String(source.GEMINI_MODEL ?? '').trim() || DEFAULT_MODEL;
  return createGeminiExtractor({ apiKey, model, ...options });
}
