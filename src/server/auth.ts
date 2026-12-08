import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import firebaseConfig from '../../firebase-applet-config.json';
import { sqliteDb } from './db.ts';

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  photoUrl?: string;
  role?: 'creator' | 'admin';
  username?: string;
  authProvider?: 'jwt' | 'firebase';
}

export interface AuthedRequest extends Request {
  user?: VerifiedUser;
}

const RUNTIME_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const tokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();

export function signAccessToken(payload: {
  uid: string;
  email: string;
  role: 'creator' | 'admin';
  username: string;
}): string {
  return jwt.sign(
    {
      sub: payload.uid,
      email: payload.email,
      role: payload.role,
      username: payload.username,
    },
    RUNTIME_ACCESS_SECRET,
    {
      expiresIn: '15m',
      issuer: 'flick-auth',
      audience: 'flick-web',
    }
  );
}

export function verifyAccessToken(token: string): VerifiedUser {
  const decoded = jwt.verify(token, RUNTIME_ACCESS_SECRET, {
    issuer: 'flick-auth',
    audience: 'flick-web',
  }) as jwt.JwtPayload;

  if (!decoded || typeof decoded.sub !== 'string') {
    throw new Error('Invalid access token');
  }

  const row = sqliteDb
    .prepare(
      `SELECT u.id, u.email, u.email_verified, u.full_name, u.username, u.role, u.status, p.avatar_url
       FROM auth_users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(decoded.sub) as
    | {
        id: string;
        email: string;
        email_verified: number;
        full_name: string;
        username: string;
        role: 'creator' | 'admin';
        status: string;
        avatar_url: string | null;
      }
    | undefined;

  if (!row || row.status !== 'active') {
    throw new Error('Account is inactive or no longer exists');
  }

  return {
    uid: row.id,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    displayName: row.full_name,
    photoUrl: row.avatar_url || undefined,
    role: row.role,
    username: row.username,
    authProvider: 'jwt',
  };
}

export async function verifyFirebaseToken(idToken: string): Promise<VerifiedUser> {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4096) {
    throw new Error('Invalid authentication token');
  }

  const hash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(hash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!res.ok) {
    throw new Error('Authentication token could not be verified');
  }

  const data = (await res.json()) as {
    users?: Array<{
      localId: string;
      email?: string;
      emailVerified?: boolean;
      displayName?: string;
      photoUrl?: string;
    }>;
  };

  const account = data.users?.[0];
  if (!account || !account.localId) {
    throw new Error('No account associated with token');
  }

  const verified: VerifiedUser = {
    uid: account.localId,
    email: account.email ?? '',
    emailVerified: Boolean(account.emailVerified),
    displayName: account.displayName,
    photoUrl: account.photoUrl,
    role: 'creator',
    authProvider: 'firebase',
  };

  tokenCache.set(hash, { user: verified, expiresAt: Date.now() + 60_000 });
  return verified;
}

export async function resolveBearerUser(header: string | undefined): Promise<VerifiedUser | null> {
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice(7).trim();
  if (!token) return null;

  // Try local Flick JWT first
  try {
    return verifyAccessToken(token);
  } catch {
    // Fallback to Firebase ID token
    const fbUser = await verifyFirebaseToken(token);
    if (!fbUser.emailVerified) {
      throw new Error('Verified email required.');
    }
    return fbUser;
  }
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  try {
    const user = await resolveBearerUser(header);
    if (!user) {
      return res.status(401).json({ error: 'Invalid authentication session' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid authentication session',
    });
  }
}

export async function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (user) {
      req.user = user;
    }
  } catch {
    // Ignore invalid optional tokens
  }
  next();
}

export function requireRole(allowedRoles: Array<'creator' | 'admin'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const role = req.user?.role || 'creator';
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
}

export function requireCookieCsrf(req: Request, res: Response, next: NextFunction) {
  const customHeader = req.get('x-requested-with');
  if (customHeader === 'XMLHttpRequest') {
    return next();
  }

  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return next();
      }
    } catch {
      // Invalid origin header
    }
  }

  return res.status(403).json({ error: 'Cross-site request blocked.' });
}

export const REFRESH_COOKIE_NAME = 'flick_refresh_token';

export function setRefreshTokenCookie(res: Response, rawToken: string, maxAgeSeconds: number) {
  const cookie = `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/api/auth; Max-Age=${Math.floor(maxAgeSeconds)}; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append('Set-Cookie', cookie);
}

export function clearRefreshTokenCookie(res: Response) {
  const cookie = `${REFRESH_COOKIE_NAME}=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append('Set-Cookie', cookie);
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
