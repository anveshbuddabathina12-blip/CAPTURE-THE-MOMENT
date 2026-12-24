import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  authenticateBearerToken,
  extractRequestClientMeta,
  revokeSessionToken,
  toPublicUser,
} from './server/auth.ts';
import {
  dbFindUserById,
  readLocalPhotoObject,
  sanitizeFilename,
  verifyObjectSignature,
} from './server/cloudStorage.ts';
import {
  PHOTOGRAPHY_PACKAGES,
  STUDIO_COUPONS,
  handleApplyBookingCoupon,
  handleCreateBooking,
  handleDeleteBooking,
  handleDeleteLoginHistoryByDate,
  handleDeletePhoto,
  handleForgotPassword,
  handleGetArchitectureSummary,
  handleGetMyLoginHistory,
  handleGetPhotoSignedUrl,
  handleGetPortalStatus,
  handleListBookings,
  handleListPhotographers,
  handleListPhotos,
  handleLogin,
  handleOAuthSignIn,
  handlePayBooking,
  handleRegister,
  handleResetPassword,
  handleStudioDeliverPhotos,
  handleStudioLoginHistory,
  handleStudioOverview,
  handleStudioUpdateBookingStatus,
  handleStudioVerifyPayment,
  handleUpdateBookingStatus,
  handleUpdatePhotographerProfile,
  handleUploadPhotos,
  handleValidateCoupon,
  recordLoginEvent,
} from './server/lambdaHandlers.ts';
import {
  OAUTH_HANDOFF_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  buildAuthorizeUrl,
  consumeOAuthHandoff,
  consumeOAuthState,
  createOAuthState,
  exchangeCodeAndFetchProfile,
  getConfiguredProviders,
  getProviderCredentials,
  isAllowedRequestOrigin,
  isSupportedProvider,
  renderOAuthCallbackHtml,
  saveOAuthHandoff,
} from './server/oauthHelpers.ts';
import type { PublicUser } from './server/types.ts';

interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per image
    files: 10, // max 10 images per batch
  },
  fileFilter: (_req, file, cb) => {
    const rawMime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_IMAGE_MIME.has(rawMime)) {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are supported.'));
      return;
    }
    if (rawMime === 'image/jpg' || rawMime === 'image/pjpeg') {
      file.mimetype = 'image/jpeg';
    } else {
      file.mimetype = rawMime;
    }
    cb(null, true);
  },
});

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const user = await authenticateBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function requirePhotographer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const user = await authenticateBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to the Photographer Studio Portal.' });
      return;
    }
    if (user.role !== 'photographer') {
      res.status(403).json({ error: 'Photographer portal access required.' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Public packages catalog
app.get('/api/packages', (_req, res) => {
  res.json({
    packages: PHOTOGRAPHY_PACKAGES,
    merchantUpiId: (process.env['STUDIO_UPI_ID'] || '').trim() || 'capturingmoments@okaxis',
  });
});

// Public coupon catalog & server-side validation preview
app.get('/api/coupons', (_req, res) => {
  res.json({ coupons: STUDIO_COUPONS });
});

app.post('/api/coupons/validate', async (req, res, next) => {
  try {
    const result = await handleValidateCoupon({
      code: req.body?.code,
      packageId: req.body?.packageId,
      durationHours: req.body?.durationHours,
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// Public photographer directory (safe profile fields only; never email/phone/hashes)
app.get('/api/photographers', async (_req, res, next) => {
  try {
    const result = await handleListPhotographers();
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// Public portal setup status (no secrets exposed)
app.get('/api/auth/portal-status', async (_req, res, next) => {
  try {
    const result = await handleGetPortalStatus();
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// Authentication routes
app.post('/api/auth/register', async (req, res, next) => {
  try {
    const clientMeta = extractRequestClientMeta(req.headers, req.ip);
    const result = await handleRegister(req.body ?? {}, clientMeta);
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const clientMeta = extractRequestClientMeta(req.headers, req.ip);
    const result = await handleLogin(req.body ?? {}, clientMeta);
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const rawToken = auth.slice('Bearer '.length).trim();
    const user = await authenticateBearerToken(auth).catch(() => null);
    revokeSessionToken(rawToken);
    if (user) {
      const clientMeta = extractRequestClientMeta(req.headers, req.ip);
      await recordLoginEvent({
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        portal: user.activePortal,
        method: user.authProvider || 'password',
        eventType: 'logout',
        status: 'success',
        clientMeta,
      });
    }
  }
  res.json({ signedOut: true });
});

app.get('/api/auth/login-history', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const rawPortal = String(req.query.portal || '').toLowerCase();
    const portal =
      rawPortal === 'client' || rawPortal === 'photographer' ? rawPortal : undefined;
    const rawStatus = String(req.query.status || '').toLowerCase();
    const status =
      rawStatus === 'success' || rawStatus === 'failed' ? rawStatus : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const result = await handleGetMyLoginHistory(req.user!, { portal, status, limit });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/auth/login-history', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleDeleteLoginHistoryByDate(req.user!, {
      fromDate: typeof req.body?.fromDate === 'string' ? req.body.fromDate : String(req.query.fromDate || ''),
      toDate: typeof req.body?.toDate === 'string' ? req.body.toDate : String(req.query.toDate || ''),
      portal: typeof req.body?.portal === 'string' ? req.body.portal : String(req.query.portal || ''),
      tzOffsetMinutes:
        typeof req.body?.tzOffsetMinutes === 'number'
          ? req.body.tzOffsetMinutes
          : req.query.tzOffsetMinutes !== undefined
            ? Number(req.query.tzOffsetMinutes)
            : undefined,
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/forgot-password', async (req, res, next) => {
  try {
    const result = await handleForgotPassword(req.body ?? {});
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/reset-password', async (req, res, next) => {
  try {
    const result = await handleResetPassword(req.body ?? {});
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// 3P OAuth availability (booleans only, never exposes secrets)
app.get('/api/auth/oauth/providers', (_req, res) => {
  res.json({ providers: getConfiguredProviders() });
});

// Build direct provider authorization URL & bind CSRF nonce cookie
app.get('/api/auth/oauth/:provider/url', (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  if (!isSupportedProvider(provider)) {
    res.status(400).json({ error: 'Unsupported sign-in provider.' });
    return;
  }

  const portal = req.query.portal === 'photographer' ? 'photographer' : 'client';
  if (!getProviderCredentials(provider)) {
    const label =
      provider === 'google' ? 'Google' : provider === 'facebook' ? 'Facebook' : 'GitHub';
    const envPrefix = provider.toUpperCase();
    res.status(400).json({
      error: `${label} sign-in isn't configured yet. Add ${envPrefix}_CLIENT_ID and ${envPrefix}_CLIENT_SECRET in Settings > Secrets.`,
    });
    return;
  }

  try {
    const { state, nonce } = createOAuthState(provider, portal);
    const url = buildAuthorizeUrl(provider, state);
    res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/callback',
      maxAge: 10 * 60 * 1000,
    });
    res.json({ url });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to start social sign-in.',
    });
  }
});

// OAuth callback route (accepts both /auth/callback and /auth/callback/)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const clearNonceCookie = () =>
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/callback',
    });

  const providerError = req.query.error ? String(req.query.error_description || req.query.error) : '';
  if (providerError) {
    clearNonceCookie();
    res.status(400).send(renderOAuthCallbackHtml(false, providerError));
    return;
  }

  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  const cookieNonce =
    typeof req.cookies?.[OAUTH_STATE_COOKIE_NAME] === 'string'
      ? req.cookies[OAUTH_STATE_COOKIE_NAME]
      : undefined;

  const validated = consumeOAuthState(state, cookieNonce);
  clearNonceCookie();

  if (!validated || !code) {
    res
      .status(400)
      .send(renderOAuthCallbackHtml(false, 'Your sign-in session expired or could not be verified.'));
    return;
  }

  try {
    const clientMeta = extractRequestClientMeta(req.headers, req.ip);
    const profile = await exchangeCodeAndFetchProfile(validated.provider, code);
    const result = await handleOAuthSignIn(
      {
        provider: validated.provider,
        email: profile.email,
        fullName: profile.fullName,
        portal: validated.portal,
      },
      clientMeta
    );

    const sessionToken =
      result.statusCode === 200 && 'token' in result.body && typeof result.body.token === 'string'
        ? result.body.token
        : '';
    const sessionUser =
      result.statusCode === 200 && 'user' in result.body && result.body.user
        ? result.body.user
        : null;

    if (!sessionToken || !sessionUser) {
      const errMsg =
        'error' in result.body && typeof result.body.error === 'string'
          ? result.body.error
          : 'Unable to complete sign-in.';
      res.status(400).send(renderOAuthCallbackHtml(false, errMsg));
      return;
    }

    const handoffId = saveOAuthHandoff(sessionToken, sessionUser.id);
    res.cookie(OAUTH_HANDOFF_COOKIE_NAME, handoffId, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 60 * 1000,
    });
    res.status(200).send(renderOAuthCallbackHtml(true));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to complete social sign-in.';
    res.status(500).send(renderOAuthCallbackHtml(false, message));
  }
});

// Single-use cookie-to-Bearer handoff after OAUTH_AUTH_SUCCESS postMessage
app.post('/api/auth/oauth/complete', async (req, res, next) => {
  try {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isAllowedRequestOrigin(originHeader)) {
      res.status(403).json({ error: 'Forbidden request origin.' });
      return;
    }

    const handoffId =
      typeof req.cookies?.[OAUTH_HANDOFF_COOKIE_NAME] === 'string'
        ? req.cookies[OAUTH_HANDOFF_COOKIE_NAME]
        : undefined;

    res.clearCookie(OAUTH_HANDOFF_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });

    const handoff = consumeOAuthHandoff(handoffId);
    if (!handoff) {
      res.status(401).json({ error: 'Sign-in handoff expired. Please try again.' });
      return;
    }

    const sessionUser = await authenticateBearerToken(`Bearer ${handoff.token}`);
    if (sessionUser) {
      res.json({
        user: sessionUser,
        token: handoff.token,
      });
      return;
    }

    const user = await dbFindUserById(handoff.userId);
    if (!user) {
      res.status(404).json({ error: 'Account was not found.' });
      return;
    }

    res.json({
      user: toPublicUser(user),
      token: handoff.token,
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// Booking routes (protected)
app.get('/api/bookings', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleListBookings(req.user!);
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/bookings', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleCreateBooking(req.user!, req.body ?? {});
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/bookings/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleUpdateBookingStatus(
      req.user!,
      String(req.params.id),
      req.body?.status
    );
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/bookings/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleDeleteBooking(req.user!, String(req.params.id));
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/bookings/:id/coupon', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleApplyBookingCoupon(
      req.user!,
      String(req.params.id),
      typeof req.body?.code === 'string' ? req.body.code : ''
    );
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/bookings/:id/pay', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handlePayBooking(req.user!, String(req.params.id), {
      method: req.body?.method,
      upiId: req.body?.upiId,
      upiApp: req.body?.upiApp,
      utr: req.body?.utr,
      cardLast4: req.body?.cardLast4,
      cardBrand: req.body?.cardBrand,
      cardHolder: req.body?.cardHolder,
      bankName: req.body?.bankName,
      expectedAmountInr:
        typeof req.body?.expectedAmountInr === 'number' && Number.isFinite(req.body.expectedAmountInr)
          ? Math.round(req.body.expectedAmountInr)
          : undefined,
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// Photo upload & gallery routes (protected)
app.get('/api/photos', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const bookingId =
      typeof req.query.bookingId === 'string' && req.query.bookingId.trim()
        ? req.query.bookingId.trim()
        : undefined;
    const result = await handleListPhotos(req.user!, { bookingId });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post(
  '/api/photos/upload',
  requireAuth,
  (req, res, next) => {
    upload.array('photos', 10)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload failed.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const result = await handleUploadPhotos(req.user!, files, {
        eventTitle: String(req.body?.eventTitle || ''),
        category: String(req.body?.category || ''),
        captureDate: String(req.body?.captureDate || ''),
        cameraNote: String(req.body?.cameraNote || ''),
        bookingId: String(req.body?.bookingId || '').trim() || undefined,
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  }
);

app.get('/api/photos/:id/sign', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleGetPhotoSignedUrl(req.user!, String(req.params.id));
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/photos/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleDeletePhoto(req.user!, String(req.params.id));
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// Cloud architecture inspection route (protected)
app.get('/api/cloud/architecture', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleGetArchitectureSummary(req.user!);
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

// Photographer Studio Portal routes (role: photographer only)
app.get('/api/studio/overview', requirePhotographer, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleStudioOverview(req.user!);
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.get('/api/studio/login-history', requirePhotographer, async (req: AuthenticatedRequest, res, next) => {
  try {
    const rawPortal = String(req.query.portal || '').toLowerCase();
    const portal =
      rawPortal === 'client' || rawPortal === 'photographer' ? rawPortal : undefined;
    const rawStatus = String(req.query.status || '').toLowerCase();
    const status =
      rawStatus === 'success' || rawStatus === 'failed' ? rawStatus : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const result = await handleStudioLoginHistory(req.user!, { portal, status, limit });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/studio/login-history', requirePhotographer, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleDeleteLoginHistoryByDate(
      req.user!,
      {
        fromDate: typeof req.body?.fromDate === 'string' ? req.body.fromDate : String(req.query.fromDate || ''),
        toDate: typeof req.body?.toDate === 'string' ? req.body.toDate : String(req.query.toDate || ''),
        portal: typeof req.body?.portal === 'string' ? req.body.portal : String(req.query.portal || ''),
        tzOffsetMinutes:
          typeof req.body?.tzOffsetMinutes === 'number'
            ? req.body.tzOffsetMinutes
            : req.query.tzOffsetMinutes !== undefined
              ? Number(req.query.tzOffsetMinutes)
              : undefined,
      },
      true
    );
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/studio/profile', requirePhotographer, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleUpdatePhotographerProfile(req.user!, {
      studioSpecialty: req.body?.studioSpecialty,
      studioCity: req.body?.studioCity,
      studioBio: req.body?.studioBio,
      experienceYears: req.body?.experienceYears,
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/studio/bookings/:id', requirePhotographer, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleStudioUpdateBookingStatus(
      req.user!,
      String(req.params.id),
      req.body?.status
    );
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/studio/bookings/:id/payment-verify', requirePhotographer, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleStudioVerifyPayment(req.user!, String(req.params.id), {
      decision: typeof req.body?.decision === 'string' ? req.body.decision : undefined,
      note: typeof req.body?.note === 'string' ? req.body.note : undefined,
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post(
  '/api/studio/clients/:clientId/deliver',
  requirePhotographer,
  (req, res, next) => {
    upload.array('photos', 10)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Delivery upload failed.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const result = await handleStudioDeliverPhotos(
        req.user!,
        String(req.params.clientId),
        files,
        {
          eventTitle: String(req.body?.eventTitle || ''),
          category: String(req.body?.category || ''),
          captureDate: String(req.body?.captureDate || ''),
          cameraNote: String(req.body?.cameraNote || ''),
          bookingId: String(req.body?.bookingId || '').trim() || undefined,
        }
      );
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  }
);

// Signed S3 object delivery route (verified via expiring HMAC signature)
app.get('/api/s3/object', (req, res) => {
  const key = String(req.query.key || '');
  const expires = Number(req.query.expires || 0);
  const sig = String(req.query.sig || '');
  const download = req.query.download ? sanitizeFilename(String(req.query.download)) : undefined;

  if (!key || !verifyObjectSignature(key, expires, sig, download)) {
    res.status(403).json({ error: 'Signed link is invalid or has expired.' });
    return;
  }

  let buffer: Buffer | null = null;
  try {
    buffer = readLocalPhotoObject(key);
  } catch {
    res.status(400).json({ error: 'Invalid object path.' });
    return;
  }

  if (!buffer) {
    res.status(404).json({ error: 'Object not found.' });
    return;
  }

  const ext = path.extname(key).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
          ? 'image/gif'
          : 'image/jpeg';

  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  if (download) {
    res.setHeader('Content-Disposition', `attachment; filename="${download}"`);
  } else {
    res.setHeader('Content-Disposition', 'inline');
  }
  res.send(buffer);
});

// Explicit JSON 404 for unknown API endpoints (prevents HTML SPA fallback)
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Requested service endpoint was not found.' });
});

// API error handler
app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('API Error:', err.message);
  res.status(500).json({ error: 'Unable to process request right now.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Capturing Moments running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
