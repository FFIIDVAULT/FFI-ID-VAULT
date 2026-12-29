import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Upload, AlertCircle } from 'lucide-react';
import { buildUpiUri, formatINR, type MarketplaceSettings } from '../types/marketplace';
import { compressImageFile } from '../lib/imageUtils';

interface UpiPaymentBoxProps {
  settings: MarketplaceSettings;
  amount: number;
  note: string;
  utrNumber: string;
  onUtrChange: (val: string) => void;
  proofImage: string;
  onProofImageChange: (dataUrl: string) => void;
}

export function UpiPaymentBox({
  settings,
  amount,
  note,
  utrNumber,
  onUtrChange,
  proofImage,
  onProofImageChange,
}: UpiPaymentBoxProps) {
  const [copied, setCopied] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [compressing, setCompressing] = useState(false);

  const effectiveUpiId = settings.upiId.trim() || 'sunnychauhan@yesfam';
  const hasCustomQr = Boolean(settings.customQrDataUrl && settings.customQrDataUrl.length > 20);
  const upiUri = buildUpiUri(effectiveUpiId, settings.payeeName || 'Sunny Chauhan', amount, note);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(effectiveUpiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleProofUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, 860, 0.62, 260000);
      onProofImageChange(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'स्क्रीनशॉट प्रोसेस नहीं हो सका।');
    } finally {
      setCompressing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* QR & Amount Panel */}
      <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start p-5 rounded-xl bg-[#0E1115] border border-white/10">
        <div className="shrink-0 w-44 h-44 rounded-lg bg-white p-2.5 flex items-center justify-center overflow-hidden">
          {hasCustomQr ? (
            <img
              src={settings.customQrDataUrl}
              alt="UPI QR कोड"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : effectiveUpiId ? (
            <QRCodeSVG value={upiUri} size={152} level="M" />
          ) : (
            <div className="text-center px-2">
              <p className="text-[11px] font-medium text-zinc-700 leading-snug">
                UPI ID सेट नहीं है
              </p>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-2.5">
          <div>
            <p className="text-xs text-zinc-400">भुगतान राशि</p>
            <p className="font-mono text-3xl font-semibold text-amber-400 tabular-nums">
              {formatINR(amount)}
            </p>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            {settings.supportNote || 'किसी भी UPI ऐप से इस QR पर भुगतान करें, फिर सही UTR नंबर और स्क्रीनशॉट नीचे अपलोड करें।'}
          </p>

          <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 flex-wrap">
            <span className="font-mono text-xs text-zinc-100 font-medium break-all">
              {effectiveUpiId}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-white/5 hover:bg-white/10 text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'कॉपी हुआ' : 'कॉपी करें'}
            </button>
          </div>

          <p className="text-[11px] text-zinc-500">
            प्राप्तकर्ता: {settings.payeeName || 'Sunny Chauhan'}
          </p>
        </div>
      </div>

      {/* UTR Input */}
      <div>
        <label className="block text-xs font-medium text-zinc-300 mb-1.5">
          UTR / ट्रांज़ैक्शन नंबर
        </label>
        <input
          type="text"
          value={utrNumber}
          onChange={(e) => onUtrChange(e.target.value.replace(/[^a-zA-Z0-9\-_]/g, ''))}
          placeholder="उदा. 429182374610"
          maxLength={40}
          required
          className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1115] border border-white/10 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
        />
        <p className="mt-1 text-[11px] text-zinc-500">
          PhonePe / GPay / Paytm रसीद से कम से कम 6 अक्षर या अंक का सही UTR डालें।
        </p>
      </div>

      {/* Screenshot Upload */}
      <div>
        <label className="block text-xs font-medium text-zinc-300 mb-1.5">
          पेमेंट स्क्रीनशॉट
        </label>
        <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-white/15 bg-[#0E1115] hover:border-amber-500/50 transition-colors cursor-pointer">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleProofUpload(e.target.files?.[0])}
          />
          {proofImage ? (
            <div className="w-full flex items-center gap-4">
              <img
                src={proofImage}
                alt="पेमेंट स्क्रीनशॉट प्रीव्यू"
                className="w-20 h-20 rounded-lg object-cover border border-white/10 shrink-0"
              />
              <div className="min-w-0 text-left">
                <p className="text-sm font-medium text-zinc-100">स्क्रीनशॉट जुड़ गया</p>
                <p className="text-xs text-zinc-400 mt-0.5">बदलने के लिए दोबारा क्लिक करें</p>
              </div>
            </div>
          ) : (
            <>
              <Upload className="w-5 h-5 text-zinc-400" />
              <span className="text-xs font-medium text-zinc-300">
                {compressing ? 'स्क्रीनशॉट तैयार हो रहा है…' : 'UPI पेमेंट स्क्रीनशॉट अपलोड करें'}
              </span>
              <span className="text-[11px] text-zinc-500">JPG, PNG या WebP फ़ाइल</span>
            </>
          )}
        </label>
        {uploadError && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}
      </div>
    </div>
  );
}
