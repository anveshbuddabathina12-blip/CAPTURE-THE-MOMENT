import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
  DeleteCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  BookingRecord,
  LoginHistoryRecord,
  PasswordResetRecord,
  PhotoRecord,
  SessionRecord,
  StoredUser,
} from './types.ts';

interface LocalDatabaseSchema {
  users: StoredUser[];
  bookings: BookingRecord[];
  photos: PhotoRecord[];
  sessions: SessionRecord[];
  resetTokens: PasswordResetRecord[];
  loginHistory: LoginHistoryRecord[];
}

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_ROOT, 'dynamodb-store.json');
const S3_LOCAL_ROOT = path.resolve(DATA_ROOT, 's3-bucket');

function ensureLocalStorageDirs(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  if (!fs.existsSync(S3_LOCAL_ROOT)) {
    fs.mkdirSync(S3_LOCAL_ROOT, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial: LocalDatabaseSchema = {
      users: [],
      bookings: [],
      photos: [],
      sessions: [],
      resetTokens: [],
      loginHistory: [],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

export const awsConfig = {
  region: process.env.AWS_REGION?.trim() || '',
  accessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim() || '',
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim() || '',
  s3Bucket: process.env.AWS_S3_BUCKET?.trim() || 'capturing-moments-media',
  usersTable: process.env.DYNAMODB_USERS_TABLE?.trim() || 'CapturingMoments_Users',
  bookingsTable: process.env.DYNAMODB_BOOKINGS_TABLE?.trim() || 'CapturingMoments_Bookings',
  photosTable: process.env.DYNAMODB_PHOTOS_TABLE?.trim() || 'CapturingMoments_Photos',
  loginHistoryTable: process.env.DYNAMODB_LOGIN_HISTORY_TABLE?.trim() || 'CapturingMoments_LoginHistory',
  presignedTtlSeconds: Math.min(
    Math.max(Number(process.env.AWS_PRESIGNED_URL_TTL_SECONDS) || 900, 60),
    3600
  ),
};

export const isLiveAwsS3Configured = Boolean(
  awsConfig.region &&
    awsConfig.accessKeyId &&
    awsConfig.secretAccessKey &&
    process.env.AWS_S3_BUCKET?.trim()
);

export const isLiveDynamoConfigured = Boolean(
  awsConfig.region &&
    awsConfig.accessKeyId &&
    awsConfig.secretAccessKey &&
    process.env.DYNAMODB_USERS_TABLE?.trim() &&
    process.env.DYNAMODB_BOOKINGS_TABLE?.trim() &&
    process.env.DYNAMODB_PHOTOS_TABLE?.trim()
);

const s3Client = isLiveAwsS3Configured
  ? new S3Client({
      region: awsConfig.region,
      credentials: {
        accessKeyId: awsConfig.accessKeyId,
        secretAccessKey: awsConfig.secretAccessKey,
      },
    })
  : null;

const dynamoDocClient = isLiveDynamoConfigured
  ? DynamoDBDocumentClient.from(
      new DynamoDBClient({
        region: awsConfig.region,
        credentials: {
          accessKeyId: awsConfig.accessKeyId,
          secretAccessKey: awsConfig.secretAccessKey,
        },
      })
    )
  : null;

// In-memory cryptographic signing secret fallback when SESSION_SECRET is unset
const SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function sanitizePathSegment(input: string, fallback = 'general'): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename);
  const ext = path.extname(base).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const stem = path
    .basename(base, path.extname(base))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
  return `${stem || 'photo'}${safeExt}`;
}

export function resolveSafeLocalS3Path(s3Key: string): string {
  ensureLocalStorageDirs();
  const normalizedKey = s3Key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalizedKey || normalizedKey.includes('..') || normalizedKey.includes('\0')) {
    throw new Error('Invalid object key.');
  }
  const resolved = path.resolve(S3_LOCAL_ROOT, normalizedKey);
  if (!resolved.startsWith(S3_LOCAL_ROOT + path.sep)) {
    throw new Error('Object key escapes bucket root.');
  }
  return resolved;
}

function readLocalDb(): LocalDatabaseSchema {
  ensureLocalStorageDirs();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseSchema>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      photos: Array.isArray(parsed.photos) ? parsed.photos : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      resetTokens: Array.isArray(parsed.resetTokens) ? parsed.resetTokens : [],
      loginHistory: Array.isArray(parsed.loginHistory) ? parsed.loginHistory : [],
    };
  } catch {
    return {
      users: [],
      bookings: [],
      photos: [],
      sessions: [],
      resetTokens: [],
      loginHistory: [],
    };
  }
}

function writeLocalDb(data: LocalDatabaseSchema): void {
  ensureLocalStorageDirs();
  const tempPath = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempPath, DB_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
}

// ---------- Signed URL helpers (mirrors AWS S3 Presigned URLs) ----------

export function createObjectSignature(
  s3Key: string,
  expiresUnix: number,
  downloadName?: string
): string {
  const payload = `${s3Key}|${expiresUnix}|${downloadName || ''}`;
  return crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
}

export function verifyObjectSignature(
  s3Key: string,
  expiresUnix: number,
  signature: string,
  downloadName?: string
): boolean {
  if (!Number.isFinite(expiresUnix) || expiresUnix < Math.floor(Date.now() / 1000)) {
    return false;
  }
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const expected = createObjectSignature(s3Key, expiresUnix, downloadName);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function generateSignedObjectUrls(
  s3Key: string,
  downloadFilename: string
): Promise<{ signedUrl: string; downloadUrl: string; expiresAt: string }> {
  const ttl = awsConfig.presignedTtlSeconds;
  const expiresUnix = Math.floor(Date.now() / 1000) + ttl;
  const expiresAt = new Date(expiresUnix * 1000).toISOString();
  const safeDownloadName = sanitizeFilename(downloadFilename);

  if (s3Client && isLiveAwsS3Configured) {
    const viewUrl = await getSignedUrl(
      s3Client,
      new GetObjectCommand({
        Bucket: awsConfig.s3Bucket,
        Key: s3Key,
      }),
      { expiresIn: ttl }
    );
    const dlUrl = await getSignedUrl(
      s3Client,
      new GetObjectCommand({
        Bucket: awsConfig.s3Bucket,
        Key: s3Key,
        ResponseContentDisposition: `attachment; filename="${safeDownloadName}"`,
      }),
      { expiresIn: ttl }
    );
    return { signedUrl: viewUrl, downloadUrl: dlUrl, expiresAt };
  }

  const viewSig = createObjectSignature(s3Key, expiresUnix);
  const dlSig = createObjectSignature(s3Key, expiresUnix, safeDownloadName);

  const signedUrl = `/api/s3/object?key=${encodeURIComponent(s3Key)}&expires=${expiresUnix}&sig=${viewSig}`;
  const downloadUrl = `/api/s3/object?key=${encodeURIComponent(s3Key)}&expires=${expiresUnix}&download=${encodeURIComponent(safeDownloadName)}&sig=${dlSig}`;

  return { signedUrl, downloadUrl, expiresAt };
}

// ---------- Amazon S3 operations ----------

export async function putPhotoObject(
  s3Key: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  if (s3Client && isLiveAwsS3Configured) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: awsConfig.s3Bucket,
        Key: s3Key,
        Body: buffer,
        ContentType: contentType,
        ServerSideEncryption: 'AES256',
      })
    );
    return;
  }

  const localPath = resolveSafeLocalS3Path(s3Key);
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, buffer);
}

export async function deletePhotoObject(s3Key: string): Promise<void> {
  if (s3Client && isLiveAwsS3Configured) {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: awsConfig.s3Bucket,
        Key: s3Key,
      })
    );
    return;
  }

  const localPath = resolveSafeLocalS3Path(s3Key);
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
}

export function readLocalPhotoObject(s3Key: string): Buffer | null {
  const localPath = resolveSafeLocalS3Path(s3Key);
  if (!fs.existsSync(localPath)) return null;
  return fs.readFileSync(localPath);
}

// ---------- Amazon DynamoDB operations ----------

export async function dbFindUserByEmail(email: string): Promise<StoredUser | null> {
  const normalized = email.trim().toLowerCase();
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.usersTable,
        FilterExpression: '#e = :email',
        ExpressionAttributeNames: { '#e': 'email' },
        ExpressionAttributeValues: { ':email': normalized },
      })
    );
    const first = res.Items?.[0] as StoredUser | undefined;
    return first ?? null;
  }

  const db = readLocalDb();
  return db.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
}

export async function dbFindUserById(userId: string): Promise<StoredUser | null> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new GetCommand({
        TableName: awsConfig.usersTable,
        Key: { id: userId },
      })
    );
    return (res.Item as StoredUser | undefined) ?? null;
  }

  const db = readLocalDb();
  return db.users.find((u) => u.id === userId) ?? null;
}

export async function dbCreateUser(user: StoredUser): Promise<void> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new PutCommand({
        TableName: awsConfig.usersTable,
        Item: user,
        ConditionExpression: 'attribute_not_exists(id)',
      })
    );
    return;
  }

  const db = readLocalDb();
  db.users.push(user);
  writeLocalDb(db);
}

// Sessions stored server-side by SHA-256 hash so raw tokens never touch disk
export function dbSaveSession(session: SessionRecord): void {
  const db = readLocalDb();
  const now = new Date().toISOString();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push(session);
  writeLocalDb(db);
}

export function dbFindSession(tokenHash: string): SessionRecord | null {
  const db = readLocalDb();
  const now = new Date().toISOString();
  return db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now) ?? null;
}

export function dbDeleteSession(tokenHash: string): void {
  const db = readLocalDb();
  db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
  writeLocalDb(db);
}

export function dbRevokeAllUserSessions(userId: string): void {
  const db = readLocalDb();
  db.sessions = db.sessions.filter((s) => s.userId !== userId);
  writeLocalDb(db);
}

export function dbSavePasswordReset(record: PasswordResetRecord): void {
  const db = readLocalDb();
  const now = new Date().toISOString();
  // Drop expired tokens and invalidate any previous unused tokens for this user
  db.resetTokens = db.resetTokens.filter(
    (t) => t.expiresAt > now && !(t.userId === record.userId && !t.usedAt)
  );
  db.resetTokens.push(record);
  writeLocalDb(db);
}

export function dbFindValidPasswordReset(tokenHash: string): PasswordResetRecord | null {
  const db = readLocalDb();
  const now = new Date().toISOString();
  return (
    db.resetTokens.find(
      (t) => t.tokenHash === tokenHash && !t.usedAt && t.expiresAt > now
    ) ?? null
  );
}

export function dbMarkPasswordResetUsed(tokenHash: string): void {
  const db = readLocalDb();
  const now = new Date().toISOString();
  db.resetTokens = db.resetTokens.map((t) =>
    t.tokenHash === tokenHash ? { ...t, usedAt: now } : t
  );
  writeLocalDb(db);
}

export async function dbUpdateUserPassword(
  userId: string,
  passwordHash: string,
  passwordSalt: string
): Promise<boolean> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.usersTable,
        Key: { id: userId },
        UpdateExpression: 'SET passwordHash = :h, passwordSalt = :s',
        ConditionExpression: 'attribute_exists(id)',
        ExpressionAttributeValues: {
          ':h': passwordHash,
          ':s': passwordSalt,
        },
      })
    );
    dbRevokeAllUserSessions(userId);
    return true;
  }

  const db = readLocalDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return false;
  db.users[idx] = { ...db.users[idx], passwordHash, passwordSalt };
  db.sessions = db.sessions.filter((s) => s.userId !== userId);
  writeLocalDb(db);
  return true;
}

export async function dbUpdatePhotographerProfile(
  userId: string,
  profile: {
    studioSpecialty: string;
    studioCity: string;
    studioBio: string;
    experienceYears: number;
  }
): Promise<StoredUser | null> {
  const existing = await dbFindUserById(userId);
  if (!existing) return null;

  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.usersTable,
        Key: { id: userId },
        UpdateExpression:
          'SET studioSpecialty = :sp, studioCity = :ct, studioBio = :bio, experienceYears = :exp',
        ConditionExpression: 'attribute_exists(id)',
        ExpressionAttributeValues: {
          ':sp': profile.studioSpecialty,
          ':ct': profile.studioCity,
          ':bio': profile.studioBio,
          ':exp': profile.experienceYears,
        },
      })
    );
    return { ...existing, ...profile };
  }

  const db = readLocalDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...profile };
  writeLocalDb(db);
  return db.users[idx];
}

// Login History (capped locally at 500 newest entries)
const MAX_LOCAL_LOGIN_HISTORY = 500;

export async function dbRecordLoginHistory(entry: LoginHistoryRecord): Promise<void> {
  if (dynamoDocClient && isLiveDynamoConfigured && process.env.DYNAMODB_LOGIN_HISTORY_TABLE?.trim()) {
    await dynamoDocClient.send(
      new PutCommand({
        TableName: awsConfig.loginHistoryTable,
        Item: entry,
      })
    );
    return;
  }

  const db = readLocalDb();
  db.loginHistory.unshift(entry);
  if (db.loginHistory.length > MAX_LOCAL_LOGIN_HISTORY) {
    db.loginHistory = db.loginHistory.slice(0, MAX_LOCAL_LOGIN_HISTORY);
  }
  writeLocalDb(db);
}

export async function dbListLoginHistoryByUser(
  userId: string,
  options?: { portal?: 'client' | 'photographer'; limit?: number }
): Promise<LoginHistoryRecord[]> {
  const max = Math.min(Math.max(Number(options?.limit) || 100, 1), 200);
  const portal = options?.portal;

  if (dynamoDocClient && isLiveDynamoConfigured && process.env.DYNAMODB_LOGIN_HISTORY_TABLE?.trim()) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.loginHistoryTable,
        FilterExpression: portal ? 'userId = :uid AND portal = :p' : 'userId = :uid',
        ExpressionAttributeValues: portal
          ? { ':uid': userId, ':p': portal }
          : { ':uid': userId },
      })
    );
    const items = (res.Items as LoginHistoryRecord[] | undefined) ?? [];
    return items.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, max);
  }

  const db = readLocalDb();
  return db.loginHistory
    .filter((item) => item.userId === userId && (!portal || item.portal === portal))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, max);
}

export async function dbListAllLoginHistory(options?: {
  portal?: 'client' | 'photographer';
  status?: 'success' | 'failed';
  limit?: number;
}): Promise<LoginHistoryRecord[]> {
  const max = Math.min(Math.max(Number(options?.limit) || 200, 1), 500);
  const portal = options?.portal;
  const status = options?.status;

  if (dynamoDocClient && isLiveDynamoConfigured && process.env.DYNAMODB_LOGIN_HISTORY_TABLE?.trim()) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.loginHistoryTable,
      })
    );
    const items = (res.Items as LoginHistoryRecord[] | undefined) ?? [];
    return items
      .filter((item) => (!portal || item.portal === portal) && (!status || item.status === status))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, max);
  }

  const db = readLocalDb();
  return db.loginHistory
    .filter((item) => (!portal || item.portal === portal) && (!status || item.status === status))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, max);
}

export async function dbDeleteLoginHistoryByDateRange(
  fromIso: string,
  toIso: string,
  portal?: 'client' | 'photographer'
): Promise<number> {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs) {
    throw new Error('Invalid date range.');
  }

  const matchesRange = (item: LoginHistoryRecord): boolean => {
    if (portal && item.portal !== portal) return false;
    const ts = Date.parse(item.timestamp);
    return Number.isFinite(ts) && ts >= fromMs && ts <= toMs;
  };

  if (dynamoDocClient && isLiveDynamoConfigured && process.env.DYNAMODB_LOGIN_HISTORY_TABLE?.trim()) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.loginHistoryTable,
      })
    );
    const items = (res.Items as LoginHistoryRecord[] | undefined) ?? [];
    const toDelete = items.filter(matchesRange);
    for (const item of toDelete) {
      await dynamoDocClient.send(
        new DeleteCommand({
          TableName: awsConfig.loginHistoryTable,
          Key: { id: item.id },
        })
      );
    }
    return toDelete.length;
  }

  const db = readLocalDb();
  const before = db.loginHistory.length;
  db.loginHistory = db.loginHistory.filter((item) => !matchesRange(item));
  const deletedCount = before - db.loginHistory.length;
  if (deletedCount > 0) {
    writeLocalDb(db);
  }
  return deletedCount;
}

// Bookings
export async function dbCreateBooking(booking: BookingRecord): Promise<void> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new PutCommand({
        TableName: awsConfig.bookingsTable,
        Item: booking,
      })
    );
    return;
  }

  const db = readLocalDb();
  db.bookings.unshift(booking);
  writeLocalDb(db);
}

export async function dbListBookingsByUser(userId: string): Promise<BookingRecord[]> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new QueryCommand({
        TableName: awsConfig.bookingsTable,
        IndexName: 'userId-index',
        KeyConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
      })
    ).catch(async () => {
      return dynamoDocClient.send(
        new ScanCommand({
          TableName: awsConfig.bookingsTable,
          FilterExpression: 'userId = :uid',
          ExpressionAttributeValues: { ':uid': userId },
        })
      );
    });
    const items = (res.Items as BookingRecord[] | undefined) ?? [];
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const db = readLocalDb();
  return db.bookings
    .filter((b) => b.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function dbGetBookingById(bookingId: string): Promise<BookingRecord | null> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new GetCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
      })
    );
    return (res.Item as BookingRecord | undefined) ?? null;
  }

  const db = readLocalDb();
  return db.bookings.find((b) => b.id === bookingId) ?? null;
}

export async function dbUpdateBookingStatus(
  bookingId: string,
  userId: string,
  status: BookingRecord['status']
): Promise<BookingRecord | null> {
  const existing = await dbGetBookingById(bookingId);
  if (!existing || existing.userId !== userId) return null;

  const updatedAt = new Date().toISOString();
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
        UpdateExpression: 'SET #st = :status, updatedAt = :updatedAt',
        ConditionExpression: 'userId = :uid',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: {
          ':status': status,
          ':updatedAt': updatedAt,
          ':uid': userId,
        },
      })
    );
    return { ...existing, status, updatedAt };
  }

  const db = readLocalDb();
  const idx = db.bookings.findIndex((b) => b.id === bookingId && b.userId === userId);
  if (idx === -1) return null;
  db.bookings[idx] = { ...db.bookings[idx], status, updatedAt };
  writeLocalDb(db);
  return db.bookings[idx];
}

export async function dbRecordBookingPayment(
  bookingId: string,
  userId: string,
  payment: NonNullable<BookingRecord['payment']>
): Promise<BookingRecord | null> {
  const existing = await dbGetBookingById(bookingId);
  if (!existing || existing.userId !== userId) return null;

  const updatedAt = payment.paidAt;
  const nextStatus: BookingRecord['status'] =
    existing.status === 'Pending' ? 'Confirmed' : existing.status;

  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
        UpdateExpression:
          'SET paymentStatus = :ps, payment = :pay, #st = :status, updatedAt = :updatedAt',
        ConditionExpression: 'userId = :uid',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: {
          ':ps': 'Paid',
          ':pay': payment,
          ':status': nextStatus,
          ':updatedAt': updatedAt,
          ':uid': userId,
        },
      })
    );
    return {
      ...existing,
      paymentStatus: 'Paid',
      payment,
      status: nextStatus,
      updatedAt,
    };
  }

  const db = readLocalDb();
  const idx = db.bookings.findIndex((b) => b.id === bookingId && b.userId === userId);
  if (idx === -1) return null;
  db.bookings[idx] = {
    ...db.bookings[idx],
    paymentStatus: 'Paid',
    payment,
    status: nextStatus,
    updatedAt,
  };
  writeLocalDb(db);
  return db.bookings[idx];
}

export async function dbUpdateBookingPricing(
  bookingId: string,
  userId: string,
  pricing: {
    originalPriceUsd: number;
    priceUsd: number;
    couponCode?: string;
    couponLabel?: string;
    discountAmountUsd?: number;
  }
): Promise<BookingRecord | null> {
  const existing = await dbGetBookingById(bookingId);
  if (!existing || existing.userId !== userId) return null;

  const updatedAt = new Date().toISOString();
  const clearCoupon = !pricing.couponCode;

  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
        UpdateExpression: clearCoupon
          ? 'SET originalPriceUsd = :orig, priceUsd = :price, updatedAt = :updatedAt REMOVE couponCode, couponLabel, discountAmountUsd'
          : 'SET originalPriceUsd = :orig, priceUsd = :price, couponCode = :code, couponLabel = :label, discountAmountUsd = :disc, updatedAt = :updatedAt',
        ConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: clearCoupon
          ? {
              ':orig': pricing.originalPriceUsd,
              ':price': pricing.priceUsd,
              ':updatedAt': updatedAt,
              ':uid': userId,
            }
          : {
              ':orig': pricing.originalPriceUsd,
              ':price': pricing.priceUsd,
              ':code': pricing.couponCode,
              ':label': pricing.couponLabel || '',
              ':disc': pricing.discountAmountUsd || 0,
              ':updatedAt': updatedAt,
              ':uid': userId,
            },
      })
    );
    const updated: BookingRecord = {
      ...existing,
      originalPriceUsd: pricing.originalPriceUsd,
      priceUsd: pricing.priceUsd,
      updatedAt,
    };
    if (clearCoupon) {
      delete updated.couponCode;
      delete updated.couponLabel;
      delete updated.discountAmountUsd;
    } else {
      updated.couponCode = pricing.couponCode;
      updated.couponLabel = pricing.couponLabel;
      updated.discountAmountUsd = pricing.discountAmountUsd;
    }
    return updated;
  }

  const db = readLocalDb();
  const idx = db.bookings.findIndex((b) => b.id === bookingId && b.userId === userId);
  if (idx === -1) return null;
  const updated: BookingRecord = {
    ...db.bookings[idx],
    originalPriceUsd: pricing.originalPriceUsd,
    priceUsd: pricing.priceUsd,
    updatedAt,
  };
  if (clearCoupon) {
    delete updated.couponCode;
    delete updated.couponLabel;
    delete updated.discountAmountUsd;
  } else {
    updated.couponCode = pricing.couponCode;
    updated.couponLabel = pricing.couponLabel;
    updated.discountAmountUsd = pricing.discountAmountUsd;
  }
  db.bookings[idx] = updated;
  writeLocalDb(db);
  return updated;
}

export async function dbDeleteBooking(bookingId: string, userId: string): Promise<boolean> {
  const existing = await dbGetBookingById(bookingId);
  if (!existing || existing.userId !== userId) return false;

  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new DeleteCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
        ConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
      })
    );
    return true;
  }

  const db = readLocalDb();
  const before = db.bookings.length;
  db.bookings = db.bookings.filter((b) => !(b.id === bookingId && b.userId === userId));
  writeLocalDb(db);
  return db.bookings.length < before;
}

// Photos
export async function dbCreatePhoto(photo: PhotoRecord): Promise<void> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new PutCommand({
        TableName: awsConfig.photosTable,
        Item: photo,
      })
    );
    return;
  }

  const db = readLocalDb();
  db.photos.unshift(photo);
  writeLocalDb(db);
}

export async function dbListPhotosByUser(userId: string): Promise<PhotoRecord[]> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new QueryCommand({
        TableName: awsConfig.photosTable,
        IndexName: 'userId-index',
        KeyConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
      })
    ).catch(async () => {
      return dynamoDocClient.send(
        new ScanCommand({
          TableName: awsConfig.photosTable,
          FilterExpression: 'userId = :uid',
          ExpressionAttributeValues: { ':uid': userId },
        })
      );
    });
    const items = (res.Items as PhotoRecord[] | undefined) ?? [];
    return items.sort((a, b) =>
      (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt)
    );
  }

  const db = readLocalDb();
  return db.photos
    .filter((p) => p.userId === userId)
    .sort((a, b) =>
      (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt)
    );
}

export async function dbGetPhotoById(photoId: string): Promise<PhotoRecord | null> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new GetCommand({
        TableName: awsConfig.photosTable,
        Key: { id: photoId },
      })
    );
    return (res.Item as PhotoRecord | undefined) ?? null;
  }

  const db = readLocalDb();
  return db.photos.find((p) => p.id === photoId) ?? null;
}

export async function dbDeletePhoto(photoId: string, userId: string): Promise<PhotoRecord | null> {
  const existing = await dbGetPhotoById(photoId);
  if (!existing || existing.userId !== userId) return null;

  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new DeleteCommand({
        TableName: awsConfig.photosTable,
        Key: { id: photoId },
        ConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
      })
    );
    return existing;
  }

  const db = readLocalDb();
  db.photos = db.photos.filter((p) => !(p.id === photoId && p.userId === userId));
  writeLocalDb(db);
  return existing;
}

export async function dbListAllUsers(): Promise<StoredUser[]> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.usersTable,
      })
    );
    return ((res.Items as StoredUser[] | undefined) ?? []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  const db = readLocalDb();
  return [...db.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function dbCountPhotographers(): Promise<number> {
  const users = await dbListAllUsers();
  return users.length;
}

export async function dbListAllBookings(): Promise<BookingRecord[]> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.bookingsTable,
      })
    );
    return ((res.Items as BookingRecord[] | undefined) ?? []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  const db = readLocalDb();
  return [...db.bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function dbStudioUpdateBookingStatus(
  bookingId: string,
  status: BookingRecord['status']
): Promise<BookingRecord | null> {
  const existing = await dbGetBookingById(bookingId);
  if (!existing) return null;

  const updatedAt = new Date().toISOString();
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
        UpdateExpression: 'SET #st = :status, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: {
          ':status': status,
          ':updatedAt': updatedAt,
        },
      })
    );
    return { ...existing, status, updatedAt };
  }

  const db = readLocalDb();
  const idx = db.bookings.findIndex((b) => b.id === bookingId);
  if (idx === -1) return null;
  db.bookings[idx] = { ...db.bookings[idx], status, updatedAt };
  writeLocalDb(db);
  return db.bookings[idx];
}

export async function dbStudioVerifyBookingPayment(
  bookingId: string,
  payment: NonNullable<BookingRecord['payment']>,
  nextBookingStatus?: BookingRecord['status']
): Promise<BookingRecord | null> {
  const existing = await dbGetBookingById(bookingId);
  if (!existing) return null;

  const updatedAt = new Date().toISOString();
  const status = nextBookingStatus ?? existing.status;
  if (dynamoDocClient && isLiveDynamoConfigured) {
    await dynamoDocClient.send(
      new UpdateCommand({
        TableName: awsConfig.bookingsTable,
        Key: { id: bookingId },
        UpdateExpression: 'SET payment = :pay, #st = :status, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: {
          ':pay': payment,
          ':status': status,
          ':updatedAt': updatedAt,
        },
      })
    );
    return { ...existing, payment, status, updatedAt };
  }

  const db = readLocalDb();
  const idx = db.bookings.findIndex((b) => b.id === bookingId);
  if (idx === -1) return null;
  db.bookings[idx] = {
    ...db.bookings[idx],
    payment,
    status,
    updatedAt,
  };
  writeLocalDb(db);
  return db.bookings[idx];
}

export async function dbListAllPhotos(): Promise<PhotoRecord[]> {
  if (dynamoDocClient && isLiveDynamoConfigured) {
    const res = await dynamoDocClient.send(
      new ScanCommand({
        TableName: awsConfig.photosTable,
      })
    );
    return ((res.Items as PhotoRecord[] | undefined) ?? []).sort((a, b) =>
      (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt)
    );
  }

  const db = readLocalDb();
  return [...db.photos].sort((a, b) =>
    (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt)
  );
}

export async function getUserCloudCounts(userId: string) {
  const [bookings, photos] = await Promise.all([
    dbListBookingsByUser(userId),
    dbListPhotosByUser(userId),
  ]);
  const totalBytes = photos.reduce((acc, p) => acc + p.sizeBytes, 0);
  const categories = Array.from(new Set(photos.map((p) => p.category))).sort();
  const events = Array.from(new Set(photos.map((p) => p.eventTitle))).sort();

  return {
    bookingCount: bookings.length,
    photoCount: photos.length,
    totalBytes,
    categories,
    events,
  };
}
