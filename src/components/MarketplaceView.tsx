import { useMemo, useState } from 'react';
import {
  Search,
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { AdminBadgeIcon, BoostBadgeIcon, VerifiedBadgeIcon } from './VaultBadges';
import { RatingSection } from './RatingSection';
import type { RatingSummary } from '../lib/marketplaceService';
import {
  formatBoostRemaining,
  formatINR,
  isBoostActive,
  RANKS,
  SERVERS,
  type Listing,
  type MarketplaceSettings,
} from '../types/marketplace';

import heroTacticalArena from '../assets/images/hero_tactical_arena_1798074479372.jpg';
import showcaseGrandmaster from '../assets/images/showcase_id_grandmaster_1798074478873.jpg';
import showcaseEvoBundle from '../assets/images/showcase_id_evo_bundle_1798074478415.jpg';
import showcaseClassicRare from '../assets/images/showcase_id_classic_rare_1798074479904.jpg';

const HERO_IMG = heroTacticalArena;
const FALLBACK_IMAGES = [
  showcaseGrandmaster,
  showcaseEvoBundle,
  showcaseClassicRare,
];

interface MarketplaceViewProps {
  listings: Listing[];
  verifiedSellerIds: Set<string>;
  settings: MarketplaceSettings;
  loading: boolean;
  onRefresh: () => void;
  onSelectListing: (listing: Listing) => void;
  onNavigateSell: () => void;
  onNavigateVerified: () => void;
  onViewSeller: (seller: { uid: string; username: string }) => void;
  canSell?: boolean;
  canBuy?: boolean;
  ratingSummary: RatingSummary;
  ratingLoading: boolean;
  canRate: boolean;
  onRate: (stars: number) => Promise<void>;
  onRequireAuth: () => void;
}

export function MarketplaceView({
  listings,
  verifiedSellerIds,
  settings,
  loading,
  onRefresh,
  onSelectListing,
  onNavigateSell,
  onNavigateVerified,
  onViewSeller,
  canSell = true,
  canBuy = true,
  ratingSummary,
  ratingLoading,
  canRate,
  onRate,
  onRequireAuth,
}: MarketplaceViewProps) {
  const [search, setSearch] = useState('');
  const [serverFilter, setServerFilter] = useState('All');
  const [rankFilter, setRankFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'level_desc'>('featured');
  const [catalogSection, setCatalogSection] = useState<'all' | 'admin' | 'seller' | 'boosted'>('all');

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = listings.filter((item) => {
      if (catalogSection === 'admin' && !item.isAdminListing) return false;
      if (catalogSection === 'seller' && item.isAdminListing) return false;
      if (catalogSection === 'boosted' && !isBoostActive(item)) return false;
      if (serverFilter !== 'All' && item.server !== serverFilter) return false;
      if (rankFilter !== 'All' && item.brRank !== rankFilter && item.csRank !== rankFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.isAdminListing ? 'admin एडमिन' : item.sellerUsername} ${item.brRank} ${item.csRank} ${item.server}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      // 1. Admin-listed IDs ALWAYS appear at the very top
      const aAdmin = a.isAdminListing ? 1 : 0;
      const bAdmin = b.isAdminListing ? 1 : 0;
      if (aAdmin !== bAdmin) return bAdmin - aAdmin;

      // 2. Boosted IDs appear directly underneath Admin IDs
      const aBoost = isBoostActive(a) ? 1 : 0;
      const bBoost = isBoostActive(b) ? 1 : 0;
      if (aBoost !== bBoost) return bBoost - aBoost;

      if (aBoost === 1 && bBoost === 1) {
        const aEnd = a.boostUntil?.toMillis() ?? 0;
        const bEnd = b.boostUntil?.toMillis() ?? 0;
        if (bEnd !== aEnd) return bEnd - aEnd;
      }

      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'level_desc') return b.level - a.level;
      return (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
    });
  }, [listings, search, serverFilter, rankFilter, sortBy, catalogSection]);

  const adminCount = useMemo(() => listings.filter((l) => l.isAdminListing).length, [listings]);
  const sellerCount = useMemo(() => listings.filter((l) => !l.isAdminListing).length, [listings]);
  const boostedCount = useMemo(() => listings.filter((l) => !l.isAdminListing && isBoostActive(l)).length, [listings]);

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-white/10 min-h-[340px] lg:min-h-[420px] flex items-end">
        <img
          src={HERO_IMG}
          alt="फ्री फायर मार्केटप्लेस बैनर"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10] via-[#0B0D10]/70 to-[#0B0D10]/25" />
        <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12">
          <div className="max-w-2xl space-y-4">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.1] text-balance">
              एडमिन जाँच और सुरक्षित चैट के साथ फ्री फायर आईडी खरीदें और बेचें
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl">
              हर आईडी में 5 से 10 स्क्रीनशॉट, BR और CS रैंक, लेवल, लाइक और सही UPI UTR वेरिफिकेशन। डील स्वीकार होते ही पूरी जानकारी के साथ प्राइवेट चैट खुलता है।
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {canBuy && (
                <>
                  <a
                    href="#catalog"
                    onClick={() => setCatalogSection('admin')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-sm hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    एडमिन से खरीदें
                  </a>
                  <a
                    href="#catalog"
                    onClick={() => setCatalogSection('seller')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    सेलर से खरीदें
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                </>
              )}
              {!canBuy && (
                <a
                  href="#catalog"
                  onClick={() => setCatalogSection('all')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  सभी आईडी देखें
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              )}
              {canSell && (
                <button
                  onClick={onNavigateSell}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium text-sm border border-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  आईडी बेचें · {formatINR(settings.listingFee)}
                </button>
              )}
            </div>

            <a
              href="#ratings"
              className="inline-flex items-center gap-2 pt-1 text-xs sm:text-sm text-zinc-300 hover:text-amber-300 transition-colors"
            >
              <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
              <span className="font-mono font-semibold text-white tabular-nums">
                {ratingSummary.count > 0 ? `${ratingSummary.average.toFixed(1)} / 5` : 'नई रेटिंग'}
              </span>
              <span aria-hidden="true" className="text-zinc-500">·</span>
              <span className="tabular-nums">
                {ratingSummary.count > 0 ? `${ratingSummary.count} रेटिंग` : 'सबसे पहले रेटिंग दें'}
              </span>
              <span aria-hidden="true" className="text-zinc-500">·</span>
              <span className="underline underline-offset-4 decoration-amber-400/60 text-amber-300">
                रेट करें
              </span>
            </a>
          </div>
        </div>
      </section>

      {/* Transparent Fee Strip (Sellers & Admin only) */}
      {canSell && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-white/10 rounded-xl overflow-hidden border border-white/10">
          <button
            onClick={onNavigateSell}
            className="bg-[#111419] hover:bg-[#161A21] p-5 text-left transition-colors cursor-pointer"
          >
            <p className="text-xs text-zinc-400">आईडी लिस्टिंग शुल्क</p>
            <p className="font-mono text-2xl font-semibold text-white mt-1 tabular-nums">
              {formatINR(settings.listingFee)}
            </p>
            <p className="text-xs text-zinc-500 mt-1">5–10 स्क्रीनशॉट · एडमिन जाँच</p>
          </button>

          <button
            onClick={onNavigateSell}
            className="bg-[#111419] hover:bg-[#161A21] p-5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs text-zinc-400">टॉप बूस्ट (सबसे ऊपर दिखाएँ)</p>
              <p className="font-mono text-2xl font-semibold text-amber-400 mt-1 tabular-nums">
                {formatINR(settings.boostFee)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">{settings.boostDays} दिन तक सबसे ऊपर</p>
            </div>
            <BoostBadgeIcon className="w-16 h-16" alt="टॉप बूस्ट बैज" />
          </button>

          <button
            onClick={onNavigateVerified}
            className="bg-[#111419] hover:bg-[#161A21] p-5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs text-zinc-400">वेरिफाइड सेलर बैज</p>
              <p className="font-mono text-2xl font-semibold text-white mt-1 tabular-nums">
                {formatINR(settings.verifiedFee)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">हमेशा के लिए पक्का भरोसा बैज</p>
            </div>
            <VerifiedBadgeIcon className="w-16 h-16" alt="वेरिफाइड सेलर बैज" />
          </button>
        </section>
      )}

      {/* Catalog & Filters */}
      <section id="catalog" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-wide text-white">
                {catalogSection === 'admin'
                  ? 'एडमिन से खरीदें (Official IDs)'
                  : catalogSection === 'seller'
                  ? 'सेलर से खरीदें'
                  : catalogSection === 'boosted'
                  ? 'बूस्टेड फ्री फायर आईडी'
                  : 'लाइव फ्री फायर आईडी'}
              </h2>
              <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                {listings.length} आईडी उपलब्ध
                {adminCount > 0 ? ` · ${adminCount} एडमिन आईडी सबसे ऊपर` : ''}
                {boostedCount > 0 ? ` · ${boostedCount} बूस्टेड उसके नीचे` : ''}
              </p>
            </div>

            <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#13161B] border border-white/10 w-fit">
              <button
                type="button"
                onClick={() => setCatalogSection('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  catalogSection === 'all'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                सभी आईडी ({listings.length})
              </button>
              {canBuy && (
                <>
                  <button
                    type="button"
                    onClick={() => setCatalogSection('admin')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      catalogSection === 'admin'
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'text-emerald-300 hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    एडमिन से खरीदें ({adminCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogSection('seller')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      catalogSection === 'seller'
                        ? 'bg-sky-500 text-zinc-950'
                        : 'text-sky-300 hover:text-white'
                    }`}
                  >
                    सेलर से खरीदें ({sellerCount})
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setCatalogSection('boosted')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  catalogSection === 'boosted'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-amber-300 hover:text-white'
                }`}
              >
                बूस्टेड ({boostedCount})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-none min-w-[200px]">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="नाम, सेलर या रैंक खोजें…"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
              />
            </div>

            <select
              value={serverFilter}
              onChange={(e) => setServerFilter(e.target.value)}
              aria-label="सर्वर चुनें"
              className="px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-amber-500/70 cursor-pointer"
            >
              <option value="All">सभी सर्वर</option>
              {SERVERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={rankFilter}
              onChange={(e) => setRankFilter(e.target.value)}
              aria-label="रैंक चुनें"
              className="px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-amber-500/70 cursor-pointer"
            >
              <option value="All">सभी रैंक</option>
              {RANKS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="क्रम चुनें"
              className="px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-amber-500/70 cursor-pointer"
            >
              <option value="featured">बूस्टेड पहले</option>
              <option value="price_asc">कीमत: कम से ज्यादा</option>
              <option value="price_desc">कीमत: ज्यादा से कम</option>
              <option value="level_desc">सबसे ऊँचा लेवल</option>
            </select>

            <button
              onClick={onRefresh}
              disabled={loading}
              className="p-2 rounded-lg bg-[#13161B] border border-white/10 text-zinc-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
              title="रीफ्रेश करें"
              aria-label="रीफ्रेश करें"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && listings.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="rounded-xl overflow-hidden bg-[#13161B] border border-white/5 animate-pulse">
                <div className="aspect-[4/3] bg-white/5" />
                <div className="p-5 space-y-3">
                  <div className="h-4 w-2/3 bg-white/5 rounded" />
                  <div className="h-3 w-full bg-white/5 rounded" />
                  <div className="h-5 w-1/3 bg-white/5 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredListings.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredListings.map((listing, idx) => {
              const isAdminId = Boolean(listing.isAdminListing);
              const boosted = isBoostActive(listing);
              const sellerVerified = verifiedSellerIds.has(listing.sellerId);
              const imgSrc = listing.coverThumb || FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length];

              return (
                <article
                  key={listing.id}
                  onClick={() => onSelectListing(listing)}
                  className={`group rounded-xl overflow-hidden bg-[#13161B] border transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer flex flex-col ${
                    isAdminId
                      ? 'border-emerald-500/60 shadow-[0_0_0_1px_rgba(16,185,129,0.18)]'
                      : boosted
                      ? 'border-amber-500/50 shadow-[0_0_0_1px_rgba(245,158,11,0.12)]'
                      : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#0E1115]">
                    <img
                      src={imgSrc}
                      alt={listing.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {isAdminId ? (
                      <div className="absolute top-2 left-2 rounded-xl bg-black/65 backdrop-blur-xs border border-red-500/40 px-2 py-1 shadow-lg flex items-center justify-center">
                        <AdminBadgeIcon className="w-24 h-11" alt="Admin Verified" />
                      </div>
                    ) : boosted ? (
                      <div className="absolute top-2.5 right-2.5 w-12 h-12 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center">
                        <BoostBadgeIcon className="w-11 h-11" alt="बूस्टेड आईडी" />
                      </div>
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-zinc-200">
                      <span className="font-mono tabular-nums">
                        {listing.screenshotCount} स्क्रीनशॉट
                      </span>
                      {isAdminId ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          एडमिन से सीधे खरीदें
                        </span>
                      ) : boosted ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                          <BoostBadgeIcon className="w-5 h-5" />
                          बूस्टेड · {formatBoostRemaining(listing)}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <span>{listing.server}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">लेवल {listing.level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{listing.brRank}</span>
                      </div>

                      <h3 className="text-base font-semibold text-white leading-snug line-clamp-1 group-hover:text-amber-300 transition-colors">
                        {listing.title}
                      </h3>

                      <p className="text-xs text-zinc-400 tabular-nums">
                        BR {listing.brRank} · CS {listing.csRank} · {listing.likes.toLocaleString()} लाइक
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                      {isAdminId ? (
                        <span className="inline-flex items-center gap-1.5 min-w-0 text-xs font-semibold text-red-300">
                          <AdminBadgeIcon className="w-16 h-[30px]" alt="Admin Verified" />
                          <span>एडमिन</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewSeller({ uid: listing.sellerId, username: listing.sellerUsername });
                          }}
                          className="flex items-center gap-1.5 min-w-0 text-xs text-zinc-300 hover:text-amber-300 transition-colors cursor-pointer"
                          title="प्रोफ़ाइल देखें"
                        >
                          <span className="truncate underline-offset-2 hover:underline">
                            @{listing.sellerUsername}
                          </span>
                          {sellerVerified && (
                            <VerifiedBadgeIcon
                              className="w-8 h-8"
                              alt="वेरिफाइड सेलर"
                            />
                          )}
                        </button>
                      )}
                      <span className="font-mono text-lg font-semibold text-white tabular-nums shrink-0">
                        {formatINR(listing.price)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#111419] p-8 sm:p-10 text-center space-y-6">
            <div className="max-w-lg mx-auto space-y-2">
              <ShieldCheck className="w-8 h-8 text-amber-400 mx-auto" />
              <h3 className="font-display text-2xl font-bold text-white">
                {listings.length === 0 ? 'अभी कोई लाइव आईडी उपलब्ध नहीं है' : 'कोई मिलती-जुलती आईडी नहीं मिली'}
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {listings.length === 0
                  ? `सबसे पहले अपनी फ्री फायर आईडी के 5–10 स्क्रीनशॉट और ${formatINR(settings.listingFee)} शुल्क के साथ लिस्ट करें। एडमिन के स्वीकार करते ही यह यहाँ दिखेगी।`
                  : 'कृपया खोज शब्द या सर्वर / रैंक फ़िल्टर बदलकर देखें।'}
              </p>
            </div>

            {listings.length === 0 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto opacity-85">
                  {FALLBACK_IMAGES.map((src, i) => (
                    <div key={src} className="rounded-lg overflow-hidden border border-white/10 bg-[#0E1115]">
                      <img
                        src={src}
                        alt="आईडी प्रीव्यू कार्ड"
                        referrerPolicy="no-referrer"
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <p className="text-[11px] text-zinc-500 py-2">
                        {i === 0 ? 'ग्रैंडमास्टर आईडी स्लॉट' : i === 1 ? 'इवो गन आईडी स्लॉट' : 'रेयर बंडल आईडी स्लॉट'}
                      </p>
                    </div>
                  ))}
                </div>
                {canSell && (
                  <button
                    onClick={onNavigateSell}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    पहली आईडी डालें · {formatINR(settings.listingFee)}
                  </button>
                )}
              </>
            ) : (
              <button
                onClick={() => {
                  setSearch('');
                  setServerFilter('All');
                  setRankFilter('All');
                  setCatalogSection('all');
                }}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                सभी आईडी देखें
              </button>
            )}
          </div>
        )}
      </section>

      <RatingSection
        summary={ratingSummary}
        loading={ratingLoading}
        canRate={canRate}
        onRate={onRate}
        onRequireAuth={onRequireAuth}
      />
    </div>
  );
}
