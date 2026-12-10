// Browser-only: shrinks a big phone photo to a JPEG under `maxBytes`.
// The bill stays readable: the long side is capped at 2400 px and only reduced further if needed.

const LONG_SIDE = 2400;

export async function shrinkImage(file, maxBytes) {
  const bitmap = await createImageBitmap(file);
  try {
    let scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (blob && blob.size <= maxBytes) {
        return new File([blob], 'bill.jpg', { type: 'image/jpeg' });
      }
      scale *= 0.75;
    }
  } finally {
    bitmap.close?.();
  }
  throw new Error('The photo is too large to send.');
}