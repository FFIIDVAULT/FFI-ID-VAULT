import { useState } from 'react';
import {
  Trash2,
  MessageSquare,
  X,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { BoostBadgeIcon, VerifiedBadgeIcon, VerifiedBuyerBadgeIcon } from './VaultBadges';
import {
  deleteListingByOwnerOrAdmin,
  submitPaymentWithProof,
} from '../lib/marketplaceService';
import {
  formatBoostRemaining,
  formatINR,
  isBoostActive,
  LIMITS,
  UTR_REGEX,
  type Listing,
  type MarketplaceSettings,
  type PaymentSubmission,
  type UserAccount,
} from '../types/marketplace';
import { UpiPaymentBox } from './UpiPaymentBox';

interface DashboardViewProps {
  currentUser: UserAccount;
  settings: MarketplaceSettings;
  myListings: Listing[];
  myPayments: PaymentSubmission[];
  onRefresh: () => void;
  onNavigateSell: () => void;
  onOpenChat: (chatId: string) => void;
  onSelectListing: (listing: Listing) => void;
}

const PAYMENT_TYPE_LABEL: Record<PaymentSubmission['type'], string> = {
  listing_fee: 'लिस्टिंग शुल्क',
  verified_badge: 'वेरिफाइड सेलर बैज',
  verified_buyer_badge: 'वेरिफाइड खरीदार बैज',
  boost_listing: 'टॉप बूस्ट (7 दिन)',
  buy_id: 'आईडी खरीद',
  support_fee: 'आजीवन सहायता',
};

const STATUS_LABEL: Record<PaymentSubmission['status'], string> = {
  pending: 'जाँच में',
  approved: 'स्वीकृत',
  rejected: 'अस्वीकृत',
};

export function DashboardView({
  currentUser,
  settings,
  myListings,
  myPayments,
  onRefresh,
  onNavigateSell,
  onOpenChat,
  onSelectListing,
}: DashboardViewProps) {
  const [boostTarget, setBoostTarget] = useState<Listing | null>(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [boostSuccess, setBoostSuccess] = useState('');

  const handleBoostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boostTarget) return;
    setError('');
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
        type: 'boost_listing',
        amount: settings.boostFee,
        utrNumber: cleanUtr,
        proofImageData: proofImage,
        listingId: boostTarget.id,
        listingTitle: boostTarget.title,
        sellerId: currentUser.uid,
        sellerUsername: currentUser.username,
      });
      setBoostSuccess(`"${boostTarget.title}" के लिए बूस्ट भुगतान भेज दिया गया है। स्वीकार होते ही यह ${settings.boostDays} दिन तक सबसे ऊपर दिखेगा।`);
      setBoostTarget(null);
      setUtrNumber('');
      setProofImage('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'बूस्ट अनुरोध सबमिट नहीं हो सका।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (listing: Listing) => {
    try {
      await deleteListingByOwnerOrAdmin(listing.id);
      onRefresh();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const canSell = currentUser.isAdmin || currentUser.accountRole === 'seller';

  return (
    <div className="space-y-10 pb-16">
      {/* Personal Profile Card */}
      <section className="rounded-2xl bg-[#13161B] border border-white/10 overflow-hidden">
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-amber-500 text-zinc-950 font-display text-3xl font-bold flex items-center justify-center shrink-0">
              {currentUser.isAdmin ? 'A' : (currentUser.username[0] || 'U').toUpperCase()}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white truncate">
                  {currentUser.isAdmin ? 'एडमिन' : `@${currentUser.username}`}
                </h1>
                {canSell && currentUser.isVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                    <VerifiedBadgeIcon className="w-8 h-8" alt="वेरिफाइड सेलर" />
                    वेरिफाइड सेलर
                  </span>
                )}
                {!canSell && currentUser.isVerifiedBuyer && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-400">
                    <VerifiedBuyerBadgeIcon className="w-8 h-8" alt="वेरिफाइड खरीदार" />
                    वेरिफाइड खरीदार
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                <span>
                  खाता प्रकार:{' '}
                  <strong className={currentUser.isAdmin ? 'text-amber-300' : currentUser.accountRole === 'seller' ? 'text-amber-400' : 'text-sky-400'}>
                    {currentUser.isAdmin
                      ? 'एडमिन'
                      : currentUser.accountRole === 'seller'
                      ? 'विक्रेता (Seller)'
                      : 'खरीदार (Buyer)'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  बैज:{' '}
                  <strong
                    className={
                      canSell && currentUser.isVerified
                        ? 'text-amber-300'
                        : !canSell && currentUser.isVerifiedBuyer
                        ? 'text-sky-300'
                        : 'text-zinc-300'
                    }
                  >
                    {canSell
                      ? currentUser.isVerified
                        ? 'स्थायी वेरिफाइड सेलर'
                        : 'सामान्य'
                      : currentUser.isVerifiedBuyer
                      ? 'स्थायी वेरिफाइड खरीदार'
                      : 'सामान्य'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  आजीवन सहायता:{' '}
                  <strong className={currentUser.hasSupportAccess ? 'text-emerald-400' : 'text-zinc-300'}>
                    {currentUser.hasSupportAccess ? 'सक्रिय' : 'चालू नहीं'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {canSell && (
            <button
              onClick={onNavigateSell}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              नई आईडी डालें · {formatINR(settings.listingFee)}
            </button>
          )}
        </div>

        <div className={`grid gap-px bg-white/10 border-t border-white/10 ${canSell ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}>
          {canSell ? (
            <>
              <div className="bg-[#0E1115] px-5 py-3.5">
                <p className="text-[11px] text-zinc-400">कुल आईडी</p>
                <p className="font-mono text-xl font-semibold text-white mt-0.5 tabular-nums">
                  {myListings.length}
                </p>
              </div>
              <div className="bg-[#0E1115] px-5 py-3.5">
                <p className="text-[11px] text-zinc-400">लाइव आईडी</p>
                <p className="font-mono text-xl font-semibold text-emerald-400 mt-0.5 tabular-nums">
                  {myListings.filter((l) => l.status === 'active').length}
                </p>
              </div>
              <div className="bg-[#0E1115] px-5 py-3.5">
                <p className="text-[11px] text-zinc-400">बूस्टेड आईडी</p>
                <p className="font-mono text-xl font-semibold text-amber-400 mt-0.5 tabular-nums">
                  {myListings.filter((l) => isBoostActive(l)).length}
                </p>
              </div>
            </>
          ) : (
            <div className="bg-[#0E1115] px-5 py-3.5">
              <p className="text-[11px] text-zinc-400">खरीदारी ऑर्डर</p>
              <p className="font-mono text-xl font-semibold text-sky-400 mt-0.5 tabular-nums">
                {myPayments.filter((p) => p.type === 'buy_id').length}
              </p>
            </div>
          )}
          <div className="bg-[#0E1115] px-5 py-3.5">
            <p className="text-[11px] text-zinc-400">कुल भुगतान</p>
            <p className="font-mono text-xl font-semibold text-white mt-0.5 tabular-nums">
              {myPayments.length}
            </p>
          </div>
        </div>
      </section>

      {boostSuccess && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-emerald-200 leading-relaxed">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{boostSuccess}</span>
          </div>
          <button onClick={() => setBoostSuccess('')} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* My Listings (Sellers & Admin only) */}
      {canSell && (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">मेरी लिस्ट की गई आईडी</h2>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">{myListings.length} कुल</span>
        </div>

        {myListings.length === 0 ? (
          <div className="rounded-xl bg-[#13161B] border border-white/10 p-8 text-center space-y-2">
            <p className="text-sm text-zinc-300 font-medium">आपने अभी कोई फ्री फायर आईडी लिस्ट नहीं की है।</p>
            <p className="text-xs text-zinc-500">5–10 स्क्रीनशॉट और {formatINR(settings.listingFee)} शुल्क के साथ पहली आईडी डालें।</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myListings.map((listing) => {
              const boosted = isBoostActive(listing);
              const pendingBoost = myPayments.some(
                (p) => p.type === 'boost_listing' && p.listingId === listing.id && p.status === 'pending',
              );

              return (
                <div
                  key={listing.id}
                  className="rounded-xl bg-[#13161B] border border-white/10 p-4 flex gap-4"
                >
                  <button
                    onClick={() => onSelectListing(listing)}
                    className="w-24 h-20 rounded-lg overflow-hidden bg-[#0B0D10] shrink-0 cursor-pointer"
                  >
                    {listing.coverThumb ? (
                      <img
                        src={listing.coverThumb}
                        alt={listing.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-600">
                        फ़ोटो नहीं
                      </div>
                    )}
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white truncate">{listing.title}</h3>
                        <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums shrink-0">
                          {formatINR(listing.price)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                        लेवल {listing.level} · {listing.brRank} · {listing.server} ·{' '}
                        <span
                          className={
                            listing.status === 'active'
                              ? 'text-emerald-400'
                              : listing.status === 'rejected'
                              ? 'text-rose-400'
                              : listing.status === 'sold'
                              ? 'text-sky-400'
                              : 'text-amber-300'
                          }
                        >
                          {listing.status === 'pending_approval'
                            ? 'जाँच में'
                            : listing.status === 'active'
                            ? 'लाइव'
                            : listing.status === 'sold'
                            ? 'बिक चुकी'
                            : 'अस्वीकृत'}
                        </span>
                      </p>
                      {listing.adminNote && listing.status === 'rejected' && (
                        <p className="text-[11px] text-rose-300/90 mt-1">{listing.adminNote}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {boosted ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                          <BoostBadgeIcon className="w-6 h-6" alt="बूस्टेड" />
                          बूस्टेड · {formatBoostRemaining(listing)}
                        </span>
                      ) : listing.status === 'active' && !pendingBoost ? (
                        <button
                          onClick={() => {
                            setBoostTarget(listing);
                            setError('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <BoostBadgeIcon className="w-5 h-5" />
                          टॉप बूस्ट · {formatINR(settings.boostFee)} / {settings.boostDays} दिन
                        </button>
                      ) : pendingBoost ? (
                        <span className="text-xs text-amber-300/90">बूस्ट जाँच में है</span>
                      ) : null}

                      {(listing.status === 'pending_approval' || listing.status === 'rejected') && (
                        <button
                          onClick={() => handleDelete(listing)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          हटाएँ
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Payments & Orders */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">मेरे भुगतान और ऑर्डर</h2>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">{myPayments.length} रिकॉर्ड</span>
        </div>

        {myPayments.length === 0 ? (
          <div className="rounded-xl bg-[#13161B] border border-white/10 p-8 text-center">
            <p className="text-sm text-zinc-400">अभी कोई भुगतान नहीं किया गया है।</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#13161B]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-zinc-400 bg-[#0E1115]">
                <tr>
                  <th className="py-3 px-4 font-medium">प्रकार</th>
                  <th className="py-3 px-4 font-medium">विवरण</th>
                  <th className="py-3 px-4 font-medium">राशि</th>
                  <th className="py-3 px-4 font-medium">UTR नंबर</th>
                  <th className="py-3 px-4 font-medium">स्थिति</th>
                  <th className="py-3 px-4 font-medium text-right">चैट</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {myPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4 text-zinc-200 whitespace-nowrap">
                      {PAYMENT_TYPE_LABEL[p.type]}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-400 max-w-[220px] truncate">
                      {p.listingTitle || (p.type === 'verified_buyer_badge' ? 'वेरिफाइड खरीदार बैज' : 'वेरिफाइड सेलर बैज')}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-white tabular-nums whitespace-nowrap">
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-zinc-300 whitespace-nowrap">
                      {p.utrNumber}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={
                          p.status === 'approved'
                            ? 'text-emerald-400 font-medium'
                            : p.status === 'rejected'
                            ? 'text-rose-400 font-medium'
                            : 'text-amber-300 font-medium'
                        }
                      >
                        {STATUS_LABEL[p.status]}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {p.chatId ? (
                        <button
                          onClick={() => onOpenChat(p.chatId!)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 font-medium transition-colors cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          चैट खोलें
                        </button>
                      ) : (
                        <span className="text-zinc-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {boostTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#13161B] border border-white/10 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  आईडी को सबसे ऊपर बूस्ट करें
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  {boostTarget.title} · {settings.boostDays} दिन के लिए {formatINR(settings.boostFee)}
                </p>
              </div>
              <button
                onClick={() => setBoostTarget(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
                aria-label="बंद करें"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBoostSubmit} className="space-y-4">
              <UpiPaymentBox
                settings={settings}
                amount={settings.boostFee}
                note={`Boost 7d - ${boostTarget.title}`}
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
                {submitting
                  ? 'सबमिट हो रहा है…'
                  : `बूस्ट पेमेंट भेजें · ${formatINR(settings.boostFee)}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
