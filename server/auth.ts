import crypto from 'node:crypto';
import type { PortalRole, PublicUser, RequestClientMeta, StoredUser } from './types.ts';
import { dbDeleteSession, dbFindSession, dbFindUserById, dbSaveSession } from './cloudStorage.ts';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const BOTH_PORTAL_ROLES: PortalRole[] = ['client', 'photographer'];
export const LOGIN_HISTORY_ADMIN_EMAIL = (
  process.env.LOGIN_HISTORY_ADMIN_EMAIL || 'anvesh.buddabathina12@gmail.com'
)
  .trim()
  .toLowerCase();

export function isLoginHistoryAdmin(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === LOGIN_HISTORY_ADMIN_EMAIL;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  if (!password || !salt || !storedHash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function issueSessionToken(
  userId: string,
  activePortal: PortalRole = 'client'
): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  dbSaveSession({
    tokenHash,
    userId,
    activePortal,
    createdAt: now.toISOString(),
    expiresAt,
  });
  return { token, expiresAt };
}

export function revokeSessionToken(token: string): void {
  const tokenHash = hashSessionToken(token);
  dbDeleteSession(tokenHash);
}

export async function authenticateBearerToken(authHeader?: string): Promise<PublicUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 20) return null;

  const session = dbFindSession(hashSessionToken(token));
  if (!session) return null;

  const user = await dbFindUserById(session.userId);
  if (!user) return null;

  const activePortal: PortalRole =
    session.activePortal === 'photographer' || session.activePortal === 'client'
      ? session.activePortal
      : user.role;

  return toPublicUser(user, activePortal);
}

export function getUserRoles(_user?: Pick<StoredUser, 'role' | 'roles'>): PortalRole[] {
  // Every user account has access to both Client and Photographer portals using the same email
  return [...BOTH_PORTAL_ROLES];
}

export function toPublicUser(user: StoredUser, activePortal?: PortalRole): PublicUser {
  const portal: PortalRole =
    activePortal === 'photographer' || activePortal === 'client' ? activePortal : user.role;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: portal,
    roles: getUserRoles(user),
    activePortal: portal,
    canManageLoginHistory: isLoginHistoryAdmin(user.email),
    authProvider: user.authProvider || 'password',
    studioSpecialty: user.studioSpecialty,
    studioCity: user.studioCity,
    studioBio: user.studioBio,
    experienceYears: user.experienceYears,
    s3Prefix: user.s3Prefix,
    createdAt: user.createdAt,
  };
}

export function summarizeUserAgent(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (!ua) return 'Unknown device';

  let browser = 'Browser';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('opr/') || ua.includes('opera')) browser = 'Opera';
  else if (ua.includes('chrome/') && !ua.includes('edg/')) browser = 'Chrome';
  else if (ua.includes('firefox/')) browser = 'Firefox';
  else if (ua.includes('safari/') && !ua.includes('chrome/')) browser = 'Safari';
  else if (ua.includes('curl/')) browser = 'cURL';

  let os = '';
  if (ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('mac os x') || ua.includes('macintosh')) os = 'macOS';
  else if (ua.includes('linux')) os = 'Linux';

  return os ? `${browser} · ${os}` : browser;
}

export function extractRequestClientMeta(headers: {
  'x-forwarded-for'?: string | string[];
  'user-agent'?: string | string[];
}, fallbackIp?: string): RequestClientMeta {
  const forwardedRaw = headers['x-forwarded-for'];
  const forwarded = Array.isArray(forwardedRaw) ? forwardedRaw[0] : forwardedRaw || '';
  const firstForwarded = forwarded.split(',')[0]?.trim() || '';
  const rawIp = firstForwarded || fallbackIp || 'unknown';
  const ipAddress = rawIp.replace(/^::ffff:/, '').slice(0, 64);

  const uaRaw = headers['user-agent'];
  const userAgent = (Array.isArray(uaRaw) ? uaRaw[0] : uaRaw || '').slice(0, 200);
  const deviceSummary = summarizeUserAgent(userAgent);

  return { ipAddress, userAgent, deviceSummary };
}
