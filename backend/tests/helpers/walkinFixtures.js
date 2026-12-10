// Smallest byte strings that start like a real JPEG, PNG and WebP file.
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]);
export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(40, 1),
]);
export const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WEBP'),
  Buffer.alloc(40, 1),
]);

// What the reader returns for bill 45115 (raw, before cleaning).
export const RAW_45115 = {
  billNo: '45115',
  billDate: '14-09-2026',
  billTime: null,
  tableNo: '58',
  serverName: 'SUBRAT',
  customerName: 'Cash',
  customerPhone: null,
  paymentMethod: null,
  items: [{ name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 }],
  subtotal: 905,
  discount: null,
  taxRate: null,
  tax: 45,
  cgst: null,
  sgst: null,
  serviceCharge: null,
  roundOff: null,
  grandTotal: 950,
};

export function makePhotoStorage() {
  const stored = new Map();
  return {
    stored,
    async upload(buffer, { publicId }) {
      stored.set(publicId, buffer.length);
      return { url: `https://res.cloudinary.com/demo/image/upload/v1/${publicId}.jpg`, publicId };
    },
    async destroy(publicId) {
      stored.delete(publicId);
    },
  };
}
