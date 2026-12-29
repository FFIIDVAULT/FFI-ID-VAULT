import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteUser, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import { Ban, LogOut, RefreshCw } from 'lucide-react';
import { ADMIN_EMAIL, auth, db, testConnection } from './lib/firebase';
import {
  fetchMarketplaceSettings,
  fetchPublicListings,
  fetchRatingsSummary,
  fetchSellerListings,
  fetchUserAccount,
  fetchUserPayments,
  fetchVerifiedBuyerIds,
  fetchVerifiedSellerIds,
  getOrCreateDirectChat,
  submitUserRating,
  type RatingSummary,
} from './lib/marketplaceService';
import {
  DEFAULT_SETTINGS,
  formatBanRemaining,
  isUserBanned,
  type AppView,
  type BanDuration,
  type ChatTab,
  type Listing,
  type MarketplaceSettings,
  type PaymentSubmission,
  type UserAccount,
} from './types/marketplace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { MarketplaceView } from './components/MarketplaceView';
import { ListingDetailView } from './components/ListingDetailView';
import { SellListingView } from './components/SellListingView';
import { VerifiedBadgeView } from './components/VerifiedBadgeView';
import { DashboardView } from './components/DashboardView';
import { DealChatsView } from './components/DealChatsView';
import { AdminPanelView } from './components/AdminPanelView';
import { AdminVaultGate } from './components/AdminVaultGate';
import { SupportView } from './components/SupportView';
import { VaultLogo, VerifiedBadgeIcon, VerifiedBuyerBadgeIcon } from './components/VaultBadges';
import { SellerProfileModal } from './components/SellerProfileModal';
import { WelcomeLetterModal, type WelcomeLetterData } from './components/WelcomeLetterModal';
import { ActivityNotifications } from './components/ActivityNotifications';

function MarketplaceApp() {
  const [view, setView] = useState<AppView>('browse');
  const [settings, setSettings] = useState<MarketplaceSettings>(DEFAULT_SETTINGS);
  const [listings, setListings] = useState<Listing[]>([]);
  const [verifiedSellerIds, setVerifiedSellerIds] = useState<Set<string>>(new Set());
  const [verifiedBuyerIds, setVerifiedBuyerIds] = useState<Set<string>>(new Set());
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [ratingSummary, setRatingSummary] = useState<RatingSummary>({
    average: 0,
    count: 0,
    counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    myStars: null,
    entries: [],
  });
  const [ratingLoading, setRatingLoading] = useState(true);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [myPayments, setMyPayments] = useState<PaymentSubmission[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeDirectChatId, setActiveDirectChatId] = useState<string | null>(null);
  const [chatTab, setChatTab] = useState<ChatTab>('direct');

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [entryAdminMode, setEntryAdminMode] = useState(false);
  const [deletedAccountNotice, setDeletedAccountNotice] = useState('');
  const [welcomeLetter, setWelcomeLetter] = useState<WelcomeLetterData | null>(null);
  const [viewingSeller, setViewingSeller] = useState<{ uid: string; username: string } | null>(null);

  const adminSellerIds = useMemo(
    () => new Set(listings.filter((l) => l.isAdminListing).map((l) => l.sellerId)),
    [listings],
  );

  const loadPublicData = useCallback(async () => {
    setLoadingPublic(true);
    setRatingLoading(true);
    try {
      const [cfg, activeListings, verifiedIds, verifiedBuyers, ratings] = await Promise.all([
        fetchMarketplaceSettings(),
        fetchPublicListings(),
        fetchVerifiedSellerIds(),
        fetchVerifiedBuyerIds(),
        fetchRatingsSummary(auth.currentUser?.uid ?? null).catch(() => ({
          average: 0,
          count: 0,
          counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          myStars: null,
          entries: [],
        })),
      ]);
      setSettings(cfg);
      setListings(activeListings);
      setVerifiedSellerIds(verifiedIds);
      setVerifiedBuyerIds(verifiedBuyers);
      setRatingSummary(ratings);
      document.title = `${cfg.brandName} — फ्री फायर आईडी मार्केटप्लेस`;
    } catch (error) {
      console.error('Failed loading public marketplace:', error);
    } finally {
      setLoadingPublic(false);
      setRatingLoading(false);
    }
  }, []);

  const handleSubmitRating = useCallback(
    async (stars: number) => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        setAuthModalOpen(true);
        return;
      }
      await submitUserRating(uid, stars, currentUser?.username);
      const updated = await fetchRatingsSummary(uid);
      setRatingSummary(updated);
    },
    [currentUser?.username],
  );

  const loadUserData = useCallback(async (uid: string) => {
    try {
      const [sellerList, userPay, ratings] = await Promise.all([
        fetchSellerListings(uid),
        fetchUserPayments(uid),
        fetchRatingsSummary(uid).catch(() => null),
      ]);
      setMyListings(sellerList);
      setMyPayments(userPay);
      if (ratings) setRatingSummary(ratings);
    } catch (error) {
      console.error('Failed loading user data:', error);
    }
  }, []);

  useEffect(() => {
    testConnection();
    loadPublicData();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setMyListings([]);
        setMyPayments([]);
        setAuthReady(true);
        return;
      }
      // Prevent hydrating non-admin Google accounts while AdminVaultGate rejects/signs them out
      const isGoogleSignIn = fbUser.providerData.some((p) => p.providerId === 'google.com');
      const isOwnerEmail =
        (fbUser.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;
      if (isGoogleSignIn && !isOwnerEmail) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const account = await fetchUserAccount(fbUser.uid, fbUser.email, fbUser.emailVerified);
        if (!auth.currentUser || auth.currentUser.uid !== fbUser.uid) {
          return;
        }
        if (!account && !isGoogleSignIn && !isOwnerEmail) {
          const createdMs = fbUser.metadata.creationTime ? Date.parse(fbUser.metadata.creationTime) : 0;
          // Only sign out pre-existing accounts (skip brand-new accounts mid-signup inside AuthModal)
          if (createdMs > 0 && Date.now() - createdMs > 15000) {
            setCurrentUser(null);
            setMyListings([]);
            setMyPayments([]);
            setDeletedAccountNotice(
              'आपका पुराना खाता एडमिन द्वारा रीसेट/डिलीट कर दिया गया है। नया खाता बनाएँ या पुराने पासवर्ड से एक बार लॉगिन कर पुराना रिकॉर्ड साफ़ करें।',
            );
            await signOut(auth).catch(() => {});
            return;
          }
        }
        setCurrentUser(account);
        if (account) {
          setDeletedAccountNotice('');
          await loadUserData(fbUser.uid);
        }
      } catch (error) {
        console.error('Auth hydration error:', error);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [loadPublicData, loadUserData]);

  // Real-time ban/unban sync for logged-in buyer/seller accounts
  useEffect(() => {
    if (!currentUser || currentUser.isAdmin) return;
    const uid = currentUser.uid;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) {
          if (snap.metadata.fromCache) return;
          setCurrentUser(null);
          setMyListings([]);
          setMyPayments([]);
          setActiveChatId(null);
          setActiveDirectChatId(null);
          setView('browse');
          setDeletedAccountNotice(
            'आपका खाता एडमिन द्वारा रीसेट/डिलीट कर दिया गया है। अब आप नया खाता बना सकते हैं।',
          );
          const active = auth.currentUser;
          if (active && active.uid === uid) {
            deleteUser(active).catch(() => signOut(auth).catch(() => {}));
          }
          return;
        }
        const data = snap.data();
        setCurrentUser((prev) => {
          if (!prev || prev.uid !== uid) return prev;
          return {
            ...prev,
            isBanned: Boolean(data.isBanned),
            banUntil: (data.banUntil as Timestamp) ?? null,
            banReason: typeof data.banReason === 'string' ? data.banReason : undefined,
            banDuration:
              data.banDuration === '24h' ||
              data.banDuration === '7d' ||
              data.banDuration === '30d' ||
              data.banDuration === 'permanent'
                ? (data.banDuration as BanDuration)
                : undefined,
            hasSupportAccess: Boolean(data.hasSupportAccess),
            isVerified: Boolean(data.isVerified),
            isVerifiedBuyer: Boolean(data.isVerifiedBuyer),
          };
        });
      },
      () => {
        // Ignore transient permission errors on signOut
      },
    );
    return unsub;
  }, [currentUser?.uid, currentUser?.isAdmin]);

  const handleOpenChat = (chatId: string) => {
    setActiveChatId(chatId);
    setChatTab('admin');
    setView('chats');
  };

  const handleStartDirectChat = async (
    other: { uid: string; username: string },
    listing?: Listing,
  ) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    if (other.uid === currentUser.uid) return;
    if (
      !currentUser.isAdmin &&
      (listing?.isAdminListing ||
        other.username.toLowerCase() === 'ffvault_admin' ||
        adminSellerIds.has(other.uid))
    ) {
      return;
    }
    try {
      const chatId = await getOrCreateDirectChat({
        myUid: currentUser.uid,
        myUsername: currentUser.username,
        otherUid: other.uid,
        otherUsername: other.username,
        listingId: listing?.id,
        listingTitle: listing?.title,
        listingPrice: listing?.price,
      });
      setActiveDirectChatId(chatId);
      setChatTab('direct');
      setView('chats');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      console.error('Could not open direct chat:', error);
    }
  };

  const requireAuthAndGo = (target: AppView) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    setView(target);
  };

  const handleLogout = async () => {
    await signOut(auth);
    setWelcomeLetter(null);
    setEntryAdminMode(false);
    setView('browse');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#F1F3F5] flex flex-col items-center justify-center gap-3 p-4">
        <VaultLogo className="w-24 h-20" alt={settings.brandName} />
        <p className="text-xs text-zinc-400">लोड हो रहा है…</p>
      </div>
    );
  }

  if (!currentUser) {
    if (entryAdminMode) {
      return (
        <div className="min-h-screen bg-[#0B0D10] text-[#F1F3F5] flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-md space-y-3">
            <AdminVaultGate
              currentUser={currentUser}
              onAdminAuthenticated={async () => {
                const fbUser = auth.currentUser;
                if (fbUser) {
                  const acc = await fetchUserAccount(fbUser.uid, fbUser.email, fbUser.emailVerified);
                  setCurrentUser(acc);
                  if (acc) await loadUserData(fbUser.uid);
                }
                setEntryAdminMode(false);
                setView('admin');
                await loadPublicData();
              }}
            >
              <div />
            </AdminVaultGate>
            <div className="text-center">
              <button
                type="button"
                onClick={() => setEntryAdminMode(false)}
                className="text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                ← यूज़र लॉगिन / साइन अप पर वापस
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <AuthModal
        open={true}
        inline={true}
        brandName={settings.brandName}
        notice={deletedAccountNotice}
        onOpenAdmin={() => setEntryAdminMode(true)}
        onClose={() => {}}
        onSuccess={async (info) => {
          const fbUser = auth.currentUser;
          if (fbUser) {
            const acc = await fetchUserAccount(fbUser.uid, fbUser.email, fbUser.emailVerified);
            if (acc) {
              setDeletedAccountNotice('');
              setCurrentUser(acc);
              if (info && !acc.isAdmin) {
                setWelcomeLetter({
                  mode: info.mode,
                  username: acc.username || info.username,
                  accountRole: acc.accountRole || info.accountRole,
                  password: info.mode === 'signup' ? info.password : undefined,
                });
              }
              await loadUserData(fbUser.uid);
            }
          }
          setView('browse');
          loadPublicData();
        }}
      />
    );
  }

  if (isUserBanned(currentUser)) {
    const unlockDateText = currentUser.banUntil
      ? currentUser.banUntil.toDate().toLocaleString('hi-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : null;

    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#F1F3F5] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#13161B] border border-rose-500/35 p-7 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center mx-auto">
            <Ban className="w-8 h-8 text-rose-400" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-bold text-white">
              आपका खाता ब्लॉक कर दिया गया है
            </h1>
            <p className="text-xs text-zinc-400">
              @{currentUser.username} ({currentUser.accountRole === 'seller' ? 'विक्रेता' : 'खरीदार'})
            </p>
          </div>

          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-left space-y-3">
            <div>
              <p className="text-[11px] text-rose-300/80 font-medium">ब्लॉक होने का कारण</p>
              <p className="text-sm text-white font-medium mt-0.5 leading-relaxed">
                {currentUser.banReason || 'नियमों का उल्लंघन करने के कारण एडमिन द्वारा आपका खाता ब्लॉक किया गया है।'}
              </p>
            </div>
            <div className="border-t border-rose-500/20 pt-2.5">
              <p className="text-[11px] text-rose-300/80 font-medium">कब खुलेगा?</p>
              <p className="text-sm text-amber-300 font-semibold mt-0.5 tabular-nums">
                {formatBanRemaining(currentUser)}
              </p>
              {unlockDateText && (
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  अनलॉक समय: {unlockDateText}
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            ब्लॉक रहते समय आप आईडी खरीद, बेच, चैट या किसी भी सेवा का उपयोग नहीं कर सकते।
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={async () => {
                const fbUser = auth.currentUser;
                if (fbUser) {
                  const acc = await fetchUserAccount(fbUser.uid, fbUser.email, fbUser.emailVerified);
                  setCurrentUser(acc);
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              दोबारा जाँचें
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              लॉगआउट करें
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isBuyerAccount = !currentUser.isAdmin && currentUser.accountRole !== 'seller';
  const canSell = !isBuyerAccount;
  const canBuy = currentUser.isAdmin || isBuyerAccount;

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#F1F3F5] flex flex-col">
      {/* Top Bar Contract: Brand wordmark — nav links — 1 primary action */}
      <header className="sticky top-0 z-40 h-16 bg-[#0B0D10]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              onClick={() => {
                setSelectedListing(null);
                setView('browse');
              }}
              className="inline-flex items-center gap-2 font-display text-2xl font-bold tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <VaultLogo className="w-12 h-12" alt={settings.brandName} />
              <span className="hidden sm:inline">{settings.brandName}</span>
            </button>
            <span className="text-[10px] sm:text-[11px] font-medium text-emerald-400 leading-tight border-l border-white/15 pl-2.5 sm:pl-3 max-w-[110px] sm:max-w-none">
              100% Safe and Trusted by Admin
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <button
              onClick={() => setView('browse')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'browse' || view === 'detail' ? 'text-white' : ''
              }`}
            >
              बाज़ार
            </button>
            {canSell && (
              <button
                onClick={() => setView('sell')}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'sell' ? 'text-white' : ''
                }`}
              >
                आईडी बेचें
              </button>
            )}
            <button
              onClick={() => setView('verified')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'verified' ? 'text-white' : ''
              }`}
            >
              बैज
            </button>
            <button
              onClick={() => requireAuthAndGo('dashboard')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'dashboard' ? 'text-white' : ''
              }`}
            >
              प्रोफ़ाइल
            </button>
            <button
              onClick={() => requireAuthAndGo('chats')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'chats' ? 'text-white' : ''
              }`}
            >
              चैट
            </button>
            <button
              onClick={() => requireAuthAndGo('support')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'support' ? 'text-white' : ''
              }`}
            >
              सहायता
            </button>
            <button
              onClick={() => setView('admin')}
              className={`hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'admin' ? 'text-amber-400' : 'text-amber-400/80'
              }`}
            >
              एडमिन
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ActivityNotifications />
            {currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setView('dashboard')}
                  className={`inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                    view === 'dashboard'
                      ? 'bg-amber-500/15 border-amber-500/50 text-white'
                      : 'bg-white/5 border-white/10 text-zinc-200 hover:border-white/25 hover:text-white'
                  }`}
                  aria-label="मेरा प्रोफ़ाइल"
                >
                  <span className="w-7 h-7 rounded-full bg-amber-500 text-zinc-950 font-display font-bold text-sm flex items-center justify-center shrink-0">
                    {currentUser.isAdmin ? 'A' : (currentUser.username[0] || 'U').toUpperCase()}
                  </span>
                  <span className="text-xs font-medium max-w-[96px] sm:max-w-[140px] truncate">
                    {currentUser.isAdmin ? 'एडमिन' : `@${currentUser.username}`}
                  </span>
                  {canSell && currentUser.isVerified && (
                    <VerifiedBadgeIcon className="w-6 h-6" alt="वेरिफाइड सेलर" />
                  )}
                  {!canSell && currentUser.isVerifiedBuyer && (
                    <VerifiedBuyerBadgeIcon className="w-6 h-6" alt="वेरिफाइड खरीदार" />
                  )}
                </button>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  aria-label="लॉगआउट"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">लॉगआउट</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                disabled={!authReady}
                className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                लॉगिन
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Strip */}
      <nav className="md:hidden border-b border-white/10 bg-[#0E1115] overflow-x-auto">
        <div className="flex items-center gap-1 px-3 py-2 min-w-max">
          {(([
            ['browse', 'बाज़ार'],
            ...(canSell ? ([['sell', 'आईडी बेचें']] as Array<[AppView, string]>) : []),
            ['verified', 'बैज'],
            ['dashboard', 'प्रोफ़ाइल'],
            ['chats', 'चैट'],
            ['support', 'सहायता'],
            ['admin', 'एडमिन'],
          ]) as Array<[AppView, string]>).map(([id, label]) => (
            <button
              key={id}
              onClick={() =>
                id === 'dashboard' || id === 'chats' || id === 'support'
                  ? requireAuthAndGo(id)
                  : setView(id)
              }
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                view === id ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-8">
        {view === 'browse' && (
          <MarketplaceView
            listings={listings}
            verifiedSellerIds={verifiedSellerIds}
            settings={settings}
            loading={loadingPublic}
            onRefresh={loadPublicData}
            onSelectListing={(listing) => {
              setSelectedListing(listing);
              setView('detail');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateSell={() => {
              if (canSell) setView('sell');
            }}
            onNavigateVerified={() => setView('verified')}
            onViewSeller={setViewingSeller}
            canSell={canSell}
            canBuy={canBuy}
            ratingSummary={ratingSummary}
            ratingLoading={ratingLoading}
            canRate={Boolean(currentUser)}
            onRate={handleSubmitRating}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}

        {view === 'detail' && selectedListing && (
          <ListingDetailView
            listing={selectedListing}
            sellerVerified={verifiedSellerIds.has(selectedListing.sellerId)}
            settings={settings}
            currentUser={currentUser}
            onBack={() => setView('browse')}
            onRequireAuth={() => setAuthModalOpen(true)}
            onOrderSubmitted={() => {
              if (currentUser) loadUserData(currentUser.uid);
            }}
            onViewSeller={setViewingSeller}
            onDirectChat={handleStartDirectChat}
          />
        )}

        {view === 'sell' && canSell && (
          <SellListingView
            settings={settings}
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSubmitted={() => {
              if (currentUser) loadUserData(currentUser.uid);
            }}
          />
        )}

        {view === 'sell' && !canSell && (
          <div className="max-w-lg mx-auto rounded-2xl bg-[#13161B] border border-white/10 p-8 text-center space-y-3 my-8">
            <h2 className="font-display text-2xl font-bold text-white">आईडी बेचने का विकल्प बंद है</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              आपका खाता <strong>खरीदार (Buyer)</strong> है — यहाँ केवल आईडी खरीदने की सुविधा है। आईडी बेचने के लिए विक्रेता (Seller) खाता आवश्यक है।
            </p>
            <button
              type="button"
              onClick={() => setView('browse')}
              className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 cursor-pointer"
            >
              बाज़ार पर वापस जाएँ
            </button>
          </div>
        )}

        {view === 'verified' && (
          <VerifiedBadgeView
            settings={settings}
            currentUser={currentUser}
            myPayments={myPayments}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSubmitted={() => {
              if (currentUser) loadUserData(currentUser.uid);
            }}
          />
        )}

        {view === 'dashboard' && currentUser && (
          <DashboardView
            currentUser={currentUser}
            settings={settings}
            myListings={myListings}
            myPayments={myPayments}
            onRefresh={() => {
              loadPublicData();
              loadUserData(currentUser.uid);
            }}
            onNavigateSell={() => setView('sell')}
            onOpenChat={handleOpenChat}
            onSelectListing={(listing) => {
              setSelectedListing(listing);
              setView('detail');
            }}
          />
        )}

        {view === 'chats' && currentUser && (
          <DealChatsView
            currentUser={currentUser}
            initialTab={chatTab}
            initialChatId={activeChatId}
            initialDirectChatId={activeDirectChatId}
            verifiedSellerIds={verifiedSellerIds}
            verifiedBuyerIds={verifiedBuyerIds}
            adminSellerIds={adminSellerIds}
            onViewSeller={setViewingSeller}
          />
        )}

        {view === 'support' && (
          <SupportView
            settings={settings}
            currentUser={currentUser}
            myPayments={myPayments}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSubmitted={() => {
              if (currentUser) loadUserData(currentUser.uid);
            }}
            onOpenChat={handleOpenChat}
          />
        )}

        {view === 'admin' && (
          <AdminVaultGate
            currentUser={currentUser}
            onAdminAuthenticated={async () => {
              const fbUser = auth.currentUser;
              if (fbUser) {
                const acc = await fetchUserAccount(fbUser.uid, fbUser.email, fbUser.emailVerified);
                setCurrentUser(acc);
                if (acc) await loadUserData(fbUser.uid);
              }
              await loadPublicData();
            }}
          >
            {currentUser && (
              <AdminPanelView
                currentUser={currentUser}
                settings={settings}
                onSettingsUpdated={(next) => {
                  setSettings(next);
                  document.title = `${next.brandName} — फ्री फायर आईडी मार्केटप्लेस`;
                }}
                onOpenChat={handleOpenChat}
                onMarketplaceChanged={() => {
                  loadPublicData();
                  loadUserData(currentUser.uid);
                }}
              />
            )}
          </AdminVaultGate>
        )}
      </main>

      <footer className="border-t border-white/10 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-2">
            <VaultLogo className="w-9 h-9" alt={settings.brandName} />
            <span>{settings.brandName} · फ्री फायर आईडी मार्केटप्लेस</span>
          </span>
          <span>क्लाउड-सुरक्षित खाते · एडमिन जाँच और डील चैट</span>
        </div>
      </footer>

      <SellerProfileModal
        seller={viewingSeller}
        currentUserUid={currentUser?.uid}
        verifiedFallback={viewingSeller ? verifiedSellerIds.has(viewingSeller.uid) : false}
        allListings={listings}
        onClose={() => setViewingSeller(null)}
        onSelectListing={(listing) => {
          setSelectedListing(listing);
          setView('detail');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onDirectChat={(seller) => handleStartDirectChat(seller)}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(info) => {
          if (info) {
            setWelcomeLetter({
              mode: info.mode,
              username: info.username,
              accountRole: info.accountRole,
              password: info.mode === 'signup' ? info.password : undefined,
            });
          }
          loadPublicData();
        }}
      />

      <WelcomeLetterModal
        data={welcomeLetter}
        brandName={settings.brandName}
        onClose={() => setWelcomeLetter(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceApp />
    </ErrorBoundary>
  );
}
