import type { Timestamp } from 'firebase/firestore';

export const RANKS = [
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Diamond',
  'Heroic',
  'Master',
  'Grandmaster',
] as const;

export type RankTier = (typeof RANKS)[number];

export const SERVERS = [
  'India',
  'Bangladesh',
  'Singapore',
  'Indonesia',
  'Middle East',
  'Europe',
  'Brazil',
  'North America',
] as const;

export type ServerRegion = (typeof SERVERS)[number];

export type ListingStatus = 'pending_approval' | 'active' | 'rejected' | 'sold';
export type PaymentType = 'listing_fee' | 'verified_badge' | 'verified_buyer_badge' | 'boost_listing' | 'buy_id' | 'support_fee';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';
export type ChatRoleLabel = 'buyer' | 'seller' | 'badge' | 'boost' | 'support';
export type AccountRole = 'buyer' | 'seller';
export type BanDuration = '24h' | '7d' | '30d' | 'permanent';

export const SUPPORT_PROBLEMS = [
  'मेरा पेमेंट कट गया पर ऑर्डर/लिस्टिंग अप्रूव नहीं हुई',
  'गलत UTR नंबर या स्क्रीनशॉट सबमिट हो गया',
  'मेरी लिस्ट की गई फ्री फायर आईडी में बदलाव करना है',
  'खरीदी गई आईडी की लॉगिन जानकारी नहीं मिली',
  'वेरिफाइड सेलर बैज (₹199) अभी तक चालू नहीं हुआ',
  'टॉप बूस्ट (₹79) अभी तक ऊपर नहीं दिख रहा',
  'अन्य समस्या (नीचे विवरण लिखें)',
] as const;

export const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
export const UTR_REGEX = /^[a-zA-Z0-9\-_]+$/;

export const LIMITS = {
  usernameMin: 3,
  usernameMax: 24,
  titleMin: 4,
  titleMax: 80,
  descriptionMax: 600,
  utrMin: 6,
  utrMax: 40,
  adminNoteMax: 240,
  supportDetailsMax: 300,
  messageMax: 1000,
  directMessageMax: 1500,
  screenshotsMin: 5,
  screenshotsMax: 10,
} as const;

export const DEFAULT_SETTINGS: MarketplaceSettings = {
  brandName: 'FFI ID VAULT',
  upiId: 'sunnychauhan@yesfam',
  payeeName: 'Sunny Chauhan',
  customQrDataUrl: '',
  listingFee: 19,
  verifiedFee: 199,
  verifiedBuyerFee: 99,
  boostFee: 79,
  boostDays: 7,
  supportFee: 49,
  supportNote: 'UPI से भुगतान करें, सही UTR नंबर डालें और पेमेंट स्क्रीनशॉट अपलोड करें।',
};

export interface MarketplaceSettings {
  brandName: string;
  upiId: string;
  payeeName: string;
  customQrDataUrl?: string;
  listingFee: number;
  verifiedFee: number;
  verifiedBuyerFee: number;
  boostFee: number;
  boostDays: number;
  supportFee: number;
  supportNote?: string;
  updatedAt?: Timestamp | null;
}

export interface UserAccount {
  uid: string;
  username: string;
  authMode: 'username_password' | 'google_admin';
  accountRole?: AccountRole;
  isVerified: boolean;
  isVerifiedBuyer?: boolean;
  hasSupportAccess: boolean;
  isAdmin: boolean;
  isBanned?: boolean;
  banUntil?: Timestamp | null;
  banReason?: string;
  banDuration?: BanDuration;
  bannedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface SupportTicket {
  id: string;
  userId: string;
  username: string;
  problem: string;
  details: string;
  status: 'open' | 'resolved';
  chatId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PublicProfile {
  uid: string;
  username: string;
  accountRole?: AccountRole;
  isVerified: boolean;
  isVerifiedBuyer?: boolean;
  verifiedAt?: Timestamp | null;
  verifiedBuyerAt?: Timestamp | null;
}

export interface Listing {
  id: string;
  sellerId: string;
  sellerUsername: string;
  title: string;
  level: number;
  brRank: RankTier;
  csRank: RankTier;
  likes: number;
  price: number;
  server: ServerRegion;
  description: string;
  coverThumb: string;
  screenshotCount: number;
  status: ListingStatus;
  isAdminListing?: boolean;
  isBoosted: boolean;
  boostUntil?: Timestamp | null;
  adminNote?: string;
  paymentId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ListingScreenshot {
  id: string;
  index: number;
  imageData: string;
  caption?: string;
}

export const LOGIN_TYPES = ['Google', 'Facebook', 'VK', 'Twitter', 'Other'] as const;
export type LoginType = (typeof LOGIN_TYPES)[number];

export interface ListingCredentials {
  loginType: LoginType;
  loginId: string;
  password: string;
  twoFactorCode?: string;
  recoveryEmail?: string;
  recoveryPassword?: string;
  recoveryTwoFactorCode?: string;
  recoveryNote?: string;
  updatedAt?: Timestamp | null;
}

export function formatCredentialsMessage(creds: Omit<ListingCredentials, 'updatedAt'>): string {
  const lines = [
    'आपकी आईडी का लॉगिन एक्सेस व पासवर्ड:',
    `लॉगिन प्रकार: ${creds.loginType}`,
    `लॉगिन ID / ईमेल: ${creds.loginId.trim()}`,
    `पासवर्ड: ${creds.password.trim()}`,
  ];
  if (creds.twoFactorCode?.trim()) {
    lines.push(`2FA / बैकअप कोड: ${creds.twoFactorCode.trim()}`);
  }
  if (
    creds.recoveryEmail?.trim() ||
    creds.recoveryPassword?.trim() ||
    creds.recoveryTwoFactorCode?.trim()
  ) {
    lines.push('--- रिकवरी Gmail जानकारी ---');
    if (creds.recoveryEmail?.trim()) {
      lines.push(`रिकवरी Gmail: ${creds.recoveryEmail.trim()}`);
    }
    if (creds.recoveryPassword?.trim()) {
      lines.push(`रिकवरी Gmail पासवर्ड: ${creds.recoveryPassword.trim()}`);
    }
    if (creds.recoveryTwoFactorCode?.trim()) {
      lines.push(`रिकवरी Gmail 2FA / बैकअप कोड: ${creds.recoveryTwoFactorCode.trim()}`);
    }
  }
  if (creds.recoveryNote?.trim()) {
    lines.push(`अतिरिक्त जानकारी: ${creds.recoveryNote.trim()}`);
  }
  lines.push('कृपया लॉगिन करके तुरंत अपना पासवर्ड, 2FA और रिकवरी जानकारी बदल लें।');
  return lines.join('\n');
}

export interface PaymentSubmission {
  id: string;
  userId: string;
  username: string;
  type: PaymentType;
  amount: number;
  utrNumber: string;
  listingId?: string;
  listingTitle?: string;
  supportDetails?: string;
  sellerId?: string;
  sellerUsername?: string;
  status: PaymentStatus;
  adminNote?: string;
  chatId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DealChat {
  id: string;
  participantUid: string;
  participantUsername: string;
  roleLabel: ChatRoleLabel;
  paymentId?: string;
  listingId?: string;
  dealTitle: string;
  dealSummary: string;
  utrNumber?: string;
  amount: number;
  status: 'open' | 'closed';
  lastMessage: string;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  isAdmin: boolean;
  text: string;
  createdAt?: Timestamp | null;
}

export interface DirectChat {
  id: string;
  participantUids: [string, string];
  uidA: string;
  usernameA: string;
  uidB: string;
  usernameB: string;
  listingId?: string;
  listingTitle?: string;
  listingPrice?: number;
  lastMessage: string;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface DirectChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  text?: string;
  imageData?: string;
  createdAt?: Timestamp | null;
}

export type ChatTab = 'direct' | 'admin';

export type AppView =
  | 'browse'
  | 'detail'
  | 'sell'
  | 'verified'
  | 'dashboard'
  | 'chats'
  | 'support'
  | 'admin';

export function isBoostActive(listing: Listing): boolean {
  if (!listing.isBoosted || !listing.boostUntil) return false;
  return listing.boostUntil.toMillis() > Date.now();
}

export function formatBoostRemaining(listing: Listing): string {
  if (!isBoostActive(listing) || !listing.boostUntil) return '';
  const diffMs = listing.boostUntil.toMillis() - Date.now();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  if (days > 0) return `${days} दिन ${hours} घंटे बाकी`;
  return `${Math.max(1, hours)} घंटे बाकी`;
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function buildUpiUri(upiId: string, payeeName: string, amount: number, note: string): string {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim() || 'FF Vault',
    am: String(Math.max(1, amount)),
    cu: 'INR',
    tn: note.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

export function isUserBanned(
  user: Pick<UserAccount, 'isAdmin' | 'isBanned' | 'banUntil'> | null | undefined,
): boolean {
  if (!user || user.isAdmin || !user.isBanned) return false;
  if (!user.banUntil) return true; // permanent ban
  return user.banUntil.toMillis() > Date.now();
}

export function formatBanRemaining(
  user: Pick<UserAccount, 'banUntil' | 'banDuration'>,
): string {
  if (!user.banUntil) return 'स्थायी रूप से ब्लॉक (हमेशा के लिए)';
  const diffMs = user.banUntil.toMillis() - Date.now();
  if (diffMs <= 0) return 'ब्लॉक की अवधि समाप्त हो चुकी है';
  const totalMinutes = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days} दिन ${hours} घंटे बाद खुलेगा`;
  if (hours > 0) return `${hours} घंटे ${mins} मिनट बाद खुलेगा`;
  return `${Math.max(1, mins)} मिनट बाद खुलेगा`;
}
