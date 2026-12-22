import crypto from 'node:crypto';
import type { PublicUser, StoredUser } from './types.ts';
import { dbDeleteSession, dbFindSession, dbFindUserById, dbSaveSession } from './cloudStorage.ts';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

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

export function issueSessionToken(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  dbSaveSession({
    tokenHash,
    userId,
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

  return toPublicUser(user);
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    authProvider: user.authProvider || 'password',
    studioSpecialty: user.studioSpecialty,
    studioCity: user.studioCity,
    studioBio: user.studioBio,
    experienceYears: user.experienceYears,
    s3Prefix: user.s3Prefix,
    createdAt: user.createdAt,
  };
}
