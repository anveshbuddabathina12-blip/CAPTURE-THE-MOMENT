export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  passwordSalt: string;
  role: 'client' | 'photographer';
  s3Prefix: string;
  createdAt: string;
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

export interface PhotoRecord {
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
}

export interface PhotoWithSignedUrl extends PhotoRecord {
  signedUrl: string;
  downloadUrl: string;
  expiresAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface LambdaExecutionContext {
  requestId: string;
  functionName: string;
  invokedAt: string;
}
