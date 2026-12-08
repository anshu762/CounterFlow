const paise = (rupees) => Math.round(rupees * 100);
const rupees = (p) => p / 100;

// GST per rate, split into CGST and SGST in whole paise. The odd paisa goes to SGST.
function gstSummary(items) {
  const byRate = new Map();
  for (const line of items) {
    const row = byRate.get(line.gstPercent) ?? { gstPercent: line.gstPercent, taxable: 0, gst: 0 };
    row.taxable += paise(line.lineSubtotal);
    row.gst += paise(line.lineGst);
    byRate.set(line.gstPercent, row);
  }
  return [...byRate.values()]
    .sort((a, b) => a.gstPercent - b.gstPercent)
    .map((row) => {
      const cgst = Math.floor(row.gst / 2);
      return {
        gstPercent: row.gstPercent,
        taxableAmount: rupees(row.taxable),
        cgst: rupees(cgst),
        sgst: rupees(row.gst - cgst),
        totalGst: rupees(row.gst),
      };
    });
}

// Pure function: an order plus the cafe settings in, bill data out. The app draws the bill.
export function buildInvoice({ order, cafe }) {
  const billPrefix = cafe.billPrefix ?? '';
  return {
    cafe: {
      name: cafe.name,
      phone: cafe.phone ?? null,
      email: cafe.email ?? null,
      address: cafe.address ?? null,
      city: cafe.city ?? null,
      state: cafe.state ?? null,
      gstin: cafe.gstin ?? null,
      logoUrl: cafe.logoUrl ?? null,
    },
    bill: {
      billNo: order.billNo,
      billPrefix,
      billNumber: `${billPrefix}${order.billNo}`,
      businessDate: order.businessDate,
      placedAt: order.placedAt,
    },
    order: {
      id: order.id,
      tokenNo: order.tokenNo,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paidAt: order.paidAt,
    },
    items: order.items.map((l) => ({
      name: l.name,
      variantLabel: l.variantLabel ?? null,
      isVeg: l.isVeg,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      gstPercent: l.gstPercent,
      lineSubtotal: l.lineSubtotal,
      lineGst: l.lineGst,
      lineTotal: l.lineTotal,
      note: l.note ?? null,
    })),
    totals: {
      currency: 'INR',
      subtotal: order.subtotal,
      gstTotal: order.gstTotal,
      grandTotal: order.grandTotal,
      pricesIncludeGst: order.pricesIncludeGst,
    },
    gstSummary: gstSummary(order.items),
  };
}
