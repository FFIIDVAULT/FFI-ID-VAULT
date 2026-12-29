import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { X, AlertTriangle, ShoppingBag, Store } from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  normalizeUsername,
  usernameToInternalEmail,
} from '../lib/firebase';
import { checkUsernameTaken, createUsernameProfile, fetchUserAccount } from '../lib/marketplaceService';
import { LIMITS, USERNAME_REGEX, type AccountRole } from '../types/marketplace';

import { VaultLogo } from './VaultBadges';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  inline?: boolean;
  brandName?: string;
  notice?: string;
  onOpenAdmin?: () => void;
  onClose: () => void;
  onSuccess: (info?: {
    mode: 'login' | 'signup';
    username: string;
    accountRole: AccountRole;
    password?: string;
  }) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  inline = false,
  brandName = 'FFI ID VAULT',
  notice,
  onOpenAdmin,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [accountRole, setAccountRole] = useState<AccountRole>('buyer');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open && !inline) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = normalizeUsername(username);

    if (clean.length < LIMITS.usernameMin || clean.length > LIMITS.usernameMax) {
      setError(`यूज़रनेम ${LIMITS.usernameMin} से ${LIMITS.usernameMax} अक्षरों का होना चाहिए।`);
      return;
    }
    if (!USERNAME_REGEX.test(clean)) {
      setError('यूज़रनेम में केवल अंग्रेज़ी अक्षर, अंक और अंडरस्कोर (_) लिखें।');
      return;
    }
    if (password.length < 6) {
      setError('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('दोनों पासवर्ड एक जैसे नहीं हैं।');
      return;
    }

    setLoading(true);
    try {
      const email = usernameToInternalEmail(clean);
      let resolvedRole: AccountRole = accountRole;
      let resolvedUsername = clean;
      if (mode === 'signup') {
        const taken = await checkUsernameTaken(clean);
        if (taken) {
          setError('यह यूज़रनेम पहले से उपयोग में है। कृपया दूसरा चुनें।');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await createUsernameProfile(cred.user.uid, clean, accountRole);
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        const acc = await fetchUserAccount(cred.user.uid, cred.user.email, cred.user.emailVerified);
        const isOwnerAdmin =
          (cred.user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() && cred.user.emailVerified;
        if (!acc && !isOwnerAdmin) {
          // Account was deleted by Admin Reset — permanently delete its orphaned Firebase Auth login record too
          await deleteUser(cred.user).catch(() => signOut(auth).catch(() => {}));
          setError(
            'यह खाता एडमिन द्वारा रीसेट/डिलीट किया जा चुका था। पुराना लॉगिन रिकॉर्ड अब पूरी तरह हट गया है — अब आप इसी या नए यूज़रनेम से नया खाता बना सकते हैं।',
          );
          setMode('signup');
          setLoading(false);
          return;
        }
        if (acc) {
          resolvedRole = acc.accountRole === 'seller' ? 'seller' : 'buyer';
          resolvedUsername = acc.username || clean;
        }
      }
      const submittedPassword = mode === 'signup' ? password : undefined;
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setAccountRole('buyer');
      onSuccess({
        mode,
        username: resolvedUsername,
        accountRole: resolvedRole,
        password: submittedPassword,
      });
      if (!inline) onClose();
    } catch (err: unknown) {
      const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'यूज़रनेम/पासवर्ड लॉगिन चालू करने के लिए Firebase Console में Authentication → Sign-in method → Email/Password को एक बार Enable करें।',
        );
      } else if (code === 'auth/email-already-in-use') {
        const stillClaimed = await checkUsernameTaken(clean);
        if (!stillClaimed) {
          setError(
            'यह यूज़रनेम एडमिन रीसेट से हटाया गया था। एक बार लॉगिन टैब में इसका पुराना पासवर्ड डालें — पुराना लॉगिन अपने-आप डिलीट हो जाएगा, फिर आप नया खाता बना सकते हैं (या नया यूज़रनेम चुनें)।',
          );
        } else {
          setError('यह यूज़रनेम पहले से बना हुआ है। कृपया लॉगिन करें।');
        }
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('यूज़रनेम या पासवर्ड गलत है।');
      } else if (code === 'auth/too-many-requests') {
        setError('बहुत बार प्रयास हुआ है। कृपया थोड़ी देर बाद कोशिश करें।');
      } else {
        setError(err instanceof Error ? err.message : 'लॉगिन नहीं हो सका। कृपया दोबारा प्रयास करें।');
      }
    } finally {
      setLoading(false);
    }
  };

  const card = (
    <div className="w-full max-w-md rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-7 shadow-2xl">
      {inline && (
        <div className="flex flex-col items-center text-center mb-5 space-y-1">
          <VaultLogo className="w-24 h-20" alt={brandName} />
          <span className="font-display text-3xl font-bold tracking-wider text-white">
            {brandName}
          </span>
          <span className="text-[11px] text-zinc-400">फ्री फायर आईडी मार्केटप्लेस</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-4 mb-5">
        <div className={inline ? 'w-full text-center' : ''}>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            {mode === 'login' ? 'लॉगिन करें' : 'नया खाता बनाएँ'}
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            आपका डेटा क्लाउड में सुरक्षित है — ब्राउज़र हिस्ट्री हटाने पर भी कुछ डिलीट नहीं होगा।
          </p>
        </div>
        {!inline && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="बंद करें"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

        {notice && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 leading-relaxed">
            {notice}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B0D10] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'login' ? 'bg-[#1D222A] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            लॉगिन
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'signup' ? 'bg-[#1D222A] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            साइन अप
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-2">
                खाता प्रकार चुनें
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAccountRole('buyer')}
                  aria-pressed={accountRole === 'buyer'}
                  className={`flex flex-col items-start gap-1.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    accountRole === 'buyer'
                      ? 'bg-amber-500/15 border-amber-500 text-white shadow-sm'
                      : 'bg-[#0B0D10] border-white/10 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                  }`}
                >
                  <ShoppingBag
                    className={`w-4 h-4 ${accountRole === 'buyer' ? 'text-amber-400' : 'text-zinc-500'}`}
                  />
                  <div>
                    <p className="text-xs font-semibold leading-tight">खरीदार (Buyer)</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      आईडी खरीदने के लिए
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRole('seller')}
                  aria-pressed={accountRole === 'seller'}
                  className={`flex flex-col items-start gap-1.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    accountRole === 'seller'
                      ? 'bg-amber-500/15 border-amber-500 text-white shadow-sm'
                      : 'bg-[#0B0D10] border-white/10 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                  }`}
                >
                  <Store
                    className={`w-4 h-4 ${accountRole === 'seller' ? 'text-amber-400' : 'text-zinc-500'}`}
                  />
                  <div>
                    <p className="text-xs font-semibold leading-tight">विक्रेता (Seller)</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      आईडी बेचने के लिए
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">यूज़रनेम</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              placeholder="उदा. rohan_ff"
              autoComplete="username"
              minLength={3}
              maxLength={24}
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">पासवर्ड</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="कम से कम 6 अक्षर"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          {mode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  पासवर्ड दोबारा लिखें
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="वही पासवर्ड फिर लिखें"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
                />
              </div>

              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-200/90 leading-relaxed">
                  कृपया अपना पासवर्ड याद रखें या सुरक्षित लिख लें — यहाँ पासवर्ड रीसेट की सुविधा नहीं है।
                </p>
              </div>
            </>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading
              ? mode === 'login'
                ? 'लॉगिन हो रहा है…'
                : 'खाता बन रहा है…'
              : mode === 'login'
              ? 'लॉगिन करें'
              : 'खाता बनाएँ'}
          </button>
        </form>

        {inline && onOpenAdmin && (
          <div className="mt-5 pt-4 border-t border-white/10 text-center">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-xs text-amber-400/80 hover:text-amber-300 transition-colors cursor-pointer"
            >
              एडमिन पैनल लॉगिन
            </button>
          </div>
        )}
    </div>
  );

  if (inline) {
    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#F1F3F5] flex items-center justify-center p-4">
        {card}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? 'लॉगिन' : 'नया खाता'}
    >
      {card}
    </div>
  );
}
