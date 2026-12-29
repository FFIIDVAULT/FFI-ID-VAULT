import { useEffect, useState } from 'react';
import { X, ShieldCheck, Download, Check, Eye, EyeOff } from 'lucide-react';
import { VaultLogo } from './VaultBadges';
import { downloadWelcomeLetterPdf } from '../lib/welcomeLetterPdf';
import type { AccountRole } from '../types/marketplace';

export interface WelcomeLetterData {
  mode: 'login' | 'signup';
  username: string;
  accountRole?: AccountRole;
  /** Passed strictly in memory on signup only — never persisted or passed on login. */
  password?: string;
}

interface WelcomeLetterModalProps {
  data: WelcomeLetterData | null;
  brandName: string;
  onClose: () => void;
}

export function WelcomeLetterModal({ data, brandName, onClose }: WelcomeLetterModalProps) {
  const [visible, setVisible] = useState(false);
  const [showPassword, setShowPassword] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    if (!data) {
      setVisible(false);
      setDownloadingPdf(false);
      setPdfDownloaded(false);
      setPdfError('');
      setShowPassword(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setVisible(true));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [data, onClose]);

  if (!data) return null;

  const isSignup = data.mode === 'signup';
  const signupPassword = isSignup && data.password ? data.password : '';
  const roleText = data.accountRole === 'seller' ? 'विक्रेता (Seller)' : 'खरीदार (Buyer)';
  const todayLabel = new Date().toLocaleDateString('hi-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleDownloadPdf = async () => {
    if (!signupPassword || downloadingPdf) return;
    setPdfError('');
    setDownloadingPdf(true);
    try {
      await downloadWelcomeLetterPdf({
        brandName,
        username: data.username,
        password: signupPassword,
        accountRole: data.accountRole,
      });
      setPdfDownloaded(true);
      window.setTimeout(() => setPdfDownloaded(false), 3000);
    } catch {
      setPdfError('PDF डाउनलोड नहीं हो सकी। कृपया दोबारा प्रयास करें या स्क्रीनशॉट ले लें।');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm transition-opacity duration-200 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={isSignup ? 'विशेष स्वागत पत्र' : 'फिर से स्वागत पत्र'}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-lg rounded-2xl bg-[#13161B] border border-amber-500/35 shadow-2xl overflow-hidden transition-all duration-300 ${
          visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.98]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle warm gold envelope hairline along the top */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-amber-600/30 via-amber-400 to-amber-600/30"
        />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          aria-label="पत्र बंद करें"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Official letterhead */}
          <div className="flex items-center gap-3.5 pr-8">
            <VaultLogo className="w-16 h-14 shrink-0" alt={brandName} />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-amber-300/90 tracking-wide">
                {isSignup ? 'आधिकारिक स्वागत पत्र' : 'विशेष संदेश · Welcome Back'}
                <span aria-hidden="true" className="mx-1.5 text-zinc-600">·</span>
                <span className="text-zinc-400">{todayLabel}</span>
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-white leading-tight mt-0.5 break-words">
                {isSignup ? 'स्वागत है, ' : 'फिर से स्वागत है, '}
                <span className="text-amber-400">@{data.username}</span>!
              </h2>
            </div>
          </div>

          <div className="h-px w-full bg-white/10" />

          {/* Letter body */}
          <div className="space-y-4 text-sm text-zinc-200 leading-relaxed">
            <p className="text-zinc-300">
              प्रिय <strong className="text-white font-semibold">@{data.username}</strong>,
            </p>

            {isSignup ? (
              <>
                <p>
                  <strong className="text-white font-semibold">{brandName}</strong> परिवार में आपका हार्दिक स्वागत है! आपका{' '}
                  <strong className="text-amber-300 font-semibold">{roleText}</strong> खाता सफलतापूर्वक तैयार हो गया है और अब आप पूरी तरह सुरक्षित मार्केटप्लेस से जुड़ चुके हैं।
                </p>
                <p className="text-zinc-300">
                  यहाँ हर डील <strong className="text-emerald-300 font-medium">100% Safe and Trusted by Admin</strong> प्रक्रिया के तहत होती है — पेमेंट जाँच और आईडी हैंडओवर दोनों सीधे एडमिन की निगरानी में पूरे किए जाते हैं।
                </p>
                <p className="text-zinc-400 text-[13px]">
                  एक ज़रूरी अनुरोध: कृपया अपना पासवर्ड सुरक्षित रखें या इसका स्क्रीनशॉट ले लें और किसी भी अनजान व्यक्ति से साझा न करें।
                </p>

                {signupPassword && (
                  <div className="rounded-xl bg-[#0B0D10] border border-amber-500/25 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-300">
                        आपके नए खाते की जानकारी (सुरक्षित रखें)
                      </span>
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        disabled={downloadingPdf}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-semibold text-amber-200 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {pdfDownloaded ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            PDF डाउनलोड हो गई
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            {downloadingPdf ? 'PDF बन रही है…' : 'PDF डाउनलोड करें'}
                          </>
                        )}
                      </button>
                    </div>
                    <div className="h-px w-full bg-white/10" />
                    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs sm:text-sm items-center">
                      <span className="text-zinc-400">यूज़रनेम:</span>
                      <span className="font-mono font-semibold text-white break-all">
                        @{data.username}
                      </span>
                      <span className="text-zinc-400">पासवर्ड:</span>
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="font-mono font-semibold text-amber-300 break-all">
                          {showPassword ? signupPassword : '•'.repeat(Math.min(signupPassword.length, 16))}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="p-1 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
                          aria-label={showPassword ? 'पासवर्ड छुपाएँ' : 'पासवर्ड दिखाएँ'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    {pdfError && (
                      <p className="text-[11px] text-rose-300 pt-1">{pdfError}</p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <p>
                  <strong className="text-white font-semibold">{brandName}</strong> पर वापस आने के लिए आपका दिल से धन्यवाद! आपका{' '}
                  <strong className="text-amber-300 font-semibold">{roleText}</strong> खाता सुरक्षित रूप से खुल गया है।
                </p>
                <p className="text-zinc-300">
                  आप तुरंत नई वेरिफाइड आईडी देख सकते हैं, अपने डील चैट जाँच सकते हैं और निश्चिंत होकर खरीद-बिक्री जारी रख सकते हैं — हमारी टीम हर डील में आपके साथ है।
                </p>
                <p className="text-zinc-400 text-[13px]">
                  यह हमेशा सुनिश्चित करें कि आप केवल आधिकारिक एडमिन डील प्रक्रिया के ज़रिए ही भुगतान करें।
                </p>
              </>
            )}
          </div>

          <div className="h-px w-full bg-white/10" />

          {/* Signature & primary action */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-zinc-400">
                {isSignup ? 'शुभकामनाओं सहित,' : 'सादर,'}
              </p>
              <p className="text-sm font-semibold text-white">
                आधिकारिक एडमिन टीम
                <span aria-hidden="true" className="mx-1.5 text-zinc-600">·</span>
                <span className="text-amber-300">{brandName}</span>
              </p>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300/90">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                100% Safe and Trusted by Admin
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSignup ? 'मार्केटप्लेस देखें' : 'आगे बढ़ें'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
