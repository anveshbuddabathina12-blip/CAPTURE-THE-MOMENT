import type {
  ArchitectureSummary,
  BookingRecord,
  PhotoItem,
  PhotographyPackage,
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
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data as T;
}

export const api = {
  getPackages: () =>
    requestJson<{ packages: PhotographyPackage[] }>('/api/packages'),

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

  listPhotos: (token: string) =>
    requestJson<{ photos: PhotoItem[]; lambdaRequestId: string }>('/api/photos', {}, token),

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

  getArchitecture: (token: string) =>
    requestJson<ArchitectureSummary>('/api/cloud/architecture', {}, token),

  getStudioOverview: (token: string) =>
    requestJson<StudioOverview>('/api/studio/overview', {}, token),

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

export function formatCurrency(amountUsdOrUsdt: number): string {
  const inr = Math.round(amountUsdOrUsdt * USDT_TO_INR_RATE);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(inr);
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
