import { useEffect, useState } from 'react';
import { LifeBuoy, CheckCircle2, Clock, MessageSquare } from 'lucide-react';
import {
  createSupportTicket,
  fetchUserSupportTickets,
  submitPaymentWithProof,
} from '../lib/marketplaceService';
import {
  formatINR,
  LIMITS,
  SUPPORT_PROBLEMS,
  UTR_REGEX,
  type MarketplaceSettings,
  type PaymentSubmission,
  type SupportTicket,
  type UserAccount,
} from '../types/marketplace';
import { UpiPaymentBox } from './UpiPaymentBox';

interface SupportViewProps {
  settings: MarketplaceSettings;
  currentUser: UserAccount | null;
  myPayments: PaymentSubmission[];
  onRequireAuth: () => void;
  onSubmitted: () => void;
  onOpenChat: (chatId: string) => void;
}

export function SupportView({
  settings,
  currentUser,
  myPayments,
  onRequireAuth,
  onSubmitted,
  onOpenChat,
}: SupportViewProps) {
  const [selectedProblem, setSelectedProblem] = useState<string>(SUPPORT_PROBLEMS[0]);
  const [details, setDetails] = useState('');

  // One-time ₹49 lifetime unlock payment states
  const [utrNumber, setUtrNumber] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const hasAccess = Boolean(currentUser?.hasSupportAccess || currentUser?.isAdmin);
  const pendingUnlock = myPayments.find(
    (p) => p.type === 'support_fee' && p.status === 'pending',
  );

  const loadTickets = async (uid: string) => {
    try {
      const list = await fetchUserSupportTickets(uid);
      setTickets(list);
    } catch {
      setTickets([]);
    }
  };

  useEffect(() => {
    if (currentUser && hasAccess) {
      loadTickets(currentUser.uid);
    } else {
      setTickets([]);
    }
  }, [currentUser, hasAccess]);

  // Step A: Pay ₹49 once for lifetime support access
  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDoneMsg('');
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
      setError(`कृपया ${formatINR(settings.supportFee)} शुल्क का UPI पेमेंट स्क्रीनशॉट अपलोड करें।`);
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentWithProof({
        userId: currentUser.uid,
        username: currentUser.username,
        type: 'support_fee',
        amount: settings.supportFee,
        utrNumber: cleanUtr,
        proofImageData: proofImage,
        listingTitle: 'आजीवन सहायता एक्सेस (Lifetime Support)',
        supportDetails: details.trim().slice(0, LIMITS.supportDetailsMax),
      });
      setDoneMsg(`आपका ${formatINR(settings.supportFee)} आजीवन सहायता पेमेंट एडमिन पैनल में भेज दिया गया है। स्वीकार होते ही आप हमेशा के लिए मुफ़्त में अनुरोध भेज पाएंगे।`);
      setUtrNumber('');
      setProofImage('');
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'भुगतान सबमिट नहीं हो सका।');
    } finally {
      setSubmitting(false);
    }
  };

  // Step B: Free unlimited support tickets after ₹49 lifetime unlock
  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDoneMsg('');
    if (!currentUser || !hasAccess) return;

    setSubmitting(true);
    try {
      await createSupportTicket({
        userId: currentUser.uid,
        username: currentUser.username,
        problem: selectedProblem,
        details: details.trim(),
      });
      setDetails('');
      setDoneMsg('आपकी समस्या सीधे एडमिन पैनल में भेज दी गई है। कोई अतिरिक्त शुल्क नहीं लगा।');
      await loadTickets(currentUser.uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अनुरोध भेजा नहीं जा सका।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-16">
      <div className="border-b border-white/10 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
            <LifeBuoy className="w-4 h-4" />
            आजीवन सहायता केंद्र
          </div>
          <h1 className="font-display text-4xl font-bold text-white">सहायता अनुरोध</h1>
          <p className="text-sm text-zinc-400">
            {hasAccess
              ? 'आपकी आजीवन सहायता चालू है — कभी भी मुफ़्त में अनुरोध भेजें।'
              : `सिर्फ़ एक बार ${formatINR(settings.supportFee)} दें और हमेशा के लिए जितनी बार चाहें मुफ़्त सहायता अनुरोध भेजें।`}
          </p>
        </div>
        <div className="shrink-0 text-left sm:text-right">
          <p className="text-[11px] text-zinc-400">
            {hasAccess ? 'स्थिति' : 'एक बार · आजीवन'}
          </p>
          <p className="font-mono text-2xl font-semibold text-amber-400 tabular-nums">
            {hasAccess ? 'सक्रिय' : formatINR(settings.supportFee)}
          </p>
        </div>
      </div>

      {doneMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-200 leading-relaxed">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{doneMsg}</span>
        </div>
      )}

      {hasAccess ? (
        /* Unlocked Free Unlimited Support Form */
        <form onSubmit={handleTicketSubmit} className="rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-white">
              अपनी समस्या चुनें (कोई शुल्क नहीं)
            </label>
            <div className="space-y-2">
              {SUPPORT_PROBLEMS.map((problem) => {
                const active = selectedProblem === problem;
                return (
                  <button
                    key={problem}
                    type="button"
                    onClick={() => setSelectedProblem(problem)}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-amber-500/12 border-amber-500/60 text-white font-medium'
                        : 'bg-[#0E1115] border-white/10 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span>{problem}</span>
                    <span
                      className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                        active ? 'border-amber-400' : 'border-zinc-600'
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              अतिरिक्त विवरण (वैकल्पिक — UTR या आईडी नाम लिखें)
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              maxLength={LIMITS.supportDetailsMax}
              placeholder="अपनी समस्या का छोटा विवरण लिखें (पासवर्ड न लिखें)…"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70 resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'भेजा जा रहा है…' : 'एडमिन को मुफ़्त सहायता अनुरोध भेजें'}
          </button>
        </form>
      ) : pendingUnlock ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-8 text-center space-y-2">
          <Clock className="w-9 h-9 text-amber-400 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-white">
            आजीवन सहायता पेमेंट जाँच में है
          </h2>
          <p className="text-sm text-zinc-300">
            UTR {pendingUnlock.utrNumber} ({formatINR(pendingUnlock.amount)}) एडमिन की मंजूरी का इंतज़ार कर रहा है। स्वीकार होते ही आप हमेशा के लिए मुफ़्त सहायता अनुरोध भेज पाएंगे।
          </p>
        </div>
      ) : (
        /* One-time ₹49 Lifetime Unlock Form */
        <form onSubmit={handleUnlockSubmit} className="rounded-2xl bg-[#13161B] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-white">
              आजीवन सहायता अनलॉक करें ({formatINR(settings.supportFee)})
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              एक बार भुगतान करने के बाद दोबारा पैसे नहीं लगेंगे — हमेशा के लिए जितनी बार चाहें समस्या चुनकर सीधे एडमिन को भेज सकते हैं।
            </p>
          </div>

          <UpiPaymentBox
            settings={settings}
            amount={settings.supportFee}
            note={`Lifetime Support - ${currentUser?.username || 'user'}`}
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
            className="w-full py-3 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting
              ? 'सबमिट हो रहा है…'
              : `आजीवन सहायता लें · ${formatINR(settings.supportFee)}`}
          </button>
        </form>
      )}

      {/* User's Tickets History */}
      {hasAccess && tickets.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-white">मेरे सहायता अनुरोध</h2>
          <div className="space-y-2.5">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-xl bg-[#13161B] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium text-white">{t.problem}</p>
                  {t.details && <p className="text-xs text-zinc-400">{t.details}</p>}
                  <p className="text-xs text-zinc-500">
                    स्थिति:{' '}
                    <span className={t.status === 'resolved' ? 'text-emerald-400' : 'text-amber-300'}>
                      {t.status === 'resolved' ? 'हल हो गया' : 'जाँच में'}
                    </span>
                  </p>
                </div>

                {t.chatId && (
                  <button
                    onClick={() => onOpenChat(t.chatId!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    एडमिन जवाब देखें
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
