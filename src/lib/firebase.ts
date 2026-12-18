import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      displayName?: string | null;
      email?: string | null;
      photoUrl?: string | null;
    }[];
  };
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig?.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id' &&
    firebaseConfig.apiKey &&
    firebaseConfig.firestoreDatabaseId &&
    firebaseConfig.firestoreDatabaseId !== 'remixed-firestore-database-id'
);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  authInstance = getAuth(app);
}

export const auth = authInstance;
export const db = dbInstance;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function firebaseGoogleSignIn(): Promise<{ user: User; idToken: string }> {
  if (!auth) {
    throw new Error('Firebase Authentication is not configured.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  const idToken = await result.user.getIdToken();
  return { user: result.user, idToken };
}

export async function firebaseSignOut(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

function sanitizeDocId(raw: string, fallback = 'item'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function syncUserProfileToFirestore(
  uid: string,
  profile: {
    displayName: string;
    avatarUrl?: string | null;
    email: string;
    phone?: string | null;
    address?: string | null;
  }
): Promise<void> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeUid = sanitizeDocId(uid);
  const safeDisplayName = (profile.displayName || 'Customer').trim().slice(0, 120) || 'Customer';
  const safeAvatarUrl = profile.avatarUrl ? profile.avatarUrl.trim().slice(0, 500) : '';
  const safeEmail = (profile.email || auth.currentUser.email || '').trim().slice(0, 160);
  const safePhone = profile.phone ? profile.phone.trim().slice(0, 40) : '';
  const safeAddress = profile.address ? profile.address.trim().slice(0, 400) : '';

  const userPath = `users/${safeUid}`;
  const userRef = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const createPayload: Record<string, unknown> = {
        uid: safeUid,
        displayName: safeDisplayName,
        loyaltyPoints: 0,
        createdAt: serverTimestamp(),
      };
      if (safeAvatarUrl) createPayload.avatarUrl = safeAvatarUrl;
      await setDoc(userRef, createPayload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName: safeDisplayName,
      };
      if (safeAvatarUrl) updatePayload.avatarUrl = safeAvatarUrl;
      await updateDoc(userRef, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  if (safeEmail.length >= 3) {
    const privatePath = `users/${safeUid}/private/info`;
    const privateRef = doc(db, 'users', safeUid, 'private', 'info');
    try {
      const privateSnap = await getDoc(privateRef);
      const privatePayload: Record<string, unknown> = {
        uid: safeUid,
        email: safeEmail,
        updatedAt: serverTimestamp(),
      };
      if (safePhone) privatePayload.phone = safePhone;
      if (safeAddress) privatePayload.address = safeAddress;

      if (!privateSnap.exists()) {
        await setDoc(privateRef, privatePayload);
      } else {
        await updateDoc(privateRef, {
          email: safeEmail,
          ...(safePhone ? { phone: safePhone } : {}),
          ...(safeAddress ? { address: safeAddress } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export async function mirrorOrderToFirestore(
  ownerUid: string,
  order: {
    orderCode: string;
    customerName: string;
    orderType: 'cart' | 'custom_form';
    totalAmount: number;
    paymentMethodName: string;
    paymentStatus: string;
    orderStatus: string;
  }
): Promise<void> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== ownerUid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeOrderCode = sanitizeDocId(order.orderCode, 'ORDER').slice(0, 40);
  if (safeOrderCode.length < 4) return;
  const orderPath = `orders/${safeOrderCode}`;
  const allowedPaymentStatus =
    order.paymentStatus === 'awaiting_verification' ? 'awaiting_verification' : 'pending';

  try {
    await setDoc(doc(db, 'orders', safeOrderCode), {
      orderCode: safeOrderCode,
      ownerUid: sanitizeDocId(ownerUid),
      customerName: (order.customerName || 'Customer').trim().slice(0, 120) || 'Customer',
      orderType: order.orderType === 'custom_form' ? 'custom_form' : 'cart',
      totalAmount: Math.max(0, Number(order.totalAmount) || 0),
      paymentMethodName: (order.paymentMethodName || 'Manual').trim().slice(0, 80) || 'Manual',
      paymentStatus: allowedPaymentStatus,
      orderStatus: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, orderPath);
  }
}

export async function loadCustomerFirestoreOrders(ownerUid: string): Promise<Array<Record<string, unknown>>> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== ownerUid || !auth.currentUser.emailVerified) {
    return [];
  }
  const ordersPath = 'orders';
  try {
    const q = query(collection(db, ordersPath), where('ownerUid', '==', ownerUid), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ordersPath);
  }
}

export async function syncAdminCatalogToFirestore(payload: {
  categories?: Array<{
    slug: string;
    name: string;
    description?: string;
    isEnabled: boolean;
    sortOrder: number;
  }>;
  products?: Array<{
    slug: string;
    categorySlug: string;
    name: string;
    productType: 'physical' | 'digital';
    regularPrice: number;
    discountPrice?: number | null;
    isEnabled: boolean;
  }>;
  settingKey?: string;
}): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;

  if (payload.categories) {
    for (const cat of payload.categories.slice(0, 25)) {
      const slug = sanitizeDocId(cat.slug).slice(0, 100);
      const path = `store_categories/${slug}`;
      try {
        await setDoc(doc(db, 'store_categories', slug), {
          slug,
          name: cat.name.trim().slice(0, 100) || slug,
          ...(cat.description ? { description: cat.description.trim().slice(0, 500) } : {}),
          isEnabled: Boolean(cat.isEnabled),
          sortOrder: Number(cat.sortOrder) || 0,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }
  }

  if (payload.products) {
    for (const prod of payload.products.slice(0, 50)) {
      const slug = sanitizeDocId(prod.slug).slice(0, 120);
      const categorySlug = sanitizeDocId(prod.categorySlug).slice(0, 100);
      const path = `store_products/${slug}`;
      try {
        await setDoc(doc(db, 'store_products', slug), {
          slug,
          categorySlug,
          name: prod.name.trim().slice(0, 160) || slug,
          productType: prod.productType === 'digital' ? 'digital' : 'physical',
          regularPrice: Math.max(0, Number(prod.regularPrice) || 0),
          ...(prod.discountPrice !== null && prod.discountPrice !== undefined
            ? { discountPrice: Math.max(0, Number(prod.discountPrice) || 0) }
            : {}),
          isEnabled: Boolean(prod.isEnabled),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }
  }

  if (payload.settingKey) {
    const key = sanitizeDocId(payload.settingKey).slice(0, 40);
    const path = `store_settings/${key}`;
    try {
      await setDoc(doc(db, 'store_settings', key), {
        key,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}
