// One server-side pricing function. Works in whole paise so there are no float errors.
// GST is rounded half-up per line; the bill total is the sum of the lines.
const divRound = (n, d) => Math.floor((2 * n + d) / (2 * d));
const toPaise = (rupees) => Math.round(Number(rupees) * 100);
const toRupees = (paise) => paise / 100;

function pricePaise({ unitPrice, gstPercent, quantity }, pricesIncludeGst) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new RangeError('quantity must be a whole number from 1 to 50');
  }
  const unit = toPaise(unitPrice);
  if (!(unit > 0)) throw new RangeError('unitPrice must be greater than 0');
  const pct = Math.round(Number(gstPercent) * 100); // hundredths of a percent
  if (!(pct >= 0 && pct <= 2800)) throw new RangeError('gstPercent must be between 0 and 28');

  const gross = unit * quantity;
  if (pricesIncludeGst) {
    const gst = divRound(gross * pct, 10000 + pct);
    return { subtotal: gross - gst, gst, total: gross };
  }
  const gst = divRound(gross * pct, 10000);
  return { subtotal: gross, gst, total: gross + gst };
}

export function priceLine(line, { pricesIncludeGst = false } = {}) {
  const p = pricePaise(line, pricesIncludeGst);
  return {
    lineSubtotal: toRupees(p.subtotal),
    lineGst: toRupees(p.gst),
    lineTotal: toRupees(p.total),
  };
}

export function priceOrder(lines, { pricesIncludeGst = false } = {}) {
  let subtotal = 0;
  let gst = 0;
  let total = 0;
  const priced = lines.map((line) => {
    const p = pricePaise(line, pricesIncludeGst);
    subtotal += p.subtotal;
    gst += p.gst;
    total += p.total;
    return {
      ...line,
      lineSubtotal: toRupees(p.subtotal),
      lineGst: toRupees(p.gst),
      lineTotal: toRupees(p.total),
    };
  });
  return {
    lines: priced,
    subtotal: toRupees(subtotal),
    gstTotal: toRupees(gst),
    grandTotal: toRupees(total),
  };
}
