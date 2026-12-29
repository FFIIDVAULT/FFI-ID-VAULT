import { useState } from 'react';
import { Upload, X, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import { compressImageFile } from '../lib/imageUtils';
import { submitListingWithPayment } from '../lib/marketplaceService';
import {
  formatINR,
  LIMITS,
  RANKS,
  SERVERS,
  UTR_REGEX,
  type MarketplaceSettings,
  type RankTier,
  type ServerRegion,
  type UserAccount,
} from '../types/marketplace';
import { UpiPaymentBox } from './UpiPaymentBox';

interface SellListingViewProps {
  settings: MarketplaceSettings;
  currentUser: UserAccount | null;
  onRequireAuth: () => void;
  onSubmitted: () => void;
}

export function SellListingView({
  settings,
  currentUser,
  onRequireAuth,
  onSubmitted,
}: SellListingViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('65');
  const [brRank, setBrRank] = useState<RankTier>('Heroic');
  const [csRank, setCsRank] = useState<RankTier>('Heroic');
  const [likes, setLikes] = useState('12000');
  const [price, setPrice] = useState('');
  const [server, setServer] = useState<ServerRegion>('India');
  const [description, setDescription] = useState('');

  const [screenshots, setScreenshots] = useState<Array<string | null>>(
    Array.from({ length: LIMITS.screenshotsMax }, () => null),
  );
  const [coverThumb, setCoverThumb] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);

  const [utrNumber, setUtrNumber] = useState('');
  const [paymentProof, setPaymentProof] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filledCount = screenshots.filter(Boolean).length;

  const handleSlotUpload = async (slotIndex: number, file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploadingSlot(slotIndex);
    try {
      const fullShot = await compressImageFile(file, 960, 0.64, 270000);
      setScreenshots((prev) => {
        const next = [...prev];
        next[slotIndex] = fullShot;
        return next;
      });
      if (slotIndex === 0 || !coverThumb) {
        const thumb = await compressImageFile(file, 640, 0.56, 180000);
        setCoverThumb(thumb);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'स्क्रीनशॉट प्रोसेस नहीं हो सका।');
    } finally {
      setUploadingSlot(null);
    }
  };

  const removeSlot = (slotIndex: number) => {
    setScreenshots((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      return next;
    });
    if (slotIndex === 0) setCoverThumb('');
  };

  const validateStep1 = (): boolean => {
    setError('');
    if (!currentUser) {
      onRequireAuth();
      return false;
    }
    if (title.trim().length < LIMITS.titleMin) {
      setError('कृपया आईडी का नाम/टाइटल लिखें (कम से कम 4 अक्षर)।');
      return false;
    }
    const lv = Number(level);
    if (!Number.isInteger(lv) || lv < 1 || lv > 100) {
      setError('लेवल 1 से 100 के बीच होना चाहिए।');
      return false;
    }
    const lk = Number(likes);
    if (!Number.isInteger(lk) || lk < 0) {
      setError('लाइक 0 या उससे अधिक होना चाहिए।');
      return false;
    }
    const pr = Number(price);
    if (!Number.isInteger(pr) || pr < 1) {
      setError('कृपया सही कीमत दर्ज करें।');
      return false;
    }
    if (filledCount < LIMITS.screenshotsMin) {
      setError(`कृपया कम से कम ${LIMITS.screenshotsMin} स्क्रीनशॉट अपलोड करें (अभी ${filledCount}/${LIMITS.screenshotsMax})।`);
      return false;
    }
    if (filledCount > LIMITS.screenshotsMax) {
      setError(`अधिकतम ${LIMITS.screenshotsMax} स्क्रीनशॉट ही अपलोड कर सकते हैं।`);
      return false;
    }
    return true;
  };

  const handleSubmitAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const cleanUtr = utrNumber.trim();
    if (cleanUtr.length < LIMITS.utrMin || !UTR_REGEX.test(cleanUtr)) {
      setError('सही UTR नंबर लिखें (6–40 अक्षर या अंक)।');
      return;
    }
    if (!paymentProof) {
      setError(`${formatINR(settings.listingFee)} शुल्क का पेमेंट स्क्रीनशॉट अपलोड करें।`);
      return;
    }

    const validShots = screenshots.filter((s): s is string => Boolean(s)).slice(0, LIMITS.screenshotsMax);
    if (validShots.length < LIMITS.screenshotsMin) {
      setError(`कम से कम ${LIMITS.screenshotsMin} स्क्रीनशॉट अनिवार्य हैं (अधिकतम ${LIMITS.screenshotsMax})।`);
      return;
    }

    setSubmitting(true);
    try {
      await submitListingWithPayment({
        sellerId: currentUser.uid,
        sellerUsername: currentUser.username,
        title: title.trim(),
        level: Number(level),
        brRank,
        csRank,
        likes: Number(likes),
        price: Number(price),
        server,
        description: description.trim(),
        coverThumb: coverThumb || validShots[0],
        screenshots: validShots,
        listingFee: settings.listingFee,
        utrNumber: cleanUtr,
        paymentProofDataUrl: paymentProof,
      });
      setStep(3);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'लिस्टिंग सबमिट नहीं हो सकी।');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 3) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <div className="rounded-2xl bg-[#13161B] border border-white/10 p-8 text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h2 className="font-display text-3xl font-bold text-white">लिस्टिंग भेज दी गई है</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            आपके स्क्रीनशॉट और {formatINR(settings.listingFee)} का UTR पेमेंट एडमिन पैनल में चला गया है। एडमिन द्वारा स्वीकार होते ही आपकी फ्री फायर आईडी लाइव हो जाएगी।
          </p>
          <button
            onClick={() => {
              setStep(1);
              setTitle('');
              setPrice('');
              setDescription('');
              setScreenshots(Array.from({ length: LIMITS.screenshotsMax }, () => null));
              setCoverThumb('');
              setUtrNumber('');
              setPaymentProof('');
            }}
            className="mt-2 px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
          >
            दूसरी आईडी लिस्ट करें
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-16">
      <div className="border-b border-white/10 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-wide text-white">
            अपनी फ्री फायर आईडी बेचें
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            लेवल, BR और CS रैंक, लाइक, कीमत, सर्वर, 5 से 10 स्क्रीनशॉट और {formatINR(settings.listingFee)} लिस्टिंग शुल्क जमा करें।
          </p>
        </div>
        <p className="text-xs font-mono text-amber-400 tabular-nums shrink-0">
          चरण {step} / 2
        </p>
      </div>

      {step === 1 ? (
        <div className="rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-6">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              आईडी का टाइटल
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="उदा. लेवल 72 पुरानी आईडी · Heroic · रेयर बंडल"
              maxLength={LIMITS.titleMax}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                लेवल
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-amber-500/70"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                लाइक
              </label>
              <input
                type="number"
                min={0}
                value={likes}
                onChange={(e) => setLikes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-amber-500/70"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                कीमत (₹ INR)
              </label>
              <input
                type="number"
                min={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="उदा. 2499"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                BR रैंक
              </label>
              <select
                value={brRank}
                onChange={(e) => setBrRank(e.target.value as RankTier)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-500/70"
              >
                {RANKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                CS रैंक
              </label>
              <select
                value={csRank}
                onChange={(e) => setCsRank(e.target.value as RankTier)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-500/70"
              >
                {RANKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                सर्वर
              </label>
              <select
                value={server}
                onChange={(e) => setServer(e.target.value as ServerRegion)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-500/70"
              >
                {SERVERS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              अतिरिक्त विवरण (वैकल्पिक)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={LIMITS.descriptionMax}
              placeholder="इवो गन, रेयर बंडल, एलीट पास आदि लिखें (अपना पासवर्ड यहाँ न लिखें)।"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70 resize-none"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-300">
                स्क्रीनशॉट अपलोड करें (कम से कम 5, अधिकतम 10 फ़ोटो)
              </label>
              <span className="text-xs font-mono tabular-nums text-amber-400">
                {filledCount} / {LIMITS.screenshotsMax} अपलोड हुए
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {screenshots.map((shot, idx) => (
                <div key={idx} className="relative aspect-[4/3] rounded-lg overflow-hidden border border-dashed border-white/15 bg-[#0B0D10]">
                  {shot ? (
                    <>
                      <img
                        src={shot}
                        alt={`स्क्रीनशॉट ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeSlot(idx)}
                        className="absolute top-1 right-1 p-1 rounded-md bg-black/75 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                        aria-label={`स्क्रीनशॉट ${idx + 1} हटाएँ`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      {idx === 0 && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[10px] font-medium bg-black/75 text-amber-300 rounded">
                          कवर
                        </span>
                      )}
                    </>
                  ) : (
                    <label className="w-full h-full flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-white/[0.03] transition-colors">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSlotUpload(idx, e.target.files?.[0])}
                      />
                      <Upload className="w-4 h-4 text-zinc-500" />
                      <span className="text-[11px] text-zinc-400 text-center px-1 leading-tight">
                        {uploadingSlot === idx
                          ? 'सेव हो रहा…'
                          : idx === 0
                          ? '1 · कवर'
                          : idx < LIMITS.screenshotsMin
                          ? `फ़ोटो ${idx + 1}`
                          : `फ़ोटो ${idx + 1} (वैकल्पिक)`}
                      </span>
                    </label>
                  )}
                </div>
              ))}
            </div>

            <p className="text-[11px] text-zinc-400">
              कम से कम <strong className="text-amber-300">5 फ़ोटो</strong> डालना अनिवार्य है और आप अधिकतम{' '}
              <strong className="text-white">10 फ़ोटो</strong> तक अपलोड कर सकते हैं।
            </p>
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => validateStep1() && setStep(2)}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
          >
            आगे बढ़ें · {formatINR(settings.listingFee)} शुल्क
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmitAll} className="rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              विवरण बदलें
            </button>
            <span className="text-xs text-zinc-400">
              {title} · {formatINR(Number(price))}
            </span>
          </div>

          <UpiPaymentBox
            settings={settings}
            amount={settings.listingFee}
            note={`Listing Fee - ${title}`}
            utrNumber={utrNumber}
            onUtrChange={setUtrNumber}
            proofImage={paymentProof}
            onProofImageChange={setPaymentProof}
          />

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting
              ? 'स्क्रीनशॉट और पेमेंट अपलोड हो रहे हैं…'
              : `लिस्टिंग सबमिट करें (${formatINR(settings.listingFee)})`}
          </button>
        </form>
      )}
    </div>
  );
}
