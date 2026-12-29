import { useState } from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { submitPaymentWithProof } from '../lib/marketplaceService';
import {
  formatINR,
  LIMITS,
  UTR_REGEX,
  type MarketplaceSettings,
  type PaymentSubmission,
  type UserAccount,
} from '../types/marketplace';
import { UpiPaymentBox } from './UpiPaymentBox';
import { VerifiedBadgeIcon, VerifiedBuyerBadgeIcon } from './VaultBadges';

interface VerifiedBadgeViewProps {
  settings: MarketplaceSettings;
  currentUser: UserAccount | null;
  myPayments: PaymentSubmission[];
  onRequireAuth: () => void;
  onSubmitted: () => void;
}

export function VerifiedBadgeView({
  settings,
  currentUser,
  myPayments,
  onRequireAuth,
  onSubmitted,
}: VerifiedBadgeViewProps) {
  const isAdmin = Boolean(currentUser?.isAdmin);
  const isSellerAccount = currentUser?.accountRole === 'seller';
  const [adminPreview, setAdminPreview] = useState<'seller' | 'buyer'>('buyer');
  const activeKind: 'seller' | 'buyer' = isAdmin
    ? adminPreview
    : isSellerAccount
    ? 'seller'
    : 'buyer';

  const [utrNumber, setUtrNumber] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const isBuyerMode = activeKind === 'buyer';
  const fee = isBuyerMode ? settings.verifiedBuyerFee : settings.verifiedFee;
  const paymentType = isBuyerMode ? 'verified_buyer_badge' : 'verified_badge';
  const isAlreadyActive = isBuyerMode
    ? Boolean(currentUser?.isVerifiedBuyer)
    : Boolean(currentUser?.isVerified);

  const pendingBadge = myPayments.find(
    (p) => p.type === paymentType && p.status === 'pending',
  );

  const handleSubmit = async (e: React.FormEvent) => {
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
    if (!proofImage) {
      setError('कृपया अपना UPI पेमेंट स्क्रीनशॉट अपलोड करें।');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentWithProof({
        userId: currentUser.uid,
        username: currentUser.username,
        type: paymentType,
        amount: fee,
        utrNumber: cleanUtr,
        proofImageData: proofImage,
        listingTitle: isBuyerMode
          ? `वेरिफाइड खरीदार बैज · @${currentUser.username}`
          : `वेरिफाइड सेलर बैज · @${currentUser.username}`,
      });
      setDone(true);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अनुरोध भेजा नहीं जा सका।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto pb-16 space-y-8">
      {isAdmin && (
        <div className="inline-flex p-1 rounded-xl bg-[#13161B] border border-white/10">
          <button
            type="button"
            onClick={() => {
              setAdminPreview('buyer');
              setDone(false);
              setError('');
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeKind === 'buyer'
                ? 'bg-sky-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            खरीदार बैज ({formatINR(settings.verifiedBuyerFee)})
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminPreview('seller');
              setDone(false);
              setError('');
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeKind === 'seller'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            सेलर बैज ({formatINR(settings.verifiedFee)})
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch rounded-2xl bg-[#13161B] border border-white/10 overflow-hidden">
        <div className="md:col-span-5 relative min-h-[260px] bg-[#0B0D10] flex items-center justify-center p-6">
          {isBuyerMode ? (
            <VerifiedBuyerBadgeIcon className="w-56 h-56" alt="वेरिफाइड खरीदार बैज" />
          ) : (
            <VerifiedBadgeIcon className="w-56 h-56" alt="वेरिफाइड सेलर बैज" />
          )}
        </div>
        <div className="md:col-span-7 p-7 sm:p-9 flex flex-col justify-center space-y-4">
          <div className={`flex items-center gap-2 text-xs font-medium ${isBuyerMode ? 'text-sky-400' : 'text-amber-400'}`}>
            {isBuyerMode ? (
              <VerifiedBuyerBadgeIcon className="w-6 h-6" alt="वेरिफाइड खरीदार बैज" />
            ) : (
              <VerifiedBadgeIcon className="w-6 h-6" alt="वेरिफाइड सेलर बैज" />
            )}
            {isBuyerMode ? 'हमेशा के लिए भरोसेमंद खरीदार बैज' : 'हमेशा के लिए भरोसेमंद सेलर बैज'}
          </div>
          <h1 className="font-display text-4xl font-bold text-white leading-tight">
            {isBuyerMode ? 'स्थायी वेरिफाइड खरीदार बैज' : 'स्थायी वेरिफाइड सेलर बैज'}
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            {isBuyerMode
              ? 'एक बार भुगतान करने पर यह नीला और सुनहरा ताज वाला बैज हमेशा के लिए आपके नाम, प्रोफ़ाइल और डायरेक्ट चैट पर दिखाई देगा। यह क्लाउड खाते से स्थायी रूप से जुड़ा रहता है।'
              : 'एक बार भुगतान करने पर यह सुनहरा बैज हमेशा के लिए आपके नाम और आपकी सभी लिस्टिंग पर दिखाई देगा। यह क्लाउड खाते से स्थायी रूप से जुड़ा रहता है।'}
          </p>
          <div className="flex items-baseline gap-3 pt-1">
            <span className={`font-mono text-4xl font-semibold tabular-nums ${isBuyerMode ? 'text-sky-400' : 'text-amber-400'}`}>
              {formatINR(fee)}
            </span>
            <span className="text-xs text-zinc-400">एक बार · हमेशा के लिए</span>
          </div>
        </div>
      </div>

      {isAlreadyActive ? (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-8 text-center space-y-2">
          {isBuyerMode ? (
            <VerifiedBuyerBadgeIcon className="w-20 h-20 mx-auto" alt="वेरिफाइड खरीदार बैज" />
          ) : (
            <VerifiedBadgeIcon className="w-20 h-20 mx-auto" alt="वेरिफाइड सेलर बैज" />
          )}
          <h2 className="font-display text-2xl font-bold text-white">
            आपका खाता वेरिफाइड है
          </h2>
          <p className="text-sm text-zinc-300">
            {isBuyerMode
              ? `@${currentUser?.username} की प्रोफ़ाइल और चैट पर स्थायी वेरिफाइड खरीदार बैज दिख रहा है।`
              : `@${currentUser?.username} की सभी आईडी पर स्थायी वेरिफाइड सेलर बैज दिख रहा है।`}
          </p>
        </div>
      ) : pendingBadge || done ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-8 text-center space-y-2">
          {done ? (
            <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
          ) : (
            <Clock className="w-9 h-9 text-amber-400 mx-auto" />
          )}
          <h2 className="font-display text-2xl font-bold text-white">
            वेरिफिकेशन पेमेंट जाँच में है
          </h2>
          <p className="text-sm text-zinc-300">
            {pendingBadge
              ? `UTR ${pendingBadge.utrNumber} एडमिन की मंजूरी का इंतज़ार कर रहा है।`
              : 'आपका UTR और स्क्रीनशॉट भेज दिया गया है। स्वीकार होते ही बैज चालू हो जाएगा।'}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {isBuyerMode ? 'स्थायी खरीदार बैज के लिए आवेदन करें' : 'स्थायी सेलर बैज के लिए आवेदन करें'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {formatINR(fee)} का भुगतान करें और UTR तथा स्क्रीनशॉट अपलोड करें।
            </p>
          </div>

          <UpiPaymentBox
            settings={settings}
            amount={fee}
            note={`${isBuyerMode ? 'Verified Buyer Badge' : 'Verified Seller Badge'} - ${currentUser?.username || 'user'}`}
            utrNumber={utrNumber}
            onUtrChange={setUtrNumber}
            proofImage={proofImage}
            onProofImageChange={setProofImage}
          />

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-3 rounded-lg font-semibold text-sm disabled:opacity-50 transition-colors cursor-pointer ${
              isBuyerMode
                ? 'bg-sky-500 text-zinc-950 hover:bg-sky-400'
                : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
            }`}
          >
            {submitting
              ? 'सबमिट हो रहा है…'
              : `स्थायी ${isBuyerMode ? 'खरीदार' : 'सेलर'} बैज लें · ${formatINR(fee)}`}
          </button>
        </form>
      )}
    </div>
  );
}
