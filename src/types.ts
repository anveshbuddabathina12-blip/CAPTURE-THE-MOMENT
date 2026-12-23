export type AppRoute =
  | 'home'
  | 'photographers'
  | 'packages'
  | 'book'
  | 'payment'
  | 'confirmation'
  | 'auth'
  | 'dashboard'
  | 'studio'
  | 'architecture';

export type PortalType = 'client' | 'photographer';

export type OAuthProvider = 'google' | 'facebook' | 'github';

export type AuthProvider = 'password' | OAuthProvider;

export type OAuthProviderAvailability = Record<OAuthProvider, boolean>;

export type DashboardTab = 'overview' | 'bookings' | 'gallery' | 'cloud' | 'history';

export type StudioTab = 'overview' | 'bookings' | 'deliver' | 'clients' | 'history';

export type LoginEventType =
  | 'login'
  | 'register'
  | 'oauth'
  | 'portal_switch'
  | 'logout'
  | 'failed_login';

export interface LoginHistoryRecord {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  portal: PortalType;
  method: AuthProvider;
  eventType: LoginEventType;
  status: 'success' | 'failed';
  ipAddress: string;
  userAgent: string;
  deviceSummary: string;
  timestamp: string;
  reason?: string;
}

export interface PortalStatus {
  hasPhotographerAccount: boolean;
  requiresAccessCode: boolean;
  firstRunOpen: boolean;
  dualPortalEnabled?: boolean;
}

export interface StudioClientSummary extends PublicUser {
  bookingCount: number;
  photoCount: number;
  totalBytes: number;
}

export interface StudioOverview {
  mode: 'aws-live' | 'local-adapter';
  region: string;
  s3Bucket: string;
  stats: {
    clientCount: number;
    bookingCount: number;
    upcomingCount: number;
    photoCount: number;
    totalBytes: number;
    totalRevenueUsd: number;
    collectedRevenueUsd?: number;
    loginEventCount?: number;
  };
  clients: StudioClientSummary[];
  bookings: BookingRecord[];
  photos: PhotoItem[];
  lambdaRequestId: string;
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: PortalType;
  roles?: PortalType[];
  activePortal?: PortalType;
  canManageLoginHistory?: boolean;
  authProvider?: AuthProvider;
  studioSpecialty?: string;
  studioCity?: string;
  studioBio?: string;
  experienceYears?: number;
  s3Prefix: string;
  createdAt: string;
}

export interface PhotographerDirectoryItem {
  id: string;
  fullName: string;
  title?: string;
  studioSpecialty: string;
  studioCity: string;
  studioBio: string;
  experienceYears: number;
  completedShoots: number;
  avatarUrl?: string;
  cameraGear?: string;
  languages?: string;
  styleTags?: string[];
  featuredWork?: string;
  availability?: string;
  isStudioRoster?: boolean;
}

export interface PhotographyPackage {
  id: string;
  category: string;
  name: string;
  duration: string;
  priceUsd: number;
  deliverables: string;
  turnaround: string;
  featured: boolean;
}

export interface CouponInfo {
  code: string;
  label: string;
  description: string;
  type: 'percent' | 'flat_inr';
  value: number;
  minOrderUsd: number;
  maxDiscountUsd?: number;
  categories?: string[];
}

export type PaymentMethod = 'upi' | 'upi_qr' | 'credit_card' | 'debit_card' | 'net_banking';
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Refunded';

export interface PaymentRecord {
  transactionRef: string;
  method: PaymentMethod;
  methodLabel: string;
  summary: string;
  amountUsd: number;
  amountInr: number;
  currency: 'INR';
  status: 'Paid';
  paidAt: string;
  mode: 'demo-checkout';
}

export interface BookingRecord {
  id: string;
  referenceCode: string;
  userId: string;
  userEmail: string;
  userName: string;
  serviceCategory: string;
  packageId: string;
  packageName: string;
  originalPriceUsd?: number;
  couponCode?: string;
  couponLabel?: string;
  discountAmountUsd?: number;
  priceUsd: number;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  durationHours?: number;
  isCustomDuration?: boolean;
  photographerId?: string;
  photographerName?: string;
  location: string;
  guestCount: number;
  notes: string;
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';
  paymentStatus?: PaymentStatus;
  payment?: PaymentRecord;
  s3Prefix: string;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoItem {
  id: string;
  userId: string;
  title: string;
  eventTitle: string;
  category: string;
  captureDate: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  s3Bucket: string;
  s3Key: string;
  cameraNote: string;
  deliveredBy?: string;
  uploadedAt: string;
  signedUrl: string;
  downloadUrl: string;
  expiresAt: string;
}

export interface ArchitectureSummary {
  mode: 'aws-live' | 'local-adapter';
  region: string;
  s3Bucket: string;
  presignedTtlSeconds: number;
  userPrefix: string;
  tables: {
    users: string;
    bookings: string;
    photos: string;
    loginHistory?: string;
  };
  counts: {
    bookingCount: number;
    photoCount: number;
    totalBytes: number;
    categories: string[];
    events: string[];
  };
  prefixes: { prefix: string; count: number; totalBytes: number }[];
  lambdaFunctions: { name: string; route: string; services: string }[];
  lambdaRequestId: string;
}

export interface ShowcaseItem {
  id: string;
  title: string;
  category: string;
  location: string;
  dateLabel: string;
  src: string;
  aspectClass: string;
  exif: string;
  caption: string;
}
