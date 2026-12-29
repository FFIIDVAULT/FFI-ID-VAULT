import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { MessageCircle, X } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  formatINR,
  isBoostActive,
  type AccountRole,
  type Listing,
} from '../types/marketplace';
import { AdminBadgeIcon, BoostBadgeIcon, VerifiedBadgeIcon, VerifiedBuyerBadgeIcon } from './VaultBadges';

interface SellerProfileModalProps {
  seller: { uid: string; username: string } | null;
  currentUserUid?: string;
  verifiedFallback: boolean;
  allListings: Listing[];
  onClose: () => void;
  onSelectListing: (listing: Listing) => void;
  onDirectChat?: (seller: { uid: string; username: string }) => void;
}

export function SellerProfileModal({
  seller,
  currentUserUid,
  verifiedFallback,
  allListings,
  onClose,
  onSelectListing,
  onDirectChat,
}: SellerProfileModalProps) {
  const [isVerified, setIsVerified] = useState(verifiedFallback);
  const [isVerifiedBuyer, setIsVerifiedBuyer] = useState(false);
  const [accountRole, setAccountRole] = useState<AccountRole>('seller');
  const [loadingProfile, setLoadingProfile] = useState(false);

  useEffect(() => {
    if (!seller) return;
    setIsVerified(verifiedFallback);
    setIsVerifiedBuyer(false);
    setAccountRole('seller');
    setLoadingProfile(true);
    let active = true;

    getDoc(doc(db, 'publicProfiles', seller.uid))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data();
          setIsVerified(Boolean(data.isVerified));
          setIsVerifiedBuyer(Boolean(data.isVerifiedBuyer));
          if (data.accountRole === 'buyer' || data.accountRole === 'seller') {
            setAccountRole(data.accountRole);
          }
        }
      })
      .catch(() => {
        // fallback already set
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [seller, verifiedFallback]);

  if (!seller) return null;

  const sellerListings = allListings.filter((l) => l.sellerId === seller.uid);
  const isAdminProfile =
    seller.username.toLowerCase() === 'ffvault_admin' ||
    sellerListings.some((l) => l.isAdminListing);
  const activeCount = sellerListings.filter((l) => l.status === 'active').length;
  const soldCount = sellerListings.filter((l) => l.status === 'sold').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${seller.username} प्रोफ़ाइल`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-[#13161B] border border-white/10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-16 h-16 rounded-2xl font-display text-3xl font-bold flex items-center justify-center shrink-0 ${
                accountRole === 'buyer' && isVerifiedBuyer
                  ? 'bg-sky-500 text-zinc-950 ring-2 ring-sky-400/70'
                  : isVerified
                  ? 'bg-amber-500 text-zinc-950 ring-2 ring-amber-400/70'
                  : 'bg-[#1D222A] text-white border border-white/10'
              }`}
            >
              {isAdminProfile ? 'A' : (seller.username[0] || 'U').toUpperCase()}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-3xl font-bold text-white truncate">
                  {isAdminProfile ? 'एडमिन' : `@${seller.username}`}
                </h2>
                {isAdminProfile ? (
                  <AdminBadgeIcon className="w-[74px] h-[34px]" alt="Admin Verified" />
                ) : accountRole === 'buyer' ? (
                  isVerifiedBuyer && (
                    <VerifiedBuyerBadgeIcon className="w-9 h-9" alt="वेरिफाइड खरीदार" />
                  )
                ) : (
                  isVerified && (
                    <VerifiedBadgeIcon className="w-9 h-9" alt="वेरिफाइड सेलर" />
                  )
                )}
              </div>
              {isAdminProfile ? (
                <p className="text-xs font-semibold text-red-300">
                  एडमिन प्रोफ़ाइल · डायरेक्ट चैट बंद है
                </p>
              ) : accountRole === 'buyer' && isVerifiedBuyer ? (
                <p className="text-xs font-semibold text-sky-400">
                  स्थायी वेरिफाइड खरीदार
                </p>
              ) : accountRole !== 'buyer' && isVerified ? (
                <p className="text-xs font-semibold text-amber-400">
                  स्थायी वेरिफाइड सेलर
                </p>
              ) : (
                <p className="text-xs text-zinc-400">
                  {loadingProfile
                    ? 'जाँच हो रही है…'
                    : accountRole === 'buyer'
                    ? 'खरीदार (Buyer) प्रोफ़ाइल'
                    : 'विक्रेता (Seller) प्रोफ़ाइल'}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
            aria-label="बंद करें"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-px bg-white/10 border-b border-white/10">
          <div className="bg-[#0E1115] px-5 py-3 text-center">
            <p className="text-[11px] text-zinc-400">लाइव आईडी</p>
            <p className="font-mono text-xl font-semibold text-emerald-400 tabular-nums mt-0.5">
              {activeCount}
            </p>
          </div>
          <div className="bg-[#0E1115] px-5 py-3 text-center">
            <p className="text-[11px] text-zinc-400">बिक चुकी आईडी</p>
            <p className="font-mono text-xl font-semibold text-white tabular-nums mt-0.5">
              {soldCount}
            </p>
          </div>
        </div>

        {onDirectChat && !isAdminProfile && currentUserUid !== seller.uid && (
          <div className="px-6 py-3.5 border-b border-white/10 bg-[#0E1115]/60">
            <button
              type="button"
              onClick={() => {
                onClose();
                onDirectChat(seller);
              }}
              className="w-full py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              @{seller.username} से डायरेक्ट चैट करें (मुफ़्त)
            </button>
          </div>
        )}

        <div className="p-6 space-y-3">
          <h3 className="text-xs font-semibold text-zinc-300">
            {isAdminProfile ? 'एडमिन वेरिफाइड आईडी' : `@${seller.username} की आईडी`} ({sellerListings.length})
          </h3>

          {sellerListings.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">
              अभी कोई लाइव आईडी उपलब्ध नहीं है।
            </p>
          ) : (
            <div className="space-y-2.5">
              {sellerListings.map((item) => {
                const boosted = isBoostActive(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectListing(item);
                    }}
                    className={`w-full text-left p-3 rounded-xl bg-[#0E1115] border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      boosted
                        ? 'border-amber-500/40 hover:border-amber-400/70'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.coverThumb && (
                        <img
                          src={item.coverThumb}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-10 rounded-lg object-cover shrink-0 bg-[#13161B]"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">
                            {item.title}
                          </span>
                          {boosted && <BoostBadgeIcon className="w-5 h-5" alt="बूस्टेड" />}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          लेवल {item.level} · {item.brRank} · {item.server}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums shrink-0">
                      {formatINR(item.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
