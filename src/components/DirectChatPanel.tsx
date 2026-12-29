import { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ImagePlus,
  MessageCircle,
  Search,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile } from '../lib/imageUtils';
import {
  findUserByUsername,
  getDirectChatMessagesQuery,
  getOrCreateDirectChat,
  mapDirectChat,
  mapDirectChatMessage,
  sendDirectChatMessage,
} from '../lib/marketplaceService';
import {
  formatINR,
  LIMITS,
  type DirectChat,
  type DirectChatMessage,
  type UserAccount,
} from '../types/marketplace';
import { VerifiedBadgeIcon, VerifiedBuyerBadgeIcon } from './VaultBadges';

interface DirectChatPanelProps {
  currentUser: UserAccount;
  initialDirectChatId?: string | null;
  verifiedSellerIds?: Set<string>;
  verifiedBuyerIds?: Set<string>;
  adminSellerIds?: Set<string>;
  onViewSeller?: (seller: { uid: string; username: string }) => void;
}

function getOtherParticipant(
  chat: DirectChat,
  myUid: string,
): { uid: string; username: string } {
  if (chat.uidA === myUid) {
    return { uid: chat.uidB, username: chat.usernameB };
  }
  return { uid: chat.uidA, username: chat.usernameA };
}

function formatMessageTime(ts?: { toDate: () => Date } | null): string {
  if (!ts) return '';
  try {
    return ts.toDate().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function DirectChatPanel({
  currentUser,
  initialDirectChatId,
  verifiedSellerIds,
  verifiedBuyerIds,
  adminSellerIds,
  onViewSeller,
}: DirectChatPanelProps) {
  const [chats, setChats] = useState<DirectChat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(initialDirectChatId ?? null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialDirectChatId));
  const [messages, setMessages] = useState<DirectChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [attachedImage, setAttachedImage] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [error, setError] = useState('');

  const [searchUsername, setSearchUsername] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialDirectChatId) {
      setSelectedChatId(initialDirectChatId);
      setMobileShowThread(true);
    }
  }, [initialDirectChatId]);

  useEffect(() => {
    setLoadingChats(true);
    const q = currentUser.isAdmin
      ? query(collection(db, 'directChats'), limit(100))
      : query(
          collection(db, 'directChats'),
          where('participantUids', 'array-contains', currentUser.uid),
          limit(60),
        );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => mapDirectChat(d.id, d.data()))
          .filter((chat) => {
            if (currentUser.isAdmin) return true;
            const other = getOtherParticipant(chat, currentUser.uid);
            return (
              other.username.trim().toLowerCase() !== 'ffvault_admin' &&
              !adminSellerIds?.has(other.uid)
            );
          })
          .sort((a, b) => (b.lastMessageAt?.toMillis() ?? 0) - (a.lastMessageAt?.toMillis() ?? 0));
        setChats(list);
        setSelectedChatId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return initialDirectChatId && list.some((c) => c.id === initialDirectChatId)
            ? initialDirectChatId
            : list[0]?.id ?? null;
        });
        setLoadingChats(false);
      },
      (err) => {
        setLoadingChats(false);
        handleFirestoreError(err, OperationType.LIST, 'directChats');
      },
    );

    return unsubscribe;
  }, [currentUser.uid, currentUser.isAdmin, initialDirectChatId, adminSellerIds]);

  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }
    const q = getDirectChatMessagesQuery(selectedChatId);
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setMessages(snapshot.docs.map((d) => mapDirectChatMessage(d.id, d.data())));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `directChats/${selectedChatId}/messages`);
      },
    );
    return unsubscribe;
  }, [selectedChatId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeChat = chats.find((c) => c.id === selectedChatId) ?? null;

  const handleStartByUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError('');
    const raw = searchUsername.replace(/^@+/, '').trim();
    if (raw.length < 3) {
      setSearchError('कम से कम 3 अक्षरों का यूज़रनेम लिखें।');
      return;
    }
    if (raw.toLowerCase() === currentUser.username.toLowerCase()) {
      setSearchError('आप अपने आप से चैट शुरू नहीं कर सकते।');
      return;
    }

    if (!currentUser.isAdmin && raw.toLowerCase() === 'ffvault_admin') {
      setSearchError('एडमिन से डायरेक्ट चैट उपलब्ध नहीं है। केवल विक्रेता (सेलर) से चैट करें।');
      return;
    }

    setSearching(true);
    try {
      const target = await findUserByUsername(raw);
      if (!target) {
        setSearchError(`@${raw} नाम का कोई यूज़र नहीं मिला।`);
        return;
      }
      if (
        !currentUser.isAdmin &&
        (target.username.toLowerCase() === 'ffvault_admin' || adminSellerIds?.has(target.uid))
      ) {
        setSearchError('एडमिन से डायरेक्ट चैट उपलब्ध नहीं है। केवल विक्रेता (सेलर) से चैट करें।');
        return;
      }
      const chatId = await getOrCreateDirectChat({
        myUid: currentUser.uid,
        myUsername: currentUser.username,
        otherUid: target.uid,
        otherUsername: target.username,
      });
      setSearchUsername('');
      setSelectedChatId(chatId);
      setMobileShowThread(true);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'चैट शुरू नहीं हो सकी।');
    } finally {
      setSearching(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setAttaching(true);
    try {
      // Use white background so transparent PNG QR codes stay crisp and scannable
      const compressed = await compressImageFile(file, 960, 0.72, 280000, '#FFFFFF');
      setAttachedImage(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'फ़ोटो या QR अपलोड नहीं हो सका।');
    } finally {
      setAttaching(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat) return;
    const text = draft.trim();
    const img = attachedImage;
    if (!text && !img) return;
    setError('');
    setSending(true);
    setDraft('');
    setAttachedImage('');
    try {
      await sendDirectChatMessage({
        chatId: activeChat.id,
        senderUid: currentUser.uid,
        senderName: currentUser.isAdmin ? 'एडमिन' : `@${currentUser.username}`,
        text: text || undefined,
        imageData: img || undefined,
      });
    } catch (err) {
      setDraft(text);
      setAttachedImage(img);
      setError(err instanceof Error ? err.message : 'संदेश नहीं भेजा जा सका।');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3.5 flex items-start gap-2.5 text-xs text-emerald-100 leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <p>
          <strong>मुफ़्त डायरेक्ट चैट:</strong> यहाँ खरीदार और विक्रेता आपस में सीधे बात कर सकते हैं और अपना <strong>QR कोड, UPI, नंबर या आईडी की पूरी जानकारी</strong> भेज सकते हैं। सीधे पैसे भेजने से पहले वेरिफाइड बैज और पूरी जानकारी जाँच लें।
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[540px]">
        {/* Left: Search & Conversation List */}
        <div
          className={`lg:col-span-4 rounded-xl bg-[#13161B] border border-white/10 overflow-hidden flex flex-col max-h-[620px] ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-white/10 bg-[#0E1115] space-y-2">
            <form onSubmit={handleStartByUsername} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchUsername}
                  onChange={(e) => {
                    setSearchUsername(e.target.value.replace(/[^a-zA-Z0-9_@]/g, ''));
                    if (searchError) setSearchError('');
                  }}
                  placeholder="@यूज़रनेम से नई चैट…"
                  maxLength={25}
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#13161B] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !searchUsername.trim()}
                className="px-3 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {searching ? '…' : 'चैट करें'}
              </button>
            </form>
            {searchError && (
              <p className="text-[11px] text-rose-400 px-1">{searchError}</p>
            )}
          </div>

          <div className="px-4 py-2.5 border-b border-white/10 text-xs font-medium text-zinc-400 flex items-center justify-between">
            <span>बातचीत ({chats.length})</span>
            <span className="text-[11px] text-emerald-400">बिल्कुल मुफ़्त</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {loadingChats && chats.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">चैट लोड हो रही हैं…</div>
            ) : chats.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <MessageCircle className="w-7 h-7 text-zinc-600 mx-auto" />
                <p className="text-xs text-zinc-300 font-medium">अभी कोई डायरेक्ट चैट नहीं है</p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  किसी भी आईडी पेज पर जाकर &quot;डायरेक्ट चैट करें&quot; दबाएँ या ऊपर @यूज़रनेम लिखकर नई चैट शुरू करें।
                </p>
              </div>
            ) : (
              chats.map((chat) => {
                const isAdminViewingBoth =
                  currentUser.isAdmin &&
                  chat.uidA !== currentUser.uid &&
                  chat.uidB !== currentUser.uid;
                const other = getOtherParticipant(chat, currentUser.uid);
                const otherIsAdmin =
                  other.username.trim().toLowerCase() === 'ffvault_admin' ||
                  Boolean(adminSellerIds?.has(other.uid));
                const label = isAdminViewingBoth
                  ? `@${chat.usernameA} ↔ @${chat.usernameB}`
                  : otherIsAdmin
                  ? 'एडमिन'
                  : `@${other.username}`;
                const isVerified = !isAdminViewingBoth && !otherIsAdmin && Boolean(verifiedSellerIds?.has(other.uid));
                const isVerifiedBuyer = !isAdminViewingBoth && !otherIsAdmin && Boolean(verifiedBuyerIds?.has(other.uid));

                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => {
                      setSelectedChatId(chat.id);
                      setMobileShowThread(true);
                    }}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      chat.id === selectedChatId ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white truncate">
                        <span className="truncate">{label}</span>
                        {isVerified ? (
                          <VerifiedBadgeIcon className="w-5 h-5" alt="वेरिफाइड सेलर" />
                        ) : isVerifiedBuyer ? (
                          <VerifiedBuyerBadgeIcon className="w-5 h-5" alt="वेरिफाइड खरीदार" />
                        ) : null}
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                        {formatMessageTime(chat.lastMessageAt)}
                      </span>
                    </div>
                    {chat.listingTitle && (
                      <p className="text-[11px] text-amber-300/90 truncate mt-0.5">
                        {chat.listingTitle}
                        {chat.listingPrice ? ` · ${formatINR(chat.listingPrice)}` : ''}
                      </p>
                    )}
                    <p className="text-xs text-zinc-500 truncate mt-1">
                      {chat.lastMessage || 'बातचीत शुरू करें…'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Direct Chat Thread */}
        <div
          className={`lg:col-span-8 rounded-xl bg-[#13161B] border border-white/10 flex flex-col max-h-[620px] min-h-[480px] overflow-hidden ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {activeChat ? (() => {
            const isAdminViewingBoth =
              currentUser.isAdmin &&
              activeChat.uidA !== currentUser.uid &&
              activeChat.uidB !== currentUser.uid;
            const other = getOtherParticipant(activeChat, currentUser.uid);
            const otherVerified = !isAdminViewingBoth && Boolean(verifiedSellerIds?.has(other.uid));
            const otherVerifiedBuyer = !isAdminViewingBoth && Boolean(verifiedBuyerIds?.has(other.uid));

            return (
              <>
                <div className="p-4 border-b border-white/10 bg-[#0E1115] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="lg:hidden p-1.5 rounded-lg bg-white/5 text-zinc-300 hover:text-white cursor-pointer shrink-0"
                      aria-label="चैट सूची पर वापस"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-300 font-display text-xl font-bold flex items-center justify-center shrink-0">
                      {(other.username[0] || 'U').toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                          {isAdminViewingBoth
                            ? `@${activeChat.usernameA} ↔ @${activeChat.usernameB}`
                            : `@${other.username}`}
                        </h2>
                        {otherVerified ? (
                          <VerifiedBadgeIcon className="w-6 h-6" alt="वेरिफाइड सेलर" />
                        ) : otherVerifiedBuyer ? (
                          <VerifiedBuyerBadgeIcon className="w-6 h-6" alt="वेरिफाइड खरीदार" />
                        ) : null}
                      </div>
                      {activeChat.listingTitle ? (
                        <p className="text-[11px] text-amber-300/90 truncate">
                          आईडी: {activeChat.listingTitle}
                          {activeChat.listingPrice ? ` · ${formatINR(activeChat.listingPrice)}` : ''}
                        </p>
                      ) : (
                        <p className="text-[11px] text-zinc-400">सीधी बातचीत · QR और फ़ोटो भेजें</p>
                      )}
                    </div>
                  </div>

                  {!isAdminViewingBoth && onViewSeller && (
                    <button
                      type="button"
                      onClick={() => onViewSeller(other)}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      प्रोफ़ाइल देखें
                    </button>
                  )}
                </div>

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0B0D10]/40">
                  {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-2">
                      <MessageCircle className="w-8 h-8 text-zinc-600" />
                      <p className="text-xs text-zinc-300 font-medium">
                        नमस्ते भेजकर बातचीत शुरू करें
                      </p>
                      <p className="text-[11px] text-zinc-500 max-w-xs leading-relaxed">
                        आप यहाँ कीमत तय कर सकते हैं, अपना QR कोड, फ़ोटो, UPI ID या कोई भी जानकारी भेज सकते हैं।
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderUid === currentUser.uid;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 text-[10px] text-zinc-500">
                            <span>
                              {isMine
                                ? 'आप'
                                : msg.senderName.trim().toLowerCase() === '@ffvault_admin' ||
                                  msg.senderName.trim().toLowerCase() === 'ffvault_admin'
                                ? 'एडमिन'
                                : msg.senderName}
                            </span>
                            {msg.createdAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{formatMessageTime(msg.createdAt)}</span>
                              </>
                            )}
                          </div>
                          <div
                            className={`max-w-[82%] sm:max-w-[72%] rounded-2xl overflow-hidden ${
                              isMine
                                ? 'bg-amber-500 text-zinc-950'
                                : 'bg-[#171B22] text-zinc-100 border border-white/10'
                            }`}
                          >
                            {msg.imageData && (
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(msg.imageData!)}
                                className="block w-full bg-white cursor-zoom-in"
                                title="बड़ा करके देखें"
                              >
                                <img
                                  src={msg.imageData}
                                  alt="साझा की गई फ़ोटो या QR कोड"
                                  className="max-w-full max-h-72 object-contain mx-auto"
                                />
                              </button>
                            )}
                            {msg.text && (
                              <p
                                className={`px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                                  isMine ? 'font-medium' : ''
                                }`}
                              >
                                {msg.text}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                {/* Error & Attachment Preview */}
                {error && (
                  <div className="px-4 py-2 bg-rose-500/10 border-t border-rose-500/20 text-xs text-rose-300 flex items-center justify-between gap-2">
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={() => setError('')}
                      className="text-rose-200 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {attachedImage && (
                  <div className="px-4 py-2.5 bg-[#0E1115] border-t border-white/10 flex items-center gap-3">
                    <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-white border border-amber-500/50 shrink-0">
                      <img
                        src={attachedImage}
                        alt="भेजने के लिए तैयार फ़ोटो"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-white">फ़ोटो / QR कोड तैयार है</p>
                      <p className="text-[11px] text-zinc-400">चाहें तो नीचे कैप्शन लिखकर भेजें।</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedImage('')}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
                      aria-label="फ़ोटो हटाएँ"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Two-way Composer */}
                <form
                  onSubmit={handleSend}
                  className="p-3 border-t border-white/10 bg-[#0E1115] flex items-center gap-2"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <button
                    type="button"
                    disabled={attaching || sending}
                    onClick={() => fileInputRef.current?.click()}
                    title="QR कोड या फ़ोटो भेजें"
                    aria-label="QR कोड या फ़ोटो भेजें"
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 hover:text-amber-300 text-xs font-medium transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span className="hidden sm:inline">{attaching ? 'लोड…' : 'QR / फ़ोटो'}</span>
                  </button>

                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="संदेश, UPI ID, नंबर या आईडी विवरण लिखें…"
                    maxLength={LIMITS.directMessageMax}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#13161B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
                  />

                  <button
                    type="submit"
                    disabled={sending || attaching || (!draft.trim() && !attachedImage)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">भेजें</span>
                  </button>
                </form>
              </>
            );
          })() : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageCircle className="w-10 h-10 text-zinc-600" />
              <p className="text-sm font-medium text-zinc-300">कोई बातचीत चुनें या नई शुरू करें</p>
              <p className="text-xs text-zinc-500 max-w-xs">
                बाईं तरफ़ @यूज़रनेम लिखकर किसी भी खरीदार या विक्रेता से सीधे मुफ़्त बात करें।
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Full-screen QR / Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="बंद करें"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="QR कोड / फ़ोटो प्रीव्यू"
            className="max-w-full max-h-[90vh] object-contain rounded-lg bg-white p-2"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
