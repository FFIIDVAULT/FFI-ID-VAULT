import { jsPDF } from 'jspdf';
import { SITE_LOGO_SRC } from '../components/VaultBadges';
import type { AccountRole } from '../types/marketplace';

interface WelcomeLetterPdfInput {
  brandName: string;
  username: string;
  password: string;
  accountRole?: AccountRole;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-wrap very long tokens (e.g. long passwords/usernames)
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (ctx.measureText(next).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function downloadWelcomeLetterPdf({
  brandName,
  username,
  password,
  accountRole,
}: WelcomeLetterPdfInput): Promise<void> {
  // Ensure Devanagari & display fonts are ready before painting to Canvas
  if ('fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if browser blocks font readiness check
    }
  }

  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('PDF तैयार नहीं की जा सकी।');
  }

  const roleText = accountRole === 'seller' ? 'विक्रेता (Seller)' : 'खरीदार (Buyer)';
  const todayLabel = new Date().toLocaleDateString('hi-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Page background
  ctx.fillStyle = '#0B0D10';
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative gold corner aura
  const aura = ctx.createRadialGradient(width * 0.5, 180, 40, width * 0.5, 220, 620);
  aura.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
  aura.addColorStop(1, 'rgba(11, 13, 16, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, width, 900);

  // Official letter card
  const cardX = 88;
  const cardY = 88;
  const cardW = width - cardX * 2;
  const cardH = height - cardY * 2;

  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#13161B';
  ctx.fill();
  ctx.clip();

  // Top gold accent ribbon
  const ribbonGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  ribbonGrad.addColorStop(0, '#B45309');
  ribbonGrad.addColorStop(0.5, '#FBBF24');
  ribbonGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = ribbonGrad;
  ctx.fillRect(cardX, cardY, cardW, 14);
  ctx.restore();

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const contentX = cardX + 72;
  const contentW = cardW - 144;
  let y = cardY + 84;

  // Brand logo + header text
  const logoImg = await loadImage(SITE_LOGO_SRC);
  const logoBoxW = 148;
  const logoBoxH = 128;
  if (logoImg) {
    ctx.save();
    roundRectPath(ctx, contentX, y, logoBoxW, logoBoxH, 18);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    const scale = 3.5;
    const drawW = logoBoxW * scale;
    const drawH = logoBoxH * scale;
    const offsetX = contentX + (logoBoxW - drawW) / 2;
    const offsetY = y + (logoBoxH - drawH) / 2;
    ctx.drawImage(logoImg, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  const headerTextX = logoImg ? contentX + logoBoxW + 30 : contentX;
  const headerTextW = contentW - (logoImg ? logoBoxW + 30 : 0);

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '600 24px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`आधिकारिक स्वागत पत्र  ·  ${todayLabel}`, headerTextX, y + 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 56px "Barlow Condensed", "Noto Sans Devanagari", sans-serif';
  ctx.fillText(brandName, headerTextX, y + 48, headerTextW);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 24px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('फ्री फायर आईडी मार्केटप्लेस', headerTextX, y + 112);

  y += logoBoxH + 46;

  // Divider
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(contentX, y, contentW, 2);
  y += 48;

  // Hero greeting
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Noto Sans Devanagari", "Barlow Condensed", sans-serif';
  const greetingLines = wrapText(ctx, `स्वागत है, @${username}!`, contentW);
  for (const line of greetingLines) {
    ctx.fillText(line, contentX, y);
    y += 72;
  }
  y += 18;

  // Letter body paragraphs
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '500 30px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`प्रिय @${username},`, contentX, y);
  y += 58;

  const paragraphs = [
    `${brandName} परिवार में आपका हार्दिक स्वागत है! आपका ${roleText} खाता सफलतापूर्वक तैयार हो गया है और अब आप पूरी तरह सुरक्षित मार्केटप्लेस से जुड़ चुके हैं।`,
    `यहाँ हर डील 100% Safe and Trusted by Admin प्रक्रिया के तहत होती है — पेमेंट जाँच और आईडी हैंडओवर दोनों सीधे एडमिन की निगरानी में पूरे किए जाते हैं।`,
    `नीचे आपके नए खाते की लॉगिन जानकारी दी गई है। कृपया इस PDF को सुरक्षित रखें और अपना पासवर्ड किसी भी अनजान व्यक्ति के साथ साझा न करें।`,
  ];

  ctx.font = '400 27px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  for (let i = 0; i < paragraphs.length; i += 1) {
    ctx.fillStyle = i === 1 ? '#D4D4D8' : '#E4E4E7';
    const lines = wrapText(ctx, paragraphs[i], contentW);
    for (const line of lines) {
      ctx.fillText(line, contentX, y);
      y += 44;
    }
    y += 28;
  }

  y += 16;

  // Highlighted Account Credentials box
  ctx.font = '700 30px "IBM Plex Mono", monospace';
  const userLines = wrapText(ctx, `@${username}`, contentW - 290);
  const passLines = wrapText(ctx, password, contentW - 290);
  const boxPaddingY = 38;
  const headerH = 54;
  const rowGap = 24;
  const credsBoxH =
    boxPaddingY +
    headerH +
    18 +
    Math.max(1, userLines.length) * 42 +
    rowGap +
    Math.max(1, passLines.length) * 42 +
    rowGap +
    42 +
    rowGap +
    42 +
    boxPaddingY;

  roundRectPath(ctx, contentX, y, contentW, credsBoxH, 20);
  ctx.fillStyle = '#0B0D10';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let cy = y + boxPaddingY;
  const innerX = contentX + 38;
  const valX = innerX + 220;

  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('आपके नए खाते की जानकारी (सुरक्षित रखें)', innerX, cy);
  cy += headerH;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(innerX, cy - 12, contentW - 76, 1.5);
  cy += 18;

  // Username row
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('यूज़रनेम:', innerX, cy);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px "IBM Plex Mono", monospace';
  for (const line of userLines) {
    ctx.fillText(line, valX, cy - 2);
    cy += 42;
  }
  cy += rowGap;

  // Password row
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('पासवर्ड:', innerX, cy);
  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 30px "IBM Plex Mono", monospace';
  for (const line of passLines) {
    ctx.fillText(line, valX, cy - 2);
    cy += 42;
  }
  cy += rowGap;

  // Account Role row
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('खाता प्रकार:', innerX, cy);
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '600 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(roleText, valX, cy);
  cy += 42 + rowGap;

  // Registration date row
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('तारीख:', innerX, cy);
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '600 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(todayLabel, valX, cy);

  y += credsBoxH + 34;

  // Important reminder note
  ctx.fillStyle = '#FDE68A';
  ctx.font = '500 23px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  const noteLines = wrapText(
    ctx,
    'महत्वपूर्ण सूचना: यहाँ पासवर्ड रीसेट की सुविधा उपलब्ध नहीं है। इस PDF को अपने फ़ोन में सुरक्षित रखें।',
    contentW,
  );
  for (const line of noteLines) {
    ctx.fillText(line, contentX, y);
    y += 36;
  }

  // Signature block pinned neatly near bottom of the stationery card
  const sigY = cardY + cardH - 196;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(contentX, sigY, contentW, 2);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '400 24px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('शुभकामनाओं सहित,', contentX, sigY + 34);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`आधिकारिक एडमिन टीम  ·  ${brandName}`, contentX, sigY + 74);

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 24px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('✓  100% Safe and Trusted by Admin', contentX, sigY + 122);

  // Subtle right-aligned doc label
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6B7280';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(`@${username}`, contentX + contentW, sigY + 122);
  ctx.textAlign = 'left';

  // Package rendered A4 page into a downloadable PDF
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(dataUrl, 'JPEG', 0, 0, 210, 297);

  const safeName = username.replace(/[^a-zA-Z0-9_-]/g, '') || 'account';
  pdf.save(`FFI-ID-VAULT-${safeName}.pdf`);
}
