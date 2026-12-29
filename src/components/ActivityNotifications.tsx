import { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { Bell, ShoppingBag, Tag, ShieldCheck, BadgeCheck, Zap, LifeBuoy, X } from 'lucide-react';
import { db } from '../lib/firebase';
import type { ActivityEventRecord, ActivityEventType } from '../lib/marketplaceService';

function formatRelativeTime(ts: Timestamp | null): string {
  if (!ts) return 'अभी';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts.toMillis()) / 1000));
  if (diffSec < 60) return 'अभी';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} मि. पहले`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} घं. पहले`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} दिन पहले`;
}

function getEventCopy(item: ActivityEventRecord): {
  actor: string;
  action: string;
  heading: string;
  toneClass: string;
  isAdminMasked: boolean;
} {
  const isAdminMasked = item.isAdmin || item.username.toLowerCase() === 'ffvault_admin';
  const actor = isAdminMasked ? 'एडमिन' : `@${item.username}`;
  if (item.type === 'buy') {
    return {
      actor,
      action: `ने "${item.listingTitle}" खरीदी!`,
      heading: 'नई आईडी खरीद',
      toneClass: 'bg-emerald-500/15 text-emerald-400',
      isAdminMasked,
    };
  }
  if (item.type === 'seller_badge') {
    return {
      actor,
      action: 'ने वेरिफाइड सेलर बैज लिया!',
      heading: 'नया वेरिफाइड सेलर',
      toneClass: 'bg-amber-500/15 text-amber-300',
      isAdminMasked,
    };
  }
  if (item.type === 'buyer_badge') {
    return {
      actor,
      action: 'ने वेरिफाइड खरीदार बैज लिया!',
      heading: 'नया वेरिफाइड खरीदार',
      toneClass: 'bg-sky-500/15 text-sky-400',
      isAdminMasked,
    };
  }
  if (item.type === 'boost') {
    return {
      actor,
      action: `ने "${item.listingTitle}" को टॉप बूस्ट किया!`,
      heading: 'नई आईडी बूस्ट',
      toneClass: 'bg-amber-500/15 text-amber-400',
      isAdminMasked,
    };
  }
  if (item.type === 'support') {
    return {
      actor,
      action: 'ने आजीवन सहायता सेवा चालू की!',
      heading: 'सहायता सेवा सक्रिय',
      toneClass: 'bg-emerald-500/15 text-emerald-300',
      isAdminMasked,
    };
  }
  return {
    actor,
    action: isAdminMasked
      ? `ने नई वेरिफाइड आईडी "${item.listingTitle}" डाली!`
      : `ने नई आईडी "${item.listingTitle}" लिस्ट की!`,
    heading: 'नई आईडी लिस्टिंग',
    toneClass: isAdminMasked
      ? 'bg-emerald-500/15 text-emerald-300'
      : 'bg-amber-500/15 text-amber-400',
    isAdminMasked,
  };
}

function renderEventIcon(type: ActivityEventType, isAdminMasked: boolean, sizeClass = 'w-3.5 h-3.5') {
  if (type === 'buy') return <ShoppingBag className={sizeClass} />;
  if (type === 'seller_badge' || type === 'buyer_badge') return <BadgeCheck className={sizeClass} />;
  if (type === 'boost') return <Zap className={sizeClass} />;
  if (type === 'support') return <LifeBuoy className={sizeClass} />;
  if (isAdminMasked) return <ShieldCheck className={sizeClass} />;
  return <Tag className={sizeClass} />;
}

const VALID_TYPES: ActivityEventType[] = ['buy', 'list', 'seller_badge', 'buyer_badge', 'boost', 'support'];

export function ActivityNotifications() {
  const [events, setEvents] = useState<ActivityEventRecord[]>([]);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<ActivityEventRecord | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'activityFeed'),
      orderBy('createdAt', 'desc'),
      limit(15),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ActivityEventRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const rawType = String(data.type || 'list') as ActivityEventType;
          return {
            id: d.id,
            type: VALID_TYPES.includes(rawType) ? rawType : 'list',
            username: String(data.username || 'user'),
            listingTitle: String(data.listingTitle || 'फ्री फायर आईडी'),
            isAdmin: Boolean(data.isAdmin),
            createdAt: (data.createdAt as Timestamp) ?? null,
          };
        });

        setEvents(list);

        if (!hydratedRef.current) {
          list.forEach((item) => seenIdsRef.current.add(item.id));
          hydratedRef.current = true;
          return;
        }

        const fresh = list.filter((item) => !seenIdsRef.current.has(item.id));
        if (fresh.length > 0) {
          fresh.forEach((item) => seenIdsRef.current.add(item.id));
          setUnreadCount((prev) => prev + fresh.length);
          const newest = fresh[0];
          setToast(newest);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => setToast(null), 6000);
        }
      },
      () => {
        // Ignore transient offline/permission errors
      },
    );

    return () => {
      unsub();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toastCopy = toast ? getEventCopy(toast) : null;

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            setUnreadCount(0);
          }}
          className={`relative p-2 rounded-lg border transition-colors cursor-pointer ${
            open
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
              : 'bg-white/5 border-white/10 text-zinc-300 hover:border-white/25 hover:text-white'
          }`}
          aria-label="ताज़ा सूचनाएँ"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-zinc-950 font-mono text-[10px] font-bold flex items-center justify-center leading-none">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-[68px] sm:top-full sm:mt-2 sm:w-80 rounded-2xl bg-[#13161B] border border-white/15 shadow-2xl overflow-hidden z-50">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-xs font-semibold text-white">
                ताज़ा गतिविधि सूचनाएँ
              </span>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                {events.length}
              </span>
            </div>

            {events.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-zinc-400">
                अभी कोई नई खरीद या लिस्टिंग सूचना नहीं है।
              </p>
            ) : (
              <ul className="max-h-80 overflow-y-auto divide-y divide-white/5">
                {events.map((item) => {
                  const copy = getEventCopy(item);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-3 px-4 py-3 hover:bg-white/[0.03] transition-colors"
                    >
                      <span
                        className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${copy.toneClass}`}
                      >
                        {renderEventIcon(item.type, copy.isAdminMasked, 'w-3.5 h-3.5')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-zinc-200 leading-relaxed break-words">
                          <strong
                            className={
                              copy.isAdminMasked
                                ? 'text-emerald-300 font-semibold'
                                : 'text-white font-semibold'
                            }
                          >
                            {copy.actor}
                          </strong>{' '}
                          {copy.action}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Live real-time popup notification visible to everyone */}
      {toast && toastCopy && (
        <div
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-sm z-[65] rounded-xl bg-[#13161B] border border-amber-500/40 shadow-2xl p-3.5 flex items-start gap-3"
          role="status"
          aria-live="polite"
        >
          <span
            className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${toastCopy.toneClass}`}
          >
            {renderEventIcon(toast.type, toastCopy.isAdminMasked, 'w-4 h-4')}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-amber-300">
              {toastCopy.heading}
            </p>
            <p className="text-xs text-zinc-100 leading-relaxed mt-0.5 break-words">
              <strong
                className={
                  toastCopy.isAdminMasked
                    ? 'text-emerald-300 font-semibold'
                    : 'text-white font-semibold'
                }
              >
                {toastCopy.actor}
              </strong>{' '}
              {toastCopy.action}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer shrink-0"
            aria-label="सूचना बंद करें"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
