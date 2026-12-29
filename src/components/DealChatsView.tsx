import { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Send, MessageSquare, Lock, Unlock, KeyRound, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  adminToggleChatStatus,
  getChatMessagesQuery,
  mapChat,
  mapChatMessage,
  sendChatMessage,
} from '../lib/marketplaceService';
import {
  formatCredentialsMessage,
  formatINR,
  LOGIN_TYPES,
  type ChatMessage,
  type ChatTab,
  type DealChat,
  type LoginType,
  type UserAccount,
} from '../types/marketplace';
import { DirectChatPanel } from './DirectChatPanel';

interface DealChatsViewProps {
  currentUser: UserAccount;
  initialTab?: ChatTab;
  initialChatId?: string | null;
  initialDirectChatId?: string | null;
  verifiedSellerIds?: Set<string>;
  verifiedBuyerIds?: Set<string>;
  adminSellerIds?: Set<string>;
  onViewSeller?: (seller: { uid: string; username: string }) => void;
}

const ROLE_LABEL: Record<DealChat['roleLabel'], string> = {
  buyer: 'खरीदार',
  seller: 'विक्रेता',
  badge: 'वेरिफाइड बैज',
  boost: 'टॉप बूस्ट',
  support: 'सहायता',
};

export function DealChatsView({
  currentUser,
  initialTab = 'direct',
  initialChatId,
  initialDirectChatId,
  verifiedSellerIds,
  verifiedBuyerIds,
  adminSellerIds,
  onViewSeller,
}: DealChatsViewProps) {
  const [activeTab, setActiveTab] = useState<ChatTab>(initialTab);
  const [chats, setChats] = useState<DealChat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(initialChatId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [credOpen, setCredOpen] = useState(false);
  const [credType, setCredType] = useState<LoginType>('Google');
  const [credId, setCredId] = useState('');
  const [credPass, setCredPass] = useState('');
  const [cred2fa, setCred2fa] = useState('');
  const [credRecEmail, setCredRecEmail] = useState('');
  const [credRecPass, setCredRecPass] = useState('');
  const [credRec2fa, setCredRec2fa] = useState('');
  const [credNote, setCredNote] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialChatId) setSelectedChatId(initialChatId);
  }, [initialChatId]);

  useEffect(() => {
    setLoadingChats(true);
    const q = currentUser.isAdmin
      ? query(collection(db, 'chats'), limit(100))
      : query(
          collection(db, 'chats'),
          where('participantUid', '==', currentUser.uid),
          limit(60),
        );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => mapChat(d.id, d.data()))
          .sort((a, b) => (b.lastMessageAt?.toMillis() ?? 0) - (a.lastMessageAt?.toMillis() ?? 0));
        setChats(list);
        setSelectedChatId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
        setLoadingChats(false);
      },
      (error) => {
        setLoadingChats(false);
        handleFirestoreError(error, OperationType.LIST, 'chats');
      },
    );
    return unsubscribe;
  }, [currentUser.uid, currentUser.isAdmin]);

  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }
    const q = getChatMessagesQuery(selectedChatId);
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setMessages(snapshot.docs.map((d) => mapChatMessage(d.id, d.data())));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `chats/${selectedChatId}/messages`);
      },
    );
    return unsubscribe;
  }, [selectedChatId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeChat = chats.find((c) => c.id === selectedChatId) ?? null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !draft.trim()) return;
    if (activeChat.status === 'closed' && !currentUser.isAdmin) return;
    const text = draft.trim();
    setDraft('');
    setSending(true);
    try {
      await sendChatMessage(
        activeChat.id,
        currentUser.uid,
        currentUser.isAdmin ? 'एडमिन' : `@${currentUser.username}`,
        currentUser.isAdmin,
        text,
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-white">चैट</h1>
          <p className="text-xs text-zinc-400 mt-1">
            {activeTab === 'direct'
              ? 'खरीदार और विक्रेता आपस में मुफ़्त बात करें — QR कोड और सभी जानकारी साझा करें।'
              : currentUser.isAdmin
              ? 'हर स्वीकार किए गए भुगतान के बाद पूरी जानकारी के साथ यहाँ डील चैट खुलता है।'
              : 'एडमिन द्वारा पेमेंट स्वीकार होते ही आपका प्राइवेट डील चैट सारी जानकारी के साथ यहाँ खुलेगा।'}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#13161B] border border-white/10 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('direct')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'direct'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            डायरेक्ट चैट (मुफ़्त)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'admin'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            एडमिन डील चैट
          </button>
        </div>
      </div>

      {activeTab === 'direct' ? (
        <DirectChatPanel
          currentUser={currentUser}
          initialDirectChatId={initialDirectChatId}
          verifiedSellerIds={verifiedSellerIds}
          verifiedBuyerIds={verifiedBuyerIds}
          adminSellerIds={adminSellerIds}
          onViewSeller={onViewSeller}
        />
      ) : loadingChats && chats.length === 0 ? (
        <div className="rounded-xl bg-[#13161B] border border-white/10 p-12 text-center text-sm text-zinc-400">
          डील चैट लोड हो रहे हैं…
        </div>
      ) : chats.length === 0 ? (
        <div className="rounded-xl bg-[#13161B] border border-white/10 p-12 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-zinc-500 mx-auto" />
          <p className="text-sm text-zinc-200 font-medium">अभी कोई डील चैट नहीं खुला है</p>
          <p className="text-xs text-zinc-500">
            एडमिन के पेमेंट स्वीकार करने के बाद चैट अपने आप बन जाएगा।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[540px]">
          <div className="lg:col-span-4 rounded-xl bg-[#13161B] border border-white/10 overflow-hidden flex flex-col max-h-[600px]">
            <div className="px-4 py-3 border-b border-white/10 text-xs font-medium text-zinc-400">
              बातचीत ({chats.length})
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-white/5">
              {chats.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => setSelectedChatId(chat.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    chat.id === selectedChatId ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white truncate">
                      {chat.dealTitle}
                    </span>
                    <span className="text-[11px] font-mono text-amber-400 shrink-0 tabular-nums">
                      {formatINR(chat.amount)}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    @{chat.participantUsername} · {ROLE_LABEL[chat.roleLabel]} · {chat.status === 'open' ? 'खुला' : 'बंद'}
                  </p>
                  <p className="text-xs text-zinc-500 truncate mt-1">
                    {chat.lastMessage}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl bg-[#13161B] border border-white/10 flex flex-col max-h-[600px] overflow-hidden">
            {activeChat ? (
              <>
                <div className="p-4 border-b border-white/10 space-y-3 bg-[#0E1115]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-white truncate">
                        {activeChat.dealTitle}
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        सदस्य: @{activeChat.participantUsername}
                        {activeChat.utrNumber ? ` · UTR: ${activeChat.utrNumber}` : ''}
                      </p>
                    </div>
                    {currentUser.isAdmin && (
                      <button
                        onClick={() =>
                          adminToggleChatStatus(
                            activeChat.id,
                            activeChat.status === 'open' ? 'closed' : 'open',
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-200 border border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {activeChat.status === 'open' ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            डील बंद करें
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            फिर खोलें
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="rounded-lg bg-[#13161B] border border-amber-500/25 p-3 text-xs text-zinc-200 leading-relaxed">
                    <span className="font-semibold text-amber-400 mr-1.5">पूरी डील जानकारी:</span>
                    {activeChat.dealSummary}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.map((msg) => {
                    const isMine = msg.senderUid === currentUser.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <span className="text-[11px] text-zinc-500 mb-1">
                          {msg.isAdmin ? 'एडमिन' : msg.senderName}
                        </span>
                        <div
                          className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-amber-500 text-zinc-950 font-medium'
                              : msg.isAdmin
                              ? 'bg-white/10 text-white border border-amber-500/30'
                              : 'bg-[#0E1115] text-zinc-100 border border-white/10'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>

                {currentUser.isAdmin ? (
                  <form
                    onSubmit={handleSend}
                    className="p-3 border-t border-white/10 bg-[#0E1115] flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setCredOpen(true)}
                      title="लॉगिन / पासवर्ड भेजें"
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span className="hidden sm:inline">लॉगिन / पासवर्ड</span>
                    </button>
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="संदेश या आईडी की जानकारी लिखें…"
                      maxLength={1000}
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#13161B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      भेजें
                    </button>
                  </form>
                ) : (
                  <div className="p-3.5 border-t border-white/10 bg-[#0E1115] text-center text-xs text-zinc-400">
                    यहाँ केवल एडमिन संदेश भेज सकते हैं। आपकी डील और आईडी जानकारी ऊपर दिखाई जाएगी।
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-zinc-500">
                कोई बातचीत चुनें
              </div>
            )}
          </div>
        </div>
      )}

      {credOpen && activeChat && currentUser.isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!credId.trim() || !credPass.trim()) return;
              setSending(true);
              try {
                const msg = formatCredentialsMessage({
                  loginType: credType,
                  loginId: credId,
                  password: credPass,
                  twoFactorCode: cred2fa,
                  recoveryEmail: credRecEmail,
                  recoveryPassword: credRecPass,
                  recoveryTwoFactorCode: credRec2fa,
                  recoveryNote: credNote,
                });
                await sendChatMessage(activeChat.id, currentUser.uid, 'एडमिन', true, msg);
                setCredId('');
                setCredPass('');
                setCred2fa('');
                setCredRecEmail('');
                setCredRecPass('');
                setCredRec2fa('');
                setCredNote('');
                setCredOpen(false);
              } finally {
                setSending(false);
              }
            }}
            className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-[#13161B] border border-emerald-500/35 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-emerald-400" />
                  लॉगिन व पासवर्ड भेजें
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  यह सीधे केवल @{activeChat.participantUsername} की प्राइवेट चैट में जाएगा।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">लॉगिन प्रकार</label>
              <select
                value={credType}
                onChange={(e) => setCredType(e.target.value as LoginType)}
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
                value={credId}
                onChange={(e) => setCredId(e.target.value)}
                maxLength={160}
                required
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">पासवर्ड</label>
              <input
                type="text"
                value={credPass}
                onChange={(e) => setCredPass(e.target.value)}
                maxLength={160}
                required
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">2FA कोड / बैकअप कोड (वैकल्पिक)</label>
              <input
                type="text"
                value={cred2fa}
                onChange={(e) => setCred2fa(e.target.value)}
                maxLength={200}
                placeholder="उदा. 123456 या बैकअप कोड"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
              />
            </div>

            <div className="pt-3 border-t border-white/10 space-y-3">
              <p className="text-[11px] font-semibold text-emerald-300/90">
                रिकवरी Gmail जानकारी (वैकल्पिक)
              </p>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">रिकवरी Gmail</label>
                <input
                  type="text"
                  value={credRecEmail}
                  onChange={(e) => setCredRecEmail(e.target.value)}
                  maxLength={160}
                  placeholder="recovery@gmail.com"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">रिकवरी Gmail पासवर्ड</label>
                <input
                  type="text"
                  value={credRecPass}
                  onChange={(e) => setCredRecPass(e.target.value)}
                  maxLength={160}
                  placeholder="रिकवरी पासवर्ड"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">रिकवरी Gmail 2FA / बैकअप कोड</label>
                <input
                  type="text"
                  value={credRec2fa}
                  onChange={(e) => setCredRec2fa(e.target.value)}
                  maxLength={200}
                  placeholder="उदा. 654321 या बैकअप कोड"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">अतिरिक्त जानकारी (वैकल्पिक)</label>
              <input
                type="text"
                value={credNote}
                onChange={(e) => setCredNote(e.target.value)}
                maxLength={300}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/10 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCredOpen(false)}
                className="px-4 py-2 rounded-lg text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {sending ? 'भेजा जा रहा है…' : 'चैट में भेजें'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
