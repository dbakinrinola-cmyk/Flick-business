import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import {
  clearRefreshTokenCookie,
  optionalAuth,
  requireAuth,
  type AuthedRequest,
} from './auth.ts';
import { sqliteDb } from './db.ts';
import { getAuthUserById, getFullProfileByUserId } from './profileStore.ts';
import { UPLOADS_DIR, resolveSafeUploadPath } from './upload.ts';

const router = Router();

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function hasValidImageMagicBytes(filePath: string, mimeType: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);

    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mimeType === 'image/webp') {
      return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    }
    return false;
  } catch {
    return false;
  }
}

function makeImageUploader(maxBytes: number) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
      filename: (_req, file, cb) => {
        const ext = ALLOWED_IMAGE_MIMES[file.mimetype] || '.jpg';
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_IMAGE_MIMES[file.mimetype]) {
        cb(new Error('Unsupported image format. Please use JPG, PNG, or WebP.'));
        return;
      }
      cb(null, true);
    },
  });
}

const avatarUpload = makeImageUploader(5 * 1024 * 1024);
const coverUpload = makeImageUploader(10 * 1024 * 1024);

function deleteLocalUploadIfOwned(urlPath: string | null | undefined) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return;
  const filename = urlPath.slice('/uploads/'.length);
  const resolved = resolveSafeUploadPath(filename);
  if (resolved && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup errors
    }
  }
}

function safeHttpUrl(val: string): boolean {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const safeUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(safeHttpUrl, 'Links must start with http:// or https://');

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80).optional(),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._]{3,30}$/, 'Username must be 3–30 letters, numbers, dots, or underscores')
    .optional(),
  headline: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(100).optional(),
  website: safeUrlSchema.optional(),
  industry: z.string().trim().max(80).optional(),
  professionalCategory: z.string().trim().max(80).optional(),
  accountType: z.enum(['Creator', 'Professional', 'Business', 'Student']).optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  networkingGoals: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  portfolioLinks: z.array(safeUrlSchema).max(10).optional(),
  onboardingCompleted: z.boolean().optional(),
  skills: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        name: z.string().trim().min(1).max(50),
      })
    )
    .max(25)
    .optional(),
  experiences: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        role: z.string().trim().min(1).max(100),
        company: z.string().trim().min(1).max(100),
        location: z.string().trim().max(100).optional().default(''),
        startDate: z.string().trim().max(40).optional().default(''),
        endDate: z.string().trim().max(40).optional().default(''),
        isCurrent: z.boolean().optional().default(false),
        summary: z.string().trim().max(600).optional().default(''),
      })
    )
    .max(20)
    .optional(),
  educations: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        school: z.string().trim().min(1).max(120),
        degree: z.string().trim().min(1).max(120),
        fieldOfStudy: z.string().trim().max(120).optional().default(''),
        startYear: z.string().trim().max(20).optional().default(''),
        endYear: z.string().trim().max(20).optional().default(''),
      })
    )
    .max(15)
    .optional(),
  certifications: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        name: z.string().trim().min(1).max(120),
        issuer: z.string().trim().max(120).optional().default(''),
        issueYear: z.string().trim().max(20).optional().default(''),
        credentialUrl: safeUrlSchema.optional().default(''),
      })
    )
    .max(20)
    .optional(),
  projects: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        title: z.string().trim().min(1).max(120),
        category: z.string().trim().max(60).optional().default('Product'),
        summary: z.string().trim().max(600).optional().default(''),
        techStack: z.array(z.string().trim().max(40)).max(12).optional().default([]),
        liveUrl: safeUrlSchema.optional().default(''),
        repoUrl: safeUrlSchema.optional().default(''),
        featured: z.boolean().optional().default(true),
      })
    )
    .max(20)
    .optional(),
  settings: z
    .object({
      isPublic: z.boolean().optional(),
      whoCanConnect: z.enum(['everyone', 'verified', 'mutual']).optional(),
      whoCanMessage: z.enum(['anyone', 'connections', 'nobody']).optional(),
      visibility: z.enum(['searchable', 'followers', 'hidden']).optional(),
      emailNotifications: z.boolean().optional(),
      blockedUsers: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
    })
    .optional(),
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.uid;
  const user = getAuthUserById(uid);
  const profile = getFullProfileByUserId(uid, true);
  if (!profile) {
    return res.status(404).json({ error: 'Profile not initialized yet.' });
  }
  return res.json({ user, profile });
});

router.get('/:username', optionalAuth, (req: AuthedRequest, res) => {
  const key = String(req.params.username || '').trim();
  if (!key || key.length > 128) {
    return res.status(400).json({ error: 'Invalid profile identifier.' });
  }

  const targetRow = sqliteDb
    .prepare(
      `SELECT u.id, u.status, ps.is_public, ps.visibility, ps.blocked_users_json
       FROM auth_users u
       LEFT JOIN profile_settings ps ON ps.user_id = u.id
       WHERE u.username_lower = ? OR u.id = ?`
    )
    .get(key.toLowerCase(), key) as
    | {
        id: string;
        status: string;
        is_public: number | null;
        visibility: string | null;
        blocked_users_json: string | null;
      }
    | undefined;

  if (!targetRow || targetRow.status !== 'active') {
    return res.status(404).json({ error: 'Profile not found.' });
  }

  const isOwner = req.user?.uid === targetRow.id;
  const isAdmin = req.user?.role === 'admin';

  if (!isOwner && !isAdmin) {
    let blockedList: string[] = [];
    try {
      blockedList = JSON.parse(targetRow.blocked_users_json || '[]');
    } catch {
      blockedList = [];
    }
    if (
      (req.user?.username && blockedList.includes(req.user.username)) ||
      (req.user?.uid && blockedList.includes(req.user.uid))
    ) {
      return res.status(403).json({ error: 'This profile is unavailable.' });
    }
    if (targetRow.is_public === 0 || targetRow.visibility === 'hidden') {
      const base = getFullProfileByUserId(targetRow.id, false);
      return res.json({
        profile: base
          ? {
              userId: base.userId,
              fullName: base.fullName,
              username: base.username,
              headline: 'Private Flick Profile',
              bio: '',
              avatarUrl: base.avatarUrl,
              coverUrl: '',
              location: '',
              website: '',
              industry: base.industry,
              professionalCategory: base.professionalCategory,
              accountType: base.accountType,
              languages: [],
              networkingGoals: [],
              portfolioLinks: [],
              verified: base.verified,
              skills: [],
              experiences: [],
              educations: [],
              certifications: [],
              projects: [],
              updatedAt: base.updatedAt,
              isPrivateRestricted: true,
            }
          : null,
      });
    }
  }

  const profile = getFullProfileByUserId(targetRow.id, isOwner);
  return res.json({ profile });
});

function handleProfileUpsert(req: AuthedRequest, res: import('express').Response) {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Validation failed.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
  }

  const uid = req.user!.uid;
  const data = parsed.data;
  const existingProfile = getFullProfileByUserId(uid, true);
  if (!existingProfile) {
    return res.status(404).json({ error: 'Profile record not found.' });
  }

  // Check username collision if changed
  if (data.username && data.username.toLowerCase() !== existingProfile.username.toLowerCase()) {
    const dup = sqliteDb
      .prepare(`SELECT id FROM auth_users WHERE username_lower = ? AND id != ?`)
      .get(data.username.toLowerCase(), uid);
    if (dup) {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
  }

  const nowIso = new Date().toISOString();

  sqliteDb.exec('BEGIN');
  try {
    if (data.fullName || data.username || data.accountType || data.onboardingCompleted !== undefined) {
      const nextFullName = data.fullName ?? existingProfile.fullName;
      const nextUsername = data.username ?? existingProfile.username;
      const nextAccountType = data.accountType ?? existingProfile.accountType;
      sqliteDb
        .prepare(
          `UPDATE auth_users
           SET full_name = ?, username = ?, username_lower = ?, account_type = ?,
               onboarding_completed = COALESCE(?, onboarding_completed), updated_at = ?
           WHERE id = ?`
        )
        .run(
          nextFullName,
          nextUsername,
          nextUsername.toLowerCase(),
          nextAccountType,
          data.onboardingCompleted === undefined ? null : data.onboardingCompleted ? 1 : 0,
          nowIso,
          uid
        );
    }

    sqliteDb
      .prepare(
        `UPDATE profiles
         SET full_name = ?, username = ?, headline = ?, bio = ?, location = ?,
             website = ?, industry = ?, professional_category = ?, account_type = ?,
             languages_json = ?, networking_goals_json = ?, portfolio_links_json = ?,
             updated_at = ?
         WHERE user_id = ?`
      )
      .run(
        data.fullName ?? existingProfile.fullName,
        data.username ?? existingProfile.username,
        data.headline ?? existingProfile.headline,
        data.bio ?? existingProfile.bio,
        data.location ?? existingProfile.location,
        data.website ?? existingProfile.website,
        data.industry ?? existingProfile.industry,
        data.professionalCategory ?? existingProfile.professionalCategory,
        data.accountType ?? existingProfile.accountType,
        JSON.stringify(data.languages ?? existingProfile.languages),
        JSON.stringify(data.networkingGoals ?? existingProfile.networkingGoals),
        JSON.stringify((data.portfolioLinks ?? existingProfile.portfolioLinks).filter(Boolean)),
        nowIso,
        uid
      );

    if (data.skills) {
      sqliteDb.prepare(`DELETE FROM profile_skills WHERE user_id = ?`).run(uid);
      const stmt = sqliteDb.prepare(
        `INSERT INTO profile_skills (id, user_id, name, sort_order) VALUES (?, ?, ?, ?)`
      );
      data.skills.forEach((s, idx) => {
        stmt.run(s.id || crypto.randomUUID(), uid, s.name, idx);
      });
    }

    if (data.experiences) {
      sqliteDb.prepare(`DELETE FROM profile_experiences WHERE user_id = ?`).run(uid);
      const stmt = sqliteDb.prepare(
        `INSERT INTO profile_experiences (
          id, user_id, role, company, location, start_date, end_date, is_current, summary, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      data.experiences.forEach((ex, idx) => {
        stmt.run(
          ex.id || crypto.randomUUID(),
          uid,
          ex.role,
          ex.company,
          ex.location || '',
          ex.startDate || '',
          ex.endDate || '',
          ex.isCurrent ? 1 : 0,
          ex.summary || '',
          idx
        );
      });
    }

    if (data.educations) {
      sqliteDb.prepare(`DELETE FROM profile_educations WHERE user_id = ?`).run(uid);
      const stmt = sqliteDb.prepare(
        `INSERT INTO profile_educations (
          id, user_id, school, degree, field_of_study, start_year, end_year, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      data.educations.forEach((ed, idx) => {
        stmt.run(
          ed.id || crypto.randomUUID(),
          uid,
          ed.school,
          ed.degree,
          ed.fieldOfStudy || '',
          ed.startYear || '',
          ed.endYear || '',
          idx
        );
      });
    }

    if (data.certifications) {
      sqliteDb.prepare(`DELETE FROM profile_certifications WHERE user_id = ?`).run(uid);
      const stmt = sqliteDb.prepare(
        `INSERT INTO profile_certifications (
          id, user_id, name, issuer, issue_year, credential_url, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      data.certifications.forEach((c, idx) => {
        stmt.run(
          c.id || crypto.randomUUID(),
          uid,
          c.name,
          c.issuer || '',
          c.issueYear || '',
          c.credentialUrl || '',
          idx
        );
      });
    }

    if (data.projects) {
      sqliteDb.prepare(`DELETE FROM profile_projects WHERE user_id = ?`).run(uid);
      const stmt = sqliteDb.prepare(
        `INSERT INTO profile_projects (
          id, user_id, title, category, summary, tech_stack_json, live_url, repo_url, featured, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      data.projects.forEach((pr, idx) => {
        stmt.run(
          pr.id || crypto.randomUUID(),
          uid,
          pr.title,
          pr.category || 'Product',
          pr.summary || '',
          JSON.stringify(pr.techStack || []),
          pr.liveUrl || '',
          pr.repoUrl || '',
          pr.featured ? 1 : 0,
          idx
        );
      });
    }

    if (data.settings && existingProfile.settings) {
      const next = { ...existingProfile.settings, ...data.settings };
      sqliteDb
        .prepare(
          `UPDATE profile_settings
           SET is_public = ?, who_can_connect = ?, who_can_message = ?,
               visibility = ?, email_notifications = ?, blocked_users_json = ?, updated_at = ?
           WHERE user_id = ?`
        )
        .run(
          next.isPublic ? 1 : 0,
          next.whoCanConnect,
          next.whoCanMessage,
          next.visibility,
          next.emailNotifications ? 1 : 0,
          JSON.stringify(next.blockedUsers || []),
          nowIso,
          uid
        );
    }

    sqliteDb.exec('COMMIT');
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    console.error('Profile update failed:', err);
    return res.status(500).json({ error: 'Unable to save profile updates.' });
  }

  const user = getAuthUserById(uid);
  const profile = getFullProfileByUserId(uid, true);
  return res.json({ user, profile });
}

router.put('/me', requireAuth, handleProfileUpsert);
router.patch('/me', requireAuth, handleProfileUpsert);

router.post('/avatar', requireAuth, (req: AuthedRequest, res) => {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Avatar upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file.' });
    }
    const savedPath = path.resolve(UPLOADS_DIR, req.file.filename);
    if (!hasValidImageMagicBytes(savedPath, req.file.mimetype)) {
      fs.unlinkSync(savedPath);
      return res.status(400).json({ error: 'Invalid image file signature.' });
    }

    const uid = req.user!.uid;
    const prev = sqliteDb
      .prepare(`SELECT avatar_url FROM profiles WHERE user_id = ?`)
      .get(uid) as { avatar_url: string } | undefined;

    const newUrl = `/uploads/${req.file.filename}`;
    sqliteDb
      .prepare(`UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE user_id = ?`)
      .run(newUrl, new Date().toISOString(), uid);

    deleteLocalUploadIfOwned(prev?.avatar_url);

    return res.status(201).json({
      avatarUrl: newUrl,
      user: getAuthUserById(uid),
      profile: getFullProfileByUserId(uid, true),
    });
  });
});

router.delete('/avatar', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.uid;
  const prev = sqliteDb
    .prepare(`SELECT avatar_url FROM profiles WHERE user_id = ?`)
    .get(uid) as { avatar_url: string } | undefined;

  sqliteDb
    .prepare(`UPDATE profiles SET avatar_url = '', updated_at = ? WHERE user_id = ?`)
    .run(new Date().toISOString(), uid);

  deleteLocalUploadIfOwned(prev?.avatar_url);

  return res.json({
    user: getAuthUserById(uid),
    profile: getFullProfileByUserId(uid, true),
  });
});

router.post('/cover', requireAuth, (req: AuthedRequest, res) => {
  coverUpload.single('cover')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Cover upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file.' });
    }
    const savedPath = path.resolve(UPLOADS_DIR, req.file.filename);
    if (!hasValidImageMagicBytes(savedPath, req.file.mimetype)) {
      fs.unlinkSync(savedPath);
      return res.status(400).json({ error: 'Invalid image file signature.' });
    }

    const uid = req.user!.uid;
    const prev = sqliteDb
      .prepare(`SELECT cover_url FROM profiles WHERE user_id = ?`)
      .get(uid) as { cover_url: string } | undefined;

    const newUrl = `/uploads/${req.file.filename}`;
    sqliteDb
      .prepare(`UPDATE profiles SET cover_url = ?, updated_at = ? WHERE user_id = ?`)
      .run(newUrl, new Date().toISOString(), uid);

    deleteLocalUploadIfOwned(prev?.cover_url);

    return res.status(201).json({
      coverUrl: newUrl,
      profile: getFullProfileByUserId(uid, true),
    });
  });
});

router.delete('/cover', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.uid;
  const prev = sqliteDb
    .prepare(`SELECT cover_url FROM profiles WHERE user_id = ?`)
    .get(uid) as { cover_url: string } | undefined;

  sqliteDb
    .prepare(`UPDATE profiles SET cover_url = '', updated_at = ? WHERE user_id = ?`)
    .run(new Date().toISOString(), uid);

  deleteLocalUploadIfOwned(prev?.cover_url);

  return res.json({
    profile: getFullProfileByUserId(uid, true),
  });
});

router.post('/deactivate', requireAuth, (req: AuthedRequest, res) => {
  if (req.body?.confirm !== 'DEACTIVATE') {
    return res.status(400).json({ error: 'Type DEACTIVATE to confirm account deactivation.' });
  }
  const uid = req.user!.uid;
  const now = Date.now();
  sqliteDb.exec('BEGIN');
  try {
    sqliteDb
      .prepare(`UPDATE auth_users SET status = 'deactivated', updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), uid);
    sqliteDb
      .prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
      .run(now, uid);
    sqliteDb.exec('COMMIT');
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    return res.status(500).json({ error: 'Could not deactivate account.' });
  }
  clearRefreshTokenCookie(res);
  return res.json({ ok: true });
});

router.delete('/me', requireAuth, async (req: AuthedRequest, res) => {
  if (req.body?.confirm !== 'DELETE') {
    return res.status(400).json({ error: 'Type DELETE to confirm permanent account deletion.' });
  }
  const uid = req.user!.uid;
  const userRow = sqliteDb
    .prepare(`SELECT password_hash FROM auth_users WHERE id = ?`)
    .get(uid) as { password_hash: string | null } | undefined;

  if (!userRow) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  if (userRow.password_hash) {
    const pwd = typeof req.body?.password === 'string' ? req.body.password : '';
    const matches = await bcrypt.compare(pwd, userRow.password_hash);
    if (!matches) {
      return res.status(403).json({ error: 'Incorrect password confirmation.' });
    }
  }

  const media = sqliteDb
    .prepare(`SELECT avatar_url, cover_url FROM profiles WHERE user_id = ?`)
    .get(uid) as { avatar_url: string; cover_url: string } | undefined;

  sqliteDb.prepare(`DELETE FROM auth_users WHERE id = ?`).run(uid);
  deleteLocalUploadIfOwned(media?.avatar_url);
  deleteLocalUploadIfOwned(media?.cover_url);
  clearRefreshTokenCookie(res);
  return res.json({ deleted: true });
});

export default router;
