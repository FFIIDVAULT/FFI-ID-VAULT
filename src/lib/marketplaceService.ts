import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  normalizeUsername,
  OperationType,
} from './firebase';
import {
  DEFAULT_SETTINGS,
  type AccountRole,
  type BanDuration,
  type ChatMessage,
  type ChatRoleLabel,
  type DealChat,
  type DirectChat,
  type DirectChatMessage,
  type Listing,
  formatCredentialsMessage,
  type ListingCredentials,
  type ListingScreenshot,
  type LoginType,
  type MarketplaceSettings,
  type PaymentSubmission,
  type PaymentType,
  type RankTier,
  type ServerRegion,
  type SupportTicket,
  type UserAccount,
} from '../types/marketplace';

// ---------- Settings ----------
export async function fetchMarketplaceSettings(): Promise<MarketplaceSettings> {
  const path = 'settings/marketplace';
  try {
    const snap = await getDoc(doc(db, 'settings', 'marketplace'));
    if (!snap.exists()) return { ...DEFAULT_SETTINGS };
    const data = snap.data();
    return {
      brandName: typeof data.brandName === 'string' && data.brandName.trim() ? data.brandName : DEFAULT_SETTINGS.brandName,
      upiId: typeof data.upiId === 'string' && data.upiId.trim() ? data.upiId : DEFAULT_SETTINGS.upiId,
      payeeName: typeof data.payeeName === 'string' && data.payeeName.trim() ? data.payeeName : DEFAULT_SETTINGS.payeeName,
      customQrDataUrl: typeof data.customQrDataUrl === 'string' ? data.customQrDataUrl : '',
      listingFee: typeof data.listingFee === 'number' ? data.listingFee : 19,
      verifiedFee: typeof data.verifiedFee === 'number' ? data.verifiedFee : 199,
      verifiedBuyerFee: typeof data.verifiedBuyerFee === 'number' ? data.verifiedBuyerFee : 99,
      boostFee: typeof data.boostFee === 'number' ? data.boostFee : 79,
      boostDays: typeof data.boostDays === 'number' ? data.boostDays : 7,
      supportFee: typeof data.supportFee === 'number' ? data.supportFee : 49,
      supportNote: typeof data.supportNote === 'string' ? data.supportNote : DEFAULT_SETTINGS.supportNote,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    // Public fallback so marketplace renders even if settings doc hasn't been saved yet
    console.warn('Could not read settings, using defaults:', error);
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveMarketplaceSettings(settings: Omit<MarketplaceSettings, 'updatedAt'>): Promise<void> {
  const path = 'settings/marketplace';
  try {
    const payload: Record<string, unknown> = {
      brandName: settings.brandName.trim().slice(0, 40) || 'FFI ID VAULT',
      upiId: settings.upiId.trim().slice(0, 80) || 'sunnychauhan@yesfam',
      payeeName: settings.payeeName.trim().slice(0, 60) || 'Sunny Chauhan',
      listingFee: Math.max(0, Math.round(settings.listingFee)),
      verifiedFee: Math.max(0, Math.round(settings.verifiedFee)),
      verifiedBuyerFee: Math.max(0, Math.round(settings.verifiedBuyerFee)),
      boostFee: Math.max(0, Math.round(settings.boostFee)),
      boostDays: Math.max(1, Math.min(365, Math.round(settings.boostDays))),
      supportFee: Math.max(0, Math.round(settings.supportFee)),
      updatedAt: serverTimestamp(),
    };
    if (settings.customQrDataUrl) payload.customQrDataUrl = settings.customQrDataUrl;
    if (settings.supportNote) payload.supportNote = settings.supportNote.trim().slice(0, 240);
    await setDoc(doc(db, 'settings', 'marketplace'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Users & Profiles ----------
export async function checkUsernameTaken(username: string): Promise<boolean> {
  const clean = normalizeUsername(username);
  if (clean.length < 3) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchUserAccount(uid: string, email: string | null, emailVerified: boolean): Promise<UserAccount | null> {
  // Guard against race conditions where signOut ran while onAuthStateChanged callback was still queued
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }

  try {
    // Ensure the Firebase Auth ID token is ready before reading owner-protected docs
    await auth.currentUser.getIdToken();
  } catch {
    return null;
  }

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }

  const normalizedEmail = (email || '').toLowerCase();
  const isBootstrappedOwner =
    normalizedEmail === ADMIN_EMAIL.toLowerCase() && Boolean(emailVerified);

  try {
    const [userSnap, adminSnap, publicSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'admins', uid)).catch(() => null),
      getDoc(doc(db, 'publicProfiles', uid)).catch(() => null),
    ]);

    const isAdmin = isBootstrappedOwner || Boolean(adminSnap && adminSnap.exists());

    if (userSnap.exists()) {
      const data = userSnap.data();
      const pubVerified = publicSnap && publicSnap.exists() ? Boolean(publicSnap.data().isVerified) : false;
      const pubVerifiedBuyer = publicSnap && publicSnap.exists() ? Boolean(publicSnap.data().isVerifiedBuyer) : false;
      return {
        uid,
        username: String(data.username),
        authMode: data.authMode === 'google_admin' ? 'google_admin' : 'username_password',
        accountRole: data.accountRole === 'seller' ? 'seller' : 'buyer',
        isVerified: Boolean(data.isVerified) || pubVerified,
        isVerifiedBuyer: Boolean(data.isVerifiedBuyer) || pubVerifiedBuyer,
        hasSupportAccess: Boolean(data.hasSupportAccess) || isAdmin,
        isAdmin,
        isBanned: isAdmin ? false : Boolean(data.isBanned),
        banUntil: (data.banUntil as Timestamp) ?? null,
        banReason: typeof data.banReason === 'string' ? data.banReason : undefined,
        banDuration:
          data.banDuration === '24h' ||
          data.banDuration === '7d' ||
          data.banDuration === '30d' ||
          data.banDuration === 'permanent'
            ? data.banDuration
            : undefined,
        bannedAt: (data.bannedAt as Timestamp) ?? null,
        createdAt: data.createdAt ?? null,
      };
    }

    // Auto-create admin account record on first admin sign-in
    if (isAdmin) {
      const adminUsername = 'ffvault_admin';
      const now = serverTimestamp();
      await setDoc(doc(db, 'users', uid), {
        username: adminUsername,
        authMode: 'google_admin',
        isVerified: false,
        isVerifiedBuyer: false,
        hasSupportAccess: false,
        createdAt: now,
      });
      await setDoc(doc(db, 'publicProfiles', uid), {
        username: adminUsername,
        isVerified: false,
        isVerifiedBuyer: false,
        createdAt: now,
      });
      if (normalizedEmail) {
        await setDoc(doc(db, 'admins', uid), {
          email: normalizedEmail,
          createdAt: now,
        });
      }
      return {
        uid,
        username: adminUsername,
        authMode: 'google_admin',
        isVerified: false,
        isVerifiedBuyer: false,
        hasSupportAccess: true,
        isAdmin: true,
        createdAt: null,
      };
    }
    return null;
  } catch (error) {
    // Ignore transient denial caused by concurrent signOut
    if (!auth.currentUser || auth.currentUser.uid !== uid) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function createUsernameProfile(
  uid: string,
  username: string,
  accountRole: AccountRole = 'buyer',
): Promise<UserAccount> {
  const clean = normalizeUsername(username);
  const safeRole: AccountRole = accountRole === 'seller' ? 'seller' : 'buyer';
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, 'usernames', clean), {
      uid,
      createdAt: now,
    });
    await setDoc(doc(db, 'users', uid), {
      username: clean,
      authMode: 'username_password',
      accountRole: safeRole,
      isVerified: false,
      isVerifiedBuyer: false,
      hasSupportAccess: false,
      createdAt: now,
    });
    await setDoc(doc(db, 'publicProfiles', uid), {
      username: clean,
      accountRole: safeRole,
      isVerified: false,
      isVerifiedBuyer: false,
      createdAt: now,
    });
    return {
      uid,
      username: clean,
      authMode: 'username_password',
      accountRole: safeRole,
      isVerified: false,
      isVerifiedBuyer: false,
      hasSupportAccess: false,
      isAdmin: false,
      createdAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function fetchVerifiedSellerIds(): Promise<Set<string>> {
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('isVerified', '==', true),
      limit(200),
    );
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    console.warn('Could not load verified profiles:', error);
    return new Set();
  }
}

export async function fetchVerifiedBuyerIds(): Promise<Set<string>> {
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('isVerifiedBuyer', '==', true),
      limit(200),
    );
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    console.warn('Could not load verified buyer profiles:', error);
    return new Set();
  }
}

export async function adminFetchAllUsers(): Promise<
  Array<{
    uid: string;
    username: string;
    accountRole: AccountRole;
    isVerified: boolean;
    isVerifiedBuyer: boolean;
    hasSupportAccess: boolean;
    authMode: string;
    isBanned: boolean;
    banUntil: Timestamp | null;
    banReason: string;
    banDuration?: BanDuration;
  }>
> {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid) return [];
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        username: String(data.username || 'user'),
        accountRole: data.accountRole === 'seller' ? 'seller' : 'buyer',
        isVerified: Boolean(data.isVerified),
        isVerifiedBuyer: Boolean(data.isVerifiedBuyer),
        hasSupportAccess: Boolean(data.hasSupportAccess),
        authMode: String(data.authMode || 'username_password'),
        isBanned: Boolean(data.isBanned),
        banUntil: (data.banUntil as Timestamp) ?? null,
        banReason: typeof data.banReason === 'string' ? data.banReason : '',
        banDuration:
          data.banDuration === '24h' ||
          data.banDuration === '7d' ||
          data.banDuration === '30d' ||
          data.banDuration === 'permanent'
            ? data.banDuration
            : undefined,
      };
    });
  } catch (error) {
    if (!auth.currentUser || auth.currentUser.uid !== activeUid) return [];
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminBanUser(
  uid: string,
  duration: BanDuration,
  reason: string,
): Promise<void> {
  const msByDuration: Record<Exclude<BanDuration, 'permanent'>, number> = {
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
  };
  const cleanReason = reason.trim().slice(0, 240) || 'नियमों का उल्लंघन';
  const banUntil =
    duration === 'permanent'
      ? null
      : Timestamp.fromMillis(Date.now() + msByDuration[duration]);
  try {
    await updateDoc(doc(db, 'users', uid), {
      isBanned: true,
      banDuration: duration,
      banUntil,
      banReason: cleanReason,
      bannedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminUnbanUser(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isBanned: false,
      banUntil: null,
      banReason: '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminSetUserSupportAccess(uid: string, enabled: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), { hasSupportAccess: enabled });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminSetUserVerified(uid: string, verified: boolean): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), { isVerified: verified });
    batch.update(doc(db, 'publicProfiles', uid), verified
      ? { isVerified: true, verifiedAt: serverTimestamp() }
      : { isVerified: false });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function adminSetUserVerifiedBuyer(uid: string, verified: boolean): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), { isVerifiedBuyer: verified });
    batch.update(doc(db, 'publicProfiles', uid), verified
      ? { isVerifiedBuyer: true, verifiedBuyerAt: serverTimestamp() }
      : { isVerifiedBuyer: false });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

// ---------- Listings ----------
function mapListing(id: string, data: Record<string, unknown>): Listing {
  const sellerUsername = String(data.sellerUsername || '');
  const isAdminListing =
    Boolean(data.isAdminListing) || sellerUsername.trim().toLowerCase() === 'ffvault_admin';
  return {
    id,
    sellerId: String(data.sellerId || ''),
    sellerUsername,
    title: String(data.title || ''),
    level: Number(data.level || 0),
    brRank: (data.brRank as RankTier) || 'Bronze',
    csRank: (data.csRank as RankTier) || 'Bronze',
    likes: Number(data.likes || 0),
    price: Number(data.price || 0),
    server: (data.server as ServerRegion) || 'India',
    description: String(data.description || ''),
    coverThumb: String(data.coverThumb || ''),
    screenshotCount: Number(data.screenshotCount || 5),
    status: (data.status as Listing['status']) || 'pending_approval',
    isAdminListing,
    isBoosted: Boolean(data.isBoosted),
    boostUntil: (data.boostUntil as Timestamp) ?? null,
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
    paymentId: typeof data.paymentId === 'string' ? data.paymentId : undefined,
    createdAt: (data.createdAt as Timestamp) ?? null,
    updatedAt: (data.updatedAt as Timestamp) ?? null,
  };
}

export async function fetchPublicListings(): Promise<Listing[]> {
  try {
    const q = query(
      collection(db, 'listings'),
      where('status', '==', 'active'),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapListing(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'listings');
  }
}

export async function fetchSellerListings(sellerId: string): Promise<Listing[]> {
  try {
    const q = query(
      collection(db, 'listings'),
      where('sellerId', '==', sellerId),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapListing(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'listings');
  }
}

export async function adminFetchAllListings(): Promise<Listing[]> {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid) return [];
  try {
    const q = query(collection(db, 'listings'), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapListing(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    if (!auth.currentUser || auth.currentUser.uid !== activeUid) return [];
    handleFirestoreError(error, OperationType.LIST, 'listings');
  }
}

export async function fetchListingById(listingId: string): Promise<Listing | null> {
  try {
    const snap = await getDoc(doc(db, 'listings', listingId));
    if (!snap.exists()) return null;
    return mapListing(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `listings/${listingId}`);
  }
}

export async function fetchListingScreenshots(listingId: string): Promise<ListingScreenshot[]> {
  const path = `listings/${listingId}/screenshots`;
  try {
    const q = query(collection(db, 'listings', listingId, 'screenshots'), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        index: Number(d.data().index ?? 0),
        imageData: String(d.data().imageData || ''),
        caption: typeof d.data().caption === 'string' ? d.data().caption : undefined,
      }))
      .sort((a, b) => a.index - b.index);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SubmitListingInput {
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
  screenshots: string[]; // 5 to 10 compressed images
  listingFee: number;
  utrNumber: string;
  paymentProofDataUrl: string;
}

export async function submitListingWithPayment(input: SubmitListingInput): Promise<{ listingId: string; paymentId: string }> {
  const listingRef = doc(collection(db, 'listings'));
  const paymentRef = doc(collection(db, 'payments'));

  try {
    // 1. Create parent listing doc first so subcollection Master Gate sees it
    await setDoc(listingRef, {
      sellerId: input.sellerId,
      sellerUsername: input.sellerUsername,
      title: input.title.trim().slice(0, 80),
      level: Math.round(input.level),
      brRank: input.brRank,
      csRank: input.csRank,
      likes: Math.round(input.likes),
      price: Math.round(input.price),
      server: input.server,
      description: input.description.trim().slice(0, 600),
      coverThumb: input.coverThumb,
      screenshotCount: Math.min(10, Math.max(5, input.screenshots.length)),
      status: 'pending_approval',
      isBoosted: false,
      paymentId: paymentRef.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Upload 5 to 10 screenshots into individual subcollection docs
    const shotBatch = writeBatch(db);
    input.screenshots.slice(0, 10).forEach((imgData, idx) => {
      const shotRef = doc(db, 'listings', listingRef.id, 'screenshots', `shot_${idx + 1}`);
      shotBatch.set(shotRef, {
        index: idx,
        imageData: imgData,
        caption: `Screenshot ${idx + 1}`,
        createdAt: serverTimestamp(),
      });
    });
    await shotBatch.commit();

    // 3. Create linked listing fee payment doc
    await setDoc(paymentRef, {
      userId: input.sellerId,
      username: input.sellerUsername,
      type: 'listing_fee',
      amount: Math.max(1, Math.round(input.listingFee)),
      utrNumber: input.utrNumber.trim(),
      listingId: listingRef.id,
      listingTitle: input.title.trim().slice(0, 80),
      sellerId: input.sellerId,
      sellerUsername: input.sellerUsername,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 4. Upload payment proof screenshot into subcollection
    await setDoc(doc(db, 'payments', paymentRef.id, 'proof', 'receipt'), {
      imageData: input.paymentProofDataUrl,
      createdAt: serverTimestamp(),
    });

    return { listingId: listingRef.id, paymentId: paymentRef.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'listings');
  }
}

export async function deleteListingByOwnerOrAdmin(listingId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'listings', listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `listings/${listingId}`);
  }
}

export interface AdminCreateListingInput {
  adminUid: string;
  adminUsername: string;
  title: string;
  level: number;
  brRank: RankTier;
  csRank: RankTier;
  likes: number;
  price: number;
  server: ServerRegion;
  description: string;
  coverThumb: string;
  screenshots: string[]; // 1 to 10 compressed images
  credentials?: Omit<ListingCredentials, 'updatedAt'>;
}

export async function saveListingCredentials(
  listingId: string,
  credentials: Omit<ListingCredentials, 'updatedAt'>,
): Promise<void> {
  const path = `listings/${listingId}/credentials/login`;
  try {
    const payload: Record<string, unknown> = {
      loginType: credentials.loginType,
      loginId: credentials.loginId.trim().slice(0, 160),
      password: credentials.password.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    };
    const twoFa = (credentials.twoFactorCode || '').trim().slice(0, 200);
    if (twoFa) payload.twoFactorCode = twoFa;
    const recEmail = (credentials.recoveryEmail || '').trim().slice(0, 160);
    if (recEmail) payload.recoveryEmail = recEmail;
    const recPass = (credentials.recoveryPassword || '').trim().slice(0, 160);
    if (recPass) payload.recoveryPassword = recPass;
    const recTwoFa = (credentials.recoveryTwoFactorCode || '').trim().slice(0, 200);
    if (recTwoFa) payload.recoveryTwoFactorCode = recTwoFa;
    const note = (credentials.recoveryNote || '').trim().slice(0, 300);
    if (note) payload.recoveryNote = note;
    await setDoc(doc(db, 'listings', listingId, 'credentials', 'login'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchListingCredentials(
  listingId: string,
): Promise<ListingCredentials | null> {
  if (!auth.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, 'listings', listingId, 'credentials', 'login'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      loginType:
        data.loginType === 'Google' ||
        data.loginType === 'Facebook' ||
        data.loginType === 'VK' ||
        data.loginType === 'Twitter' ||
        data.loginType === 'Other'
          ? data.loginType
          : 'Other',
      loginId: String(data.loginId || ''),
      password: String(data.password || ''),
      twoFactorCode: typeof data.twoFactorCode === 'string' ? data.twoFactorCode : undefined,
      recoveryEmail: typeof data.recoveryEmail === 'string' ? data.recoveryEmail : undefined,
      recoveryPassword: typeof data.recoveryPassword === 'string' ? data.recoveryPassword : undefined,
      recoveryTwoFactorCode: typeof data.recoveryTwoFactorCode === 'string' ? data.recoveryTwoFactorCode : undefined,
      recoveryNote: typeof data.recoveryNote === 'string' ? data.recoveryNote : undefined,
      updatedAt: (data.updatedAt as Timestamp) ?? null,
    };
  } catch {
    return null;
  }
}

export async function deleteListingCredentials(listingId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'listings', listingId, 'credentials', 'login'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `listings/${listingId}/credentials/login`);
  }
}

export async function adminCreateListing(input: AdminCreateListingInput): Promise<string> {
  const listingRef = doc(collection(db, 'listings'));
  try {
    await setDoc(listingRef, {
      sellerId: input.adminUid,
      sellerUsername: input.adminUsername,
      title: input.title.trim().slice(0, 80),
      level: Math.round(input.level),
      brRank: input.brRank,
      csRank: input.csRank,
      likes: Math.round(input.likes),
      price: Math.round(input.price),
      server: input.server,
      description: input.description.trim().slice(0, 600),
      coverThumb: input.coverThumb,
      screenshotCount: Math.min(10, Math.max(1, input.screenshots.length)),
      status: 'active',
      isAdminListing: true,
      isBoosted: false,
      adminNote: 'Official Admin ID',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    input.screenshots.slice(0, 10).forEach((imgData, idx) => {
      const shotRef = doc(collection(db, 'listings', listingRef.id, 'screenshots'));
      batch.set(shotRef, {
        index: idx,
        imageData: imgData,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();

    if (input.credentials?.loginId.trim() && input.credentials?.password.trim()) {
      await saveListingCredentials(listingRef.id, input.credentials);
    }

    await logActivityEvent({
      type: 'list',
      username: input.adminUsername,
      listingTitle: input.title,
      isAdmin: true,
    });

    return listingRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'listings');
  }
}

export async function adminUpdateListingStatus(
  listingId: string,
  status: Listing['status'],
  adminNote?: string,
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (adminNote !== undefined) payload.adminNote = adminNote.trim().slice(0, 240);
    await updateDoc(doc(db, 'listings', listingId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function adminBoostListing(listingId: string, days: number): Promise<void> {
  try {
    const boostUntil = Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
    await updateDoc(doc(db, 'listings', listingId), {
      isBoosted: true,
      boostUntil,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listingId}`);
  }
}

// ---------- Payments ----------
function mapPayment(id: string, data: Record<string, unknown>): PaymentSubmission {
  return {
    id,
    userId: String(data.userId || ''),
    username: String(data.username || ''),
    type: (data.type as PaymentType) || 'buy_id',
    amount: Number(data.amount || 0),
    utrNumber: String(data.utrNumber || ''),
    listingId: typeof data.listingId === 'string' ? data.listingId : undefined,
    listingTitle: typeof data.listingTitle === 'string' ? data.listingTitle : undefined,
    supportDetails: typeof data.supportDetails === 'string' ? data.supportDetails : undefined,
    sellerId: typeof data.sellerId === 'string' ? data.sellerId : undefined,
    sellerUsername: typeof data.sellerUsername === 'string' ? data.sellerUsername : undefined,
    status: (data.status as PaymentSubmission['status']) || 'pending',
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
    chatId: typeof data.chatId === 'string' ? data.chatId : undefined,
    createdAt: (data.createdAt as Timestamp) ?? null,
    updatedAt: (data.updatedAt as Timestamp) ?? null,
  };
}

export async function submitPaymentWithProof(input: {
  userId: string;
  username: string;
  type: PaymentType;
  amount: number;
  utrNumber: string;
  proofImageData: string;
  listingId?: string;
  listingTitle?: string;
  supportDetails?: string;
  sellerId?: string;
  sellerUsername?: string;
}): Promise<string> {
  const paymentRef = doc(collection(db, 'payments'));
  try {
    const payload: Record<string, unknown> = {
      userId: input.userId,
      username: input.username,
      type: input.type,
      amount: Math.max(1, Math.round(input.amount)),
      utrNumber: input.utrNumber.trim(),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.listingId) payload.listingId = input.listingId;
    if (input.listingTitle) payload.listingTitle = input.listingTitle.slice(0, 80);
    if (input.supportDetails) payload.supportDetails = input.supportDetails.trim().slice(0, 300);
    if (input.sellerId) payload.sellerId = input.sellerId;
    if (input.sellerUsername) payload.sellerUsername = input.sellerUsername;

    await setDoc(paymentRef, payload);
    await setDoc(doc(db, 'payments', paymentRef.id, 'proof', 'receipt'), {
      imageData: input.proofImageData,
      createdAt: serverTimestamp(),
    });
    return paymentRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'payments');
  }
}

export async function fetchUserPayments(userId: string): Promise<PaymentSubmission[]> {
  try {
    const q = query(
      collection(db, 'payments'),
      where('userId', '==', userId),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPayment(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function adminFetchAllPayments(): Promise<PaymentSubmission[]> {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid) return [];
  try {
    const q = query(collection(db, 'payments'), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPayment(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    if (!auth.currentUser || auth.currentUser.uid !== activeUid) return [];
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function fetchPaymentProof(paymentId: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'payments', paymentId, 'proof', 'receipt'));
    if (!snap.exists()) return null;
    return String(snap.data().imageData || '');
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `payments/${paymentId}/proof/receipt`);
  }
}

export async function adminApprovePayment(
  payment: PaymentSubmission,
  settings: MarketplaceSettings,
  adminUid: string,
  adminName: string,
): Promise<string | null> {
  try {
    let createdChatId: string | null = null;
    let dealTitle = '';
    let dealSummary = '';
    let roleLabel: ChatRoleLabel = 'buyer';

    if (payment.type === 'listing_fee' && payment.listingId) {
      const listing = await fetchListingById(payment.listingId);
      await adminUpdateListingStatus(payment.listingId, 'active', 'Listing payment verified and approved.');
      roleLabel = 'seller';
      dealTitle = `Listing Live: ${payment.listingTitle || 'Free Fire ID'}`;
      dealSummary = listing
        ? `Level ${listing.level} · BR ${listing.brRank} · CS ${listing.csRank} · ${listing.likes.toLocaleString()} Likes · ${listing.server} · Price ₹${listing.price.toLocaleString('en-IN')} · Fee ₹${payment.amount} · UTR ${payment.utrNumber}`
        : `Listing fee ₹${payment.amount} approved · UTR ${payment.utrNumber}`;
      await logActivityEvent({
        type: 'list',
        username: payment.username,
        listingTitle: payment.listingTitle || listing?.title || 'फ्री फायर आईडी',
        isAdmin: false,
      });
    } else if (payment.type === 'verified_badge') {
      await adminSetUserVerified(payment.userId, true);
      roleLabel = 'badge';
      dealTitle = `वेरिफाइड सेलर बैज: @${payment.username}`;
      dealSummary = `@${payment.username} के लिए स्थायी वेरिफाइड सेलर बैज चालू कर दिया गया है · शुल्क ${payment.amount ? `₹${payment.amount}` : ''} · UTR ${payment.utrNumber}`;
      await logActivityEvent({
        type: 'seller_badge',
        username: payment.username,
        listingTitle: 'वेरिफाइड सेलर बैज',
        isAdmin: false,
      });
    } else if (payment.type === 'verified_buyer_badge') {
      await adminSetUserVerifiedBuyer(payment.userId, true);
      roleLabel = 'badge';
      dealTitle = `वेरिफाइड खरीदार बैज: @${payment.username}`;
      dealSummary = `@${payment.username} के लिए स्थायी वेरिफाइड खरीदार बैज चालू कर दिया गया है · शुल्क ${payment.amount ? `₹${payment.amount}` : ''} · UTR ${payment.utrNumber}`;
      await logActivityEvent({
        type: 'buyer_badge',
        username: payment.username,
        listingTitle: 'वेरिफाइड खरीदार बैज',
        isAdmin: false,
      });
    } else if (payment.type === 'boost_listing' && payment.listingId) {
      await adminBoostListing(payment.listingId, settings.boostDays);
      roleLabel = 'boost';
      dealTitle = `Top Boost (${settings.boostDays} Days): ${payment.listingTitle || 'Free Fire ID'}`;
      dealSummary = `Listing boosted to top of marketplace for ${settings.boostDays} days · Fee ₹${payment.amount} · UTR ${payment.utrNumber}`;
      await logActivityEvent({
        type: 'boost',
        username: payment.username,
        listingTitle: payment.listingTitle || 'फ्री फायर आईडी',
        isAdmin: false,
      });
    } else if (payment.type === 'support_fee') {
      await adminSetUserSupportAccess(payment.userId, true);
      roleLabel = 'support';
      dealTitle = `आजीवन सहायता चालू: @${payment.username}`;
      dealSummary = `₹${payment.amount} भुगतान सत्यापित — अब @${payment.username} हमेशा के लिए मुफ़्त सहायता अनुरोध भेज सकते हैं। | UTR: ${payment.utrNumber}`;
      await logActivityEvent({
        type: 'support',
        username: payment.username,
        listingTitle: 'आजीवन सहायता सेवा',
        isAdmin: false,
      });
    } else if (payment.type === 'buy_id') {
      const listing = payment.listingId ? await fetchListingById(payment.listingId) : null;
      if (payment.listingId) {
        await adminUpdateListingStatus(payment.listingId, 'sold', `Sold to @${payment.username}`);
      }
      roleLabel = 'buyer';
      dealTitle = `Order Deal: ${payment.listingTitle || 'Free Fire ID'}`;
      dealSummary = listing
        ? `Buyer: @${payment.username} | ${listing.isAdminListing ? 'Seller: एडमिन' : `Seller: @${listing.sellerUsername}`} | Level ${listing.level} | BR: ${listing.brRank} | CS: ${listing.csRank} | Likes: ${listing.likes.toLocaleString()} | Server: ${listing.server} | Price: ₹${listing.price.toLocaleString('en-IN')} | UTR: ${payment.utrNumber}`
        : `Buyer: @${payment.username} | Amount: ₹${payment.amount.toLocaleString('en-IN')} | UTR: ${payment.utrNumber}`;
      await logActivityEvent({
        type: 'buy',
        username: payment.username,
        listingTitle: payment.listingTitle || listing?.title || 'फ्री फायर आईडी',
        isAdmin: false,
      });
    }

    // Auto-create deal chat with complete details so Admin can chat immediately
    let savedCreds: ListingCredentials | null = null;
    if (payment.type === 'buy_id' && payment.listingId) {
      savedCreds = await fetchListingCredentials(payment.listingId);
    }

    createdChatId = await createDealChat({
      participantUid: payment.userId,
      participantUsername: payment.username,
      roleLabel,
      paymentId: payment.id,
      listingId: payment.listingId,
      dealTitle,
      dealSummary,
      utrNumber: payment.utrNumber,
      amount: payment.amount,
      adminUid,
      adminName,
      openingMessage:
        payment.type === 'buy_id'
          ? savedCreds
            ? `पेमेंट स्वीकार हो गया है (UTR: ${payment.utrNumber})। नीचे आपकी खरीदी गई आईडी का लॉगिन एक्सेस और पासवर्ड भेज दिया गया है।`
            : `पेमेंट स्वीकार हो गया है (UTR: ${payment.utrNumber})। आईडी की सभी जानकारी ऊपर है — एडमिन 10 मिनट के अंदर आपको यहीं पूरा एक्सेस और पासवर्ड देंगे।`
          : `पेमेंट स्वीकार हो गया है (UTR: ${payment.utrNumber})। आपका अनुरोध चालू कर दिया गया है।`,
    });

    if (savedCreds && createdChatId) {
      await sendChatMessage(
        createdChatId,
        adminUid,
        adminName,
        true,
        formatCredentialsMessage(savedCreds),
      );
    }

    await updateDoc(doc(db, 'payments', payment.id), {
      status: 'approved',
      adminNote: 'Verified and approved by admin.',
      chatId: createdChatId,
      updatedAt: serverTimestamp(),
    });

    return createdChatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

export async function adminRejectPayment(payment: PaymentSubmission, reason: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', payment.id), {
      status: 'rejected',
      adminNote: reason.trim().slice(0, 240) || 'Payment could not be verified.',
      updatedAt: serverTimestamp(),
    });
    if (payment.type === 'listing_fee' && payment.listingId) {
      await adminUpdateListingStatus(payment.listingId, 'rejected', reason.trim().slice(0, 240));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

// ---------- Deal Chats ----------
export async function createDealChat(input: {
  participantUid: string;
  participantUsername: string;
  roleLabel: ChatRoleLabel;
  paymentId?: string;
  listingId?: string;
  dealTitle: string;
  dealSummary: string;
  utrNumber?: string;
  amount: number;
  adminUid: string;
  adminName: string;
  openingMessage: string;
}): Promise<string> {
  const chatRef = doc(collection(db, 'chats'));
  try {
    const payload: Record<string, unknown> = {
      participantUid: input.participantUid,
      participantUsername: input.participantUsername,
      roleLabel: input.roleLabel,
      dealTitle: input.dealTitle.slice(0, 100),
      dealSummary: input.dealSummary.slice(0, 600),
      amount: Math.max(0, Math.round(input.amount)),
      status: 'open',
      lastMessage: input.openingMessage.slice(0, 200),
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };
    if (input.paymentId) payload.paymentId = input.paymentId;
    if (input.listingId) payload.listingId = input.listingId;
    if (input.utrNumber) payload.utrNumber = input.utrNumber.slice(0, 40);

    await setDoc(chatRef, payload);

    await addDoc(collection(db, 'chats', chatRef.id, 'messages'), {
      senderUid: input.adminUid,
      senderName: input.adminName.slice(0, 40),
      isAdmin: true,
      text: input.openingMessage.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    return chatRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'chats');
  }
}

export function mapChat(id: string, data: Record<string, unknown>): DealChat {
  return {
    id,
    participantUid: String(data.participantUid || ''),
    participantUsername: String(data.participantUsername || ''),
    roleLabel: (data.roleLabel as ChatRoleLabel) || 'buyer',
    paymentId: typeof data.paymentId === 'string' ? data.paymentId : undefined,
    listingId: typeof data.listingId === 'string' ? data.listingId : undefined,
    dealTitle: String(data.dealTitle || ''),
    dealSummary: String(data.dealSummary || ''),
    utrNumber: typeof data.utrNumber === 'string' ? data.utrNumber : undefined,
    amount: Number(data.amount || 0),
    status: data.status === 'closed' ? 'closed' : 'open',
    lastMessage: String(data.lastMessage || ''),
    lastMessageAt: (data.lastMessageAt as Timestamp) ?? null,
    createdAt: (data.createdAt as Timestamp) ?? null,
  };
}

export function mapChatMessage(id: string, data: Record<string, unknown>): ChatMessage {
  return {
    id,
    senderUid: String(data.senderUid || ''),
    senderName: String(data.senderName || ''),
    isAdmin: Boolean(data.isAdmin),
    text: String(data.text || ''),
    createdAt: (data.createdAt as Timestamp) ?? null,
  };
}

export async function sendChatMessage(
  chatId: string,
  senderUid: string,
  senderName: string,
  isAdmin: boolean,
  text: string,
): Promise<void> {
  const clean = text.trim().slice(0, 2000);
  if (!clean) return;
  try {
    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      senderUid,
      senderName: senderName.slice(0, 40),
      isAdmin,
      text: clean,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'chats', chatId), {
      lastMessage: clean.slice(0, 200),
      lastMessageAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}/messages`);
  }
}

export async function adminToggleChatStatus(chatId: string, status: 'open' | 'closed'): Promise<void> {
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      status,
      lastMessageAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export function getChatMessagesQuery(chatId: string) {
  return query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150),
  );
}

// ---------- Lifetime Support Tickets ----------
function mapSupportTicket(id: string, data: Record<string, unknown>): SupportTicket {
  return {
    id,
    userId: String(data.userId || ''),
    username: String(data.username || ''),
    problem: String(data.problem || ''),
    details: String(data.details || ''),
    status: data.status === 'resolved' ? 'resolved' : 'open',
    chatId: typeof data.chatId === 'string' ? data.chatId : undefined,
    createdAt: (data.createdAt as Timestamp) ?? null,
    updatedAt: (data.updatedAt as Timestamp) ?? null,
  };
}

export async function createSupportTicket(input: {
  userId: string;
  username: string;
  problem: string;
  details: string;
}): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'supportTickets'), {
      userId: input.userId,
      username: input.username,
      problem: input.problem.slice(0, 100),
      details: input.details.trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'supportTickets');
  }
}

export async function fetchUserSupportTickets(userId: string): Promise<SupportTicket[]> {
  try {
    const q = query(
      collection(db, 'supportTickets'),
      where('userId', '==', userId),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSupportTicket(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

export async function adminFetchAllSupportTickets(): Promise<SupportTicket[]> {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid) return [];
  try {
    const q = query(collection(db, 'supportTickets'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSupportTicket(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    if (!auth.currentUser || auth.currentUser.uid !== activeUid) return [];
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

export async function adminUpdateSupportTicket(
  ticketId: string,
  updates: { status?: 'open' | 'resolved'; chatId?: string },
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status) payload.status = updates.status;
    if (updates.chatId) payload.chatId = updates.chatId;
    await updateDoc(doc(db, 'supportTickets', ticketId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

// ---------- Free Direct Buyer-Seller Chats ----------
export function buildDirectChatId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export async function findUserByUsername(
  rawUsername: string,
): Promise<{ uid: string; username: string; isVerified: boolean } | null> {
  const clean = normalizeUsername(rawUsername);
  if (clean.length < 3) return null;
  try {
    const claimSnap = await getDoc(doc(db, 'usernames', clean));
    if (!claimSnap.exists()) return null;
    const uid = String(claimSnap.data().uid || '');
    if (!uid) return null;
    const pubSnap = await getDoc(doc(db, 'publicProfiles', uid)).catch(() => null);
    if (pubSnap && pubSnap.exists()) {
      const pdata = pubSnap.data();
      return {
        uid,
        username: String(pdata.username || clean),
        isVerified: Boolean(pdata.isVerified),
      };
    }
    return { uid, username: clean, isVerified: false };
  } catch {
    return null;
  }
}

export async function getOrCreateDirectChat(input: {
  myUid: string;
  myUsername: string;
  otherUid: string;
  otherUsername: string;
  listingId?: string;
  listingTitle?: string;
  listingPrice?: number;
}): Promise<string> {
  if (!input.myUid || !input.otherUid || input.myUid === input.otherUid) {
    throw new Error('डायरेक्ट चैट केवल दूसरे यूज़र के साथ शुरू की जा सकती है।');
  }
  if (input.otherUsername.trim().toLowerCase() === 'ffvault_admin') {
    throw new Error('एडमिन से डायरेक्ट चैट उपलब्ध नहीं है। केवल विक्रेता (सेलर) से चैट करें।');
  }
  const chatId = buildDirectChatId(input.myUid, input.otherUid);
  const chatRef = doc(db, 'directChats', chatId);
  const [uidA, usernameA, uidB, usernameB] =
    input.myUid < input.otherUid
      ? [input.myUid, input.myUsername, input.otherUid, input.otherUsername]
      : [input.otherUid, input.otherUsername, input.myUid, input.myUsername];

  try {
    const snap = await getDoc(chatRef);
    if (snap.exists()) {
      if (input.listingId && input.listingTitle) {
        await updateDoc(chatRef, {
          listingId: input.listingId,
          listingTitle: input.listingTitle.slice(0, 80),
          listingPrice: Math.max(0, Math.round(input.listingPrice ?? 0)),
          lastMessageAt: serverTimestamp(),
        });
      }
      return chatId;
    }

    const payload: Record<string, unknown> = {
      participantUids: [uidA, uidB],
      uidA,
      usernameA,
      uidB,
      usernameB,
      lastMessage: '',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };
    if (input.listingId) payload.listingId = input.listingId;
    if (input.listingTitle) payload.listingTitle = input.listingTitle.slice(0, 80);
    if (typeof input.listingPrice === 'number') {
      payload.listingPrice = Math.max(0, Math.round(input.listingPrice));
    }
    await setDoc(chatRef, payload);
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `directChats/${chatId}`);
  }
}

export function mapDirectChat(id: string, data: Record<string, unknown>): DirectChat {
  const uidA = String(data.uidA || '');
  const uidB = String(data.uidB || '');
  const rawList = Array.isArray(data.participantUids) ? data.participantUids : [uidA, uidB];
  return {
    id,
    participantUids: [String(rawList[0] || uidA), String(rawList[1] || uidB)],
    uidA,
    usernameA: String(data.usernameA || 'user'),
    uidB,
    usernameB: String(data.usernameB || 'user'),
    listingId: typeof data.listingId === 'string' ? data.listingId : undefined,
    listingTitle: typeof data.listingTitle === 'string' ? data.listingTitle : undefined,
    listingPrice: typeof data.listingPrice === 'number' ? data.listingPrice : undefined,
    lastMessage: String(data.lastMessage || ''),
    lastMessageAt: (data.lastMessageAt as Timestamp) ?? null,
    createdAt: (data.createdAt as Timestamp) ?? null,
  };
}

export function mapDirectChatMessage(
  id: string,
  data: Record<string, unknown>,
): DirectChatMessage {
  return {
    id,
    senderUid: String(data.senderUid || ''),
    senderName: String(data.senderName || ''),
    text: typeof data.text === 'string' ? data.text : undefined,
    imageData: typeof data.imageData === 'string' ? data.imageData : undefined,
    createdAt: (data.createdAt as Timestamp) ?? null,
  };
}

export function getDirectChatMessagesQuery(chatId: string) {
  return query(
    collection(db, 'directChats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(200),
  );
}

export async function sendDirectChatMessage(input: {
  chatId: string;
  senderUid: string;
  senderName: string;
  text?: string;
  imageData?: string;
}): Promise<void> {
  const cleanText = (input.text || '').trim().slice(0, 1500);
  const img = (input.imageData || '').trim();
  if (!cleanText && !img) return;

  const msgPayload: Record<string, unknown> = {
    senderUid: input.senderUid,
    senderName: input.senderName.slice(0, 40),
    createdAt: serverTimestamp(),
  };
  if (cleanText) msgPayload.text = cleanText;
  if (img) msgPayload.imageData = img;

  const preview = cleanText
    ? cleanText.slice(0, 200)
    : '📷 फ़ोटो / QR कोड भेजा';

  try {
    await addDoc(collection(db, 'directChats', input.chatId, 'messages'), msgPayload);
    await updateDoc(doc(db, 'directChats', input.chatId), {
      lastMessage: preview,
      lastMessageAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `directChats/${input.chatId}/messages`);
  }
}

// ---------- Public Real-Time Activity Notifications (Verified Buys & Listings) ----------
export type ActivityEventType =
  | 'buy'
  | 'list'
  | 'seller_badge'
  | 'buyer_badge'
  | 'boost'
  | 'support';

export interface ActivityEventRecord {
  id: string;
  type: ActivityEventType;
  username: string;
  listingTitle: string;
  isAdmin: boolean;
  createdAt: Timestamp | null;
}

export async function logActivityEvent(input: {
  type: ActivityEventType;
  username: string;
  listingTitle: string;
  isAdmin: boolean;
}): Promise<void> {
  try {
    const cleanUser = (input.username || 'user').trim().slice(0, 24) || 'user';
    const cleanTitle = (input.listingTitle || 'फ्री फायर आईडी').trim().slice(0, 80) || 'फ्री फायर आईडी';
    await setDoc(doc(collection(db, 'activityFeed')), {
      type: input.type,
      username: cleanUser,
      listingTitle: cleanTitle,
      isAdmin: Boolean(input.isAdmin),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Activity notification skipped:', error);
  }
}

// ---------- Platform Star Ratings (1–5 stars + username only, zero description) ----------
export interface RatingEntry {
  id: string;
  username: string;
  stars: number;
  updatedAtMs: number;
}

export interface RatingSummary {
  average: number;
  count: number;
  counts: Record<1 | 2 | 3 | 4 | 5, number>;
  myStars: number | null;
  entries: RatingEntry[];
}

export async function fetchRatingsSummary(currentUid?: string | null): Promise<RatingSummary> {
  const emptyCounts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  try {
    const snap = await getDocs(query(collection(db, 'ratings'), limit(500)));
    let total = 0;
    let sum = 0;
    let myStars: number | null = null;
    const entries: RatingEntry[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const s = Number(data.stars);
      if (Number.isInteger(s) && s >= 1 && s <= 5) {
        emptyCounts[s as 1 | 2 | 3 | 4 | 5] += 1;
        sum += s;
        total += 1;
        if (currentUid && d.id === currentUid) {
          myStars = s;
        }
        const rawUsername = typeof data.username === 'string' ? data.username.trim() : '';
        const updatedAt = data.updatedAt as Timestamp | undefined;
        entries.push({
          id: d.id,
          username: rawUsername,
          stars: s,
          updatedAtMs: updatedAt?.toMillis?.() ?? 0,
        });
      }
    }
    entries.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return {
      average: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
      count: total,
      counts: emptyCounts,
      myStars,
      entries,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ratings');
  }
}

export async function submitUserRating(
  uid: string,
  stars: number,
  username?: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('रेटिंग देने के लिए लॉगिन ज़रूरी है।');
  }
  const safeStars = Math.round(stars);
  if (safeStars < 1 || safeStars > 5) {
    throw new Error('कृपया 1 से 5 के बीच स्टार चुनें।');
  }
  const cleanUsername = (username || '').trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24);
  const ref = doc(db, 'ratings', uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = {
        stars: safeStars,
        updatedAt: serverTimestamp(),
      };
      if (cleanUsername.length >= 3) updatePayload.username = cleanUsername;
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        stars: safeStars,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanUsername.length >= 3) createPayload.username = cleanUsername;
      await setDoc(ref, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ratings/${uid}`);
  }
}

// ---------- Admin Full Reset (keeps UPI / settings & Admin account safe) ----------
export interface ResetSummary {
  listings: number;
  payments: number;
  tickets: number;
  chats: number;
  directChats: number;
  ratings: number;
  users: number;
}

async function deleteCollectionRefs(refs: Array<ReturnType<typeof doc>>): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < refs.length; i += chunkSize) {
    const batch = writeBatch(db);
    refs.slice(i, i + chunkSize).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

export async function adminResetMarketplaceData(
  adminUid: string,
  options: { resetUsers?: boolean } = { resetUsers: true },
): Promise<ResetSummary> {
  if (!auth.currentUser || auth.currentUser.uid !== adminUid) {
    throw new Error('केवल एडमिन ही डेटा रीसेट कर सकते हैं।');
  }

  const shouldResetUsers = options.resetUsers !== false;
  const summary: ResetSummary = {
    listings: 0,
    payments: 0,
    tickets: 0,
    chats: 0,
    directChats: 0,
    ratings: 0,
    users: 0,
  };

  try {
    // 1. Listings + screenshots + private credentials
    const listingsSnap = await getDocs(collection(db, 'listings'));
    for (const d of listingsSnap.docs) {
      const [shotsSnap, credsSnap] = await Promise.all([
        getDocs(collection(db, 'listings', d.id, 'screenshots')),
        getDocs(collection(db, 'listings', d.id, 'credentials')),
      ]);
      await deleteCollectionRefs([
        ...shotsSnap.docs.map((s) => s.ref),
        ...credsSnap.docs.map((c) => c.ref),
      ]);
      await deleteDoc(d.ref);
      summary.listings += 1;
    }

    // 2. Payments + proof screenshots
    const paymentsSnap = await getDocs(collection(db, 'payments'));
    for (const d of paymentsSnap.docs) {
      const proofSnap = await getDocs(collection(db, 'payments', d.id, 'proof'));
      await deleteCollectionRefs(proofSnap.docs.map((p) => p.ref));
      await deleteDoc(d.ref);
      summary.payments += 1;
    }

    // 3. Support tickets
    const ticketsSnap = await getDocs(collection(db, 'supportTickets'));
    await deleteCollectionRefs(ticketsSnap.docs.map((d) => d.ref));
    summary.tickets = ticketsSnap.size;

    // 4. Admin deal chats + messages
    const chatsSnap = await getDocs(collection(db, 'chats'));
    for (const d of chatsSnap.docs) {
      const msgSnap = await getDocs(collection(db, 'chats', d.id, 'messages'));
      await deleteCollectionRefs(msgSnap.docs.map((m) => m.ref));
      await deleteDoc(d.ref);
      summary.chats += 1;
    }

    // 5. Direct buyer-seller chats + messages
    const directSnap = await getDocs(collection(db, 'directChats'));
    for (const d of directSnap.docs) {
      const msgSnap = await getDocs(collection(db, 'directChats', d.id, 'messages'));
      await deleteCollectionRefs(msgSnap.docs.map((m) => m.ref));
      await deleteDoc(d.ref);
      summary.directChats += 1;
    }

    // 5b. Platform star ratings
    const ratingsSnap = await getDocs(collection(db, 'ratings'));
    await deleteCollectionRefs(ratingsSnap.docs.map((d) => d.ref));
    summary.ratings = ratingsSnap.size;

    // 5c. Public activity notifications
    const activitySnap = await getDocs(collection(db, 'activityFeed'));
    await deleteCollectionRefs(activitySnap.docs.map((d) => d.ref));

    // 6. Delete all non-admin buyer & seller accounts, publicProfiles, and username claims
    //    (preserves Admin account & settings/marketplace including UPI ID)
    if (shouldResetUsers) {
      const [usersSnap, publicSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'publicProfiles')),
      ]);
      const refsByPath = new Map<string, ReturnType<typeof doc>>();
      const addRef = (r: ReturnType<typeof doc>) => {
        if (!refsByPath.has(r.path)) refsByPath.set(r.path, r);
      };
      const protectedUids = new Set<string>([adminUid]);

      for (const d of usersSnap.docs) {
        const data = d.data();
        const uname = normalizeUsername(String(data.username || ''));
        if (d.id === adminUid || data.authMode === 'google_admin' || uname === 'ffvault_admin') {
          protectedUids.add(d.id);
          continue;
        }
        addRef(d.ref);
        addRef(doc(db, 'publicProfiles', d.id));
        if (uname.length >= 3 && uname !== 'ffvault_admin') {
          addRef(doc(db, 'usernames', uname));
        }
        summary.users += 1;
      }

      // Sweep any orphaned publicProfiles left from older partial resets
      for (const d of publicSnap.docs) {
        if (protectedUids.has(d.id)) continue;
        const data = d.data();
        const uname = normalizeUsername(String(data.username || ''));
        if (uname === 'ffvault_admin') continue;
        addRef(d.ref);
        if (uname.length >= 3) {
          addRef(doc(db, 'usernames', uname));
        }
      }

      await deleteCollectionRefs(Array.from(refsByPath.values()));
    }

    return summary;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'marketplace_reset');
  }
}

