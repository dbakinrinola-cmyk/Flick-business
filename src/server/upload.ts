import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { requireAuth, type AuthedRequest } from './auth.ts';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME_MAP: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_MAP[file.mimetype] || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB limit
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_MAP[file.mimetype]) {
      cb(new Error('Unsupported media format. Allowed: MP4, WebM, MOV, JPG, PNG, WebP.'));
      return;
    }
    cb(null, true);
  },
});

const router = Router();

router.post('/', requireAuth, (req: AuthedRequest, res) => {
  upload.single('media')(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Media upload failed',
      });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No media file provided.' });
    }

    const isVideo = req.file.mimetype.startsWith('video/');
    return res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      mediaType: isVideo ? 'video' : 'image',
      size: req.file.size,
      mimeType: req.file.mimetype,
    });
  });
});

export function resolveSafeUploadPath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(mp4|webm|mov|jpg|jpeg|png|webp)$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export default router;
