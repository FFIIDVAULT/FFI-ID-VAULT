import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, ImagePlus, KeyRound, Lock, Trash2, X } from 'lucide-react';
import { AdminBadgeIcon } from './VaultBadges';
import { compressImageFile } from '../lib/imageUtils';
import {
  adminCreateListing,
  adminUpdateListingStatus,
  deleteListingByOwnerOrAdmin,
  deleteListingCredentials,
  fetchListingCredentials,
  saveListingCredentials,
} from '../lib/marketplaceService';
import {
  formatINR,
  LIMITS,
  LOGIN_TYPES,
  RANKS,
  SERVERS,
  type Listing,
  type LoginType,
  type RankTier,
  type ServerRegion,
  type UserAccount,
} from '../types/marketplace';

interface AdminListIdPanelProps {
  currentUser: UserAccount;
  listings: Listing[];
  onChanged: () => Promise<void> | void;
}

const MAX_SHOTS = LIMITS.screenshotsMax;

export function AdminListIdPanel({
  currentUser,
  listings,
  onChanged,
}: AdminListIdPanelProps) {
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('70');
  const [brRank, setBrRank] = useState<RankTier>('Heroic');
  const [csRank, setCsRank] = useState<RankTier>('Heroic');
  const [likes, setLikes] = useState('15000');
  const [price, setPrice] = useState('');
  const [server, setServer] = useState<ServerRegion>('India');
  const [description, setDescription] = useState('');

  // Private admin-only login credentials (auto-sent to buyer's private deal chat on approval)
  const [loginType, setLoginType] = useState<LoginType>('Google');
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryTwoFactorCode, setRecoveryTwoFactorCode] = useState('');
  const [recoveryNote, setRecoveryNote] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);

  const [slots, setSlots] = useState<string[]>(() => Array(MAX_SHOTS).fill(''));
  const [coverThumb, setCoverThumb] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Credential presence map & edit modal for existing Admin IDs
  const [savedCredIds, setSavedCredIds] = useState<Record<string, boolean>>({});
  const [credModalTarget, setCredModalTarget] = useState<Listing | null>(null);
  const [editLoginType, setEditLoginType] = useState<LoginType>('Google');
  const [editLoginId, setEditLoginId] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editTwoFactorCode, setEditTwoFactorCode] = useState('');
  const [editRecoveryEmail, setEditRecoveryEmail] = useState('');
  const [editRecoveryPassword, setEditRecoveryPassword] = useState('');
  const [editRecoveryTwoFactorCode, setEditRecoveryTwoFactorCode] = useState('');
  const [editRecovery, setEditRecovery] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [showEditRecoveryPassword, setShowEditRecoveryPassword] = useState(false);
  const [loadingCred, setLoadingCred] = useState(false);
  const [savingCred, setSavingCred] = useState(false);
  const [credError, setCredError] = useState('');

  const filledCount = slots.filter(Boolean).length;
  const adminListings = listings.filter((l) => l.isAdminListing);
  const adminListingIdsKey = adminListings.map((l) => l.id).join(',');

  useEffect(() => {
    let active = true;
    const loadStatuses = async () => {
      if (adminListings.length === 0) {
        if (active) setSavedCredIds({});
        return;
      }
      const entries = await Promise.all(
        adminListings.map(async (item) => {
          const cred = await fetchListingCredentials(item.id);
          return [item.id, Boolean(cred)] as const;
        }),
      );
      if (active) {
        setSavedCredIds(Object.fromEntries(entries));
      }
    };
    loadStatuses();
    return () => {
      active = false;
    };
  }, [adminListingIdsKey]);

  const handleOpenCredModal = async (item: Listing) => {
    setCredModalTarget(item);
    setCredError('');
    setShowEditPassword(false);
    setShowEditRecoveryPassword(false);
    setLoadingCred(true);
    try {
      const existing = await fetchListingCredentials(item.id);
      if (existing) {
        setEditLoginType(existing.loginType);
        setEditLoginId(existing.loginId);
        setEditPassword(existing.password);
        setEditTwoFactorCode(existing.twoFactorCode || '');
        setEditRecoveryEmail(existing.recoveryEmail || '');
        setEditRecoveryPassword(existing.recoveryPassword || '');
        setEditRecoveryTwoFactorCode(existing.recoveryTwoFactorCode || '');
        setEditRecovery(existing.recoveryNote || '');
      } else {
        setEditLoginType('Google');
        setEditLoginId('');
        setEditPassword('');
        setEditTwoFactorCode('');
        setEditRecoveryEmail('');
        setEditRecoveryPassword('');
        setEditRecoveryTwoFactorCode('');
        setEditRecovery('');
      }
    } finally {
      setLoadingCred(false);
    }
  };

  const handleSaveCredModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credModalTarget) return;
    setCredError('');
    if (!editLoginId.trim() || !editPassword.trim()) {
      setCredError('कृपया लॉगिन ID/ईमेल और पासवर्ड दोनों भरें।');
      return;
    }
    setSavingCred(true);
    try {
      await saveListingCredentials(credModalTarget.id, {
        loginType: editLoginType,
        loginId: editLoginId.trim(),
        password: editPassword.trim(),
        twoFactorCode: editTwoFactorCode.trim(),
        recoveryEmail: editRecoveryEmail.trim(),
        recoveryPassword: editRecoveryPassword.trim(),
        recoveryTwoFactorCode: editRecoveryTwoFactorCode.trim(),
        recoveryNote: editRecovery.trim(),
      });
      setSavedCredIds((prev) => ({ ...prev, [credModalTarget.id]: true }));
      setSuccess(`"${credModalTarget.title}" का प्राइवेट लॉगिन व पासवर्ड सुरक्षित सेव हो गया है।`);
      setCredModalTarget(null);
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'लॉगिन जानकारी सेव नहीं हो सकी।');
    } finally {
      setSavingCred(false);
    }
  };

  const handleDeleteCredModal = async () => {
    if (!credModalTarget) return;
    setSavingCred(true);
    try {
      await deleteListingCredentials(credModalTarget.id);
      setSavedCredIds((prev) => ({ ...prev, [credModalTarget.id]: false }));
      setCredModalTarget(null);
    } finally {
      setSavingCred(false);
    }
  };

  const handleSlotUpload = async (slotIndex: number, file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploadingSlot(slotIndex);
    try {
      const fullShot = await compressImageFile(file, 960, 0.68, 280000);
      setSlots((prev) => {
        const next = [...prev];
        next[slotIndex] = fullShot;
        return next;
      });
      if (slotIndex === 0 || !coverThumb) {
        const thumb = await compressImageFile(file, 520, 0.62, 160000);
        setCoverThumb(thumb);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'फ़ोटो अपलोड नहीं हो सका।');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleClearSlot = (slotIndex: number) => {
    setSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = '';
      if (slotIndex === 0 && !next.some(Boolean)) {
        setCoverThumb('');
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanTitle = title.trim();
    if (cleanTitle.length < LIMITS.titleMin) {
      setError('कृपया कम से कम 4 अक्षरों का आईडी नाम लिखें।');
      return;
    }
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum < 1) {
      setError('कृपया सही कीमत (₹) लिखें।');
      return;
    }
    const shots = slots.filter(Boolean);
    if (shots.length < 1) {
      setError('कृपया कम से कम 1 स्क्रीनशॉट अपलोड करें।');
      return;
    }
    if ((loginId.trim() && !loginPassword.trim()) || (!loginId.trim() && loginPassword.trim())) {
      setError('यदि लॉगिन विवरण जोड़ रहे हैं तो लॉगिन ID और पासवर्ड दोनों भरें।');
      return;
    }

    setSubmitting(true);
    try {
      const hasCreds = Boolean(loginId.trim() && loginPassword.trim());
      await adminCreateListing({
        adminUid: currentUser.uid,
        adminUsername: currentUser.username,
        title: cleanTitle,
        level: Math.min(100, Math.max(1, Number(level) || 1)),
        brRank,
        csRank,
        likes: Math.max(0, Number(likes) || 0),
        price: Math.round(priceNum),
        server,
        description,
        coverThumb: coverThumb || shots[0],
        screenshots: shots,
        credentials: hasCreds
          ? {
              loginType,
              loginId: loginId.trim(),
              password: loginPassword.trim(),
              twoFactorCode: twoFactorCode.trim(),
              recoveryEmail: recoveryEmail.trim(),
              recoveryPassword: recoveryPassword.trim(),
              recoveryTwoFactorCode: recoveryTwoFactorCode.trim(),
              recoveryNote: recoveryNote.trim(),
            }
          : undefined,
      });

      setTitle('');
      setPrice('');
      setDescription('');
      setLoginId('');
      setLoginPassword('');
      setTwoFactorCode('');
      setRecoveryEmail('');
      setRecoveryPassword('');
      setRecoveryTwoFactorCode('');
      setRecoveryNote('');
      setSlots(Array(MAX_SHOTS).fill(''));
      setCoverThumb('');
      setSuccess(
        hasCreds
          ? `"${cleanTitle}" सबसे ऊपर लाइव है और इसका लॉगिन/पासवर्ड सुरक्षित सेव है — पेमेंट अप्रूव होते ही बायर की एडमिन चैट में अपने-आप चला जाएगा!`
          : `"${cleanTitle}" अब बाज़ार में सबसे ऊपर और "एडमिन से खरीदें" सेक्शन में लाइव है!`,
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'एडमिन आईडी लाइव नहीं हो सकी।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#13161B] border border-emerald-500/25 p-6 sm:p-7 space-y-6"
      >
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-black/70 border border-red-500/35 px-1.5 py-1 flex items-center justify-center shrink-0">
            <AdminBadgeIcon className="w-24 h-11" alt="Admin Verified" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              नई एडमिन आईडी डालें (मुफ़्त · सबसे ऊपर)
            </h2>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              यहाँ से डाली गई हर आईडी तुरंत लाइव हो जाती है, <strong>हमेशा सबसे ऊपर (बूस्टेड आईडी से भी ऊपर)</strong> दिखती है और अलग से <strong>एडमिन से खरीदें</strong> सेक्शन में जाती है।
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">आईडी का नाम</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="उदा. Level 78 Grandmaster Max Evo Account"
              maxLength={LIMITS.titleMax}
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/70"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">कीमत (₹)</label>
            <input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="उदा. 2499"
              min={1}
              max={5000000}
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/70"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">लेवल</label>
            <input
              type="number"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              min={1}
              max={100}
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/70"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">BR रैंक</label>
            <select
              value={brRank}
              onChange={(e) => setBrRank(e.target.value as RankTier)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/70"
            >
              {RANKS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">CS रैंक</label>
            <select
              value={csRank}
              onChange={(e) => setCsRank(e.target.value as RankTier)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/70"
            >
              {RANKS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">लाइक</label>
            <input
              type="number"
              value={likes}
              onChange={(e) => setLikes(e.target.value)}
              min={0}
              max={10000000}
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/70"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">सर्वर</label>
            <select
              value={server}
              onChange={(e) => setServer(e.target.value as ServerRegion)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/70"
            >
              {SERVERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">आईडी का पूरा विवरण</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={LIMITS.descriptionMax}
              placeholder="बंडल, इवो गन, बाइंडिंग (Facebook/Google/VK), आदि लिखें…"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/70"
            />
          </div>
        </div>

        {/* Strictly Admin-Only Private Login & Password Vault */}
        <div className="rounded-xl bg-[#0E1115] border border-amber-500/30 p-4 sm:p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-300">
                प्राइवेट लॉगिन व पासवर्ड (पेमेंट स्वीकार होते ही बायर की एडमिन चैट में अपने-आप जाएगा)
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                यह जानकारी बाज़ार में किसी को नहीं दिखती — केवल एडमिन के पास सुरक्षित रहती है। जब कोई बायर यह आईडी खरीदकर पेमेंट भेजेगा और आप अप्रूव करेंगे, तब यह सीधे उसकी प्राइवेट चैट में चली जाएगी।
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-300 mb-1">लॉगिन प्रकार</label>
              <select
                value={loginType}
                onChange={(e) => setLoginType(e.target.value as LoginType)}
                className="w-full px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-500/70"
              >
                {LOGIN_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-300 mb-1">लॉगिन ID / ईमेल / फ़ोन</label>
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                maxLength={160}
                placeholder="उदा. id@gmail.com या नंबर"
                className="w-full px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-300 mb-1">पासवर्ड</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  maxLength={160}
                  placeholder="आईडी पासवर्ड लिखें"
                  className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label="पासवर्ड दिखाएँ या छुपाएँ"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
              2FA कोड / बैकअप कोड (वैकल्पिक — मुख्य लॉगिन का)
            </label>
            <input
              type="text"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value)}
              maxLength={200}
              placeholder="उदा. 123456 या बैकअप कोड"
              className="w-full px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <p className="text-[11px] font-semibold text-amber-300/90">
              रिकवरी Gmail जानकारी (वैकल्पिक)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                  रिकवरी Gmail
                </label>
                <input
                  type="text"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  maxLength={160}
                  placeholder="recovery@gmail.com"
                  className="w-full px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                  रिकवरी Gmail पासवर्ड
                </label>
                <div className="relative">
                  <input
                    type={showRecoveryPassword ? 'text' : 'password'}
                    value={recoveryPassword}
                    onChange={(e) => setRecoveryPassword(e.target.value)}
                    maxLength={160}
                    placeholder="रिकवरी पासवर्ड"
                    className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRecoveryPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="रिकवरी पासवर्ड दिखाएँ या छुपाएँ"
                  >
                    {showRecoveryPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                  रिकवरी Gmail 2FA / बैकअप कोड
                </label>
                <input
                  type="text"
                  value={recoveryTwoFactorCode}
                  onChange={(e) => setRecoveryTwoFactorCode(e.target.value)}
                  maxLength={200}
                  placeholder="उदा. 654321 या बैकअप कोड"
                  className="w-full px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
              अतिरिक्त नोट (वैकल्पिक)
            </label>
            <input
              type="text"
              value={recoveryNote}
              onChange={(e) => setRecoveryNote(e.target.value)}
              maxLength={300}
              placeholder="वैकल्पिक नोट…"
              className="w-full px-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-zinc-300">
              स्क्रीनशॉट (कम से कम 1 ज़रूरी, अधिकतम {MAX_SHOTS})
            </p>
            <span className="text-xs font-mono text-emerald-400 tabular-nums">
              {filledCount}/{MAX_SHOTS} फ़ोटो
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {slots.map((src, idx) => (
              <div
                key={idx}
                className="relative aspect-[4/3] rounded-xl bg-[#0B0D10] border border-dashed border-white/15 overflow-hidden flex items-center justify-center"
              >
                {src ? (
                  <>
                    <img src={src} alt={`फ़ोटो ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleClearSlot(idx)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                      aria-label={`फ़ोटो ${idx + 1} हटाएँ`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <label className="w-full h-full flex flex-col items-center justify-center gap-1 p-2 text-center cursor-pointer hover:bg-white/[0.03] transition-colors">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleSlotUpload(idx, f);
                      }}
                    />
                    <ImagePlus className="w-4 h-4 text-zinc-500" />
                    <span className="text-[11px] font-medium text-zinc-300">
                      {uploadingSlot === idx ? 'लोड…' : `फ़ोटो ${idx + 1}`}
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      {idx === 0 ? 'ज़रूरी' : 'वैकल्पिक'}
                    </span>
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg p-3">
            {error}
          </p>
        )}

        {success && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || uploadingSlot !== null}
          className="px-6 py-3 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-sm hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting ? 'लाइव हो रही है…' : 'एडमिन आईडी अभी लाइव करें (सबसे ऊपर दिखेगी)'}
        </button>
      </form>

      {/* Existing Admin Listings */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl font-bold text-white">
            आपकी डाली हुई एडमिन आईडी ({adminListings.length})
          </h3>
        </div>

        {adminListings.length === 0 ? (
          <div className="rounded-xl bg-[#13161B] border border-white/10 p-8 text-center text-xs text-zinc-400">
            अभी कोई एडमिन आईडी नहीं डाली गई है। ऊपर के फ़ॉर्म से पहली आईडी लाइव करें।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {adminListings.map((item) => {
              const hasSavedCred = Boolean(savedCredIds[item.id]);
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#13161B] border border-emerald-500/25 p-4 flex gap-4"
                >
                  {item.coverThumb && (
                    <img
                      src={item.coverThumb}
                      alt={item.title}
                      className="w-24 h-20 rounded-lg object-cover shrink-0 bg-[#0B0D10]"
                    />
                  )}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <AdminBadgeIcon className="w-16 h-[30px]" alt="Admin Verified" />
                          <h4 className="text-sm font-semibold text-white truncate">{item.title}</h4>
                        </div>
                        <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums shrink-0">
                          {formatINR(item.price)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                        लेवल {item.level} · {item.brRank} · {item.server} ·{' '}
                        <span className={item.status === 'active' ? 'text-emerald-400' : 'text-sky-400'}>
                          {item.status === 'active' ? 'लाइव (सबसे ऊपर)' : item.status === 'sold' ? 'बिक चुकी' : item.status}
                        </span>
                      </p>
                      <p className={`text-[11px] mt-1 font-medium ${hasSavedCred ? 'text-emerald-400' : 'text-amber-300'}`}>
                        {hasSavedCred
                          ? '✓ लॉगिन/पासवर्ड सेव है (अप्रूव होते ही चैट में जाएगा)'
                          : '⚠ लॉगिन/पासवर्ड अभी नहीं जोड़ा गया है'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenCredModal(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-medium text-amber-200 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {hasSavedCred ? 'लॉगिन/पासवर्ड देखें' : 'लॉगिन/पासवर्ड जोड़ें'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateListingStatus(
                            item.id,
                            item.status === 'active' ? 'sold' : 'active',
                          );
                          await onChanged();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 cursor-pointer"
                      >
                        {item.status === 'active' ? 'बिक चुकी' : 'वापस लाइव'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteListingByOwnerOrAdmin(item.id);
                          await onChanged();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        हटाएँ
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Private Credentials Edit Modal */}
      {credModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCredModal}
            className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-[#13161B] border border-amber-500/35 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-amber-400" />
                  प्राइवेट लॉगिन व पासवर्ड
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 truncate max-w-[300px]">
                  {credModalTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredModalTarget(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingCred ? (
              <p className="text-xs text-zinc-400 py-6 text-center">लोड हो रहा है…</p>
            ) : (
              <>
                <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5 leading-relaxed">
                  यह डेटा केवल आपको दिखेगा। पेमेंट अप्रूव करते ही यह अपने-आप बायर की प्राइवेट एडमिन डील चैट में चला जाएगा।
                </p>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">लॉगिन प्रकार</label>
                  <select
                    value={editLoginType}
                    onChange={(e) => setEditLoginType(e.target.value as LoginType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                  >
                    {LOGIN_TYPES.map((lt) => (
                      <option key={lt} value={lt}>
                        {lt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">लॉगिन ID / ईमेल / फ़ोन</label>
                  <input
                    type="text"
                    value={editLoginId}
                    onChange={(e) => setEditLoginId(e.target.value)}
                    maxLength={160}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">पासवर्ड</label>
                  <div className="relative">
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      maxLength={160}
                      required
                      className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      {showEditPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">2FA कोड / बैकअप कोड (वैकल्पिक)</label>
                  <input
                    type="text"
                    value={editTwoFactorCode}
                    onChange={(e) => setEditTwoFactorCode(e.target.value)}
                    maxLength={200}
                    placeholder="उदा. 123456 या बैकअप कोड"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                  />
                </div>

                <div className="pt-3 border-t border-white/10 space-y-3">
                  <p className="text-[11px] font-semibold text-amber-300/90">
                    रिकवरी Gmail जानकारी (वैकल्पिक)
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">रिकवरी Gmail</label>
                    <input
                      type="text"
                      value={editRecoveryEmail}
                      onChange={(e) => setEditRecoveryEmail(e.target.value)}
                      maxLength={160}
                      placeholder="recovery@gmail.com"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">रिकवरी Gmail पासवर्ड</label>
                    <div className="relative">
                      <input
                        type={showEditRecoveryPassword ? 'text' : 'password'}
                        value={editRecoveryPassword}
                        onChange={(e) => setEditRecoveryPassword(e.target.value)}
                        maxLength={160}
                        placeholder="रिकवरी पासवर्ड"
                        className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditRecoveryPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {showEditRecoveryPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">रिकवरी Gmail 2FA / बैकअप कोड</label>
                    <input
                      type="text"
                      value={editRecoveryTwoFactorCode}
                      onChange={(e) => setEditRecoveryTwoFactorCode(e.target.value)}
                      maxLength={200}
                      placeholder="उदा. 654321 या बैकअप कोड"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">अतिरिक्त नोट (वैकल्पिक)</label>
                  <input
                    type="text"
                    value={editRecovery}
                    onChange={(e) => setEditRecovery(e.target.value)}
                    maxLength={300}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                  />
                </div>

                {credError && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5">
                    {credError}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2">
                  {savedCredIds[credModalTarget.id] ? (
                    <button
                      type="button"
                      disabled={savingCred}
                      onClick={handleDeleteCredModal}
                      className="text-xs text-rose-400 hover:underline cursor-pointer"
                    >
                      हटाएँ
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCredModalTarget(null)}
                      className="px-4 py-2 rounded-lg text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
                    >
                      रद्द करें
                    </button>
                    <button
                      type="submit"
                      disabled={savingCred}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savingCred ? 'सेव हो रहा है…' : 'सेव करें'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
