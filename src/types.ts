export type AppRoute =
  | 'home'
  | 'packages'
  | 'book'
  | 'confirmation'
  | 'auth'
  | 'dashboard'
  | 'studio'
  | 'architecture';

export type PortalType = 'client' | 'photographer';

export type DashboardTab = 'overview' | 'bookings' | 'gallery' | 'cloud';

export type StudioTab = 'overview' | 'bookings' | 'deliver' | 'clients';

export interface PortalStatus {
  hasPhotographerAccount: boolean;
  requiresAccessCode: boolean;
  firstRunOpen: boolean;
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
  role: 'client' | 'photographer';
  s3Prefix: string;
  createdAt: string;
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

export interface BookingRecord {
  id: string;
  referenceCode: string;
  userId: string;
  userEmail: string;
  userName: string;
  serviceCategory: string;
  packageId: string;
  packageName: string;
  priceUsd: number;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  durationHours?: number;
  isCustomDuration?: boolean;
  location: string;
  guestCount: number;
  notes: string;
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';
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
