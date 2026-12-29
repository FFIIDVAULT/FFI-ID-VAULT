import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  X,
  CheckCircle2,
  MessageCircle,
} from 'lucide-react';
import { AdminBadgeIcon, BoostBadgeIcon, VerifiedBadgeIcon } from './VaultBadges';
import {
  fetchListingScreenshots,
  submitPaymentWithProof,
} from '../lib/marketplaceService';
import {
  formatBoostRemaining,
  formatINR,
  isBoostActive,
  LIMITS,
  UTR_REGEX,
  type Listing,
  type ListingScreenshot,
  type MarketplaceSettings,
  type UserAccount,
} from '../types/marketplace';
import { UpiPaymentBox } from './UpiPaymentBox';

interface ListingDetailViewProps {
  listing: Listing;
  sellerVerified: boolean;
  settings: MarketplaceSettings;
  currentUser: UserAccount | null;
  onBack: () => void;
  onRequireAuth: () => void;
  onOrderSubmitted: () => void;
  onViewSeller: (seller: { uid: string; username: string }) => void;
  onDirectChat: (seller: { uid: string; username: string }, listing: Listing) => void;
}

export function ListingDetailView({
  listing,
  sellerVerified,
  settings,
  currentUser,
  onBack,
  onRequireAuth,
  onOrderSubmitted,
  onViewSeller,
  onDirectChat,
}: ListingDetailViewProps) {
  const [screenshots, setScreenshots] = useState<ListingScreenshot[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [loadingShots, setLoadingShots] = useState(true);

  const [showCheckout, setShowCheckout] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingShots(true);
    fetchListingScreenshots(listing.id)
      .then((shots) => {
        if (!active) return;
        setScreenshots(shots);
        setActiveIndex(0);
      })
      .catch(() => {
        if (active) setScreenshots([]);
      })
      .finally(() => {
        if (active) setLoadingShots(false);
      });
    return () => {
      active = false;
    };
  }, [listing.id]);

  const galleryImages =
    screenshots.length > 0
      ? screenshots.map((s) => s.imageData)
      : listing.coverThumb
      ? [listing.coverThumb]
      : [];

  const boosted = isBoostActive(listing);
  const isOwnListing = currentUser?.uid === listing.sellerId;
  const isSellerAccount = Boolean(currentUser && !currentUser.isAdmin && currentUser.accountRole === 'seller');

  const handleBuySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const cleanUtr = utrNumber.trim();
    if (cleanUtr.length < LIMITS.utrMin || !UTR_REGEX.test(cleanUtr)) {
      setError('सही UTR नंबर दर्ज करें (6–40 अक्षर या अंक)।');
      return;
    }
    if (!proofImage) {
      setError('कृपया अपना UPI पेमेंट स्क्रीनशॉट अपलोड करें।');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentWithProof({
        userId: currentUser.uid,
        username: currentUser.username,
        type: 'buy_id',
        amount: listing.price,
        utrNumber: cleanUtr,
        proofImageData: proofImage,
        listingId: listing.id,
        listingTitle: listing.title,
        sellerId: listing.sellerId,
        sellerUsername: listing.sellerUsername,
      });
      setSubmitted(true);
      onOrderSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'भुगतान सबमिट नहीं हो सका।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        बाज़ार पर वापस जाएँ
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: 5-Screenshot Interactive Gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div
            onClick={() => galleryImages[activeIndex] && setLightboxUrl(galleryImages[activeIndex])}
            className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#13161B] border border-white/10 cursor-zoom-in"
          >
            {galleryImages[activeIndex] ? (
              <img
                src={galleryImages[activeIndex]}
                alt={`${listing.title} स्क्रीनशॉट ${activeIndex + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-[#0B0D10]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-sm text-zinc-500">
                {loadingShots ? 'स्क्रीनशॉट लोड हो रहे हैं…' : 'कोई स्क्रीनशॉट उपलब्ध नहीं'}
              </div>
            )}
          </div>

          <div className="grid grid-cols-5 gap-2.5">
            {galleryImages.map((src, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`aspect-[4/3] rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                  idx === activeIndex
                    ? 'border-amber-500'
                    : 'border-white/10 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={src}
                  alt={`थंबनेल ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>

        {/* Right: Specs & Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-7 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              {listing.isAdminListing && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/35 text-red-200 font-semibold">
                  <AdminBadgeIcon className="w-[74px] h-[34px]" alt="Admin Verified" />
                  एडमिन वेरिफाइड आईडी · एडमिन से सीधे खरीदें
                </span>
              )}
              <span>{listing.server} सर्वर</span>
              <span aria-hidden="true">·</span>
              <span>स्थिति: {listing.status === 'active' ? 'उपलब्ध' : listing.status === 'sold' ? 'बिक चुकी' : 'जाँच में'}</span>
              {boosted && !listing.isAdminListing && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                    <BoostBadgeIcon className="w-6 h-6" alt="बूस्टेड आईडी" />
                    बूस्टेड ({formatBoostRemaining(listing)})
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl font-bold text-white leading-tight">
              {listing.title}
            </h1>

            <p className="font-mono text-3xl font-semibold text-amber-400 tabular-nums pt-1">
              {formatINR(listing.price)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-px bg-white/10 rounded-xl overflow-hidden border border-white/10">
            <div className="bg-[#0E1115] p-3.5">
              <p className="text-[11px] text-zinc-400">लेवल</p>
              <p className="font-mono text-base font-semibold text-white mt-0.5 tabular-nums">
                {listing.level}
              </p>
            </div>
            <div className="bg-[#0E1115] p-3.5">
              <p className="text-[11px] text-zinc-400">लाइक</p>
              <p className="font-mono text-base font-semibold text-white mt-0.5 tabular-nums">
                {listing.likes.toLocaleString()}
              </p>
            </div>
            <div className="bg-[#0E1115] p-3.5">
              <p className="text-[11px] text-zinc-400">BR रैंक</p>
              <p className="text-sm font-semibold text-white mt-0.5">{listing.brRank}</p>
            </div>
            <div className="bg-[#0E1115] p-3.5">
              <p className="text-[11px] text-zinc-400">CS रैंक</p>
              <p className="text-sm font-semibold text-white mt-0.5">{listing.csRank}</p>
            </div>
          </div>

          {listing.description && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-zinc-300">आईडी विवरण</p>
              <p className="text-sm text-zinc-400 leading-relaxed whitespace-pre-line">
                {listing.description}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-white/10">
            <div>
              <p className="text-[11px] text-zinc-500">विक्रेता</p>
              {listing.isAdminListing ? (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <AdminBadgeIcon className="w-[74px] h-[34px]" alt="Admin Verified" />
                  <span className="text-sm font-semibold text-red-300">
                    आधिकारिक एडमिन
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onViewSeller({ uid: listing.sellerId, username: listing.sellerUsername })}
                  className="flex items-center gap-1.5 mt-0.5 text-left group cursor-pointer"
                >
                  <span className="text-sm font-semibold text-white group-hover:text-amber-300 underline-offset-2 group-hover:underline">
                    @{listing.sellerUsername}
                  </span>
                  {sellerVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                      <VerifiedBadgeIcon className="w-9 h-9" alt="वेरिफाइड सेलर" />
                      वेरिफाइड सेलर
                    </span>
                  )}
                </button>
              )}
            </div>
            {!listing.isAdminListing && (
              <button
                type="button"
                onClick={() => onViewSeller({ uid: listing.sellerId, username: listing.sellerUsername })}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                प्रोफ़ाइल देखें
              </button>
            )}
          </div>

          {submitted ? (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                ऑर्डर जाँच के लिए भेज दिया गया है
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                आपका UTR, पेमेंट स्क्रीनशॉट और आईडी की सभी जानकारी एडमिन पैनल में भेज दी गई है। पेमेंट स्वीकार होने के <strong>10 मिनट के अंदर</strong> आपके चैट में आईडी का पूरा एक्सेस दिया जाएगा।
              </p>
            </div>
          ) : isOwnListing ? (
            <p className="text-xs text-zinc-400 p-3.5 rounded-lg bg-[#0E1115] border border-white/10">
              यह आपकी अपनी आईडी है। आप इसे अपने डैशबोर्ड से देख या बूस्ट कर सकते हैं।
            </p>
          ) : listing.status !== 'active' ? (
            <p className="text-xs text-zinc-400 p-3.5 rounded-lg bg-[#0E1115] border border-white/10">
              यह आईडी अभी खरीदने के लिए उपलब्ध नहीं है।
            </p>
          ) : isSellerAccount ? (
            <div className="space-y-2.5">
              <p className="text-xs text-zinc-300 p-3.5 rounded-lg bg-[#0E1115] border border-white/10 leading-relaxed">
                यह <strong>विक्रेता (Seller)</strong> खाता है — यहाँ से आईडी खरीदने का विकल्प बंद है। आईडी खरीदने के लिए <strong>खरीदार (Buyer)</strong> खाता उपयोग करें।
              </p>
              {!listing.isAdminListing && (
                <button
                  type="button"
                  onClick={() =>
                    onDirectChat({ uid: listing.sellerId, username: listing.sellerUsername }, listing)
                  }
                  className="w-full py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  विक्रेता से डायरेक्ट चैट करें (मुफ़्त)
                </button>
              )}
            </div>
          ) : !showCheckout ? (
            <div className="space-y-2.5">
              <button
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth();
                    return;
                  }
                  setShowCheckout(true);
                }}
                className="w-full py-3 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
              >
                एडमिन से खरीदें · {formatINR(listing.price)}
              </button>
              <p className="text-[11px] text-zinc-400 text-center">
                सुरक्षित UPI पेमेंट · एडमिन 10 मिनट में चैट में आईडी एक्सेस देंगे
              </p>
              {!listing.isAdminListing && (
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      onRequireAuth();
                      return;
                    }
                    onDirectChat({ uid: listing.sellerId, username: listing.sellerUsername }, listing);
                  }}
                  className="w-full py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  सेलर से खरीदें (डायरेक्ट चैट · मुफ़्त)
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleBuySubmit} className="space-y-4 pt-2 border-t border-white/10">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">UPI भुगतान पूरा करें</h3>
                  <button
                    type="button"
                    onClick={() => setShowCheckout(false)}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    रद्द करें
                  </button>
                </div>
                <p className="text-[11px] text-amber-300/90">
                  पेमेंट करके UTR और स्क्रीनशॉट भेजें — 10 मिनट के अंदर चैट में आईडी का पूरा एक्सेस मिलेगा।
                </p>
              </div>

              <UpiPaymentBox
                settings={settings}
                amount={listing.price}
                note={`Buy FF ID ${listing.title}`}
                utrNumber={utrNumber}
                onUtrChange={setUtrNumber}
                proofImage={proofImage}
                onProofImageChange={setProofImage}
              />

              {error && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'सबमिट हो रहा है…' : 'UTR और स्क्रीनशॉट भेजें'}
              </button>
            </form>
          )}

          <div className="flex items-start gap-2.5 text-xs text-zinc-400 pt-2">
            <ShieldCheck className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              एडमिन द्वारा पेमेंट स्वीकार करने के बाद <strong>10 मिनट के अंदर</strong> आपके चैट सेक्शन में आईडी का पूरा एक्सेस और सभी विवरण दिए जाएँगे।
            </p>
          </div>
        </div>
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="बंद करें"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="बड़ा स्क्रीनशॉट प्रीव्यू"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
