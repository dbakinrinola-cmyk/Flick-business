import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  clearRefreshTokenCookie,
  hashToken,
  REFRESH_COOKIE_NAME,
  requireAuth,
  requireCookieCsrf,
  setRefreshTokenCookie,
  signAccessToken,
  verifyFirebaseToken,
  type AuthedRequest,
} from './auth.ts';
import { sqliteDb } from './db.ts';
import { sendPasswordResetEmail, sendVerificationEmail } from './mailer.ts';
import {
  createDefaultProfileRecords,
  getAuthUserById,
  getFullProfileByUserId,
  type AccountType,
} from './profileStore.ts';

const router = Router();

const authStrictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in a few minutes.' },
});

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'flick',
  'support',
  'help',
  'login',
  'signup',
  'register',
  'onboarding',
  'forgot-password',
  'reset-password',
  'verify-email',
  'profile',
  'discover',
  'create',
  'connect',
  'opportunities',
  'api',
  'me',
]);

const USERNAME_REGEX = /^[a-zA-Z0-9._]{3,30}$/;

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be under 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(80),
    username: z
      .string()
      .trim()
      .regex(USERNAME_REGEX, 'Username must be 3–30 characters using letters, numbers, dots, or underscores'),
    email: z.string().trim().email('Enter a valid email address').max(254),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    accountType: z.enum(['Creator', 'Professional', 'Business', 'Student']).default('Creator'),
    acceptTerms: z.literal(true, { error: 'You must agree to the Terms and Privacy Policy' }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Enter your email or username').max(254),
  password: z.string().min(1, 'Password is required').max(128),
  rememberMe: z.boolean().optional().default(false),
  reactivate: z.boolean().optional().default(false),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(254),
});

const resetSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

function issueSessionForUser(
  userId: string,
  rememberMe: boolean,
  res: import('express').Response
): { accessToken: string } {
  const user = getAuthUserById(userId);
  if (!user) throw new Error('User record not found');

  const accessToken = signAccessToken({
    uid: user.id,
    email: user.email,
    role: user.role,
    username: user.username,
  });

  const rawRefresh = crypto.randomBytes(32).toString('hex');
  const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const now = Date.now();
  const expiresAt = now + maxAgeSeconds * 1000;

  sqliteDb
    .prepare(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, remember_me, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(crypto.randomUUID(), user.id, hashToken(rawRefresh), rememberMe ? 1 : 0, expiresAt, now);

  setRefreshTokenCookie(res, rawRefresh, maxAgeSeconds);
  return { accessToken };
}

function makeUniqueUsername(seed: string): string {
  const cleaned = seed
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 20);
  const base = cleaned.length >= 3 ? cleaned : 'flickcreator';

  let candidate = base;
  let suffix = 1;
  while (
    RESERVED_USERNAMES.has(candidate.toLowerCase()) ||
    sqliteDb
      .prepare(`SELECT 1 FROM auth_users WHERE username_lower = ?`)
      .get(candidate.toLowerCase())
  ) {
    candidate = `${base.slice(0, 22)}${suffix}`;
    suffix++;
  }
  return candidate;
}

router.get('/check-username', (req, res) => {
  const raw = String(req.query.username || '').trim();
  if (!USERNAME_REGEX.test(raw)) {
    return res.json({
      available: false,
      reason: 'Use 3–30 letters, numbers, dots, or underscores.',
    });
  }
  const lower = raw.toLowerCase();
  if (RESERVED_USERNAMES.has(lower)) {
    return res.json({ available: false, reason: 'This username is reserved.' });
  }
  const existing = sqliteDb
    .prepare(`SELECT id FROM auth_users WHERE username_lower = ?`)
    .get(lower) as { id: string } | undefined;

  return res.json({
    available: !existing,
    reason: existing ? 'That username is already taken.' : undefined,
  });
});

router.post('/register', authStrictLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue?.message || 'Please check your registration details.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
  }

  const { fullName, username, email, password, accountType } = parsed.data;
  const usernameLower = username.toLowerCase();
  const emailLower = email.toLowerCase();

  if (RESERVED_USERNAMES.has(usernameLower)) {
    return res.status(400).json({ error: 'This username is reserved. Please choose another.' });
  }

  const dupEmail = sqliteDb
    .prepare(`SELECT 1 FROM auth_users WHERE email_lower = ?`)
    .get(emailLower);
  if (dupEmail) {
    return res.status(409).json({ error: 'An account with this email address already exists.' });
  }

  const dupUsername = sqliteDb
    .prepare(`SELECT 1 FROM auth_users WHERE username_lower = ?`)
    .get(usernameLower);
  if (dupUsername) {
    return res.status(409).json({ error: 'That username is already taken. Please try another.' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const nowIso = new Date().toISOString();

  sqliteDb.exec('BEGIN');
  try {
    sqliteDb
      .prepare(
        `INSERT INTO auth_users (
          id, full_name, username, username_lower, email, email_lower,
          password_hash, account_type, role, email_verified, onboarding_completed,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'creator', 0, 0, 'active', ?, ?)`
      )
      .run(
        userId,
        fullName,
        username,
        usernameLower,
        email,
        emailLower,
        passwordHash,
        accountType,
        nowIso,
        nowIso
      );

    createDefaultProfileRecords({
      userId,
      fullName,
      username,
      accountType: accountType as AccountType,
    });
    sqliteDb.exec('COMMIT');
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    console.error('Registration transaction failed:', err);
    return res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
  }

  // Create single-use email verification token
  const rawVerifyToken = crypto.randomBytes(32).toString('hex');
  const nowMs = Date.now();
  sqliteDb
    .prepare(
      `INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      crypto.randomUUID(),
      userId,
      hashToken(rawVerifyToken),
      nowMs + 24 * 60 * 60 * 1000,
      nowMs
    );

  const mailResult = await sendVerificationEmail(email, fullName, rawVerifyToken);
  const { accessToken } = issueSessionForUser(userId, true, res);
  const user = getAuthUserById(userId);
  const profile = getFullProfileByUserId(userId, true);

  return res.status(201).json({
    accessToken,
    user,
    profile,
    verificationEmailSent: mailResult.sent,
    emailProviderConfigured: mailResult.configured,
  });
});

router.post('/login', authStrictLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials' });
  }

  const { identifier, password, rememberMe, reactivate } = parsed.data;
  const normalized = identifier.toLowerCase();

  const row = sqliteDb
    .prepare(
      `SELECT id, password_hash, status
       FROM auth_users
       WHERE email_lower = ? OR username_lower = ?`
    )
    .get(normalized, normalized) as
    | { id: string; password_hash: string | null; status: 'active' | 'deactivated' }
    | undefined;

  if (!row || !row.password_hash) {
    return res.status(401).json({ error: 'Invalid email/username or password.' });
  }

  const validPassword = await bcrypt.compare(password, row.password_hash);
  if (!validPassword) {
    return res.status(401).json({ error: 'Invalid email/username or password.' });
  }

  if (row.status === 'deactivated') {
    if (!reactivate) {
      return res.status(403).json({
        error: 'This account is currently deactivated. Confirm reactivation to sign back in.',
        code: 'ACCOUNT_DEACTIVATED',
      });
    }
    sqliteDb
      .prepare(`UPDATE auth_users SET status = 'active', updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), row.id);
  }

  const { accessToken } = issueSessionForUser(row.id, rememberMe, res);
  const user = getAuthUserById(row.id);
  const profile = getFullProfileByUserId(row.id, true);

  return res.json({ accessToken, user, profile });
});

router.post('/google', async (req, res) => {
  const header = req.headers.authorization;
  const idToken =
    (header?.startsWith('Bearer ') ? header.slice(7).trim() : '') ||
    (typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '');

  if (!idToken) {
    return res.status(401).json({ error: 'Google verification token is required.' });
  }

  try {
    const fbUser = await verifyFirebaseToken(idToken);
    if (!fbUser.email || !fbUser.emailVerified) {
      return res.status(403).json({ error: 'Verified Google email is required.' });
    }

    const emailLower = fbUser.email.toLowerCase();
    const isBootstrapAdmin = emailLower === 'adeolaoshoakinrinola555@gmail.com';

    let existing = sqliteDb
      .prepare(`SELECT id, status FROM auth_users WHERE google_uid = ? OR email_lower = ?`)
      .get(fbUser.uid, emailLower) as { id: string; status: string } | undefined;

    let userId: string;
    const nowIso = new Date().toISOString();

    if (!existing) {
      userId = fbUser.uid;
      const fullName = fbUser.displayName?.trim() || 'Flick Creator';
      const username = makeUniqueUsername(fullName);

      sqliteDb.exec('BEGIN');
      try {
        sqliteDb
          .prepare(
            `INSERT INTO auth_users (
              id, full_name, username, username_lower, email, email_lower,
              password_hash, account_type, role, email_verified, onboarding_completed,
              status, google_uid, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'Creator', ?, 1, 1, 'active', ?, ?, ?)`
          )
          .run(
            userId,
            fullName,
            username,
            username.toLowerCase(),
            fbUser.email,
            emailLower,
            isBootstrapAdmin ? 'admin' : 'creator',
            fbUser.uid,
            nowIso,
            nowIso
          );

        createDefaultProfileRecords({
          userId,
          fullName,
          username,
          accountType: 'Creator',
          avatarUrl: fbUser.photoUrl || '',
        });
        sqliteDb.exec('COMMIT');
      } catch (err) {
        sqliteDb.exec('ROLLBACK');
        throw err;
      }
    } else {
      userId = existing.id;
      sqliteDb
        .prepare(
          `UPDATE auth_users
           SET google_uid = ?, email_verified = 1, status = 'active',
               role = CASE WHEN ? = 1 THEN 'admin' ELSE role END,
               updated_at = ?
           WHERE id = ?`
        )
        .run(fbUser.uid, isBootstrapAdmin ? 1 : 0, nowIso, userId);
    }

    const { accessToken } = issueSessionForUser(userId, true, res);
    const user = getAuthUserById(userId);
    const profile = getFullProfileByUserId(userId, true);
    return res.json({ accessToken, user, profile });
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Google sign-in verification failed.',
    });
  }
});

router.post('/refresh', requireCookieCsrf, (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string') {
    return res.status(401).json({ error: 'No active session cookie.' });
  }

  const tokenHash = hashToken(rawToken);
  const now = Date.now();

  const row = sqliteDb
    .prepare(
      `SELECT rt.id, rt.user_id, rt.remember_me, rt.expires_at, rt.revoked_at, u.status
       FROM refresh_tokens rt
       JOIN auth_users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        user_id: string;
        remember_me: number;
        expires_at: number;
        revoked_at: number | null;
        status: string;
      }
    | undefined;

  if (!row || row.revoked_at !== null || row.expires_at <= now || row.status !== 'active') {
    clearRefreshTokenCookie(res);
    return res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
  }

  // Rotate refresh token atomically
  sqliteDb.exec('BEGIN');
  try {
    sqliteDb
      .prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?`)
      .run(now, row.id);
    const { accessToken } = issueSessionForUser(row.user_id, Boolean(row.remember_me), res);
    sqliteDb.exec('COMMIT');

    const user = getAuthUserById(row.user_id);
    const profile = getFullProfileByUserId(row.user_id, true);
    return res.json({ accessToken, user, profile });
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    clearRefreshTokenCookie(res);
    return res.status(500).json({ error: 'Could not refresh session.' });
  }
});

router.post('/logout', requireCookieCsrf, (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (rawToken && typeof rawToken === 'string') {
    sqliteDb
      .prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL`)
      .run(Date.now(), hashToken(rawToken));
  }
  clearRefreshTokenCookie(res);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.uid;
  const user = getAuthUserById(uid);
  const profile = getFullProfileByUserId(uid, true);

  if (!user) {
    return res.json({
      user: {
        id: uid,
        fullName: req.user!.displayName || 'Flick Creator',
        username: req.user!.username || uid.slice(0, 12),
        email: req.user!.email,
        accountType: 'Creator',
        role: req.user!.role || 'creator',
        emailVerified: req.user!.emailVerified,
        onboardingCompleted: true,
        status: 'active',
        avatarUrl: req.user!.photoUrl || '',
      },
      profile: null,
    });
  }

  return res.json({ user, profile });
});

router.post('/verify-email', authStrictLimiter, (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token || token.length < 16 || token.length > 256) {
    return res.status(400).json({ error: 'Invalid verification token.' });
  }

  const tokenHash = hashToken(token);
  const now = Date.now();
  const row = sqliteDb
    .prepare(
      `SELECT id, user_id, expires_at, used_at
       FROM email_verifications
       WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | { id: string; user_id: string; expires_at: number; used_at: number | null }
    | undefined;

  if (!row || row.used_at !== null || row.expires_at <= now) {
    return res.status(400).json({ error: 'Verification link is invalid or has expired.' });
  }

  sqliteDb.exec('BEGIN');
  try {
    sqliteDb.prepare(`UPDATE email_verifications SET used_at = ? WHERE id = ?`).run(now, row.id);
    sqliteDb
      .prepare(`UPDATE auth_users SET email_verified = 1, updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), row.user_id);
    sqliteDb.exec('COMMIT');
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    return res.status(500).json({ error: 'Verification failed.' });
  }

  return res.json({ verified: true, message: 'Your email address has been verified.' });
});

router.post('/resend-verification', authStrictLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const user = getAuthUserById(req.user!.uid);
  if (!user) {
    return res.status(404).json({ error: 'User account not found.' });
  }
  if (user.emailVerified) {
    return res.json({ alreadyVerified: true, message: 'Your email is already verified.' });
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sqliteDb
    .prepare(`UPDATE email_verifications SET used_at = ? WHERE user_id = ? AND used_at IS NULL`)
    .run(now, user.id);
  sqliteDb
    .prepare(
      `INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(crypto.randomUUID(), user.id, hashToken(rawToken), now + 24 * 60 * 60 * 1000, now);

  const mailResult = await sendVerificationEmail(user.email, user.fullName, rawToken);
  return res.json({
    sent: mailResult.sent,
    emailProviderConfigured: mailResult.configured,
    message: mailResult.sent
      ? 'A fresh verification email has been sent.'
      : 'Verification request recorded. Configure RESEND_API_KEY in Secrets to dispatch outbound email.',
  });
});

router.post('/forgot-password', authStrictLimiter, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email address' });
  }

  const emailLower = parsed.data.email.toLowerCase();
  const user = sqliteDb
    .prepare(`SELECT id, email, full_name, status FROM auth_users WHERE email_lower = ?`)
    .get(emailLower) as
    | { id: string; email: string; full_name: string; status: string }
    | undefined;

  let configured = Boolean(process.env.RESEND_API_KEY?.trim());
  if (user && user.status === 'active') {
    const rawResetToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    sqliteDb
      .prepare(`UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL`)
      .run(now, user.id);
    sqliteDb
      .prepare(
        `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(crypto.randomUUID(), user.id, hashToken(rawResetToken), now + 30 * 60 * 1000, now);

    const mailRes = await sendPasswordResetEmail(user.email, user.full_name, rawResetToken);
    configured = mailRes.configured;
  }

  return res.json({
    message: 'If an account exists for that email, a single-use password reset link has been sent.',
    emailProviderConfigured: configured,
  });
});

router.post('/reset-password', authStrictLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid password reset submission.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
  }

  const { token, password } = parsed.data;
  const tokenHash = hashToken(token);
  const now = Date.now();

  const row = sqliteDb
    .prepare(
      `SELECT id, user_id, expires_at, used_at
       FROM password_resets
       WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | { id: string; user_id: string; expires_at: number; used_at: number | null }
    | undefined;

  if (!row || row.used_at !== null || row.expires_at <= now) {
    return res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
  }

  const newHash = await bcrypt.hash(password, 12);

  sqliteDb.exec('BEGIN');
  try {
    sqliteDb.prepare(`UPDATE password_resets SET used_at = ? WHERE id = ?`).run(now, row.id);
    sqliteDb
      .prepare(`UPDATE auth_users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .run(newHash, new Date().toISOString(), row.user_id);
    // Invalidate all existing sessions after password reset
    sqliteDb
      .prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
      .run(now, row.user_id);
    sqliteDb.exec('COMMIT');
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    return res.status(500).json({ error: 'Could not update password. Please try again.' });
  }

  clearRefreshTokenCookie(res);
  return res.json({ ok: true, message: 'Password updated successfully. You can now log in.' });
});

export default router;
