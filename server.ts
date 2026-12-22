import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { authenticateBearerToken, revokeSessionToken } from './server/auth.ts';
import {
  readLocalPhotoObject,
  sanitizeFilename,
  verifyObjectSignature,
} from './server/cloudStorage.ts';
import {
  PHOTOGRAPHY_PACKAGES,
  handleCreateBooking,
  handleDeleteBooking,
  handleDeletePhoto,
  handleGetArchitectureSummary,
  handleGetPhotoSignedUrl,
  handleGetPortalStatus,
  handleListBookings,
  handleListPhotos,
  handleLogin,
  handleRegister,
  handleStudioDeliverPhotos,
  handleStudioOverview,
  handleStudioUpdateBookingStatus,
  handleUpdateBookingStatus,
  handleUploadPhotos,
} from './server/lambdaHandlers.ts';
import type { PublicUser } from './server/types.ts';

interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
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
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are supported.'));
      return;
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
  res.json({ packages: PHOTOGRAPHY_PACKAGES });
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
    const result = await handleRegister(req.body ?? {});
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const result = await handleLogin(req.body ?? {});
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    revokeSessionToken(auth.slice('Bearer '.length).trim());
  }
  res.json({ signedOut: true });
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

// Photo upload & gallery routes (protected)
app.get('/api/photos', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleListPhotos(req.user!);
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
