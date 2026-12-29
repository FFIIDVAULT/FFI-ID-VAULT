import { useEffect, useState } from 'react';
import {
  Check,
  X,
  Eye,
  MessageSquare,
  Trash2,
  Upload,
  RefreshCw,
  Ban,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { AdminBadgeIcon, BoostBadgeIcon, VerifiedBadgeIcon, VerifiedBuyerBadgeIcon } from './VaultBadges';
import { AdminListIdPanel } from './AdminListIdPanel';
import { ADMIN_EMAIL, auth } from '../lib/firebase';
import { compressImageFile } from '../lib/imageUtils';
import {
  adminApprovePayment,
  adminBanUser,
  adminBoostListing,
  adminFetchAllListings,
  adminFetchAllPayments,
  adminFetchAllSupportTickets,
  adminFetchAllUsers,
  adminRejectPayment,
  adminResetMarketplaceData,
  adminSetUserSupportAccess,
  adminSetUserVerified,
  adminSetUserVerifiedBuyer,
  adminUnbanUser,
  adminUpdateListingStatus,
  adminUpdateSupportTicket,
  createDealChat,
  deleteListingByOwnerOrAdmin,
  fetchListingScreenshots,
  fetchPaymentProof,
  logActivityEvent,
  saveMarketplaceSettings,
} from '../lib/marketplaceService';
import {
  formatBanRemaining,
  formatBoostRemaining,
  formatINR,
  isBoostActive,
  isUserBanned,
  type BanDuration,
  type Listing,
  type ListingScreenshot,
  type MarketplaceSettings,
  type PaymentSubmission,
  type SupportTicket,
  type UserAccount,
} from '../types/marketplace';
import type { Timestamp } from 'firebase/firestore';

interface AdminPanelViewProps {
  currentUser: UserAccount;
  settings: MarketplaceSettings;
  onSettingsUpdated: (next: MarketplaceSettings) => void;
  onOpenChat: (chatId: string) => void;
  onMarketplaceChanged: () => void;
}

type AdminTab = 'payments' | 'admin_listings' | 'revenue' | 'tickets' | 'listings' | 'users' | 'settings';

const TYPE_LABELS: Record<PaymentSubmission['type'], string> = {
  listing_fee: 'लिस्टिंग शुल्क',
  verified_badge: 'वेरिफाइड सेलर बैज',
  verified_buyer_badge: 'वेरिफाइड खरीदार बैज',
  boost_listing: 'टॉप बूस्ट (7 दिन)',
  buy_id: 'आईडी खरीद',
  support_fee: 'आजीवन सहायता',
};

const PAY_STATUS_LABELS: Record<PaymentSubmission['status'], string> = {
  pending: 'जाँच में',
  approved: 'स्वीकृत',
  rejected: 'अस्वीकृत',
};

export function AdminPanelView({
  currentUser,
  settings,
  onSettingsUpdated,
  onOpenChat,
  onMarketplaceChanged,
}: AdminPanelViewProps) {
  const [tab, setTab] = useState<AdminTab>('payments');
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [users, setUsers] = useState<
    Array<{
      uid: string;
      username: string;
      accountRole?: string;
      isVerified: boolean;
      isVerifiedBuyer: boolean;
      hasSupportAccess: boolean;
      authMode: string;
      isBanned: boolean;
      banUntil: Timestamp | null;
      banReason: string;
      banDuration?: BanDuration;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | PaymentSubmission['type'] | 'pending'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);
  const [shotsModal, setShotsModal] = useState<ListingScreenshot[] | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState('UTR नंबर नहीं मिला या राशि अलग है');
  const [banTarget, setBanTarget] = useState<{ uid: string; username: string } | null>(null);
  const [banDuration, setBanDuration] = useState<BanDuration>('24h');
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);

  const [brandName, setBrandName] = useState(settings.brandName || 'FFI ID VAULT');
  const [upiId, setUpiId] = useState(settings.upiId || 'sunnychauhan@yesfam');
  const [payeeName, setPayeeName] = useState(settings.payeeName || 'Sunny Chauhan');
  const [customQrDataUrl, setCustomQrDataUrl] = useState(settings.customQrDataUrl || '');
  const [listingFee, setListingFee] = useState(String(settings.listingFee));
  const [verifiedFee, setVerifiedFee] = useState(String(settings.verifiedFee));
  const [verifiedBuyerFee, setVerifiedBuyerFee] = useState(String(settings.verifiedBuyerFee ?? 99));
  const [boostFee, setBoostFee] = useState(String(settings.boostFee));
  const [boostDays, setBoostDays] = useState(String(settings.boostDays));
  const [supportFee, setSupportFee] = useState(String(settings.supportFee ?? 49));
  const [supportNote, setSupportNote] = useState(settings.supportNote || '');
  const [savingSettings, setSavingSettings] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const loadAll = async () => {
    const fbUser = auth.currentUser;
    if (
      !fbUser ||
      (fbUser.email || '').toLowerCase() !== ADMIN_EMAIL.toLowerCase() ||
      !fbUser.emailVerified
    ) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      await fbUser.getIdToken();
      if (!auth.currentUser || auth.currentUser.uid !== fbUser.uid) {
        return;
      }
      const [p, t, l, u] = await Promise.all([
        adminFetchAllPayments(),
        adminFetchAllSupportTickets().catch(() => []),
        adminFetchAllListings(),
        adminFetchAllUsers(),
      ]);
      if (!auth.currentUser || auth.currentUser.uid !== fbUser.uid) {
        return;
      }
      setPayments(p);
      setTickets(t);
      setListings(l);
      setUsers(u);
    } catch (err) {
      if (!auth.currentUser || auth.currentUser.uid !== fbUser.uid) {
        return;
      }
      setStatusMessage(
        err instanceof Error
          ? 'एडमिन डेटा लोड नहीं हो सका। कृपया रीफ्रेश करें या दोबारा एडमिन लॉगिन करें।'
          : 'डेटा लोड करने में समस्या आई।',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredPayments = payments.filter((p) => {
    if (filterType === 'all') return true;
    if (filterType === 'pending') return p.status === 'pending';
    return p.type === filterType;
  });

  const pendingCount = payments.filter((p) => p.status === 'pending').length;

  const handleViewProof = async (paymentId: string) => {
    const url = await fetchPaymentProof(paymentId);
    if (url) setProofModalUrl(url);
    else setStatusMessage('इस पेमेंट के साथ कोई स्क्रीनशॉट नहीं मिला।');
  };

  const handleViewShots = async (listingId: string) => {
    const shots = await fetchListingScreenshots(listingId);
    setShotsModal(shots);
  };

  const handleApprove = async (payment: PaymentSubmission) => {
    setBusyId(payment.id);
    setStatusMessage('');
    try {
      const chatId = await adminApprovePayment(payment, settings, currentUser.uid, 'एडमिन');
      await loadAll();
      onMarketplaceChanged();
      setStatusMessage(`@${payment.username} का ${TYPE_LABELS[payment.type]} भुगतान स्वीकार किया गया और डील चैट खुल गया।`);
      if (chatId) onOpenChat(chatId);
    } catch (err) {
      setStatusMessage(err instanceof Error ? 'भुगतान स्वीकार करने में समस्या आई। कृपया दोबारा प्रयास करें।' : 'भुगतान स्वीकार नहीं हो सका।');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      await adminRejectPayment(rejectTarget, rejectReason);
      setRejectTarget(null);
      await loadAll();
      onMarketplaceChanged();
      setStatusMessage('भुगतान अस्वीकार कर दिया गया।');
    } catch (err) {
      setStatusMessage(err instanceof Error ? 'भुगतान अस्वीकार करने में समस्या आई। कृपया दोबारा प्रयास करें।' : 'भुगतान अस्वीकार नहीं हो सका।');
    } finally {
      setBusyId(null);
    }
  };

  const handleChatSeller = async (payment: PaymentSubmission) => {
    if (!payment.sellerId || !payment.sellerUsername) return;
    setBusyId(payment.id);
    try {
      const chatId = await createDealChat({
        participantUid: payment.sellerId,
        participantUsername: payment.sellerUsername,
        roleLabel: 'seller',
        paymentId: payment.id,
        listingId: payment.listingId,
        dealTitle: `सेलर हैंडओवर: ${payment.listingTitle || 'फ्री फायर आईडी'}`,
        dealSummary: `खरीदार @${payment.username} ने ${formatINR(payment.amount)} का भुगतान किया है (UTR: ${payment.utrNumber})। कृपया आईडी देने के लिए यहाँ विवरण भेजें।`,
        utrNumber: payment.utrNumber,
        amount: payment.amount,
        adminUid: currentUser.uid,
        adminName: 'एडमिन',
        openingMessage: `आपकी आईडी "${payment.listingTitle || 'लिस्टिंग'}" के लिए वेरिफाइड खरीदार (@${payment.username}) तैयार है। कृपया यहाँ लॉगिन जानकारी साझा करें।`,
      });
      onOpenChat(chatId);
    } catch (err) {
      setStatusMessage(err instanceof Error ? 'सेलर चैट खोलने में समस्या आई। कृपया दोबारा प्रयास करें।' : 'सेलर चैट नहीं खुल सका।');
    } finally {
      setBusyId(null);
    }
  };

  const handleQrUpload = async (file: File | undefined) => {
    if (!file) return;
    const compressed = await compressImageFile(file, 640, 0.8, 280000);
    setCustomQrDataUrl(compressed);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMessage('');
    try {
      const payload = {
        brandName: brandName.trim() || 'FFI ID VAULT',
        upiId: upiId.trim() || 'sunnychauhan@yesfam',
        payeeName: payeeName.trim() || 'Sunny Chauhan',
        customQrDataUrl,
        listingFee: Number(listingFee) || 19,
        verifiedFee: Number(verifiedFee) || 199,
        verifiedBuyerFee: Number(verifiedBuyerFee) || 99,
        boostFee: Number(boostFee) || 79,
        boostDays: Number(boostDays) || 7,
        supportFee: Number(supportFee) || 49,
        supportNote: supportNote.trim(),
      };
      await saveMarketplaceSettings(payload);
      onSettingsUpdated(payload);
      setStatusMessage('UPI और शुल्क सेटिंग्स सफलतापूर्वक सेव हो गईं।');
    } finally {
      setSavingSettings(false);
    }
  };

  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;

  const approvedPayments = payments.filter((p) => p.status === 'approved');
  const earningTypes: PaymentSubmission['type'][] = [
    'support_fee',
    'verified_badge',
    'verified_buyer_badge',
    'boost_listing',
    'listing_fee',
    'buy_id',
  ];
  const approvedEarningsPayments = approvedPayments.filter((p) => earningTypes.includes(p.type));

  const sumByType = (type: PaymentSubmission['type']) => {
    const matched = approvedEarningsPayments.filter((p) => p.type === type);
    return {
      count: matched.length,
      total: matched.reduce((acc, p) => acc + (Number(p.amount) || 0), 0),
    };
  };

  const supportRev = sumByType('support_fee');
  const badgeRev = sumByType('verified_badge');
  const buyerBadgeRev = sumByType('verified_buyer_badge');
  const boostRev = sumByType('boost_listing');
  const listingRev = sumByType('listing_fee');
  const idSaleRev = sumByType('buy_id');
  const totalPlatformEarnings =
    supportRev.total +
    badgeRev.total +
    buyerBadgeRev.total +
    boostRev.total +
    listingRev.total +
    idSaleRev.total;

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-4xl font-bold text-white">एडमिन पैनल</h1>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            {pendingCount} लंबित मंजूरी · {openTicketsCount} सहायता टिकट · {listings.length} आईडी
          </p>
        </div>
        <div className="flex items-center gap-2 self-start flex-wrap">
          <button
            type="button"
            onClick={() => {
              setResetConfirmText('');
              setResetError('');
              setResetOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600/20 border border-rose-500/40 text-xs font-semibold text-rose-200 hover:bg-rose-600/35 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            सब रीसेट करें
          </button>
          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-zinc-200 hover:border-white/25 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            रीफ्रेश करें
          </button>
        </div>
      </div>

      {/* Live Earnings Box: 6 separate sources + Total underneath (updates after every deal) */}
      <section className="rounded-xl overflow-hidden border border-white/10 bg-[#111419]">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-white/10">
          <div className="bg-[#111419] p-4 sm:p-5">
            <p className="text-[11px] text-zinc-400">सपोर्ट कमाई</p>
            <p className="font-mono text-2xl font-semibold text-white mt-1 tabular-nums">
              {formatINR(supportRev.total)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">{supportRev.count} स्वीकृत</p>
          </div>
          <div className="bg-[#111419] p-4 sm:p-5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-zinc-400">सेलर बैज कमाई</p>
              <p className="font-mono text-2xl font-semibold text-white mt-1 tabular-nums">
                {formatINR(badgeRev.total)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">{badgeRev.count} स्वीकृत</p>
            </div>
            <VerifiedBadgeIcon className="w-10 h-10" alt="सेलर बैज" />
          </div>
          <div className="bg-[#111419] p-4 sm:p-5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-zinc-400">खरीदार बैज कमाई</p>
              <p className="font-mono text-2xl font-semibold text-sky-400 mt-1 tabular-nums">
                {formatINR(buyerBadgeRev.total)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">{buyerBadgeRev.count} स्वीकृत</p>
            </div>
            <VerifiedBuyerBadgeIcon className="w-10 h-10" alt="खरीदार बैज" />
          </div>
          <div className="bg-[#111419] p-4 sm:p-5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-zinc-400">बूस्ट कमाई</p>
              <p className="font-mono text-2xl font-semibold text-amber-400 mt-1 tabular-nums">
                {formatINR(boostRev.total)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">{boostRev.count} स्वीकृत</p>
            </div>
            <BoostBadgeIcon className="w-10 h-10" alt="टॉप बूस्ट" />
          </div>
          <div className="bg-[#111419] p-4 sm:p-5">
            <p className="text-[11px] text-zinc-400">लिस्टिंग कमाई</p>
            <p className="font-mono text-2xl font-semibold text-white mt-1 tabular-nums">
              {formatINR(listingRev.total)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">{listingRev.count} स्वीकृत</p>
          </div>
          <div className="bg-[#111419] p-4 sm:p-5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-zinc-400">आईडी बिक्री कमाई</p>
              <p className="font-mono text-2xl font-semibold text-emerald-400 mt-1 tabular-nums">
                {formatINR(idSaleRev.total)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">{idSaleRev.count} डील स्वीकृत</p>
            </div>
            <AdminBadgeIcon className="w-20 h-[38px]" alt="Admin Verified" />
          </div>
        </div>
        <div className="bg-emerald-500/10 border-t border-white/10 px-5 py-3.5 flex items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-semibold text-emerald-300">
            कुल कमाई (सपोर्ट + सेलर बैज + खरीदार बैज + बूस्ट + लिस्टिंग + आईडी बिक्री)
          </span>
          <span className="font-mono text-xl sm:text-2xl font-bold text-emerald-300 tabular-nums shrink-0">
            {formatINR(totalPlatformEarnings)}
          </span>
        </div>
      </section>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3 text-xs text-amber-200">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#13161B] border border-white/10 w-fit">
        {([
          { id: 'payments', label: `पेमेंट जाँच (${pendingCount})` },
          { id: 'admin_listings', label: `एडमिन आईडी (${listings.filter((l) => l.isAdminListing).length})` },
          { id: 'revenue', label: `कमाई का हिसाब (${formatINR(totalPlatformEarnings)})` },
          { id: 'tickets', label: `सहायता टिकट (${openTicketsCount})` },
          { id: 'listings', label: 'सभी आईडी' },
          { id: 'users', label: `बायर / सेलर (${users.filter((u) => u.authMode !== 'google_admin').length})` },
          { id: 'settings', label: 'UPI व शुल्क सेटिंग' },
        ] as Array<{ id: AdminTab; label: string }>).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.id ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* PAYMENTS TAB */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {([
              ['pending', 'लंबित'],
              ['all', 'सभी'],
              ['buy_id', 'आईडी ऑर्डर'],
              ['listing_fee', `लिस्टिंग (${formatINR(settings.listingFee)})`],
              ['boost_listing', `बूस्ट (${formatINR(settings.boostFee)})`],
              ['verified_badge', `सेलर बैज (${formatINR(settings.verifiedFee)})`],
              ['verified_buyer_badge', `खरीदार बैज (${formatINR(settings.verifiedBuyerFee)})`],
              ['support_fee', `सहायता (${formatINR(settings.supportFee)})`],
            ] as Array<[typeof filterType, string]>).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setFilterType(val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  filterType === val
                    ? 'bg-white/10 border-amber-500/60 text-white'
                    : 'bg-transparent border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredPayments.length === 0 ? (
            <div className="rounded-xl bg-[#13161B] border border-white/10 p-10 text-center text-sm text-zinc-400">
              इस श्रेणी में अभी कोई भुगतान नहीं है।
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPayments.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl bg-[#13161B] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span className="font-semibold text-amber-400">{TYPE_LABELS[p.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-white font-semibold tabular-nums">{formatINR(p.amount)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={
                        p.status === 'approved' ? 'text-emerald-400' : p.status === 'rejected' ? 'text-rose-400' : 'text-amber-300'
                      }>
                        {PAY_STATUS_LABELS[p.status]}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-white">
                      {p.listingTitle ||
                        (p.type === 'verified_buyer_badge'
                          ? `वेरिफाइड खरीदार बैज · @${p.username}`
                          : `वेरिफाइड सेलर बैज · @${p.username}`)}
                    </p>

                    <p className="text-xs text-zinc-400 font-mono">
                      यूज़र: @{p.username} · UTR: <span className="text-zinc-200">{p.utrNumber}</span>
                      {p.sellerUsername
                        ? p.sellerUsername.toLowerCase() === 'ffvault_admin'
                          ? ' · एडमिन आईडी'
                          : ` · सेलर: @${p.sellerUsername}`
                        : ''}
                    </p>
                    {p.type === 'buy_id' && p.listingId && (() => {
                      const linked = listings.find((l) => l.id === p.listingId);
                      if (!linked) return null;
                      return (
                        <div className="text-xs text-zinc-300 bg-[#0E1115] border border-white/10 rounded-lg px-3 py-2 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                          <span>लेवल: <strong className="text-white tabular-nums">{linked.level}</strong></span>
                          <span>BR: <strong className="text-white">{linked.brRank}</strong></span>
                          <span>CS: <strong className="text-white">{linked.csRank}</strong></span>
                          <span>लाइक: <strong className="text-white tabular-nums">{linked.likes.toLocaleString()}</strong></span>
                          <span>सर्वर: <strong className="text-white">{linked.server}</strong></span>
                          <span>कीमत: <strong className="text-amber-300 tabular-nums">{formatINR(linked.price)}</strong></span>
                          <span>
                            {linked.isAdminListing ? (
                              <>विक्रेता: <strong className="text-red-300">एडमिन</strong></>
                            ) : (
                              <>सेलर: <strong className="text-white">@{linked.sellerUsername}</strong></>
                            )}
                          </span>
                        </div>
                      );
                    })()}
                    {p.supportDetails && (
                      <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/20 rounded-md px-2.5 py-1.5 mt-1">
                        विवरण: {p.supportDetails}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleViewProof(p.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-200 border border-white/10 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      पेमेंट स्क्रीनशॉट
                    </button>

                    {p.listingId && (p.type === 'listing_fee' || p.type === 'buy_id') && (
                      <button
                        onClick={() => handleViewShots(p.listingId!)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-200 border border-white/10 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        स्क्रीनशॉट देखें
                      </button>
                    )}

                    {p.status === 'pending' ? (
                      <>
                        <button
                          onClick={() => handleApprove(p)}
                          disabled={busyId === p.id}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          स्वीकार करें और चैट खोलें
                        </button>
                        <button
                          onClick={() => {
                            setRejectTarget(p);
                            setRejectReason('UTR नंबर नहीं मिला या राशि अलग है');
                          }}
                          disabled={busyId === p.id}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-xs font-medium cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          अस्वीकार
                        </button>
                      </>
                    ) : p.chatId ? (
                      <button
                        onClick={() => onOpenChat(p.chatId!)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-medium cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        खरीदार चैट
                      </button>
                    ) : null}

                    {p.type === 'buy_id' && p.status === 'approved' && p.sellerId && (
                      <button
                        onClick={() => handleChatSeller(p)}
                        disabled={busyId === p.id}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 text-xs font-medium cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        सेलर चैट
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REVENUE TAB */}
      {tab === 'revenue' && (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-xl bg-[#13161B] border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-zinc-400 bg-[#0E1115]">
                <tr>
                  <th className="py-3 px-4 font-medium">कमाई का स्रोत</th>
                  <th className="py-3 px-4 font-medium text-right">स्वीकृत संख्या</th>
                  <th className="py-3 px-4 font-medium text-right">कुल राशि</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                <tr>
                  <td className="py-3.5 px-4 text-zinc-200 font-medium">
                    सपोर्ट कमाई ({formatINR(settings.supportFee)})
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                    {supportRev.count}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-white">
                    {formatINR(supportRev.total)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 flex items-center gap-2 font-medium text-white">
                    <VerifiedBadgeIcon className="w-6 h-6" alt="वेरिफाइड सेलर बैज" />
                    सेलर बैज कमाई ({formatINR(settings.verifiedFee)})
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                    {badgeRev.count}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-white">
                    {formatINR(badgeRev.total)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 flex items-center gap-2 font-medium text-white">
                    <VerifiedBuyerBadgeIcon className="w-6 h-6" alt="वेरिफाइड खरीदार बैज" />
                    खरीदार बैज कमाई ({formatINR(settings.verifiedBuyerFee)})
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                    {buyerBadgeRev.count}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-sky-400">
                    {formatINR(buyerBadgeRev.total)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 flex items-center gap-2 font-medium text-white">
                    <BoostBadgeIcon className="w-6 h-6" alt="बूस्ट" />
                    बूस्ट कमाई ({formatINR(settings.boostFee)})
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                    {boostRev.count}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-amber-400">
                    {formatINR(boostRev.total)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 text-zinc-200 font-medium">
                    लिस्टिंग कमाई ({formatINR(settings.listingFee)})
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                    {listingRev.count}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-white">
                    {formatINR(listingRev.total)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 flex items-center gap-2 font-medium text-white">
                    <AdminBadgeIcon className="w-16 h-[30px]" alt="Admin Verified" />
                    आईडी बिक्री कमाई (हर स्वीकृत डील)
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-300">
                    {idSaleRev.count}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-400">
                    {formatINR(idSaleRev.total)}
                  </td>
                </tr>
                <tr className="bg-emerald-500/10">
                  <td className="py-4 px-4 font-bold text-emerald-300">
                    कुल कमाई
                  </td>
                  <td className="py-4 px-4 text-right font-mono font-semibold tabular-nums text-emerald-300">
                    {supportRev.count + badgeRev.count + buyerBadgeRev.count + boostRev.count + listingRev.count + idSaleRev.count}
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-base font-bold tabular-nums text-emerald-300">
                    {formatINR(totalPlatformEarnings)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-xl font-bold text-white">
              स्वीकृत कमाई इतिहास ({approvedEarningsPayments.length})
            </h3>
            {approvedEarningsPayments.length === 0 ? (
              <div className="rounded-xl bg-[#13161B] border border-white/10 p-8 text-center text-xs text-zinc-400">
                अभी कोई स्वीकृत भुगतान नहीं है। जैसे ही आप पेमेंट स्वीकार करेंगे, यहाँ कमाई का पूरा हिसाब अपने-आप जुड़ जाएगा।
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl bg-[#13161B] border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-zinc-400 bg-[#0E1115]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">प्रकार</th>
                      <th className="py-2.5 px-4 font-medium">यूज़र</th>
                      <th className="py-2.5 px-4 font-medium">UTR</th>
                      <th className="py-2.5 px-4 font-medium text-right">राशि</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {approvedEarningsPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4 font-medium text-amber-300">
                          {TYPE_LABELS[p.type]}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-200">@{p.username}</td>
                        <td className="py-2.5 px-4 font-mono text-zinc-400">{p.utrNumber}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-400">
                          +{formatINR(p.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LISTINGS TAB */}
      {tab === 'listings' && (
        <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#13161B]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-zinc-400 bg-[#0E1115]">
              <tr>
                <th className="py-3 px-4 font-medium">आईडी</th>
                <th className="py-3 px-4 font-medium">सेलर</th>
                <th className="py-3 px-4 font-medium">कीमत</th>
                <th className="py-3 px-4 font-medium">स्थिति</th>
                <th className="py-3 px-4 font-medium">बूस्ट</th>
                <th className="py-3 px-4 font-medium text-right">कार्रवाई</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {listings.map((l) => (
                <tr key={l.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      {l.isAdminListing && <AdminBadgeIcon className="w-16 h-[30px]" alt="Admin Verified" />}
                      <p className="font-semibold text-white">{l.title}</p>
                    </div>
                    <p className="text-zinc-500 tabular-nums">
                      लेवल {l.level} · BR {l.brRank} · CS {l.csRank} · {l.server}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-zinc-300">
                    {l.isAdminListing ? (
                      <span className="text-red-300 font-semibold">एडमिन</span>
                    ) : (
                      `@${l.sellerUsername}`
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-white tabular-nums">{formatINR(l.price)}</td>
                  <td className="py-3 px-4">
                    <select
                      value={l.status}
                      onChange={async (e) => {
                        await adminUpdateListingStatus(l.id, e.target.value as Listing['status']);
                        await loadAll();
                        onMarketplaceChanged();
                      }}
                      className="px-2 py-1 rounded bg-[#0B0D10] border border-white/10 text-zinc-200 cursor-pointer"
                    >
                      <option value="pending_approval">जाँच में</option>
                      <option value="active">लाइव</option>
                      <option value="sold">बिक चुकी</option>
                      <option value="rejected">अस्वीकृत</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-amber-400">
                    {isBoostActive(l) ? formatBoostRemaining(l) : '—'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      onClick={() => handleViewShots(l.id)}
                      className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
                      title="स्क्रीनशॉट देखें"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        await adminBoostListing(l.id, settings.boostDays);
                        await loadAll();
                        onMarketplaceChanged();
                      }}
                      className="p-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 cursor-pointer inline-flex items-center justify-center align-middle"
                      title={`${settings.boostDays} दिन के लिए बूस्ट करें`}
                    >
                      <BoostBadgeIcon className="w-5 h-5" />
                    </button>
                    <button
                      onClick={async () => {
                        await deleteListingByOwnerOrAdmin(l.id);
                        await loadAll();
                        onMarketplaceChanged();
                      }}
                      className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                      title="हटाएँ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SUPPORT TICKETS TAB */}
      {tab === 'tickets' && (
        <div className="space-y-3">
          {tickets.length === 0 ? (
            <div className="rounded-xl bg-[#13161B] border border-white/10 p-10 text-center text-sm text-zinc-400">
              अभी कोई सहायता टिकट नहीं आया है।
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-xl bg-[#13161B] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span className="font-semibold text-white">@{t.username}</span>
                    <span aria-hidden="true">·</span>
                    <span className={t.status === 'resolved' ? 'text-emerald-400' : 'text-amber-300'}>
                      {t.status === 'resolved' ? 'हल हो गया' : 'खुला'}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white">{t.problem}</p>
                  {t.details && <p className="text-xs text-zinc-400">{t.details}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {t.chatId ? (
                    <button
                      onClick={() => onOpenChat(t.chatId!)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-medium cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      चैट खोलें
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        setBusyId(t.id);
                        try {
                          const chatId = await createDealChat({
                            participantUid: t.userId,
                            participantUsername: t.username,
                            roleLabel: 'support',
                            dealTitle: `सहायता: @${t.username}`,
                            dealSummary: `समस्या: ${t.problem}${t.details ? ` | विवरण: ${t.details}` : ''}`,
                            amount: 0,
                            adminUid: currentUser.uid,
                            adminName: 'एडमिन',
                            openingMessage: `आपकी समस्या ("${t.problem}") मिल गई है। कृपया यहाँ एडमिन के जवाब देखें।`,
                          });
                          await adminUpdateSupportTicket(t.id, { chatId });
                          await loadAll();
                          onOpenChat(chatId);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      disabled={busyId === t.id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-xs hover:bg-amber-400 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      चैट में जवाब दें
                    </button>
                  )}

                  <button
                    onClick={async () => {
                      await adminUpdateSupportTicket(t.id, {
                        status: t.status === 'open' ? 'resolved' : 'open',
                      });
                      await loadAll();
                    }}
                    className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-200 border border-white/10 cursor-pointer"
                  >
                    {t.status === 'open' ? 'हल हो गया चिह्नित करें' : 'फिर खोलें'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ADMIN LISTINGS TAB */}
      {tab === 'admin_listings' && (
        <AdminListIdPanel
          currentUser={currentUser}
          listings={listings}
          onChanged={async () => {
            await loadAll();
            onMarketplaceChanged();
          }}
        />
      )}

      {/* USERS TAB — Separate Buyer & Seller Sections with Suspend/Unsuspend */}
      {tab === 'users' && (() => {
        const buyerUsers = users.filter((u) => u.authMode !== 'google_admin' && u.accountRole !== 'seller');
        const sellerUsers = users.filter((u) => u.authMode !== 'google_admin' && u.accountRole === 'seller');

        const renderUserTable = (
          role: 'buyer' | 'seller',
          list: typeof users,
        ) => {
          const isSeller = role === 'seller';
          return (
            <section
              className={`rounded-xl border overflow-hidden bg-[#13161B] ${
                isSeller ? 'border-amber-500/30' : 'border-sky-500/30'
              }`}
            >
              <div
                className={`px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 ${
                  isSeller ? 'bg-amber-500/10' : 'bg-sky-500/10'
                }`}
              >
                <h2
                  className={`font-display text-xl font-bold ${
                    isSeller ? 'text-amber-300' : 'text-sky-300'
                  }`}
                >
                  {isSeller ? 'विक्रेता (Seller) खाते' : 'खरीदार (Buyer) खाते'}
                </h2>
                <span className="text-xs font-mono text-zinc-200 tabular-nums">
                  {list.length} खाते
                </span>
              </div>

              {list.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-500">
                  {isSeller
                    ? 'अभी कोई विक्रेता (Seller) खाता नहीं बना है।'
                    : 'अभी कोई खरीदार (Buyer) खाता नहीं बना है।'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-zinc-400 bg-[#0E1115]">
                      <tr>
                        <th className="py-3 px-4 font-medium">यूज़रनेम</th>
                        <th className="py-3 px-4 font-medium">वेरिफाइड बैज</th>
                        <th className="py-3 px-4 font-medium">आजीवन सहायता</th>
                        <th className="py-3 px-4 font-medium">स्थिति</th>
                        <th className="py-3 px-4 font-medium text-right">कार्रवाई</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {list.map((u) => {
                        const activeBan = isUserBanned({
                          isAdmin: false,
                          isBanned: u.isBanned,
                          banUntil: u.banUntil,
                        });
                        return (
                          <tr
                            key={u.uid}
                            className={`hover:bg-white/[0.02] ${activeBan ? 'bg-rose-500/[0.05]' : ''}`}
                          >
                            <td className="py-3 px-4">
                              <p className="font-semibold text-white">@{u.username}</p>
                              {activeBan && (
                                <p
                                  className="text-[11px] text-rose-300 mt-0.5 max-w-[220px] truncate"
                                  title={u.banReason}
                                >
                                  कारण: {u.banReason || 'नियमों का उल्लंघन'}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {!isSeller ? (
                                u.isVerifiedBuyer ? (
                                  <span className="inline-flex items-center gap-1.5 text-sky-400 font-medium">
                                    <VerifiedBuyerBadgeIcon className="w-7 h-7" alt="वेरिफाइड खरीदार" />
                                    खरीदार बैज सक्रिय
                                  </span>
                                ) : (
                                  <span className="text-zinc-500">सामान्य</span>
                                )
                              ) : u.isVerified ? (
                                <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                                  <VerifiedBadgeIcon className="w-7 h-7" alt="वेरिफाइड सेलर" />
                                  सेलर बैज सक्रिय
                                </span>
                              ) : (
                                <span className="text-zinc-500">सामान्य</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={u.hasSupportAccess ? 'text-emerald-400 font-medium' : 'text-zinc-500'}>
                                {u.hasSupportAccess ? `चालू (${formatINR(settings.supportFee)})` : 'बंद'}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {activeBan ? (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                                    <Ban className="w-3.5 h-3.5" />
                                    सस्पेंड है
                                  </span>
                                  <p className="text-[10px] text-rose-300/90 tabular-nums">
                                    {formatBanRemaining({ banUntil: u.banUntil, banDuration: u.banDuration })}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-emerald-400 font-medium">सक्रिय</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              {activeBan ? (
                                <button
                                  onClick={async () => {
                                    setBusyId(u.uid);
                                    try {
                                      await adminUnbanUser(u.uid);
                                      await loadAll();
                                      setStatusMessage(`@${u.username} का सस्पेंड हटा दिया गया है। अब वे फिर से सभी सुविधाएँ उपयोग कर सकते हैं।`);
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  disabled={busyId === u.uid}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  सस्पेंड हटाएँ
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setBanTarget({ uid: u.uid, username: u.username });
                                    setBanDuration('24h');
                                    setBanReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  सस्पेंड करें
                                </button>
                              )}
                              {!isSeller ? (
                                <button
                                  onClick={async () => {
                                    const nextState = !u.isVerifiedBuyer;
                                    await adminSetUserVerifiedBuyer(u.uid, nextState);
                                    if (nextState) {
                                      await logActivityEvent({
                                        type: 'buyer_badge',
                                        username: u.username,
                                        listingTitle: 'वेरिफाइड खरीदार बैज',
                                        isAdmin: false,
                                      });
                                    }
                                    await loadAll();
                                    onMarketplaceChanged();
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-500/30 cursor-pointer"
                                >
                                  {u.isVerifiedBuyer ? 'बैज हटाएँ' : 'बैज दें'}
                                </button>
                              ) : (
                                <button
                                  onClick={async () => {
                                    const nextState = !u.isVerified;
                                    await adminSetUserVerified(u.uid, nextState);
                                    if (nextState) {
                                      await logActivityEvent({
                                        type: 'seller_badge',
                                        username: u.username,
                                        listingTitle: 'वेरिफाइड सेलर बैज',
                                        isAdmin: false,
                                      });
                                    }
                                    await loadAll();
                                    onMarketplaceChanged();
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-200 border border-white/10 cursor-pointer"
                                >
                                  {u.isVerified ? 'बैज हटाएँ' : 'बैज दें'}
                                </button>
                              )}
                              <button
                                onClick={async () => {
                                  const nextState = !u.hasSupportAccess;
                                  await adminSetUserSupportAccess(u.uid, nextState);
                                  if (nextState) {
                                    await logActivityEvent({
                                      type: 'support',
                                      username: u.username,
                                      listingTitle: 'आजीवन सहायता सेवा',
                                      isAdmin: false,
                                    });
                                  }
                                  await loadAll();
                                }}
                                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-200 border border-white/10 cursor-pointer"
                              >
                                {u.hasSupportAccess ? 'सहायता बंद' : 'सहायता चालू'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        };

        return (
          <div className="space-y-6">
            {renderUserTable('buyer', buyerUsers)}
            {renderUserTable('seller', sellerUsers)}
          </div>
        );
      })()}

      {/* SETTINGS TAB */}
      {tab === 'settings' && (
        <>
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">वेबसाइट का नाम (अंग्रेज़ी)</label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                maxLength={40}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-500/70"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">प्राप्तकर्ता का नाम</label>
              <input
                type="text"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                maxLength={60}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-500/70"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              UPI ID (अपने-आप सही राशि वाला QR बनाता है)
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="sunnychauhan@yesfam"
              maxLength={80}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">लिस्टिंग शुल्क (₹)</label>
              <input
                type="number"
                value={listingFee}
                onChange={(e) => setListingFee(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">सेलर बैज (₹)</label>
              <input
                type="number"
                value={verifiedFee}
                onChange={(e) => setVerifiedFee(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">खरीदार बैज (₹)</label>
              <input
                type="number"
                value={verifiedBuyerFee}
                onChange={(e) => setVerifiedBuyerFee(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">बूस्ट शुल्क (₹)</label>
              <input
                type="number"
                value={boostFee}
                onChange={(e) => setBoostFee(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">बूस्ट दिन</label>
              <input
                type="number"
                value={boostDays}
                onChange={(e) => setBoostDays(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">सहायता शुल्क (₹)</label>
              <input
                type="number"
                value={supportFee}
                onChange={(e) => setSupportFee(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              अपना अलग UPI QR इमेज अपलोड करें (वैकल्पिक)
            </label>
            <div className="flex items-center gap-4">
              {customQrDataUrl && (
                <img
                  src={customQrDataUrl}
                  alt="कस्टम QR"
                  className="w-20 h-20 rounded-lg bg-white p-1 object-contain"
                />
              )}
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                QR अपलोड करें
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleQrUpload(e.target.files?.[0])}
                />
              </label>
              {customQrDataUrl && (
                <button
                  type="button"
                  onClick={() => setCustomQrDataUrl('')}
                  className="text-xs text-rose-400 hover:underline cursor-pointer"
                >
                  ऑटो QR उपयोग करें
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">पेमेंट निर्देश</label>
            <textarea
              value={supportNote}
              onChange={(e) => setSupportNote(e.target.value)}
              rows={2}
              maxLength={240}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="px-6 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
          >
            {savingSettings ? 'सेव हो रहा है…' : 'सेटिंग्स सेव करें'}
          </button>
        </form>

        <div className="max-w-2xl mt-6 rounded-2xl bg-[#13161B] border border-rose-500/35 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-rose-300">
                सब रीसेट करें (केवल UPI ID व सेटिंग्स सुरक्षित रहेंगी)
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                इससे सभी <strong>खरीदार (Buyer) और विक्रेता (Seller) के खाते/यूज़रनेम/प्रोफ़ाइल, सभी लिस्टिंग (आईडी), उनके लॉगिन/पासवर्ड, सभी ट्रांज़ैक्शन, पेमेंट स्क्रीनशॉट, सपोर्ट टिकट, एडमिन डील चैट और डायरेक्ट चैट</strong> स्थायी रूप से डिलीट हो जाएँगे। आपकी <strong>UPI ID, QR, फ़ीस सेटिंग्स और एडमिन अकाउंट</strong> बिल्कुल सुरक्षित रहेंगे।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setResetConfirmText('');
              setResetError('');
              setResetOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            सारा डेटा रीसेट करें
          </button>
        </div>
        </>
      )}

      {proofModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setProofModalUrl(null)}
        >
          <button
            onClick={() => setProofModalUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white cursor-pointer"
            aria-label="बंद करें"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={proofModalUrl}
            alt="पेमेंट स्क्रीनशॉट"
            className="max-w-full max-h-[88vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {shotsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setShotsModal(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[90vh] overflow-y-auto bg-[#13161B] border border-white/10 rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-white">
                आईडी के स्क्रीनशॉट ({shotsModal.length})
              </h3>
              <button onClick={() => setShotsModal(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {shotsModal.map((s) => (
                <img
                  key={s.id}
                  src={s.imageData}
                  alt={s.caption || `स्क्रीनशॉट ${s.index + 1}`}
                  className="w-full rounded-lg border border-white/10 object-contain bg-[#0B0D10]"
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#13161B] border border-white/10 p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">भुगतान अस्वीकार करें</h3>
            <p className="text-xs text-zinc-400">
              UTR {rejectTarget.utrNumber} · {formatINR(rejectTarget.amount)} · @{rejectTarget.username}
            </p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              maxLength={240}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                onClick={handleConfirmReject}
                disabled={busyId === rejectTarget.id}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer"
              >
                अस्वीकार करें
              </button>
            </div>
          </div>
        </div>
      )}

      {banTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#13161B] border border-rose-500/30 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <Ban className="w-5 h-5 text-rose-400" />
                  खाता सस्पेंड करें
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  @{banTarget.username} को सस्पेंड करते ही उनकी चैट, खरीद, बिक्री और सभी गतिविधियाँ रुक जाएँगी।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
                aria-label="बंद करें"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-300">कितने समय के लिए सस्पेंड करें?</label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ['24h', '24 घंटे (24hr)'],
                  ['7d', '7 दिन (7 Day)'],
                  ['30d', '1 महीना (30 Day)'],
                  ['permanent', 'स्थायी (हमेशा)'],
                ] as Array<[BanDuration, string]>).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setBanDuration(val)}
                    className={`px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      banDuration === val
                        ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                        : 'bg-[#0B0D10] border-white/10 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                सस्पेंड करने का कारण (यह मैसेज यूज़र को लॉगिन करने पर दिखेगा)
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                rows={3}
                maxLength={240}
                placeholder="उदाहरण: फ़र्ज़ी UTR / पेमेंट स्क्रीनशॉट भेजा गया या धोखाधड़ी की शिकायत…"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-rose-500/70 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="px-4 py-2 rounded-lg text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                disabled={banBusy}
                onClick={async () => {
                  if (!banTarget) return;
                  const finalReason = banReason.trim() || 'नियमों का उल्लंघन करने के कारण खाता सस्पेंड किया गया है।';
                  setBanBusy(true);
                  try {
                    await adminBanUser(banTarget.uid, banDuration, finalReason);
                    const durationText =
                      banDuration === '24h'
                        ? '24 घंटे'
                        : banDuration === '7d'
                        ? '7 दिन'
                        : banDuration === '30d'
                        ? '1 महीना'
                        : 'स्थायी रूप';
                    setStatusMessage(`@${banTarget.username} को ${durationText} के लिए सस्पेंड कर दिया गया है।`);
                    setBanTarget(null);
                    setBanReason('');
                    await loadAll();
                  } finally {
                    setBanBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
              >
                {banBusy ? 'सस्पेंड हो रहा है…' : 'पक्का सस्पेंड करें'}
              </button>
            </div>
          </div>
        </div>
      )}

      {resetOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#13161B] border border-rose-500/40 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  क्या आप पक्का रीसेट करना चाहते हैं?
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  सभी <strong>बायर/सेलर खाते (ID व यूज़रनेम), सभी लिस्टिंग, ट्रांज़ैक्शन, चैट और टिकट</strong> हमेशा के लिए डिलीट हो जाएँगे। आपकी <strong>UPI ID ({settings.upiId})</strong> और <strong>एडमिन अकाउंट</strong> सुरक्षित रहेंगे।
                </p>
              </div>
            </div>

            <div className="text-[11px] text-rose-200/90 bg-rose-500/10 border border-rose-500/25 rounded-lg p-3 leading-relaxed">
              लॉगिन किए हुए सभी यूज़र तुरंत लॉगआउट हो जाएँगे। अगर कोई यूज़र पुराने पासवर्ड से दोबारा लॉगिन करेगा तो उसका पुराना लॉगिन रिकॉर्ड भी अपने-आप डिलीट हो जाएगा।
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                पुष्टि के लिए नीचे बड़े अक्षरों में <strong className="text-rose-300">RESET</strong> लिखें:
              </label>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="RESET"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            {resetError && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg p-2.5">
                {resetError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetOpen(false)}
                className="px-4 py-2 rounded-lg text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                disabled={resetting || resetConfirmText.trim().toUpperCase() !== 'RESET'}
                onClick={async () => {
                  setResetError('');
                  setResetting(true);
                  try {
                    const summary = await adminResetMarketplaceData(currentUser.uid, {
                      resetUsers: true,
                    });
                    setPayments([]);
                    setTickets([]);
                    setListings([]);
                    setUsers((prev) =>
                      prev.filter((u) => u.authMode === 'google_admin' || u.uid === currentUser.uid),
                    );
                    setResetOpen(false);
                    setResetConfirmText('');
                    setStatusMessage(
                      `ऐप पूरी तरह रीसेट हो गया (UPI ID सुरक्षित है): ${summary.users} बायर/सेलर खाते, ${summary.listings} आईडी, ${summary.payments} ट्रांज़ैक्शन, ${summary.tickets} टिकट, ${summary.chats + summary.directChats} चैट और ${summary.ratings} रेटिंग हटाए गए।`,
                    );
                    await loadAll();
                    onMarketplaceChanged();
                  } catch (err) {
                    setResetError(err instanceof Error ? err.message : 'रीसेट करने में समस्या आई।');
                  } finally {
                    setResetting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
              >
                {resetting ? 'डिलीट हो रहा है…' : 'हाँ, सब डिलीट करें'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
