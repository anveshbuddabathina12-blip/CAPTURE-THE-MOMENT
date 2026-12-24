export type AuthProvider = 'password' | 'google' | 'facebook' | 'github';

export type PortalRole = 'client' | 'photographer';

export type LoginEventType =
  | 'login'
  | 'register'
  | 'oauth'
  | 'portal_switch'
  | 'logout'
  | 'failed_login';

export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  passwordSalt: string;
  role: PortalRole;
  roles?: PortalRole[];
  authProvider?: AuthProvider;
  studioSpecialty?: string;
  studioCity?: string;
  studioBio?: string;
  experienceYears?: number;
  s3Prefix: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: PortalRole;
  roles: PortalRole[];
  activePortal: PortalRole;
  canManageLoginHistory: boolean;
  authProvider?: AuthProvider;
  studioSpecialty?: string;
  studioCity?: string;
  studioBio?: string;
  experienceYears?: number;
  s3Prefix: string;
  createdAt: string;
}

export interface LoginHistoryRecord {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  portal: PortalRole;
  method: AuthProvider;
  eventType: LoginEventType;
  status: 'success' | 'failed';
  ipAddress: string;
  userAgent: string;
  deviceSummary: string;
  timestamp: string;
  reason?: string;
}

export interface RequestClientMeta {
  ipAddress: string;
  userAgent: string;
  deviceSummary: string;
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

export type PaymentMethod = 'upi' | 'upi_qr' | 'credit_card' | 'debit_card' | 'net_banking';
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Refunded';
export type PaymentVerificationStatus = 'Pending Verification' | 'Verified' | 'Rejected';

export interface PaymentRecord {
  transactionRef: string;
  method: PaymentMethod;
  methodLabel: string;
  summary: string;
  amountUsd: number;
  amountInr: number;
  expectedAmountInr?: number;
  currency: 'INR';
  status: 'Paid';
  paidAt: string;
  mode: 'demo-checkout';
  verificationStatus?: PaymentVerificationStatus;
  verifiedBy?: string;
  verifiedById?: string;
  verifiedAt?: string;
  verificationNote?: string;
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

export interface PhotoRecord {
  id: string;
  userId: string;
  bookingId?: string;
  bookingReferenceCode?: string;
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
  deliveredById?: string;
  deliveredAt?: string;
  source?: 'client' | 'photographer';
  uploadedAt: string;
}

export interface PhotoWithSignedUrl extends PhotoRecord {
  signedUrl: string;
  downloadUrl: string;
  expiresAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  activePortal?: PortalRole;
  createdAt: string;
  expiresAt: string;
}

export interface PasswordResetRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
}

export interface LambdaExecutionContext {
  requestId: string;
  functionName: string;
  invokedAt: string;
}
