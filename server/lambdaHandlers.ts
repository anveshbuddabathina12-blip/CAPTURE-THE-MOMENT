import crypto from 'node:crypto';
import {
  awsConfig,
  dbCountPhotographers,
  dbCreateBooking,
  dbCreatePhoto,
  dbCreateUser,
  dbDeleteBooking,
  dbDeleteLoginHistoryByDateRange,
  dbDeletePhoto,
  dbFindUserByEmail,
  dbFindUserById,
  dbFindValidPasswordReset,
  dbGetBookingById,
  dbGetPhotoById,
  dbListAllBookings,
  dbListAllLoginHistory,
  dbListAllPhotos,
  dbListAllUsers,
  dbListBookingsByUser,
  dbListPhotosByUser,
  dbMarkPasswordResetUsed,
  dbRecordBookingPayment,
  dbRecordLoginHistory,
  dbSavePasswordReset,
  dbStudioUpdateBookingStatus,
  dbStudioVerifyBookingPayment,
  dbUpdateBookingPricing,
  dbUpdateBookingStatus,
  dbUpdatePhotographerProfile,
  dbUpdateUserPassword,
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
  BOTH_PORTAL_ROLES,
  hashPassword,
  hashSessionToken,
  issueSessionToken,
  isLoginHistoryAdmin,
  toPublicUser,
  verifyPassword,
} from './auth.ts';
import { STUDIO_PHOTOGRAPHERS } from './studioPhotographers.ts';
import { STUDIO_COUPONS, evaluateCoupon } from './coupons.ts';
export { STUDIO_COUPONS };
import type {
  AuthProvider,
  BookingRecord,
  LambdaExecutionContext,
  LoginEventType,
  LoginHistoryRecord,
  PaymentMethod,
  PaymentRecord,
  PhotoRecord,
  PhotoWithSignedUrl,
  PhotographerDirectoryItem,
  PortalRole,
  PublicUser,
  RequestClientMeta,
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

const DEFAULT_CLIENT_META: RequestClientMeta = {
  ipAddress: 'unknown',
  userAgent: '',
  deviceSummary: 'Unknown device',
};

export async function recordLoginEvent(params: {
  userId: string;
  email: string;
  fullName: string;
  portal: PortalRole;
  method: AuthProvider;
  eventType: LoginEventType;
  status: 'success' | 'failed';
  clientMeta?: RequestClientMeta;
  reason?: string;
}): Promise<void> {
  const meta = params.clientMeta || DEFAULT_CLIENT_META;
  const entry: LoginHistoryRecord = {
    id: `log_${crypto.randomBytes(6).toString('hex')}`,
    userId: params.userId,
    email: params.email.trim().toLowerCase().slice(0, 120),
    fullName: params.fullName.trim().slice(0, 80) || 'Guest',
    portal: params.portal,
    method: params.method,
    eventType: params.eventType,
    status: params.status,
    ipAddress: meta.ipAddress.slice(0, 64),
    userAgent: meta.userAgent.slice(0, 200),
    deviceSummary: meta.deviceSummary.slice(0, 64),
    timestamp: new Date().toISOString(),
    ...(params.reason ? { reason: params.reason.slice(0, 100) } : {}),
  };
  await dbRecordLoginHistory(entry).catch((err) => {
    console.error('Login history write failed:', err instanceof Error ? err.message : err);
  });
}

// Public: portalStatus (never exposes secrets)
export async function handleGetPortalStatus() {
  const ctx = createLambdaContext('capturing-moments-portal-status');
  const photographerCount = await dbCountPhotographers();
  return {
    statusCode: 200,
    body: {
      hasPhotographerAccount: photographerCount > 0,
      requiresAccessCode: false,
      firstRunOpen: true,
      dualPortalEnabled: true,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: authRegister (every registered user gets access to both Client and Photographer portals)
export async function handleRegister(
  input: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    role?: PortalRole;
  },
  clientMeta?: RequestClientMeta
) {
  const ctx = createLambdaContext('capturing-moments-auth-register');
  const fullName = String(input.fullName || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phone = String(input.phone || '').trim().slice(0, 32);
  const password = String(input.password || '');
  const activePortal: PortalRole =
    input.role === 'photographer' ? 'photographer' : 'client';

  if (fullName.length < 2 || fullName.length > 80) {
    return { statusCode: 400, body: { error: 'Please enter your full name (2–80 characters).' }, ctx };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { statusCode: 400, body: { error: 'Please enter a valid email address.' }, ctx };
  }
  if (password.length < 8) {
    return { statusCode: 400, body: { error: 'Password must be at least 8 characters.' }, ctx };
  }

  const existing = await dbFindUserByEmail(email);
  if (existing) {
    return {
      statusCode: 409,
      body: {
        error:
          'An account with this email already exists. Use Sign In to access either the Client or Photographer portal with your same email.',
      },
      ctx,
    };
  }

  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const user: StoredUser = {
    id,
    fullName,
    email,
    phone,
    passwordHash: hash,
    passwordSalt: salt,
    role: activePortal,
    roles: [...BOTH_PORTAL_ROLES],
    authProvider: 'password',
    s3Prefix: `users/${id}/`,
    createdAt: new Date().toISOString(),
  };

  await dbCreateUser(user);
  const session = issueSessionToken(id, activePortal);
  await recordLoginEvent({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    portal: activePortal,
    method: 'password',
    eventType: 'register',
    status: 'success',
    clientMeta,
  });

  return {
    statusCode: 201,
    body: {
      user: toPublicUser(user, activePortal),
      token: session.token,
      expiresAt: session.expiresAt,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: authLogin (same email & password works in both Client and Photographer portals)
export async function handleLogin(
  input: {
    email: string;
    password: string;
    portal?: PortalRole;
  },
  clientMeta?: RequestClientMeta
) {
  const ctx = createLambdaContext('capturing-moments-auth-login');
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  const targetPortal: PortalRole =
    input.portal === 'photographer' ? 'photographer' : 'client';

  if (!email || !password) {
    return { statusCode: 400, body: { error: 'Email and password are required.' }, ctx };
  }

  const user = await dbFindUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    await recordLoginEvent({
      userId: user?.id || 'unknown',
      email,
      fullName: user?.fullName || email.split('@')[0] || 'Guest',
      portal: targetPortal,
      method: 'password',
      eventType: 'failed_login',
      status: 'failed',
      clientMeta,
      reason: 'Invalid credentials',
    });
    return { statusCode: 401, body: { error: 'Invalid email or password.' }, ctx };
  }

  const session = issueSessionToken(user.id, targetPortal);
  await recordLoginEvent({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    portal: targetPortal,
    method: 'password',
    eventType: 'login',
    status: 'success',
    clientMeta,
  });

  return {
    statusCode: 200,
    body: {
      user: toPublicUser(user, targetPortal),
      token: session.token,
      expiresAt: session.expiresAt,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseCustomDateRange(
  fromDateRaw: string,
  toDateRaw: string,
  tzOffsetMinutesRaw?: number
): { fromDate: string; toDate: string; fromIso: string; toIso: string } | null {
  const fromDate = fromDateRaw.trim();
  const toDate = (toDateRaw.trim() || fromDate);
  if (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate)) return null;
  if (fromDate > toDate) return null;

  const tzOffsetMinutes =
    typeof tzOffsetMinutesRaw === 'number' && Number.isFinite(tzOffsetMinutesRaw)
      ? Math.min(Math.max(Math.round(tzOffsetMinutesRaw), -840), 840)
      : 0;

  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd, 0, 0, 0, 0) + tzOffsetMinutes * 60_000;
  const toMs = Date.UTC(ty, tm - 1, td, 23, 59, 59, 999) + tzOffsetMinutes * 60_000;
  return {
    fromDate,
    toDate,
    fromIso: new Date(fromMs).toISOString(),
    toIso: new Date(toMs).toISOString(),
  };
}

// Lambda: getMyLoginHistory (restricted exclusively to LOGIN_HISTORY_ADMIN_EMAIL)
export async function handleGetMyLoginHistory(
  user: PublicUser,
  options?: { portal?: PortalRole; status?: 'success' | 'failed'; limit?: number }
) {
  const ctx = createLambdaContext('capturing-moments-login-history');
  if (!isLoginHistoryAdmin(user.email)) {
    return {
      statusCode: 403,
      body: { error: 'You do not have permission to access login history.' },
      ctx,
    };
  }
  const history = await dbListAllLoginHistory(options);
  return {
    statusCode: 200,
    body: { history, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: studioLoginHistory (photographer portal + LOGIN_HISTORY_ADMIN_EMAIL only)
export async function handleStudioLoginHistory(
  photographer: PublicUser,
  options?: { portal?: PortalRole; status?: 'success' | 'failed'; limit?: number }
) {
  const ctx = createLambdaContext('capturing-moments-studio-login-history');
  if (photographer.role !== 'photographer' || !isLoginHistoryAdmin(photographer.email)) {
    return {
      statusCode: 403,
      body: { error: 'You do not have permission to access login history.' },
      ctx,
    };
  }
  const history = await dbListAllLoginHistory(options);
  return {
    statusCode: 200,
    body: { history, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: deleteLoginHistoryByDate (restricted exclusively to LOGIN_HISTORY_ADMIN_EMAIL)
export async function handleDeleteLoginHistoryByDate(
  user: PublicUser,
  input: {
    fromDate?: string;
    toDate?: string;
    portal?: string;
    tzOffsetMinutes?: number;
  },
  requireStudioRole = false
) {
  const ctx = createLambdaContext('capturing-moments-login-history-delete');
  if ((requireStudioRole && user.role !== 'photographer') || !isLoginHistoryAdmin(user.email)) {
    return {
      statusCode: 403,
      body: { error: 'You do not have permission to delete login history.' },
      ctx,
    };
  }

  const parsed = parseCustomDateRange(
    String(input.fromDate || ''),
    String(input.toDate || ''),
    input.tzOffsetMinutes
  );
  if (!parsed) {
    return {
      statusCode: 400,
      body: { error: 'Please select a valid date range (From Date must be on or before To Date).' },
      ctx,
    };
  }

  const rawPortal = String(input.portal || '').toLowerCase();
  const portal: PortalRole | undefined =
    rawPortal === 'client' || rawPortal === 'photographer' ? rawPortal : undefined;

  const deletedCount = await dbDeleteLoginHistoryByDateRange(parsed.fromIso, parsed.toIso, portal);
  return {
    statusCode: 200,
    body: {
      deletedCount,
      fromDate: parsed.fromDate,
      toDate: parsed.toDate,
      portal: portal || 'all',
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

const PASSWORD_RESET_TTL_MS = 1000 * 60 * 15; // 15 minutes

// Lambda: forgotPassword (never enumerates accounts or returns raw tokens)
export async function handleForgotPassword(input: {
  email: string;
  portal?: 'client' | 'photographer';
}) {
  const ctx = createLambdaContext('capturing-moments-auth-forgot');
  const email = String(input.email || '').trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      statusCode: 400,
      body: { error: 'Please enter a valid email address.' },
      ctx,
    };
  }

  const user = await dbFindUserByEmail(email);
  if (user) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();
    dbSavePasswordReset({
      tokenHash,
      userId: user.id,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS).toISOString(),
    });
  }

  const hasEmailDelivery = Boolean(
    (process.env['RESEND_API_KEY'] || '').trim() || (process.env['SMTP_HOST'] || '').trim()
  );

  return {
    statusCode: 200,
    body: {
      requested: true,
      emailDeliveryConfigured: hasEmailDelivery,
      message: hasEmailDelivery
        ? 'If an account matches that email in this portal, a password reset code has been sent.'
        : 'If an account matches that email in this portal, a single-use reset code has been created (valid for 15 minutes). Connect an email provider such as Amazon SES or Resend to send reset emails automatically.',
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: resetPassword (verifies SHA-256 token hash, expiry, single-use, revokes sessions)
export async function handleResetPassword(input: {
  token: string;
  newPassword: string;
}) {
  const ctx = createLambdaContext('capturing-moments-auth-reset');
  const token = String(input.token || '').trim();
  const newPassword = String(input.newPassword || '');

  if (!token || token.length < 16) {
    return {
      statusCode: 400,
      body: { error: 'Please enter a valid password reset code.' },
      ctx,
    };
  }
  if (newPassword.length < 8) {
    return {
      statusCode: 400,
      body: { error: 'New password must be at least 8 characters.' },
      ctx,
    };
  }

  const tokenHash = hashSessionToken(token);
  const resetRecord = dbFindValidPasswordReset(tokenHash);
  if (!resetRecord) {
    return {
      statusCode: 400,
      body: { error: 'That reset code is invalid, expired, or has already been used.' },
      ctx,
    };
  }

  const { hash, salt } = hashPassword(newPassword);
  const updated = await dbUpdateUserPassword(resetRecord.userId, hash, salt);
  if (!updated) {
    return {
      statusCode: 404,
      body: { error: 'Associated account was not found.' },
      ctx,
    };
  }

  dbMarkPasswordResetUsed(tokenHash);
  return {
    statusCode: 200,
    body: {
      reset: true,
      message: 'Password updated successfully. Please sign in with your new password.',
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

// Lambda: oauthSignIn (same email can sign in to both Client and Photographer portals)
export async function handleOAuthSignIn(
  input: {
    provider: Exclude<AuthProvider, 'password'>;
    email: string;
    fullName: string;
    portal: PortalRole;
  },
  clientMeta?: RequestClientMeta
) {
  const ctx = createLambdaContext('capturing-moments-auth-oauth');
  const email = String(input.email || '').trim().toLowerCase();
  const fullName = String(input.fullName || '').trim().slice(0, 80) || email.split('@')[0];
  const portal: PortalRole = input.portal === 'photographer' ? 'photographer' : 'client';

  let user = await dbFindUserByEmail(email);

  if (!user) {
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    // Random unguessable password hash so password login cannot be used unless user resets it
    const { hash, salt } = hashPassword(crypto.randomBytes(48).toString('base64url'));
    user = {
      id,
      fullName,
      email,
      phone: '',
      passwordHash: hash,
      passwordSalt: salt,
      role: portal,
      roles: [...BOTH_PORTAL_ROLES],
      authProvider: input.provider,
      s3Prefix: `users/${id}/`,
      createdAt: new Date().toISOString(),
    };
    await dbCreateUser(user);
  }

  const session = issueSessionToken(user.id, portal);
  await recordLoginEvent({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    portal,
    method: input.provider,
    eventType: 'oauth',
    status: 'success',
    clientMeta,
  });

  return {
    statusCode: 200,
    body: {
      user: toPublicUser(user, portal),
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

// Public: listPhotographers (safe public fields only — never email, phone, or hashes)
export async function handleListPhotographers() {
  const ctx = createLambdaContext('capturing-moments-photographers-list');
  const [users, bookings] = await Promise.all([dbListAllUsers(), dbListAllBookings()]);

  const rosterIds = new Set(STUDIO_PHOTOGRAPHERS.map((p) => p.id));
  const rosterNames = new Set(STUDIO_PHOTOGRAPHERS.map((p) => p.fullName.trim().toLowerCase()));

  const rosterItems: PhotographerDirectoryItem[] = STUDIO_PHOTOGRAPHERS.map((p) => ({
    id: p.id,
    fullName: p.fullName,
    title: p.title,
    studioSpecialty: p.studioSpecialty,
    studioCity: p.studioCity,
    studioBio: p.studioBio,
    experienceYears: p.experienceYears,
    completedShoots:
      p.baseCompletedShoots +
      bookings.filter((b) => b.photographerId === p.id && b.status === 'Completed').length,
    avatarUrl: p.avatarUrl,
    cameraGear: p.cameraGear,
    languages: p.languages,
    styleTags: [...p.styleTags],
    featuredWork: p.featuredWork,
    availability: p.availability,
    isStudioRoster: true,
  }));

  const registeredItems: PhotographerDirectoryItem[] = users
    .filter(
      (u) =>
        !rosterIds.has(u.id) &&
        !rosterNames.has(u.fullName.trim().toLowerCase()) &&
        (u.role === 'photographer' || Boolean(u.studioBio) || Boolean(u.studioSpecialty))
    )
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      title: 'Studio Photographer',
      studioSpecialty: u.studioSpecialty || 'Weddings & Events',
      studioCity: u.studioCity || 'Available Nationwide',
      studioBio:
        u.studioBio ||
        'Editorial photographer capturing weddings, portraits, and celebrations with archival cloud delivery.',
      experienceYears:
        typeof u.experienceYears === 'number' && u.experienceYears >= 0 ? u.experienceYears : 4,
      completedShoots: bookings.filter(
        (b) => b.photographerId === u.id && b.status === 'Completed'
      ).length,
      availability: 'Open for bookings',
      isStudioRoster: false,
    }));

  const photographers: PhotographerDirectoryItem[] = [...rosterItems, ...registeredItems];

  return {
    statusCode: 200,
    body: { photographers, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

// Lambda: updatePhotographerProfile (photographer role only)
export async function handleUpdatePhotographerProfile(
  photographer: PublicUser,
  input: {
    studioSpecialty?: string;
    studioCity?: string;
    studioBio?: string;
    experienceYears?: number;
  }
) {
  const ctx = createLambdaContext('capturing-moments-studio-profile');
  if (photographer.role !== 'photographer') {
    return { statusCode: 403, body: { error: 'Photographer portal access required.' }, ctx };
  }

  const studioSpecialty = String(input.studioSpecialty || '').trim().slice(0, 60) || 'Weddings & Events';
  const studioCity = String(input.studioCity || '').trim().slice(0, 60) || 'Available Nationwide';
  const studioBio = String(input.studioBio || '').trim().slice(0, 240);
  const rawExp = Number(input.experienceYears);
  const experienceYears = Number.isFinite(rawExp)
    ? Math.min(Math.max(Math.round(rawExp), 0), 60)
    : 4;

  const updated = await dbUpdatePhotographerProfile(photographer.id, {
    studioSpecialty,
    studioCity,
    studioBio,
    experienceYears,
  });
  if (!updated) {
    return { statusCode: 404, body: { error: 'Photographer profile not found.' }, ctx };
  }

  return {
    statusCode: 200,
    body: { user: toPublicUser(updated, photographer.activePortal), lambdaRequestId: ctx.requestId },
    ctx,
  };
}

export async function handleValidateCoupon(input: {
  code?: string;
  packageId?: string;
  durationHours?: number;
}) {
  const ctx = createLambdaContext('capturing-moments-coupon-validate');
  const pkg = PHOTOGRAPHY_PACKAGES.find((p) => p.id === input.packageId);
  if (!pkg) {
    return { statusCode: 400, body: { error: 'Please select a valid package first.' }, ctx };
  }
  const baseHours = parsePackageHours(pkg.duration);
  const rawDuration =
    input.durationHours === undefined || input.durationHours === null
      ? baseHours
      : Number(input.durationHours);
  const durationHours =
    Number.isFinite(rawDuration) && rawDuration >= 1 && rawDuration <= 16
      ? Math.round(rawDuration * 2) / 2
      : baseHours;
  const isCustomDuration = Math.abs(durationHours - baseHours) > 0.01;
  const originalPriceUsd = isCustomDuration
    ? Math.max(1, Math.round(durationHours * (pkg.priceUsd / baseHours)))
    : pkg.priceUsd;

  const result = evaluateCoupon(String(input.code || ''), originalPriceUsd, pkg.category);
  if (!result.ok) {
    return { statusCode: 400, body: { error: result.error }, ctx };
  }
  return {
    statusCode: 200,
    body: { coupon: result.applied, lambdaRequestId: ctx.requestId },
    ctx,
  };
}

export async function handleApplyBookingCoupon(
  user: PublicUser,
  bookingId: string,
  code?: string | null
) {
  const ctx = createLambdaContext('capturing-moments-booking-coupon');
  const booking = await dbGetBookingById(bookingId);
  if (!booking || booking.userId !== user.id) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }
  if (booking.paymentStatus === 'Paid') {
    return { statusCode: 400, body: { error: 'Coupons cannot be changed after payment.' }, ctx };
  }
  if (booking.status === 'Cancelled') {
    return { statusCode: 400, body: { error: 'Coupons cannot be applied to cancelled bookings.' }, ctx };
  }

  const originalPriceUsd = booking.originalPriceUsd ?? booking.priceUsd;
  const trimmed = String(code || '').trim();
  if (!trimmed) {
    const updated = await dbUpdateBookingPricing(booking.id, user.id, {
      originalPriceUsd,
      priceUsd: originalPriceUsd,
    });
    return {
      statusCode: 200,
      body: { booking: updated, removed: true, lambdaRequestId: ctx.requestId },
      ctx,
    };
  }

  const result = evaluateCoupon(trimmed, originalPriceUsd, booking.serviceCategory);
  if (!result.ok) {
    return { statusCode: 400, body: { error: result.error }, ctx };
  }

  const updated = await dbUpdateBookingPricing(booking.id, user.id, {
    originalPriceUsd: result.applied.originalPriceUsd,
    priceUsd: result.applied.finalPriceUsd,
    couponCode: result.applied.code,
    couponLabel: result.applied.label,
    discountAmountUsd: result.applied.discountAmountUsd,
  });

  return {
    statusCode: 200,
    body: { booking: updated, coupon: result.applied, lambdaRequestId: ctx.requestId },
    ctx,
  };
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
    photographerId?: string;
    couponCode?: string;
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

  let photographerId = 'auto';
  let photographerName = 'Auto-assigned by Studio';
  const requestedPhotographerId = String(input.photographerId || '').trim();
  if (requestedPhotographerId && requestedPhotographerId !== 'auto') {
    const rosterMatch = STUDIO_PHOTOGRAPHERS.find((p) => p.id === requestedPhotographerId);
    if (rosterMatch) {
      photographerId = rosterMatch.id;
      photographerName = rosterMatch.fullName;
    } else {
      const chosen = await dbFindUserById(requestedPhotographerId);
      if (!chosen) {
        return {
          statusCode: 400,
          body: { error: 'Selected photographer is no longer available. Please choose another.' },
          ctx,
        };
      }
      photographerId = chosen.id;
      photographerName = chosen.fullName;
    }
  }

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
  const baseAuthoritativePriceUsd = isCustomDuration
    ? Math.max(1, Math.round(durationHours * hourlyRateUsd))
    : pkg.priceUsd;

  let authoritativePriceUsd = baseAuthoritativePriceUsd;
  let couponCode: string | undefined;
  let couponLabel: string | undefined;
  let discountAmountUsd: number | undefined;
  const requestedCoupon = String(input.couponCode || '').trim();
  if (requestedCoupon) {
    const evalResult = evaluateCoupon(requestedCoupon, baseAuthoritativePriceUsd, pkg.category);
    if (!evalResult.ok) {
      return { statusCode: 400, body: { error: evalResult.error }, ctx };
    }
    authoritativePriceUsd = evalResult.applied.finalPriceUsd;
    couponCode = evalResult.applied.code;
    couponLabel = evalResult.applied.label;
    discountAmountUsd = evalResult.applied.discountAmountUsd;
  }

  if (eventTitle.length < 2) {
    return { statusCode: 400, body: { error: 'Please provide an event or session title.' }, ctx };
  }
  if (!isValidIsoDate(eventDate)) {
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
    originalPriceUsd: baseAuthoritativePriceUsd,
    ...(couponCode ? { couponCode, couponLabel, discountAmountUsd } : {}),
    priceUsd: authoritativePriceUsd,
    eventTitle,
    eventDate,
    eventTime,
    durationHours,
    isCustomDuration,
    photographerId,
    photographerName,
    location,
    guestCount,
    notes,
    status: 'Pending',
    paymentStatus: 'Unpaid',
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

const USDT_TO_INR_RATE = 92.5;

const ALLOWED_BANKS = new Set([
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'IndusInd Bank',
  'IDFC FIRST Bank',
  'Yes Bank',
  'Union Bank of India',
]);

const ALLOWED_CARD_BRANDS = new Set(['Visa', 'Mastercard', 'RuPay', 'American Express', 'Card']);

function maskUpiId(upiId: string): string {
  const [handle, provider] = upiId.split('@');
  if (!handle || !provider) return upiId;
  if (handle.length <= 2) return `${handle[0] || '*'}*@${provider}`;
  return `${handle.slice(0, 2)}${'*'.repeat(Math.min(Math.max(handle.length - 3, 2), 6))}${handle.slice(-1)}@${provider}`;
}

// Lambda: payBooking (verifies ownership, computes authoritative INR amount server-side, stores ONLY masked metadata)
export async function handlePayBooking(
  user: PublicUser,
  bookingId: string,
  input: {
    method?: string;
    upiId?: string;
    upiApp?: string;
    utr?: string;
    cardLast4?: string;
    cardBrand?: string;
    cardHolder?: string;
    bankName?: string;
    expectedAmountInr?: number;
  }
) {
  const ctx = createLambdaContext('capturing-moments-booking-pay');
  const booking = await dbGetBookingById(bookingId);
  if (!booking || booking.userId !== user.id) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }
  if (booking.status === 'Cancelled') {
    return {
      statusCode: 400,
      body: { error: 'Cancelled bookings cannot be paid.' },
      ctx,
    };
  }
  if (
    booking.paymentStatus === 'Paid' &&
    booking.payment &&
    booking.payment.verificationStatus !== 'Rejected'
  ) {
    return {
      statusCode: 409,
      body: { error: 'This booking has already been paid.', booking },
      ctx,
    };
  }

  const method = String(input.method || '') as PaymentMethod;
  let methodLabel = '';
  let summary = '';

  if (method === 'upi') {
    const upiId = String(input.upiId || '').trim().toLowerCase();
    const upiApp = String(input.upiApp || '').trim().slice(0, 24);
    if (!/^[a-z0-9._-]{2,64}@[a-z0-9.-]{2,32}$/.test(upiId)) {
      return {
        statusCode: 400,
        body: { error: 'Please enter a valid UPI ID (for example, name@okaxis).' },
        ctx,
      };
    }
    methodLabel = 'UPI';
    const masked = maskUpiId(upiId);
    summary = upiApp ? `${upiApp} · ${masked}` : masked;
  } else if (method === 'upi_qr') {
    const utr = String(input.utr || '').replace(/\s+/g, '').trim();
    if (utr && !/^\d{12}$/.test(utr)) {
      return {
        statusCode: 400,
        body: { error: 'UTR reference number must be 12 digits (or leave it blank for demo confirmation).' },
        ctx,
      };
    }
    methodLabel = 'UPI QR';
    summary = utr ? `QR Scan · UTR ••••${utr.slice(-4)}` : 'QR Scan & Pay';
  } else if (method === 'credit_card' || method === 'debit_card') {
    const cardLast4 = String(input.cardLast4 || '').trim();
    const rawBrand = String(input.cardBrand || 'Card').trim();
    const cardBrand = ALLOWED_CARD_BRANDS.has(rawBrand) ? rawBrand : 'Card';
    const cardHolder = String(input.cardHolder || '').trim().slice(0, 60);

    if (!/^\d{4}$/.test(cardLast4)) {
      return {
        statusCode: 400,
        body: { error: 'Card verification details are invalid.' },
        ctx,
      };
    }
    if (cardHolder.length < 2) {
      return {
        statusCode: 400,
        body: { error: 'Please enter the cardholder name.' },
        ctx,
      };
    }
    methodLabel = method === 'credit_card' ? 'Credit Card' : 'Debit Card';
    summary = `${cardBrand} •••• ${cardLast4}`;
  } else if (method === 'net_banking') {
    const bankName = String(input.bankName || '').trim();
    if (!ALLOWED_BANKS.has(bankName)) {
      return {
        statusCode: 400,
        body: { error: 'Please select a supported bank for Net Banking.' },
        ctx,
      };
    }
    methodLabel = 'Net Banking';
    summary = bankName;
  } else {
    return {
      statusCode: 400,
      body: { error: 'Please choose a valid payment method (UPI, UPI QR, Credit Card, Debit Card, or Net Banking).' },
      ctx,
    };
  }

  // Authoritative server-side amount (never trusts any client-supplied amount)
  const amountUsd = booking.priceUsd;
  const amountInr = Math.round(amountUsd * USDT_TO_INR_RATE);
  if (
    input.expectedAmountInr !== undefined &&
    input.expectedAmountInr !== null &&
    Number(input.expectedAmountInr) !== amountInr
  ) {
    return {
      statusCode: 409,
      body: {
        error: 'The selected booking amount does not match the payment amount. Please refresh and try again.',
        expectedAmountInr: amountInr,
      },
      ctx,
    };
  }

  const now = new Date().toISOString();
  const transactionRef = `TXN-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const payment: PaymentRecord = {
    transactionRef,
    method,
    methodLabel,
    summary,
    amountUsd,
    amountInr,
    expectedAmountInr: amountInr,
    currency: 'INR',
    status: 'Paid',
    paidAt: now,
    mode: 'demo-checkout',
    verificationStatus: 'Pending Verification',
  };

  const updated = await dbRecordBookingPayment(booking.id, user.id, payment);
  if (!updated) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }

  return {
    statusCode: 200,
    body: {
      booking: updated,
      payment,
      lambdaRequestId: ctx.requestId,
    },
    ctx,
  };
}

function normalizeImageMime(mime: string): string {
  const lower = (mime || '').toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  return lower;
}

// Validate image magic bytes to ensure uploaded files are real raster images
function matchesImageMagicBytes(buf: Buffer, mime: string): boolean {
  const normalized = normalizeImageMime(mime);
  if (buf.length < 12) return false;
  if (normalized === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (normalized === 'image/png') {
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
  if (normalized === 'image/gif') {
    return buf.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  if (normalized === 'image/webp') {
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
    bookingId?: string;
  }
) {
  const ctx = createLambdaContext('capturing-moments-photo-upload');
  if (!files || files.length === 0) {
    return { statusCode: 400, body: { error: 'Please select at least one image to upload.' }, ctx };
  }

  let linkedBooking: BookingRecord | null = null;
  const requestedBookingId = String(meta.bookingId || '').trim();
  if (requestedBookingId) {
    linkedBooking = await dbGetBookingById(requestedBookingId);
    if (!linkedBooking || linkedBooking.userId !== user.id) {
      return {
        statusCode: 400,
        body: { error: 'Selected booking could not be linked to your account.' },
        ctx,
      };
    }
  }

  const eventTitle =
    String(meta.eventTitle || '').trim().slice(0, 100) ||
    linkedBooking?.eventTitle ||
    'Personal Collection';
  const category =
    String(meta.category || '').trim().slice(0, 40) ||
    linkedBooking?.serviceCategory ||
    'Events';
  const captureDate = /^\d{4}-\d{2}-\d{2}$/.test(meta.captureDate || '')
    ? meta.captureDate
    : linkedBooking?.eventDate || new Date().toISOString().slice(0, 10);
  const cameraNote = String(meta.cameraNote || '').trim().slice(0, 140);

  const categorySlug = sanitizePathSegment(category, 'events');
  const eventSlug = sanitizePathSegment(eventTitle, 'collection');
  const uploaded: PhotoWithSignedUrl[] = [];
  const rejected: { filename: string; reason: string }[] = [];

  for (const file of files) {
    const contentType = normalizeImageMime(file.mimetype);
    if (!matchesImageMagicBytes(file.buffer, contentType)) {
      rejected.push({
        filename: file.originalname,
        reason: 'Unsupported or invalid image file contents.',
      });
      continue;
    }

    const safeName = sanitizeFilename(file.originalname);
    const id = `pho_${crypto.randomBytes(6).toString('hex')}`;
    const s3Key = `users/${user.id}/${categorySlug}/${eventSlug}/${captureDate}-${id}-${safeName}`;

    await putPhotoObject(s3Key, file.buffer, contentType);

    const record: PhotoRecord = {
      id,
      userId: user.id,
      title: safeName.replace(/\.[^.]+$/, '').replace(/-/g, ' '),
      eventTitle,
      category,
      captureDate,
      originalFilename: safeName,
      contentType,
      sizeBytes: file.size,
      s3Bucket: awsConfig.s3Bucket,
      s3Key,
      cameraNote,
      source: 'client',
      uploadedAt: new Date().toISOString(),
      ...(linkedBooking
        ? {
            bookingId: linkedBooking.id,
            bookingReferenceCode: linkedBooking.referenceCode,
          }
        : {}),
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
export async function handleListPhotos(user: PublicUser, options?: { bookingId?: string }) {
  const ctx = createLambdaContext('capturing-moments-photo-list');
  const bookingIdFilter = options?.bookingId ? String(options.bookingId).trim() : '';
  const allRecords = await dbListPhotosByUser(user.id);
  const records = (bookingIdFilter
    ? allRecords.filter((r) => r.bookingId === bookingIdFilter)
    : allRecords
  ).sort((a, b) => (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt));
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
        loginHistory: awsConfig.loginHistoryTable,
      },
      counts,
      prefixes: Array.from(prefixMap.values()).sort((a, b) => a.prefix.localeCompare(b.prefix)),
      lambdaFunctions: [
        { name: 'capturing-moments-auth-register', route: 'POST /api/auth/register', services: 'DynamoDB' },
        { name: 'capturing-moments-auth-login', route: 'POST /api/auth/login', services: 'DynamoDB + LoginHistory' },
        { name: 'capturing-moments-login-history', route: 'GET /api/auth/login-history', services: 'DynamoDB LoginHistory' },
        { name: 'capturing-moments-auth-forgot', route: 'POST /api/auth/forgot-password', services: 'DynamoDB' },
        { name: 'capturing-moments-auth-reset', route: 'POST /api/auth/reset-password', services: 'DynamoDB' },
        { name: 'capturing-moments-auth-oauth', route: 'GET /auth/callback', services: 'DynamoDB + OAuth 2.0' },
        { name: 'capturing-moments-booking-create', route: 'POST /api/bookings', services: 'DynamoDB' },
        { name: 'capturing-moments-booking-pay', route: 'POST /api/bookings/:id/pay', services: 'DynamoDB' },
        { name: 'capturing-moments-booking-list', route: 'GET /api/bookings', services: 'DynamoDB' },
        { name: 'capturing-moments-booking-update', route: 'PATCH /api/bookings/:id', services: 'DynamoDB' },
        { name: 'capturing-moments-photo-upload', route: 'POST /api/photos/upload', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-photo-list', route: 'GET /api/photos', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-sign-url', route: 'GET /api/photos/:id/sign', services: 'S3 Presigner' },
        { name: 'capturing-moments-photo-delete', route: 'DELETE /api/photos/:id', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-studio-overview', route: 'GET /api/studio/overview', services: 'S3 + DynamoDB' },
        { name: 'capturing-moments-studio-login-history', route: 'GET /api/studio/login-history', services: 'DynamoDB LoginHistory' },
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

  const canViewHistory = isLoginHistoryAdmin(photographer.email);
  const [allUsers, bookings, photoRecords, loginHistory] = await Promise.all([
    dbListAllUsers(),
    dbListAllBookings(),
    dbListAllPhotos(),
    canViewHistory ? dbListAllLoginHistory({ limit: 50 }) : Promise.resolve([]),
  ]);

  const clients = allUsers.map((u) => {
    const clientBookings = bookings.filter((b) => b.userId === u.id);
    const clientPhotos = photoRecords.filter((p) => p.userId === u.id);
    return {
      ...toPublicUser(u, 'client'),
      bookingCount: clientBookings.length,
      photoCount: clientPhotos.length,
      totalBytes: clientPhotos.reduce((sum, p) => sum + p.sizeBytes, 0),
    };
  });

  const sortedPhotoRecords = [...photoRecords].sort((a, b) =>
    (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt)
  );
  const photos: PhotoWithSignedUrl[] = await Promise.all(
    sortedPhotoRecords.map(async (record) => {
      const urls = await generateSignedObjectUrls(record.s3Key, record.originalFilename);
      return { ...record, ...urls };
    })
  );

  const totalRevenueUsd = bookings
    .filter((b) => b.status !== 'Cancelled')
    .reduce((sum, b) => sum + b.priceUsd, 0);

  const collectedRevenueUsd = bookings
    .filter(
      (b) =>
        b.status !== 'Cancelled' &&
        b.paymentStatus === 'Paid' &&
        b.payment?.verificationStatus !== 'Rejected'
    )
    .reduce((sum, b) => sum + b.priceUsd, 0);

  const verifiedRevenueUsd = bookings
    .filter(
      (b) =>
        b.status !== 'Cancelled' &&
        b.paymentStatus === 'Paid' &&
        b.payment?.verificationStatus === 'Verified'
    )
    .reduce((sum, b) => sum + b.priceUsd, 0);

  const pendingVerificationCount = bookings.filter(
    (b) =>
      b.status !== 'Cancelled' &&
      b.paymentStatus === 'Paid' &&
      b.payment &&
      (b.payment.verificationStatus === 'Pending Verification' ||
        !b.payment.verificationStatus)
  ).length;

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
        collectedRevenueUsd,
        verifiedRevenueUsd,
        pendingVerificationCount,
        ...(canViewHistory ? { loginEventCount: loginHistory.length } : {}),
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

// Lambda: studioVerifyPayment (photographer role only; confirms paid amount matches selected booking amount)
export async function handleStudioVerifyPayment(
  photographer: PublicUser,
  bookingId: string,
  input: {
    decision?: string;
    note?: string;
  }
) {
  const ctx = createLambdaContext('capturing-moments-studio-payment-verify');
  if (photographer.role !== 'photographer') {
    return { statusCode: 403, body: { error: 'Photographer portal access required.' }, ctx };
  }

  const decision = String(input.decision || '').trim().toLowerCase();
  if (decision !== 'verify' && decision !== 'reject') {
    return {
      statusCode: 400,
      body: { error: 'Decision must be either verify or reject.' },
      ctx,
    };
  }

  const booking = await dbGetBookingById(bookingId);
  if (!booking) {
    return { statusCode: 404, body: { error: 'Booking not found.' }, ctx };
  }
  if (!booking.payment || booking.paymentStatus !== 'Paid') {
    return {
      statusCode: 400,
      body: { error: 'This booking does not have a submitted payment to verify yet.' },
      ctx,
    };
  }

  const expectedAmountInr = Math.round(booking.priceUsd * USDT_TO_INR_RATE);
  if (decision === 'verify' && booking.payment.amountInr !== expectedAmountInr) {
    return {
      statusCode: 409,
      body: {
        error: `Amount mismatch: booking total is ₹${expectedAmountInr.toLocaleString('en-IN')}, but payment recorded ₹${booking.payment.amountInr.toLocaleString('en-IN')}.`,
      },
      ctx,
    };
  }

  const note = String(input.note || '').trim().slice(0, 240);
  const verificationStatus = decision === 'verify' ? 'Verified' : 'Rejected';
  const nextPayment: PaymentRecord = {
    ...booking.payment,
    expectedAmountInr,
    verificationStatus,
    verifiedBy: photographer.fullName,
    verifiedById: photographer.id,
    verifiedAt: new Date().toISOString(),
    ...(note ? { verificationNote: note } : { verificationNote: undefined }),
  };

  const nextBookingStatus: BookingRecord['status'] =
    decision === 'verify' && booking.status === 'Pending'
      ? 'Confirmed'
      : booking.status;

  const updated = await dbStudioVerifyBookingPayment(bookingId, nextPayment, nextBookingStatus);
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
    bookingId?: string;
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
  if (!client) {
    return { statusCode: 404, body: { error: 'Target client account was not found.' }, ctx };
  }

  let linkedBooking: BookingRecord | null = null;
  const requestedBookingId = String(meta.bookingId || '').trim();
  if (requestedBookingId) {
    linkedBooking = await dbGetBookingById(requestedBookingId);
    if (!linkedBooking || linkedBooking.userId !== client.id) {
      return {
        statusCode: 400,
        body: { error: 'Selected booking does not belong to the chosen client account.' },
        ctx,
      };
    }
  }

  const eventTitle =
    String(meta.eventTitle || '').trim().slice(0, 100) ||
    linkedBooking?.eventTitle ||
    'Studio Delivery';
  const category =
    String(meta.category || '').trim().slice(0, 40) ||
    linkedBooking?.serviceCategory ||
    'Events';
  const captureDate = /^\d{4}-\d{2}-\d{2}$/.test(meta.captureDate || '')
    ? meta.captureDate
    : linkedBooking?.eventDate || new Date().toISOString().slice(0, 10);
  const cameraNote = String(meta.cameraNote || '').trim().slice(0, 140);

  const categorySlug = sanitizePathSegment(category, 'events');
  const eventSlug = sanitizePathSegment(eventTitle, 'delivery');
  const delivered: PhotoWithSignedUrl[] = [];
  const rejected: { filename: string; reason: string }[] = [];

  for (const file of files) {
    const contentType = normalizeImageMime(file.mimetype);
    if (!matchesImageMagicBytes(file.buffer, contentType)) {
      rejected.push({
        filename: file.originalname,
        reason: 'Unsupported or invalid image file contents.',
      });
      continue;
    }

    const safeName = sanitizeFilename(file.originalname);
    const id = `pho_${crypto.randomBytes(6).toString('hex')}`;
    const s3Key = `users/${client.id}/${categorySlug}/${eventSlug}/${captureDate}-${id}-${safeName}`;

    await putPhotoObject(s3Key, file.buffer, contentType);

    const nowIso = new Date().toISOString();
    const record: PhotoRecord = {
      id,
      userId: client.id,
      title: safeName.replace(/\.[^.]+$/, '').replace(/-/g, ' '),
      eventTitle,
      category,
      captureDate,
      originalFilename: safeName,
      contentType,
      sizeBytes: file.size,
      s3Bucket: awsConfig.s3Bucket,
      s3Key,
      cameraNote,
      deliveredBy: photographer.fullName,
      deliveredById: photographer.id,
      deliveredAt: nowIso,
      source: 'photographer',
      uploadedAt: nowIso,
      ...(linkedBooking
        ? {
            bookingId: linkedBooking.id,
            bookingReferenceCode: linkedBooking.referenceCode,
          }
        : {}),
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

