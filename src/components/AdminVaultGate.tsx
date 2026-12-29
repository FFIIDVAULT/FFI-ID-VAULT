import { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import type { UserAccount } from '../types/marketplace';

interface AdminVaultGateProps {
  currentUser: UserAccount | null;
  onAdminAuthenticated: () => Promise<void>;
  children: React.ReactNode;
}

export function AdminVaultGate({
  currentUser,
  onAdminAuthenticated,
  children,
}: AdminVaultGateProps) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isVerifiedOwnerAdmin =
    Boolean(currentUser?.isAdmin) &&
    auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    Boolean(auth.currentUser?.emailVerified);

  if (isVerifiedOwnerAdmin) {
    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            onClick={async () => {
              await signOut(auth);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-amber-400" />
            एडमिन लॉगआउट
          </button>
        </div>
        {children}
      </div>
    );
  }

  const handleGoogleAdminLogin = async () => {
    setError('');
    setLoading(true);
    try {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, googleProvider);
      const email = (cred.user.email || '').toLowerCase();

      if (email !== ADMIN_EMAIL.toLowerCase() || !cred.user.emailVerified) {
        await signOut(auth);
        setError('यह Gmail खाता अधिकृत नहीं है। एडमिन पैनल केवल मुख्य ओनर Gmail से ही खुलता है।');
        setLoading(false);
        return;
      }

      // Ensure the fresh verified ID token is ready for Firestore before mounting AdminPanelView
      await cred.user.getIdToken(true);
      await onAdminAuthenticated();
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('लॉगिन विंडो बंद हो गई। कृपया दोबारा प्रयास करें।');
      } else if (code === 'auth/popup-blocked') {
        setError('ब्राउज़र ने पॉपअप रोक दिया है। कृपया पॉपअप अनुमति देकर दोबारा कोशिश करें।');
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          'इस वेबसाइट डोमेन को Firebase Console → Authentication → Settings → Authorized domains में एक बार जोड़ें।',
        );
      } else {
        setError('एडमिन लॉगिन पूरा नहीं हो सका। कृपया दोबारा प्रयास करें।');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10">
      <div className="rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-6 text-center">
        <div className="space-y-2">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-amber-400" />
          </div>
          <h1 className="font-display text-3xl font-bold text-white">एडमिन पैनल</h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            यह पैनल केवल अधिकृत ओनर Gmail खाते से ही खुलता है। किसी अन्य खाते से एक्सेस नहीं मिलेगा।
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>कोई PIN या पासवर्ड सेव करने की ज़रूरत नहीं</span>
        </div>

        {error && (
          <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg p-3 leading-relaxed">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleGoogleAdminLogin}
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          {loading ? 'लॉगिन हो रहा है…' : 'Google से एडमिन लॉगिन करें'}
        </button>
      </div>
    </div>
  );
}
