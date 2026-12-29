/**
 * Compresses an uploaded image file client-side to a lightweight JPEG data URL
 * so screenshots stay well under Firestore's 1MB document limit while looking sharp.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 960,
  quality = 0.65,
  maxDataUrlBytes = 280000,
  bgColor = '#0B0D10',
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('कृपया सही फ़ोटो फ़ाइल चुनें (JPG, PNG, या WebP)।');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('चुनी गई फ़ोटो पढ़ी नहीं जा सकी।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('अमान्य फ़ोटो फ़ाइल।'));
    el.src = rawDataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxWidth) {
    height = Math.round((height * maxWidth) / width);
    width = maxWidth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('इस ब्राउज़र में फ़ोटो कम्प्रेशन उपलब्ध नहीं है।');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let q = quality;
  let result = canvas.toDataURL('image/jpeg', q);

  // Progressively tighten quality/scale until within strict byte cap
  let attempt = 0;
  while (result.length > maxDataUrlBytes && attempt < 5) {
    attempt += 1;
    q = Math.max(0.32, q - 0.1);
    if (result.length > maxDataUrlBytes * 1.4 && width > 560) {
      width = Math.round(width * 0.78);
      height = Math.round(height * 0.78);
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
    }
    result = canvas.toDataURL('image/jpeg', q);
  }

  if (result.length > maxDataUrlBytes) {
    throw new Error('Image is still too large after compression. Try a smaller screenshot.');
  }
  return result;
}
