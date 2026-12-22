import crypto from 'node:crypto';
import {
  awsConfig,
  dbCountPhotographers,
  dbCreateBooking,
  dbCreatePhoto,
  dbCreateUser,
  dbDeleteBooking,
  dbDeletePhoto,
  dbFindUserByEmail,
  dbFindUserById,
  dbGetPhotoById,
  dbListAllBookings,
  dbListAllPhotos,
  dbListAllUsers,
  dbListBookingsByUser,
  dbListPhotosByUser,
  dbStudioUpdateBookingStatus,
  dbUpdateBookingStatus,
  deletePhotoObject,
  generateSignedObjectUrls,
  getUserCloudCounts,
  isLiveAwsS3Configured,
  isLiveDynamoConfigured,
  putPhotoObject,
  sanitizeFilename,
  sanitizePathSegment,
} from './cloudStorage.ts';
import {
  hashPassword,
  issueSessionToken,
  toPublicUser,
  verifyPassword,
} from './auth.ts';
import type {
  BookingRecord,
  LambdaExecutionContext,
  PhotoRecord,
  PhotoWithSignedUrl,
  PublicUser,
  StoredUser,
} from './types.ts';

export const PHOTOGRAPHY_PACKAGES = [
  {
    id: 'wedding-signature',
    category: 'Weddings',
    name: 'Signature Wedding Collection',
    duration: '10 hours',
    priceUsd: 3400,
    deliverables: '650+ edited high-resolution frames, second photographer, private archival S3 gallery',
    turnaround: '21 days',
    featured: true,
  },
  {
    id: 'wedding-elopement',
    category: 'Weddings',
    name: 'Intimate Elopement',
    duration: '4 hours',
    priceUsd: 1650,
    deliverables: '240+ edited high-resolution frames, ceremony & courtyard portraits, signed gallery access',
    turnaround: '10 days',
    featured: false,
  },
  {
    id: 'portrait-editorial',
    category: 'Portraits',
    name: 'Editorial Studio Portrait',
    duration: '2 hours',
    priceUsd: 520,
    deliverables: '45 retouched portraits, natural-light studio setup, two wardrobe changes, instant downloads',
    turnaround: '5 days',
    featured: true,
  },
  {
    id: 'birthday-evening',
    category: 'Birthdays',
    name: 'Milestone Birthday Dinner',
    duration: '3 hours',
    priceUsd: 780,
    deliverables: '160+ candid documentary frames, table details, cake & toast coverage, shareable album',
    turnaround: '7 days',
    featured: false,
  },
  {
    id: 'event-gala',
    category: 'Events',
    name: 'Cultural Gala & Corporate Event',
    duration: '6 hours',
    priceUsd: 1850,
    deliverables: '350+ press-ready photographs, stage & ambient lighting, same-week preview selection',
    turnaround: '5 days',
    featured: true,
  },
  {
    id: 'family-coastal',
    category: 'Family',
    name: 'Outdoor Family Milestone',
    duration: '90 mins',
    priceUsd: 640,
    deliverables: '85 natural light family photographs, location guidance, full print-rights cloud download',
    turnaround: '7 days',
    featured: false,
  },
] as const;

export function createLambdaContext(functionName: string): LambdaExecutionContext {
  return {
    requestId: crypto.randomUUID(),
    functionName,
    invokedAt: new Date().toISOString(),
  };
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Public: portalStatus (never exposes secrets)
export async function handleGetPortalStatus() {
  const ctx = createLambdaContext('capturing-moments-portal-status');
  const photographerCount = await dbCountPhotographers();
  const configuredCode = process.env.PHOTOGRAPHER_ACCESS_CODE?.trim() || '';
  return {
    statusCode: 200,
    body: {
      hasPhotographerAccount: photographerCount > 0,
      requiresAccessCode: configuredCode.length > 0 || photographerCount > 0,
      firstRunOpen: configuredCode.length === 0 && photographerCount === 0,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: authRegister
export async function handleRegister(input: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  role?: 'client' | 'photographer';
  accessCode?: string;
}) {
  const ctx = createLambdaContext('capturing-moments-auth-register');
  const fullName = String(input.fullName || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phone = String(input.phone || '').trim().slice(0, 32);
  const password = String(input.password || '');
  const role: 'client' | 'photographer' =
    input.role === 'photographer' ? 'photographer' : 'client';
  const accessCode = String(input.accessCode || '').trim();

  if (fullName.length < 2 || fullName.length > 80) {
    return { statusCode: 400, body: { error: 'Please enter your full name (2–80 characters).' }, ctx };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { statusCode: 400, body: { error: 'Please enter a valid email address.' }, ctx };
  }
  if (password.length < 8) {
    return { statusCode: 400, body: { error: 'Password must be at least 8 characters.' }, ctx };
  }

  // Enforce studio authorization for photographer accounts
  if (role === 'photographer') {
    const configuredCode = process.env.PHOTOGRAPHER_ACCESS_CODE?.trim() || '';
    const photographerCount = await dbCountPhotographers();

    if (configuredCode.length > 0) {
      if (!accessCode || !timingSafeEqualString(accessCode, configuredCode)) {
        return {
          statusCode: 403,
          body: { error: 'Invalid photographer studio access code.' },
          ctx,
        };
      }
    } else if (photographerCount > 0) {
      return {
        statusCode: 403,
        body: {
          error:
            'A studio owner account already exists. Configure PHOTOGRAPHER_ACCESS_CODE on the server to invite additional photographers.',
        },
        ctx,
      };
    }
  }

  const existing = await dbFindUserByEmail(email);
  if (existing) {
    return { statusCode: 409, body: { error: 'An account with this email already exists.' }, ctx };
  }

  const id = `${role === 'photographer' ? 'stg' : 'usr'}_${crypto.randomBytes(6).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const user: StoredUser = {
    id,
    fullName,
    email,
    phone,
    passwordHash: hash,
    passwordSalt: salt,
    role,
    s3Prefix: role === 'photographer' ? `studio/${id}/` : `users/${id}/`,
    createdAt: new Date().toISOString(),
  };

  await dbCreateUser(user);
  const session = issueSessionToken(id);

  return {
    statusCode: 201,
    body: {
      user: toPublicUser(user),
      token: session.token,
      expiresAt: session.expiresAt,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: authLogin
export async function handleLogin(input: {
  email: string;
  password: string;
  portal?: 'client' | 'photographer';
}) {
  const ctx = createLambdaContext('capturing-moments-auth-login');
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  const portal = input.portal;

  if (!email || !password) {
    return { statusCode: 400, body: { error: 'Email and password are required.' }, ctx };
  }

  const user = await dbFindUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    return { statusCode: 401, body: { error: 'Invalid email or password.' }, ctx };
  }

  if (portal && user.role !== portal) {
    const targetLabel = user.role === 'photographer' ? 'Photographer Studio Portal' : 'Client Portal';
    return {
      statusCode: 403,
      body: {
        error: `This account belongs to the ${targetLabel}. Please switch portals to sign in.`,
      },
      ctx,
    };
  }

  const session = issueSessionToken(user.id);
  return {
    statusCode: 200,
    body: {
      user: toPublicUser(user),
      token: session.token,
      expiresAt: session.expiresAt,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

function parsePackageHours(duration: string): number {
  const lower = duration.toLowerCase();
  const num = parseFloat(lower);
  if (!Number.isFinite(num) || num <= 0) return 2;
  if (lower.includes('min')) return Math.round((num / 60) * 2) / 2;
  return num;
}

// Lambda: createBooking
export async function handleCreateBooking(
  user: PublicUser,
  input: {
    packageId: string;
    eventTitle: string;
    eventDate: string;
    eventTime: string;
    durationHours?: number;
    location: string;
    guestCount?: number;
    notes?: string;
  }
) {
  const ctx = createLambdaContext('capturing-moments-booking-create');
  const pkg = PHOTOGRAPHY_PACKAGES.find((p) => p.id === input.packageId);
  if (!pkg) {
    return { statusCode: 400, body: { error: 'Selected photography package was not found.' }, ctx };
  }

  const eventTitle = String(input.eventTitle || '').trim().slice(0, 100);
  const eventDate = String(input.eventDate || '').trim();
  const eventTime = String(input.eventTime || '').trim();
  const location = String(input.location || '').trim().slice(0, 160);
  const notes = String(input.notes || '').trim().slice(0, 600);
  const guestCount = Math.min(Math.max(Number(input.guestCount) || 1, 1), 1000);

  const baseHours = parsePackageHours(pkg.duration);
  const rawDuration = input.durationHours === undefined || input.durationHours === null
    ? baseHours
    : Number(input.durationHours);
  if (!Number.isFinite(rawDuration) || rawDuration < 1 || rawDuration > 16) {
    return {
      statusCode: 400,
      body: { error: 'Please select a session time limit between 1 and 16 hours.' },
      ctx,
    };
  }
  const durationHours = Math.round(rawDuration * 2) / 2;
  const isCustomDuration = Math.abs(durationHours - baseHours) > 0.01;
  const hourlyRateUsd = pkg.priceUsd / baseHours;
  const authoritativePriceUsd = isCustomDuration
    ? Math.max(1, Math.round(durationHours * hourlyRateUsd))
    : pkg.priceUsd;

  if (eventTitle.length < 2) {
    return { statusCode: 400, body: { error: 'Please provide an event or session title.' }, ctx };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return { statusCode: 400, body: { error: 'Please choose a valid preferred date.' }, ctx };
  }
  if (!eventTime) {
    return { statusCode: 400, body: { error: 'Please select a preferred session time.' }, ctx };
  }
  if (location.length < 2) {
    return { statusCode: 400, body: { error: 'Please enter a venue or studio location.' }, ctx };
  }

  const id = `bkg_${crypto.randomBytes(6).toString('hex')}`;
  const referenceCode = `CM-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const categorySlug = sanitizePathSegment(pkg.category, 'events');
  const eventSlug = sanitizePathSegment(eventTitle, 'session');
  const now = new Date().toISOString();

  const record: BookingRecord = {
    id,
    referenceCode,
    userId: user.id,
    userEmail: user.email,
    userName: user.fullName,
    serviceCategory: pkg.category,
    packageId: pkg.id,
    packageName: pkg.name,
    priceUsd: authoritativePriceUsd,
    eventTitle,
    eventDate,
    eventTime,
    durationHours,
    isCustomDuration,
    location,
    guestCount,
    notes,
    status: 'Confirmed',
    s3Prefix: `users/${user.id}/${categorySlug}/${eventSlug}/`,
    createdAt: now,
    updatedAt: now,
  };

  await dbCreateBooking(record);
  return {
    statusCode: 201,
    body: { booking: record, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: listBookings
export async function handleListBookings(user: PublicUser) {
  const ctx = createLambdaContext('capturing-moments-booking-list');
  const bookings = await dbListBookingsByUser(user.id);
  return {
    statusCode: 200,
    body: { bookings, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: updateBookingStatus
export async function handleUpdateBookingStatus(
  user: PublicUser,
  bookingId: string,
  status: BookingRecord['status']
) {
  const ctx = createLambdaContext('capturing-moments-booking-update');
  const allowed: BookingRecord['status'][] = ['Confirmed', 'Pending', 'Completed', 'Cancelled'];
  if (!allowed.includes(status)) {
    return { statusCode: 400, body: { error: 'Unsupported booking status.' }, ctx };
  }
  const updated = await dbUpdateBookingStatus(bookingId, user.id, status);
  if (!updated) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }
  return {
    statusCode: 200,
    body: { booking: updated, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: deleteBooking
export async function handleDeleteBooking(user: PublicUser, bookingId: string) {
  const ctx = createLambdaContext('capturing-moments-booking-delete');
  const deleted = await dbDeleteBooking(bookingId, user.id);
  if (!deleted) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }
  return {
    statusCode: 200,
    body: { deleted: true, id: bookingId, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Validate image magic bytes to ensure uploaded files are real raster images
function matchesImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === 'image/gif') {
    return buf.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  if (mime === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

// Lambda: uploadPhotos
export async function handleUploadPhotos(
  user: PublicUser,
  files: Express.Multer.File[],
  meta: {
    eventTitle: string;
    category: string;
    captureDate: string;
    cameraNote?: string;
  }
) {
  const ctx = createLambdaContext('capturing-moments-photo-upload');
  if (!files || files.length === 0) {
    return { statusCode: 400, body: { error: 'Please select at least one image to upload.' }, ctx };
  }

  const eventTitle = String(meta.eventTitle || '').trim().slice(0, 100) || 'Personal Collection';
  const category = String(meta.category || '').trim().slice(0, 40) || 'Events';
  const captureDate = /^\d{4}-\d{2}-\d{2}$/.test(meta.captureDate || '')
    ? meta.captureDate
    : new Date().toISOString().slice(0, 10);
  const cameraNote = String(meta.cameraNote || '').trim().slice(0, 140);

  const categorySlug = sanitizePathSegment(category, 'events');
  const eventSlug = sanitizePathSegment(eventTitle, 'collection');
  const uploaded: PhotoWithSignedUrl[] = [];
  const rejected: { filename: string; reason: string }[] = [];

  for (const file of files) {
    if (!matchesImageMagicBytes(file.buffer, file.mimetype)) {
      rejected.push({
        filename: file.originalname,
        reason: 'Unsupported or invalid image file contents.',
      });
      continue;
    }

    const safeName = sanitizeFilename(file.originalname);
    const id = `pho_${crypto.randomBytes(6).toString('hex')}`;
    const s3Key = `users/${user.id}/${categorySlug}/${eventSlug}/${captureDate}-${id}-${safeName}`;

    await putPhotoObject(s3Key, file.buffer, file.mimetype);

    const record: PhotoRecord = {
      id,
      userId: user.id,
      title: safeName.replace(/\.[^.]+$/, '').replace(/-/g, ' '),
      eventTitle,
      category,
      captureDate,
      originalFilename: safeName,
      contentType: file.mimetype,
      sizeBytes: file.size,
      s3Bucket: awsConfig.s3Bucket,
      s3Key,
      cameraNote,
      uploadedAt: new Date().toISOString(),
    };

    await dbCreatePhoto(record);
    const urls = await generateSignedObjectUrls(record.s3Key, record.originalFilename);
    uploaded.push({ ...record, ...urls });
  }

  if (uploaded.length === 0) {
    return {
      statusCode: 400,
      body: { error: 'No valid images were uploaded.', rejected },
      ctx,
    };
  }

  return {
    statusCode: 201,
    body: {
      photos: uploaded,
      rejected,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: listPhotos
export async function handleListPhotos(user: PublicUser) {
  const ctx = createLambdaContext('capturing-moments-photo-list');
  const records = await dbListPhotosByUser(user.id);
  const photos: PhotoWithSignedUrl[] = await Promise.all(
    records.map(async (record) => {
      const urls = await generateSignedObjectUrls(record.s3Key, record.originalFilename);
      return { ...record, ...urls };
    })
  );
  return {
    statusCode: 200,
    body: { photos, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: getPhotoSignedUrl
export async function handleGetPhotoSignedUrl(user: PublicUser, photoId: string) {
  const ctx = createLambdaContext('capturing-moments-sign-url');
  const record = await dbGetPhotoById(photoId);
  if (!record || record.userId !== user.id) {
    return { statusCode: 404, body: { error: 'Photo not found.' }, ctx };
  }
  const urls = await generateSignedObjectUrls(record.s3Key, record.originalFilename);
  return {
    statusCode: 200,
    body: {
      photoId: record.id,
      s3Bucket: record.s3Bucket,
      s3Key: record.s3Key,
      ttlSeconds: awsConfig.presignedTtlSeconds,
      ...urls,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: deletePhoto
export async function handleDeletePhoto(user: PublicUser, photoId: string) {
  const ctx = createLambdaContext('capturing-moments-photo-delete');
  const removed = await dbDeletePhoto(photoId, user.id);
  if (!removed) {
    return { statusCode: 404, body: { error: 'Photo not found.' }, ctx };
  }
  await deletePhotoObject(removed.s3Key);
  return {
    statusCode: 200,
    body: { deleted: true, id: photoId, s3Key: removed.s3Key, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: getArchitectureSummary
export async function handleGetArchitectureSummary(user: PublicUser) {
  const ctx = createLambdaContext('capturing-moments-cloud-inspect');
  const [counts, bookings, photos] = await Promise.all([
    getUserCloudCounts(user.id),
    dbListBookingsByUser(user.id),
    dbListPhotosByUser(user.id),
  ]);

  const prefixMap = new Map<string, { prefix: string; count: number; totalBytes: number }>();
  for (const photo of photos) {
    const parts = photo.s3Key.split('/');
    const folderPrefix = parts.slice(0, -1).join('/') + '/';
    const existing = prefixMap.get(folderPrefix) ?? { prefix: folderPrefix, count: 0, totalBytes: 0 };
    existing.count += 1;
    existing.totalBytes += photo.sizeBytes;
    prefixMap.set(folderPrefix, existing);
  }

  for (const booking of bookings) {
    if (!prefixMap.has(booking.s3Prefix)) {
      prefixMap.set(booking.s3Prefix, { prefix: booking.s3Prefix, count: 0, totalBytes: 0 });
    }
  }

  return {
    statusCode: 200,
    body: {
      mode: isLiveAwsS3Configured && isLiveDynamoConfigured ? 'aws-live' : 'local-adapter',
      region: awsConfig.region || 'local-emulated',
      s3Bucket: awsConfig.s3Bucket,
      presignedTtlSeconds: awsConfig.presignedTtlSeconds,
      userPrefix: user.s3Prefix,
      tables: {
        users: awsConfig.usersTable,
        bookings: awsConfig.bookingsTable,
        photos: awsConfig.photosTable,
      },
      counts,
      prefixes: Array.from(prefixMap.values()).sort((a, b) => a.prefix.localeCompare(b.prefix)),
      lambdaFunctions: [
        { name: 'capturing-moments-auth-register', route: 'POST /api/auth/register', services: 'DynamoDB' },
        { name: 'capturing-moments-auth-login', route: 'POST /api/auth/login', services: 'DynamoDB' },
        { name: 'capturing-moments-booking-create', route: 'POST /api/bookings', services: 'DynamoDB' },
        { name: 'capturing-moments-booking-list', route: 'GET /api/bookings', services: 'DynamoDB' },
        { name: 'capturing-moments-booking-update', route: 'PATCH /api/bookings/:id', services: 'DynamoDB' },
        { name: 'capturing-moments-photo-upload', route: 'POST /api/photos/upload', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-photo-list', route: 'GET /api/photos', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-sign-url', route: 'GET /api/photos/:id/sign', services: 'S3 Presigner' },
        { name: 'capturing-moments-photo-delete', route: 'DELETE /api/photos/:id', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-studio-overview', route: 'GET /api/studio/overview', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-studio-deliver', route: 'POST /api/studio/clients/:clientId/deliver', services: 'S3 + DynamoDB' },
      ],
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: studioOverview (photographer role only)
export async function handleStudioOverview(photographer: PublicUser) {
  const ctx = createLambdaContext('capturing-moments-studio-overview');
  if (photographer.role !== 'photographer') {
    return { statusCode: 403, body: { error: 'Photographer portal access required.' }, ctx };
  }

  const [allUsers, bookings, photoRecords] = await Promise.all([
    dbListAllUsers(),
    dbListAllBookings(),
    dbListAllPhotos(),
  ]);

  const clients = allUsers
    .filter((u) => u.role === 'client')
    .map((u) => {
      const clientBookings = bookings.filter((b) => b.userId === u.id);
      const clientPhotos = photoRecords.filter((p) => p.userId === u.id);
      return {
        ...toPublicUser(u),
        bookingCount: clientBookings.length,
        photoCount: clientPhotos.length,
        totalBytes: clientPhotos.reduce((sum, p) => sum + p.sizeBytes, 0),
      };
    });

  const photos: PhotoWithSignedUrl[] = await Promise.all(
    photoRecords.map(async (record) => {
      const urls = await generateSignedObjectUrls(record.s3Key, record.originalFilename);
      return { ...record, ...urls };
    })
  );

  const totalRevenueUsd = bookings
    .filter((b) => b.status !== 'Cancelled')
    .reduce((sum, b) => sum + b.priceUsd, 0);

  return {
    statusCode: 200,
    body: {
      mode: isLiveAwsS3Configured && isLiveDynamoConfigured ? 'aws-live' : 'local-adapter',
      region: awsConfig.region || 'local-emulated',
      s3Bucket: awsConfig.s3Bucket,
      stats: {
        clientCount: clients.length,
        bookingCount: bookings.length,
        upcomingCount: bookings.filter((b) => b.status === 'Confirmed' || b.status === 'Pending').length,
        photoCount: photos.length,
        totalBytes: photos.reduce((sum, p) => sum + p.sizeBytes, 0),
        totalRevenueUsd,
      },
      clients,
      bookings,
      photos,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: studioUpdateBookingStatus (photographer role only)
export async function handleStudioUpdateBookingStatus(
  photographer: PublicUser,
  bookingId: string,
  status: BookingRecord['status']
) {
  const ctx = createLambdaContext('capturing-moments-studio-booking-update');
  if (photographer.role !== 'photographer') {
    return { statusCode: 403, body: { error: 'Photographer portal access required.' }, ctx };
  }
  const allowed: BookingRecord['status'][] = ['Confirmed', 'Pending', 'Completed', 'Cancelled'];
  if (!allowed.includes(status)) {
    return { statusCode: 400, body: { error: 'Unsupported booking status.' }, ctx };
  }
  const updated = await dbStudioUpdateBookingStatus(bookingId, status);
  if (!updated) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }
  return {
    statusCode: 200,
    body: { booking: updated, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: studioDeliverPhotos (photographer role only, writes into target client's S3 prefix)
export async function handleStudioDeliverPhotos(
  photographer: PublicUser,
  clientUserId: string,
  files: Express.Multer.File[],
  meta: {
    eventTitle: string;
    category: string;
    captureDate: string;
    cameraNote?: string;
  }
) {
  const ctx = createLambdaContext('capturing-moments-studio-deliver');
  if (photographer.role !== 'photographer') {
    return { statusCode: 403, body: { error: 'Photographer portal access required.' }, ctx };
  }
  if (!files || files.length === 0) {
    return { statusCode: 400, body: { error: 'Please select at least one photo to deliver.' }, ctx };
  }

  const client = await dbFindUserById(clientUserId);
  if (!client || client.role !== 'client') {
    return { statusCode: 404, body: { error: 'Target client account was not found.' }, ctx };
  }

  const eventTitle = String(meta.eventTitle || '').trim().slice(0, 100) || 'Studio Delivery';
  const category = String(meta.category || '').trim().slice(0, 40) || 'Events';
  const captureDate = /^\d{4}-\d{2}-\d{2}$/.test(meta.captureDate || '')
    ? meta.captureDate
    : new Date().toISOString().slice(0, 10);
  const cameraNote = String(meta.cameraNote || '').trim().slice(0, 140);

  const categorySlug = sanitizePathSegment(category, 'events');
  const eventSlug = sanitizePathSegment(eventTitle, 'delivery');
  const delivered: PhotoWithSignedUrl[] = [];
  const rejected: { filename: string; reason: string }[] = [];

  for (const file of files) {
    if (!matchesImageMagicBytes(file.buffer, file.mimetype)) {
      rejected.push({
        filename: file.originalname,
        reason: 'Unsupported or invalid image file contents.',
      });
      continue;
    }

    const safeName = sanitizeFilename(file.originalname);
    const id = `pho_${crypto.randomBytes(6).toString('hex')}`;
    const s3Key = `users/${client.id}/${categorySlug}/${eventSlug}/${captureDate}-${id}-${safeName}`;

    await putPhotoObject(s3Key, file.buffer, file.mimetype);

    const record: PhotoRecord = {
      id,
      userId: client.id,
      title: safeName.replace(/\.[^.]+$/, '').replace(/-/g, ' '),
      eventTitle,
      category,
      captureDate,
      originalFilename: safeName,
      contentType: file.mimetype,
      sizeBytes: file.size,
      s3Bucket: awsConfig.s3Bucket,
      s3Key,
      cameraNote,
      deliveredBy: photographer.fullName,
      uploadedAt: new Date().toISOString(),
    };

    await dbCreatePhoto(record);
    const urls = await generateSignedObjectUrls(record.s3Key, record.originalFilename);
    delivered.push({ ...record, ...urls });
  }

  if (delivered.length === 0) {
    return {
      statusCode: 400,
      body: { error: 'No valid images were delivered.', rejected },
      ctx,
    };
  }

  return {
    statusCode: 201,
    body: {
      photos: delivered,
      client: toPublicUser(client),
      rejected,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

