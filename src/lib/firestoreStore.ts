import {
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
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { toInrAmount } from './api';
import type {
  BookingRecord,
  LoginEventType,
  LoginHistoryRecord,
  PaymentMethod,
  PaymentRecord,
  PhotoItem,
  PhotographerDirectoryItem,
  PhotographyPackage,
  PortalType,
  PublicUser,
  StudioClientSummary,
  StudioOverview,
} from '../types';

export const ADMIN_EMAIL = 'anvesh.buddabathina12@gmail.com';

export function isFirebaseAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL
  );
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 18);
  return `${prefix}_${Date.now()}_${rand}`;
}

function makeReferenceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'CM-';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function getDeviceSummary(): string {
  if (typeof navigator === 'undefined') return 'Web browser';
  const ua = navigator.userAgent || '';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X/i.test(ua)
      ? 'macOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /iPhone|iPad/i.test(ua)
          ? 'iOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Device';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${browser} on ${os}`.slice(0, 180);
}

function mapDocToBooking(data: Record<string, unknown>): BookingRecord {
  const rawPayment = data.payment as Record<string, unknown> | undefined;
  const payment: PaymentRecord | undefined = rawPayment
    ? {
        transactionRef: String(rawPayment.transactionRef || ''),
        method: (rawPayment.method as PaymentMethod) || 'upi_qr',
        methodLabel: String(rawPayment.methodLabel || 'Online'),
        summary: String(rawPayment.summary || ''),
        amountUsd: Number(rawPayment.amountUsd || 0),
        amountInr: Number(rawPayment.amountInr || 0),
        expectedAmountInr: Number(rawPayment.expectedAmountInr || rawPayment.amountInr || 0),
        currency: 'INR',
        status: 'Paid',
        paidAt: timestampToIso(rawPayment.paidAt),
        mode: 'demo-checkout',
        verificationStatus:
          (rawPayment.verificationStatus as PaymentRecord['verificationStatus']) ||
          'Pending Verification',
        ...(rawPayment.verifiedBy ? { verifiedBy: String(rawPayment.verifiedBy) } : {}),
        ...(rawPayment.verifiedById ? { verifiedById: String(rawPayment.verifiedById) } : {}),
        ...(rawPayment.verifiedAt ? { verifiedAt: timestampToIso(rawPayment.verifiedAt) } : {}),
        ...(rawPayment.verificationNote
          ? { verificationNote: String(rawPayment.verificationNote) }
          : {}),
      }
    : undefined;

  return {
    id: String(data.id || ''),
    referenceCode: String(data.referenceCode || ''),
    userId: String(data.ownerId || ''),
    userEmail: String(data.userEmail || ''),
    userName: String(data.userName || ''),
    serviceCategory: String(data.serviceCategory || ''),
    packageId: String(data.packageId || ''),
    packageName: String(data.packageName || ''),
    ...(typeof data.originalPriceUsd === 'number'
      ? { originalPriceUsd: data.originalPriceUsd }
      : {}),
    ...(typeof data.couponCode === 'string' && data.couponCode
      ? { couponCode: data.couponCode }
      : {}),
    ...(typeof data.couponLabel === 'string' && data.couponLabel
      ? { couponLabel: data.couponLabel }
      : {}),
    ...(typeof data.discountAmountUsd === 'number'
      ? { discountAmountUsd: data.discountAmountUsd }
      : {}),
    priceUsd: Number(data.priceUsd || 0),
    eventTitle: String(data.eventTitle || ''),
    eventDate: String(data.eventDate || ''),
    eventTime: String(data.eventTime || ''),
    ...(typeof data.durationHours === 'number' ? { durationHours: data.durationHours } : {}),
    ...(typeof data.isCustomDuration === 'boolean'
      ? { isCustomDuration: data.isCustomDuration }
      : {}),
    ...(typeof data.photographerId === 'string' && data.photographerId
      ? { photographerId: data.photographerId }
      : {}),
    ...(typeof data.photographerName === 'string' && data.photographerName
      ? { photographerName: data.photographerName }
      : {}),
    location: String(data.location || ''),
    guestCount: Number(data.guestCount || 1),
    notes: String(data.notes || ''),
    status: (data.status as BookingRecord['status']) || 'Pending',
    paymentStatus: (data.paymentStatus as BookingRecord['paymentStatus']) || 'Unpaid',
    ...(payment ? { payment } : {}),
    s3Prefix: `users/${String(data.ownerId || '')}/`,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function syncFirebaseUserProfile(
  fbUser: User,
  portal: PortalType
): Promise<PublicUser> {
  const path = `users/${fbUser.uid}`;
  const ref = doc(db, 'users', fbUser.uid);
  const fullName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Client').slice(0, 120);
  const email = (fbUser.email || '').slice(0, 180);

  let existingData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      existingData = snap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (!existingData) {
      await setDoc(ref, {
        uid: fbUser.uid,
        fullName,
        email,
        phone: fbUser.phoneNumber ? fbUser.phoneNumber.slice(0, 32) : '',
        role: 'client',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        fullName: String(existingData.fullName || fullName).slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existingData ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  const canManageLoginHistory = isFirebaseAdminUser(fbUser);
  return {
    id: fbUser.uid,
    fullName: String(existingData?.fullName || fullName),
    email,
    phone: String(existingData?.phone || fbUser.phoneNumber || ''),
    role: portal,
    roles: ['client', 'photographer'],
    activePortal: portal,
    canManageLoginHistory,
    authProvider: 'google',
    studioSpecialty:
      typeof existingData?.studioSpecialty === 'string'
        ? existingData.studioSpecialty
        : 'Weddings & Events',
    studioCity:
      typeof existingData?.studioCity === 'string'
        ? existingData.studioCity
        : 'Available Nationwide',
    studioBio: typeof existingData?.studioBio === 'string' ? existingData.studioBio : '',
    experienceYears:
      typeof existingData?.experienceYears === 'number' ? existingData.experienceYears : 4,
    s3Prefix: `users/${fbUser.uid}/`,
    createdAt: existingData?.createdAt ? timestampToIso(existingData.createdAt) : new Date().toISOString(),
  };
}

export async function updateFirestorePhotographerProfile(
  fbUser: User,
  payload: {
    studioSpecialty: string;
    studioCity: string;
    studioBio: string;
    experienceYears: number;
  }
): Promise<void> {
  const fullName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Photographer').slice(0, 120);
  const studioSpecialty = payload.studioSpecialty.trim().slice(0, 100) || 'Weddings & Events';
  const studioCity = payload.studioCity.trim().slice(0, 100) || 'Available Nationwide';
  const studioBio = payload.studioBio.trim().slice(0, 240);
  const experienceYears = Math.max(0, Math.min(60, Number(payload.experienceYears) || 0));

  const userPath = `users/${fbUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', fbUser.uid), {
      studioSpecialty,
      studioCity,
      studioBio,
      experienceYears,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const pubPath = `publicPhotographers/${fbUser.uid}`;
  try {
    const pubRef = doc(db, 'publicPhotographers', fbUser.uid);
    const snap = await getDoc(pubRef);
    if (snap.exists()) {
      await updateDoc(pubRef, {
        fullName,
        studioSpecialty,
        studioCity,
        studioBio,
        experienceYears,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(pubRef, {
        id: fbUser.uid,
        fullName,
        studioSpecialty,
        studioCity,
        studioBio,
        experienceYears,
        completedShoots: 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pubPath);
  }
}

export async function listFirestorePhotographers(): Promise<PhotographerDirectoryItem[]> {
  const path = 'publicPhotographers';
  try {
    const q = query(
      collection(db, path),
      where('experienceYears', '>=', 0),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        fullName: String(data.fullName || 'Studio Photographer'),
        studioSpecialty: String(data.studioSpecialty || 'Weddings & Events'),
        studioCity: String(data.studioCity || 'India'),
        studioBio: String(data.studioBio || ''),
        experienceYears: Number(data.experienceYears || 0),
        completedShoots: Number(data.completedShoots || 0),
        isStudioRoster: false,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordFirestoreLoginEvent(
  fbUser: User,
  portal: PortalType,
  eventType: LoginEventType,
  reason?: string
): Promise<void> {
  if (!fbUser.email) return;
  const eventId = makeDocId('evt');
  const path = `loginHistory/${eventId}`;
  try {
    await setDoc(doc(db, 'loginHistory', eventId), {
      id: eventId,
      userId: fbUser.uid,
      email: fbUser.email.slice(0, 180),
      fullName: (fbUser.displayName || fbUser.email.split('@')[0] || 'User').slice(0, 120),
      portal,
      method: 'google',
      eventType,
      status: 'success',
      deviceSummary: getDeviceSummary(),
      timestamp: serverTimestamp(),
      ...(reason ? { reason: reason.slice(0, 200) } : {}),
    });
  } catch (error) {
    // Do not interrupt sign-in flow on audit log failures; log cleanly
    console.warn('Unable to record login event:', path, error);
  }
}

export async function listFirestoreLoginHistory(): Promise<LoginHistoryRecord[]> {
  const path = 'loginHistory';
  try {
    const q = query(
      collection(db, path),
      orderBy('timestamp', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        userId: String(data.userId || ''),
        email: String(data.email || ''),
        fullName: String(data.fullName || ''),
        portal: (data.portal as PortalType) || 'client',
        method: (data.method as LoginHistoryRecord['method']) || 'google',
        eventType: (data.eventType as LoginEventType) || 'login',
        status: (data.status as LoginHistoryRecord['status']) || 'success',
        ipAddress: 'Cloud session',
        userAgent: String(data.deviceSummary || ''),
        deviceSummary: String(data.deviceSummary || ''),
        timestamp: timestampToIso(data.timestamp),
        ...(data.reason ? { reason: String(data.reason) } : {}),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteFirestoreLoginHistoryByDate(payload: {
  fromDate: string;
  toDate: string;
  portal?: PortalType;
}): Promise<{ deletedCount: number; fromDate: string; toDate: string }> {
  const path = 'loginHistory';
  try {
    const start = new Date(`${payload.fromDate}T00:00:00`);
    const end = new Date(`${payload.toDate}T23:59:59.999`);
    const q = query(
      collection(db, path),
      where('timestamp', '>=', Timestamp.fromDate(start)),
      where('timestamp', '<=', Timestamp.fromDate(end)),
      limit(450)
    );
    const snap = await getDocs(q);
    const matching = snap.docs.filter((d) => {
      if (!payload.portal) return true;
      return d.data().portal === payload.portal;
    });
    if (matching.length === 0) {
      return { deletedCount: 0, fromDate: payload.fromDate, toDate: payload.toDate };
    }
    const batch = writeBatch(db);
    matching.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return {
      deletedCount: matching.length,
      fromDate: payload.fromDate,
      toDate: payload.toDate,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listFirestoreClientBookings(uid: string): Promise<BookingRecord[]> {
  const path = 'bookings';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToBooking(d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listFirestoreStudioBookings(
  fbUser: User
): Promise<BookingRecord[]> {
  const path = 'bookings';
  try {
    const isAdmin = isFirebaseAdminUser(fbUser);
    const q = isAdmin
      ? query(collection(db, path), limit(200))
      : query(
          collection(db, path),
          where('photographerId', '==', fbUser.uid),
          limit(100)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToBooking(d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFirestoreBooking(
  fbUser: User,
  pkg: PhotographyPackage,
  payload: {
    eventTitle: string;
    eventDate: string;
    eventTime: string;
    durationHours: number;
    isCustomDuration: boolean;
    photographerId?: string;
    photographerName?: string;
    originalPriceUsd: number;
    priceUsd: number;
    couponCode?: string;
    couponLabel?: string;
    discountAmountUsd?: number;
    location: string;
    guestCount: number;
    notes: string;
  }
): Promise<BookingRecord> {
  const bookingId = makeDocId('bkg');
  const referenceCode = makeReferenceCode();
  const path = `bookings/${bookingId}`;
  const cleanPhotographerId =
    payload.photographerId &&
    payload.photographerId !== 'auto' &&
    /^[a-zA-Z0-9_\-]+$/.test(payload.photographerId)
      ? payload.photographerId.slice(0, 128)
      : undefined;

  const docData: Record<string, unknown> = {
    id: bookingId,
    referenceCode,
    ownerId: fbUser.uid,
    userEmail: (fbUser.email || '').slice(0, 180),
    userName: (fbUser.displayName || fbUser.email?.split('@')[0] || 'Client').slice(0, 120),
    serviceCategory: pkg.category.slice(0, 64),
    packageId: pkg.id.slice(0, 64),
    packageName: pkg.name.slice(0, 120),
    originalPriceUsd: payload.originalPriceUsd,
    priceUsd: payload.priceUsd,
    eventTitle: payload.eventTitle.trim().slice(0, 160),
    eventDate: payload.eventDate,
    eventTime: payload.eventTime.slice(0, 16),
    durationHours: payload.durationHours,
    isCustomDuration: payload.isCustomDuration,
    location: payload.location.trim().slice(0, 200),
    guestCount: Math.max(1, Math.min(10000, Math.round(payload.guestCount))),
    notes: payload.notes.trim().slice(0, 1000),
    status: 'Pending',
    paymentStatus: 'Unpaid',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.couponCode) {
    docData.couponCode = payload.couponCode.slice(0, 32);
    docData.couponLabel = (payload.couponLabel || '').slice(0, 80);
    docData.discountAmountUsd = payload.discountAmountUsd ?? 0;
  }
  if (cleanPhotographerId) {
    docData.photographerId = cleanPhotographerId;
  }
  if (payload.photographerName) {
    docData.photographerName = payload.photographerName.slice(0, 120);
  }

  try {
    await setDoc(doc(db, 'bookings', bookingId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    id: bookingId,
    referenceCode,
    userId: fbUser.uid,
    userEmail: String(docData.userEmail),
    userName: String(docData.userName),
    serviceCategory: String(docData.serviceCategory),
    packageId: String(docData.packageId),
    packageName: String(docData.packageName),
    originalPriceUsd: payload.originalPriceUsd,
    ...(payload.couponCode
      ? {
          couponCode: payload.couponCode,
          couponLabel: payload.couponLabel,
          discountAmountUsd: payload.discountAmountUsd,
        }
      : {}),
    priceUsd: payload.priceUsd,
    eventTitle: String(docData.eventTitle),
    eventDate: String(docData.eventDate),
    eventTime: String(docData.eventTime),
    durationHours: payload.durationHours,
    isCustomDuration: payload.isCustomDuration,
    ...(cleanPhotographerId ? { photographerId: cleanPhotographerId } : {}),
    ...(payload.photographerName ? { photographerName: payload.photographerName } : {}),
    location: String(docData.location),
    guestCount: Number(docData.guestCount),
    notes: String(docData.notes),
    status: 'Pending',
    paymentStatus: 'Unpaid',
    s3Prefix: `users/${fbUser.uid}/`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateFirestoreBookingCoupon(
  booking: BookingRecord,
  coupon: {
    code: string;
    label: string;
    originalPriceUsd: number;
    discountAmountUsd: number;
    finalPriceUsd: number;
  } | null
): Promise<BookingRecord> {
  const path = `bookings/${booking.id}`;
  const original = booking.originalPriceUsd ?? booking.priceUsd;
  const updatePayload = coupon
    ? {
        originalPriceUsd: coupon.originalPriceUsd,
        couponCode: coupon.code.slice(0, 32),
        couponLabel: coupon.label.slice(0, 80),
        discountAmountUsd: coupon.discountAmountUsd,
        priceUsd: coupon.finalPriceUsd,
        updatedAt: serverTimestamp(),
      }
    : {
        originalPriceUsd: original,
        couponCode: '',
        couponLabel: '',
        discountAmountUsd: 0,
        priceUsd: original,
        updatedAt: serverTimestamp(),
      };

  try {
    await updateDoc(doc(db, 'bookings', booking.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...booking,
    originalPriceUsd: coupon ? coupon.originalPriceUsd : original,
    couponCode: coupon ? coupon.code : undefined,
    couponLabel: coupon ? coupon.label : undefined,
    discountAmountUsd: coupon ? coupon.discountAmountUsd : 0,
    priceUsd: coupon ? coupon.finalPriceUsd : original,
    updatedAt: new Date().toISOString(),
  };
}

export async function payFirestoreBooking(
  booking: BookingRecord,
  payload: {
    method: PaymentMethod;
    upiId?: string;
    upiApp?: string;
    utr?: string;
    cardLast4?: string;
    cardBrand?: string;
    cardHolder?: string;
    bankName?: string;
    expectedAmountInr?: number;
  }
): Promise<BookingRecord> {
  const path = `bookings/${booking.id}`;
  const payableInr = toInrAmount(booking.priceUsd);
  if (payload.expectedAmountInr !== undefined && payload.expectedAmountInr !== payableInr) {
    throw new Error('Selected booking amount does not match the payment method amount.');
  }

  const methodLabels: Record<PaymentMethod, string> = {
    upi_qr: 'UPI QR Code',
    upi: 'UPI ID',
    credit_card: 'Credit Card',
    debit_card: 'Debit Card',
    net_banking: 'Net Banking',
  };

  let summary = '';
  if (payload.method === 'upi_qr') {
    summary = payload.utr ? `QR Scan · UTR ${payload.utr}` : 'PhonePe / UPI QR Scan';
  } else if (payload.method === 'upi') {
    summary = `${payload.upiApp || 'UPI'} · ${payload.upiId || ''}`.trim();
  } else if (payload.method === 'credit_card' || payload.method === 'debit_card') {
    summary = `${payload.cardBrand || 'Card'} •••• ${payload.cardLast4 || ''}`.trim();
  } else {
    summary = payload.bankName || 'Net Banking';
  }

  const transactionRef = (
    payload.utr || `TXN-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
  ).slice(0, 64);

  const paymentData = {
    transactionRef,
    method: payload.method,
    methodLabel: methodLabels[payload.method],
    summary: summary.slice(0, 160),
    amountUsd: booking.priceUsd,
    amountInr: payableInr,
    expectedAmountInr: payableInr,
    currency: 'INR',
    status: 'Paid',
    paidAt: serverTimestamp(),
    mode: 'demo-checkout',
    verificationStatus: 'Pending Verification',
  };

  try {
    await updateDoc(doc(db, 'bookings', booking.id), {
      paymentStatus: 'Paid',
      payment: paymentData,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    ...booking,
    paymentStatus: 'Paid',
    payment: {
      transactionRef,
      method: payload.method,
      methodLabel: methodLabels[payload.method],
      summary: summary.slice(0, 160),
      amountUsd: booking.priceUsd,
      amountInr: payableInr,
      expectedAmountInr: payableInr,
      currency: 'INR',
      status: 'Paid',
      paidAt: nowIso,
      mode: 'demo-checkout',
      verificationStatus: 'Pending Verification',
    },
    updatedAt: nowIso,
  };
}

export async function updateFirestoreBookingStatus(
  bookingId: string,
  status: BookingRecord['status']
): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyFirestoreBookingPayment(
  fbUser: User,
  booking: BookingRecord,
  decision: 'verify' | 'reject',
  note?: string
): Promise<BookingRecord> {
  if (!booking.payment) {
    throw new Error('No payment record found for this booking.');
  }
  const expectedInr = toInrAmount(booking.priceUsd);
  if (decision === 'verify' && booking.payment.amountInr !== expectedInr) {
    throw new Error('Payment amount does not match the selected booking total.');
  }

  const path = `bookings/${booking.id}`;
  const verificationStatus: PaymentRecord['verificationStatus'] =
    decision === 'verify' ? 'Verified' : 'Rejected';
  const nextBookingStatus: BookingRecord['status'] =
    decision === 'verify' ? 'Confirmed' : booking.status;

  const updatedPaymentMap: Record<string, unknown> = {
    transactionRef: booking.payment.transactionRef,
    method: booking.payment.method,
    methodLabel: booking.payment.methodLabel,
    summary: booking.payment.summary,
    amountUsd: booking.payment.amountUsd,
    amountInr: booking.payment.amountInr,
    expectedAmountInr: booking.payment.expectedAmountInr ?? expectedInr,
    currency: 'INR',
    status: 'Paid',
    paidAt: Timestamp.fromDate(new Date(booking.payment.paidAt)),
    mode: 'demo-checkout',
    verificationStatus,
    verifiedBy: (fbUser.displayName || fbUser.email || 'Photographer').slice(0, 120),
    verifiedById: fbUser.uid,
    verifiedAt: serverTimestamp(),
    verificationNote: (note || '').trim().slice(0, 240),
  };

  try {
    await updateDoc(doc(db, 'bookings', booking.id), {
      status: nextBookingStatus,
      payment: updatedPaymentMap,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    ...booking,
    status: nextBookingStatus,
    payment: {
      ...booking.payment,
      verificationStatus,
      verifiedBy: String(updatedPaymentMap.verifiedBy),
      verifiedById: fbUser.uid,
      verifiedAt: nowIso,
      verificationNote: String(updatedPaymentMap.verificationNote),
    },
    updatedAt: nowIso,
  };
}

export async function deleteFirestoreBooking(bookingId: string): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await deleteDoc(doc(db, 'bookings', bookingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listFirestorePhotos(uid: string): Promise<PhotoItem[]> {
  const path = 'photos';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        userId: String(data.ownerId || ''),
        ...(data.bookingId ? { bookingId: String(data.bookingId) } : {}),
        ...(data.bookingReferenceCode
          ? { bookingReferenceCode: String(data.bookingReferenceCode) }
          : {}),
        title: String(data.title || 'Photo'),
        eventTitle: String(data.eventTitle || 'Gallery'),
        category: String(data.category || 'Portraits'),
        captureDate: String(data.captureDate || ''),
        originalFilename: String(data.originalFilename || ''),
        contentType: String(data.contentType || 'image/jpeg'),
        sizeBytes: Number(data.sizeBytes || 0),
        s3Bucket: 'cloud-gallery',
        s3Key: String(data.storageKey || ''),
        cameraNote: String(data.cameraNote || ''),
        ...(data.deliveredBy ? { deliveredBy: String(data.deliveredBy) } : {}),
        ...(data.deliveredAt ? { deliveredAt: timestampToIso(data.deliveredAt) } : {}),
        ...(data.source === 'photographer' || data.source === 'client'
          ? { source: data.source }
          : {}),
        uploadedAt: timestampToIso(data.uploadedAt),
        signedUrl: '',
        downloadUrl: '',
        expiresAt: '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function buildFirestoreStudioOverview(
  fbUser: User
): Promise<StudioOverview> {
  const bookings = await listFirestoreStudioBookings(fbUser);
  const clientMap = new Map<string, StudioClientSummary>();

  let upcomingCount = 0;
  let totalRevenueUsd = 0;
  let collectedRevenueUsd = 0;
  let verifiedRevenueUsd = 0;
  let pendingVerificationCount = 0;

  for (const b of bookings) {
    if (b.status !== 'Cancelled') {
      totalRevenueUsd += b.priceUsd;
      if (b.status === 'Pending' || b.status === 'Confirmed') upcomingCount += 1;
    }
    if (b.paymentStatus === 'Paid' && b.payment) {
      collectedRevenueUsd += b.payment.amountUsd;
      const vState = b.payment.verificationStatus || 'Pending Verification';
      if (vState === 'Verified') verifiedRevenueUsd += b.payment.amountUsd;
      if (vState === 'Pending Verification') pendingVerificationCount += 1;
    }

    const existing = clientMap.get(b.userId);
    if (existing) {
      existing.bookingCount += 1;
    } else {
      clientMap.set(b.userId, {
        id: b.userId,
        fullName: b.userName,
        email: b.userEmail,
        phone: '',
        role: 'client',
        s3Prefix: `users/${b.userId}/`,
        createdAt: b.createdAt,
        bookingCount: 1,
        photoCount: 0,
        totalBytes: 0,
      });
    }
  }

  return {
    mode: 'local-adapter',
    region: 'cloud-firestore',
    s3Bucket: 'capturing-moments-gallery',
    stats: {
      clientCount: clientMap.size,
      bookingCount: bookings.length,
      upcomingCount,
      photoCount: 0,
      totalBytes: 0,
      totalRevenueUsd,
      collectedRevenueUsd,
      verifiedRevenueUsd,
      pendingVerificationCount,
    },
    clients: Array.from(clientMap.values()),
    bookings,
    photos: [],
    lambdaRequestId: 'firestore-sync',
  };
}
