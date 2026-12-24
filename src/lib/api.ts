import type {
  BookingRecord,
  CouponInfo,
  LoginHistoryRecord,
  OAuthProvider,
  OAuthProviderAvailability,
  PaymentMethod,
  PaymentRecord,
  PhotoItem,
  PhotographyPackage,
  PhotographerDirectoryItem,
  PortalStatus,
  PortalType,
  PublicUser,
  StudioOverview,
} from '../types';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    if (res.status === 404 && !data.error) {
      throw new Error('Requested service endpoint could not be reached (404). Please refresh and try again.');
    }
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  if (!isJson) {
    throw new Error('Unexpected response from server. Please refresh the page and try again.');
  }
  return data as T;
}

export const api = {
  getPackages: () =>
    requestJson<{ packages: PhotographyPackage[]; merchantUpiId?: string }>('/api/packages'),

  getCoupons: () =>
    requestJson<{ coupons: CouponInfo[] }>('/api/coupons'),

  validateCoupon: (payload: { code: string; packageId: string; durationHours?: number }) =>
    requestJson<{
      coupon: {
        code: string;
        label: string;
        originalPriceUsd: number;
        discountAmountUsd: number;
        finalPriceUsd: number;
        discountInr: number;
      };
    }>('/api/coupons/validate', { method: 'POST', body: JSON.stringify(payload) }),

  getPhotographers: () =>
    requestJson<{ photographers: PhotographerDirectoryItem[] }>('/api/photographers'),

  getPortalStatus: () =>
    requestJson<PortalStatus>('/api/auth/portal-status'),

  register: (payload: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    role: PortalType;
    accessCode?: string;
  }) =>
    requestJson<{ user: PublicUser; token: string; expiresAt: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string; portal: PortalType }) =>
    requestJson<{ user: PublicUser; token: string; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: (token: string | null) =>
    requestJson<{ signedOut: boolean }>('/api/auth/logout', { method: 'POST' }, token).catch(
      () => ({ signedOut: true })
    ),

  getLoginHistory: (token: string, params?: { portal?: PortalType; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.portal) qs.set('portal', params.portal);
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ history: LoginHistoryRecord[]; lambdaRequestId: string }>(
      `/api/auth/login-history${query}`,
      {},
      token
    );
  },

  deleteLoginHistory: (
    token: string,
    payload: { fromDate: string; toDate: string; portal?: PortalType }
  ) =>
    requestJson<{
      deletedCount: number;
      fromDate: string;
      toDate: string;
      portal: string;
      lambdaRequestId: string;
    }>(
      '/api/auth/login-history',
      {
        method: 'DELETE',
        body: JSON.stringify({
          ...payload,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      },
      token
    ),

  forgotPassword: (payload: { email: string; portal: PortalType }) =>
    requestJson<{ requested: boolean; emailDeliveryConfigured: boolean; message: string }>(
      '/api/auth/forgot-password',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    requestJson<{ reset: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getOAuthProviders: () =>
    requestJson<{ providers: OAuthProviderAvailability }>('/api/auth/oauth/providers'),

  getOAuthUrl: (provider: OAuthProvider, portal: PortalType) =>
    requestJson<{ url: string }>(
      `/api/auth/oauth/${encodeURIComponent(provider)}/url?portal=${encodeURIComponent(portal)}`,
      { credentials: 'include' }
    ),

  completeOAuthLogin: () =>
    requestJson<{ user: PublicUser; token: string }>('/api/auth/oauth/complete', {
      method: 'POST',
      credentials: 'include',
    }),

  listBookings: (token: string) =>
    requestJson<{ bookings: BookingRecord[]; lambdaRequestId: string }>(
      '/api/bookings',
      {},
      token
    ),

  createBooking: (
    token: string,
    payload: {
      packageId: string;
      eventTitle: string;
      eventDate: string;
      eventTime: string;
      durationHours?: number;
      photographerId?: string;
      couponCode?: string;
      location: string;
      guestCount: number;
      notes: string;
    }
  ) =>
    requestJson<{ booking: BookingRecord; lambdaRequestId: string }>(
      '/api/bookings',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  applyBookingCoupon: (token: string, bookingId: string, code: string) =>
    requestJson<{
      booking: BookingRecord;
      removed?: boolean;
      lambdaRequestId: string;
    }>(
      `/api/bookings/${encodeURIComponent(bookingId)}/coupon`,
      { method: 'POST', body: JSON.stringify({ code }) },
      token
    ),

  updateBookingStatus: (
    token: string,
    bookingId: string,
    status: BookingRecord['status']
  ) =>
    requestJson<{ booking: BookingRecord }>(
      `/api/bookings/${encodeURIComponent(bookingId)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token
    ),

  deleteBooking: (token: string, bookingId: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/bookings/${encodeURIComponent(bookingId)}`,
      { method: 'DELETE' },
      token
    ),

  payBooking: (
    token: string,
    bookingId: string,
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
  ) =>
    requestJson<{ booking: BookingRecord; payment: PaymentRecord; lambdaRequestId: string }>(
      `/api/bookings/${encodeURIComponent(bookingId)}/pay`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  listPhotos: (token: string, bookingId?: string) => {
    const query = bookingId ? `?bookingId=${encodeURIComponent(bookingId)}` : '';
    return requestJson<{ photos: PhotoItem[]; lambdaRequestId: string }>(`/api/photos${query}`, {}, token);
  },

  uploadPhotos: (token: string, formData: FormData) =>
    requestJson<{
      photos: PhotoItem[];
      rejected: { filename: string; reason: string }[];
      lambdaRequestId: string;
    }>('/api/photos/upload', { method: 'POST', body: formData }, token),

  refreshSignedUrl: (token: string, photoId: string) =>
    requestJson<{
      photoId: string;
      s3Bucket: string;
      s3Key: string;
      signedUrl: string;
      downloadUrl: string;
      expiresAt: string;
      ttlSeconds: number;
      lambdaRequestId: string;
    }>(`/api/photos/${encodeURIComponent(photoId)}/sign`, {}, token),

  deletePhoto: (token: string, photoId: string) =>
    requestJson<{ deleted: boolean; id: string }>(
      `/api/photos/${encodeURIComponent(photoId)}`,
      { method: 'DELETE' },
      token
    ),

  getStudioOverview: (token: string) =>
    requestJson<StudioOverview>('/api/studio/overview', {}, token),

  getStudioLoginHistory: (
    token: string,
    params?: { portal?: PortalType; status?: 'success' | 'failed'; limit?: number }
  ) => {
    const qs = new URLSearchParams();
    if (params?.portal) qs.set('portal', params.portal);
    if (params?.status) qs.set('status', params.status);
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ history: LoginHistoryRecord[]; lambdaRequestId: string }>(
      `/api/studio/login-history${query}`,
      {},
      token
    );
  },

  deleteStudioLoginHistory: (
    token: string,
    payload: { fromDate: string; toDate: string; portal?: PortalType }
  ) =>
    requestJson<{
      deletedCount: number;
      fromDate: string;
      toDate: string;
      portal: string;
      lambdaRequestId: string;
    }>(
      '/api/studio/login-history',
      {
        method: 'DELETE',
        body: JSON.stringify({
          ...payload,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      },
      token
    ),

  updateStudioProfile: (
    token: string,
    payload: {
      studioSpecialty: string;
      studioCity: string;
      studioBio: string;
      experienceYears: number;
    }
  ) =>
    requestJson<{ user: PublicUser }>(
      '/api/studio/profile',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  studioUpdateBookingStatus: (
    token: string,
    bookingId: string,
    status: BookingRecord['status']
  ) =>
    requestJson<{ booking: BookingRecord }>(
      `/api/studio/bookings/${encodeURIComponent(bookingId)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token
    ),

  studioVerifyPayment: (
    token: string,
    bookingId: string,
    payload: { decision: 'verify' | 'reject'; note?: string }
  ) =>
    requestJson<{ booking: BookingRecord; lambdaRequestId: string }>(
      `/api/studio/bookings/${encodeURIComponent(bookingId)}/payment-verify`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  studioDeliverPhotos: (token: string, clientId: string, formData: FormData) =>
    requestJson<{
      photos: PhotoItem[];
      client: PublicUser;
      rejected: { filename: string; reason: string }[];
      lambdaRequestId: string;
    }>(
      `/api/studio/clients/${encodeURIComponent(clientId)}/deliver`,
      { method: 'POST', body: formData },
      token
    ),
};

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const USDT_TO_INR_RATE = 92.5;

export function toInrAmount(amountUsdOrUsdt: number): number {
  return Math.round(amountUsdOrUsdt * USDT_TO_INR_RATE);
}

export function formatInr(amountInr: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amountInr));
}

export function formatCurrency(amountUsdOrUsdt: number): string {
  return formatInr(toInrAmount(amountUsdOrUsdt));
}

export function parsePackageHours(duration: string): number {
  const lower = (duration || '').toLowerCase();
  const num = parseFloat(lower);
  if (!Number.isFinite(num) || num <= 0) return 2;
  if (lower.includes('min')) return Math.round((num / 60) * 2) / 2;
  return num;
}

export function formatDurationLabel(hours: number): string {
  const clean = Math.round(hours * 2) / 2;
  if (clean === 1) return '1 hr';
  return Number.isInteger(clean) ? `${clean} hrs` : `${clean} hrs`;
}

export function computeEndTime(startTime: string, durationHours: number): string {
  const match = startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3].toUpperCase();
  if (meridiem === 'PM' && hour !== 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;

  const totalMinutes = hour * 60 + minute + Math.round(durationHours * 60);
  const wrapped = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const endHour24 = Math.floor(wrapped / 60);
  const endMin = wrapped % 60;
  const endMeridiem = endHour24 >= 12 ? 'PM' : 'AM';
  const endHour12 = endHour24 % 12 === 0 ? 12 : endHour24 % 12;
  const daySuffix = totalMinutes >= 24 * 60 ? ' (+1d)' : '';
  return `${String(endHour12).padStart(2, '0')}:${String(endMin).padStart(2, '0')} ${endMeridiem}${daySuffix}`;
}

export function formatReadableDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
