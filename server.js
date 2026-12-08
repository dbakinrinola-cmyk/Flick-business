// server.ts
import "dotenv/config";
import cookieParser from "cookie-parser";
import express from "express";
import rateLimit2 from "express-rate-limit";
import fs4 from "fs";
import http from "http";
import path4 from "path";

// src/server/ai.ts
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { Router } from "express";
import { z } from "zod";

// src/server/auth.ts
import crypto from "crypto";
import jwt from "jsonwebtoken";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "digital-runner-r83d0",
  appId: "1:64026007773:web:45dbcbb9a4de9307b5e334",
  apiKey: "AIzaSyCMmrjWEBJFm1pWfeAsP91AGOHWDKK3wSk",
  authDomain: "digital-runner-r83d0.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-flick-54c598c3-674a-49ac-8889-4c21469d0bc4",
  storageBucket: "digital-runner-r83d0.firebasestorage.app",
  messagingSenderId: "64026007773",
  measurementId: "",
  oAuthClientId: "64026007773-b12pnj4ut0tsa1klqm8p0hvj8tbf4nhn.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/server/db.ts
import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
var DATA_DIR = path.resolve(process.cwd(), "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
var DB_PATH = path.join(DATA_DIR, "flick.db");
var sqliteDb = new DatabaseSync(DB_PATH);
sqliteDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS auth_users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    username_lower TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    email_lower TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    account_type TEXT NOT NULL DEFAULT 'Creator',
    role TEXT NOT NULL DEFAULT 'creator',
    email_verified INTEGER NOT NULL DEFAULT 0,
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    google_uid TEXT UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS refresh_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    remember_me INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS email_verifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    headline TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    cover_url TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    industry TEXT NOT NULL DEFAULT 'Technology',
    professional_category TEXT NOT NULL DEFAULT 'Technology',
    account_type TEXT NOT NULL DEFAULT 'Creator',
    languages_json TEXT NOT NULL DEFAULT '[]',
    networking_goals_json TEXT NOT NULL DEFAULT '[]',
    portfolio_links_json TEXT NOT NULL DEFAULT '[]',
    verified INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profile_skills (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS profile_experiences (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    company TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT NOT NULL DEFAULT '',
    is_current INTEGER NOT NULL DEFAULT 0,
    summary TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS profile_educations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    school TEXT NOT NULL,
    degree TEXT NOT NULL,
    field_of_study TEXT NOT NULL DEFAULT '',
    start_year TEXT NOT NULL DEFAULT '',
    end_year TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS profile_certifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    issuer TEXT NOT NULL DEFAULT '',
    issue_year TEXT NOT NULL DEFAULT '',
    credential_url TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS profile_projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Product',
    summary TEXT NOT NULL DEFAULT '',
    tech_stack_json TEXT NOT NULL DEFAULT '[]',
    live_url TEXT NOT NULL DEFAULT '',
    repo_url TEXT NOT NULL DEFAULT '',
    featured INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS profile_settings (
    user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
    is_public INTEGER NOT NULL DEFAULT 1,
    who_can_connect TEXT NOT NULL DEFAULT 'everyone',
    who_can_message TEXT NOT NULL DEFAULT 'anyone',
    visibility TEXT NOT NULL DEFAULT 'searchable',
    email_notifications INTEGER NOT NULL DEFAULT 1,
    blocked_users_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);
  CREATE INDEX IF NOT EXISTS idx_skills_user ON profile_skills(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_exp_user ON profile_experiences(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_edu_user ON profile_educations(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_cert_user ON profile_certifications(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_proj_user ON profile_projects(user_id, sort_order);
`);

// src/server/auth.ts
var RUNTIME_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
var tokenCache = /* @__PURE__ */ new Map();
function signAccessToken(payload) {
  return jwt.sign(
    {
      sub: payload.uid,
      email: payload.email,
      role: payload.role,
      username: payload.username
    },
    RUNTIME_ACCESS_SECRET,
    {
      expiresIn: "15m",
      issuer: "flick-auth",
      audience: "flick-web"
    }
  );
}
function verifyAccessToken(token) {
  const decoded = jwt.verify(token, RUNTIME_ACCESS_SECRET, {
    issuer: "flick-auth",
    audience: "flick-web"
  });
  if (!decoded || typeof decoded.sub !== "string") {
    throw new Error("Invalid access token");
  }
  const row = sqliteDb.prepare(
    `SELECT u.id, u.email, u.email_verified, u.full_name, u.username, u.role, u.status, p.avatar_url
       FROM auth_users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.id = ?`
  ).get(decoded.sub);
  if (!row || row.status !== "active") {
    throw new Error("Account is inactive or no longer exists");
  }
  return {
    uid: row.id,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    displayName: row.full_name,
    photoUrl: row.avatar_url || void 0,
    role: row.role,
    username: row.username,
    authProvider: "jwt"
  };
}
async function verifyFirebaseToken(idToken) {
  if (!idToken || typeof idToken !== "string" || idToken.length > 4096) {
    throw new Error("Invalid authentication token");
  }
  const hash = crypto.createHash("sha256").update(idToken).digest("hex");
  const cached = tokenCache.get(hash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebase_applet_config_default.apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  if (!res.ok) {
    throw new Error("Authentication token could not be verified");
  }
  const data = await res.json();
  const account = data.users?.[0];
  if (!account || !account.localId) {
    throw new Error("No account associated with token");
  }
  const verified = {
    uid: account.localId,
    email: account.email ?? "",
    emailVerified: Boolean(account.emailVerified),
    displayName: account.displayName,
    photoUrl: account.photoUrl,
    role: "creator",
    authProvider: "firebase"
  };
  tokenCache.set(hash, { user: verified, expiresAt: Date.now() + 6e4 });
  return verified;
}
async function resolveBearerUser(header) {
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return verifyAccessToken(token);
  } catch {
    const fbUser = await verifyFirebaseToken(token);
    if (!fbUser.emailVerified) {
      throw new Error("Verified email required.");
    }
    return fbUser;
  }
}
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  try {
    const user = await resolveBearerUser(header);
    if (!user) {
      return res.status(401).json({ error: "Invalid authentication session" });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : "Invalid authentication session"
    });
  }
}
async function optionalAuth(req, _res, next) {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (user) {
      req.user = user;
    }
  } catch {
  }
  next();
}
function requireCookieCsrf(req, res, next) {
  const customHeader = req.get("x-requested-with");
  if (customHeader === "XMLHttpRequest") {
    return next();
  }
  const origin = req.get("origin");
  const host = req.get("x-forwarded-host") || req.get("host");
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return next();
      }
    } catch {
    }
  }
  return res.status(403).json({ error: "Cross-site request blocked." });
}
var REFRESH_COOKIE_NAME = "flick_refresh_token";
function setRefreshTokenCookie(res, rawToken, maxAgeSeconds) {
  const cookie = `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/api/auth; Max-Age=${Math.floor(maxAgeSeconds)}; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append("Set-Cookie", cookie);
}
function clearRefreshTokenCookie(res) {
  const cookie = `${REFRESH_COOKIE_NAME}=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append("Set-Cookie", cookie);
}
function hashToken(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// src/server/ai.ts
var router = Router();
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
var captionSchema = z.object({
  topic: z.string().min(2).max(400),
  category: z.string().min(2).max(60),
  tone: z.enum(["inspiring", "concise", "storytelling", "technical"]).default("inspiring"),
  role: z.string().max(120).optional()
});
router.post("/caption", requireAuth, async (req, res) => {
  const parsed = captionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid caption request", details: parsed.error.flatten() });
  }
  try {
    const ai = getGeminiClient();
    const { topic, category, tone, role } = parsed.data;
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Generate 3 creator-first short-video caption options and 6 relevant professional hashtags for Flick (a professional short-video social network).
Topic/Description: ${topic}
Category: ${category}
Creator Role: ${role || "Creator & Professional"}
Tone: ${tone}
Keep each caption punchy, authentic, and under 220 characters.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            captions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Three distinct short-video caption options."
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Six concise hashtags without spaces (include # prefix)."
            },
            hookTitle: {
              type: Type.STRING,
              description: "One short title under 70 characters."
            }
          },
          required: ["captions", "hashtags", "hookTitle"]
        }
      }
    });
    const data = JSON.parse((response.text ?? "{}").trim());
    return res.json(data);
  } catch (err) {
    console.error("Gemini caption generation error:", err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : "Failed to generate AI caption suggestions"
    });
  }
});
var networkingSchema = z.object({
  action: z.enum([
    "recommend_people",
    "draft_intro",
    "improve_headline",
    "summarize_profile",
    "recommend_opportunities"
  ]),
  userProfile: z.object({
    displayName: z.string().max(80),
    headline: z.string().max(160).optional(),
    industry: z.string().max(80).optional(),
    skills: z.array(z.string().max(50)).max(20).optional(),
    networkingGoals: z.array(z.string().max(60)).max(10).optional()
  }),
  targetProfile: z.object({
    uid: z.string().max(128).optional(),
    displayName: z.string().max(80),
    headline: z.string().max(160).optional(),
    bio: z.string().max(800).optional(),
    industry: z.string().max(80).optional(),
    skills: z.array(z.string().max(50)).max(20).optional(),
    networkingGoals: z.array(z.string().max(60)).max(10).optional()
  }).optional(),
  candidates: z.array(
    z.object({
      uid: z.string().max(128),
      displayName: z.string().max(80),
      headline: z.string().max(160).optional(),
      industry: z.string().max(80).optional(),
      skills: z.array(z.string().max(50)).max(20).optional(),
      networkingGoals: z.array(z.string().max(60)).max(10).optional()
    })
  ).max(25).optional(),
  opportunities: z.array(
    z.object({
      id: z.string().max(128),
      title: z.string().max(140),
      company: z.string().max(100),
      type: z.string().max(40),
      skills: z.array(z.string().max(50)).max(12).optional()
    })
  ).max(25).optional(),
  customPrompt: z.string().max(400).optional()
});
router.post("/networking", requireAuth, async (req, res) => {
  const parsed = networkingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid assistant request", details: parsed.error.flatten() });
  }
  try {
    const ai = getGeminiClient();
    const { action, userProfile, targetProfile, candidates, opportunities, customPrompt } = parsed.data;
    let prompt = "";
    if (action === "recommend_people") {
      prompt = `You are Flick's AI Networking Assistant. Help this creator build meaningful professional connections. Never claim to send anything automatically.
Current user: ${JSON.stringify(userProfile)}
Candidate creators: ${JSON.stringify(candidates || [])}
Additional context: ${customPrompt || "Find high-signal collaborators, mentors, or co-founders."}
Recommend up to 4 people from the candidate list, explaining why each is a strong match and suggesting a specific conversation starter.`;
    } else if (action === "draft_intro") {
      prompt = `You are Flick's AI Networking Assistant. Draft 2 thoughtful, concise "Why connect?" messages (under 240 chars each) that the user can review and edit before sending.
Sender: ${JSON.stringify(userProfile)}
Recipient: ${JSON.stringify(targetProfile || {})}
Extra context: ${customPrompt || "Interested in connecting around shared work."}`;
    } else if (action === "improve_headline") {
      prompt = `You are Flick's AI Networking Assistant. Suggest 3 stronger, clearer professional headlines for this creator on Flick (each under 110 characters, crisp and authentic, no buzzword fluff).
Profile: ${JSON.stringify(userProfile)}
Focus: ${customPrompt || "Highlight craft, impact, and collaboration openness."}`;
    } else if (action === "summarize_profile") {
      prompt = `You are Flick's AI Networking Assistant. Summarize this creator's profile in 3 concise highlights and suggest 2 ways someone could collaborate with them.
Profile: ${JSON.stringify(targetProfile || userProfile)}`;
    } else {
      prompt = `You are Flick's AI Networking Assistant. Recommend the top 3 matching opportunities from the list below for this user and explain why.
User: ${JSON.stringify(userProfile)}
Opportunities: ${JSON.stringify(opportunities || [])}
Focus: ${customPrompt || "Best career and collaboration fit."}`;
    }
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        systemInstruction: "Be warm, crisp, specific, and practical. Never invent candidate IDs that were not provided. Never imply an action was sent automatically\u2014always remind the user they are in control.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: "Concise 1-2 sentence overview."
            },
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING, description: "Optional referenced user/opportunity ID if applicable." },
                  title: { type: Type.STRING, description: "Option title, person name, or highlight." },
                  detail: { type: Type.STRING, description: "Specific reason, headline, or draft text." },
                  draftMessage: { type: Type.STRING, description: "Ready-to-edit outreach note if applicable." }
                },
                required: ["title", "detail"]
              }
            }
          },
          required: ["summary", "suggestions"]
        }
      }
    });
    const data = JSON.parse((response.text ?? "{}").trim());
    return res.json(data);
  } catch (err) {
    console.error("Gemini networking assistant error:", err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : "AI Networking Assistant request failed"
    });
  }
});
var ai_default = router;

// src/server/authRoutes.ts
import bcrypt from "bcryptjs";
import crypto3 from "crypto";
import { Router as Router2 } from "express";
import rateLimit from "express-rate-limit";
import { z as z2 } from "zod";

// src/server/mailer.ts
function getAppBaseUrl() {
  const raw = (process.env.APP_URL || "").trim();
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}
async function sendTransactionalEmail(params) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return { sent: false, configured: false };
  }
  const from = (process.env.EMAIL_FROM || "Flick <onboarding@resend.dev>").trim();
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text
      })
    });
    return { sent: res.ok, configured: true };
  } catch {
    return { sent: false, configured: true };
  }
}
async function sendVerificationEmail(to, fullName, rawToken) {
  const url = `${getAppBaseUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;
  return sendTransactionalEmail({
    to,
    subject: "Verify your Flick account",
    text: `Hi ${fullName}, verify your Flick email by visiting: ${url} (expires in 24 hours).`,
    html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 12px;">Welcome to Flick, ${escapeHtml(fullName)}</h2>
      <p style="color:#475569;line-height:1.5;">Confirm your email address to activate all creator and networking features. This link expires in 24 hours.</p>
      <p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="background:#ea580c;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;">Verify Email Address</a></p>
    </div>`
  });
}
async function sendPasswordResetEmail(to, fullName, rawToken) {
  const url = `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
  return sendTransactionalEmail({
    to,
    subject: "Reset your Flick password",
    text: `Hi ${fullName}, reset your Flick password using this single-use link (expires in 30 minutes): ${url}`,
    html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 12px;">Reset your Flick password</h2>
      <p style="color:#475569;line-height:1.5;">We received a password reset request for your Flick account. This single-use link expires in 30 minutes.</p>
      <p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="background:#ea580c;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;">Choose New Password</a></p>
      <p style="color:#64748b;font-size:12px;">If you did not request this, you can safely ignore this message.</p>
    </div>`
  });
}
function escapeHtml(val) {
  return val.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// src/server/profileStore.ts
import crypto2 from "crypto";
function safeJsonArray(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function getAuthUserById(userId) {
  const row = sqliteDb.prepare(
    `SELECT u.id, u.full_name, u.username, u.email, u.account_type, u.role,
              u.email_verified, u.onboarding_completed, u.status, p.avatar_url
       FROM auth_users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.id = ?`
  ).get(userId);
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    email: row.email,
    accountType: row.account_type,
    role: row.role,
    emailVerified: Boolean(row.email_verified),
    onboardingCompleted: Boolean(row.onboarding_completed),
    status: row.status,
    avatarUrl: row.avatar_url || ""
  };
}
function getFullProfileByUserId(userId, includeSettings) {
  const prof = sqliteDb.prepare(`SELECT * FROM profiles WHERE user_id = ?`).get(userId);
  if (!prof) return null;
  const skills = sqliteDb.prepare(`SELECT id, name FROM profile_skills WHERE user_id = ? ORDER BY sort_order ASC`).all(userId).map((s) => ({ id: s.id, name: s.name }));
  const experiences = sqliteDb.prepare(
    `SELECT id, role, company, location, start_date, end_date, is_current, summary
         FROM profile_experiences WHERE user_id = ? ORDER BY sort_order ASC`
  ).all(userId).map((e) => ({
    id: e.id,
    role: e.role,
    company: e.company,
    location: e.location,
    startDate: e.start_date,
    endDate: e.end_date,
    isCurrent: Boolean(e.is_current),
    summary: e.summary
  }));
  const educations = sqliteDb.prepare(
    `SELECT id, school, degree, field_of_study, start_year, end_year
         FROM profile_educations WHERE user_id = ? ORDER BY sort_order ASC`
  ).all(userId).map((ed) => ({
    id: ed.id,
    school: ed.school,
    degree: ed.degree,
    fieldOfStudy: ed.field_of_study,
    startYear: ed.start_year,
    endYear: ed.end_year
  }));
  const certifications = sqliteDb.prepare(
    `SELECT id, name, issuer, issue_year, credential_url
         FROM profile_certifications WHERE user_id = ? ORDER BY sort_order ASC`
  ).all(userId).map((c) => ({
    id: c.id,
    name: c.name,
    issuer: c.issuer,
    issueYear: c.issue_year,
    credentialUrl: c.credential_url
  }));
  const projects = sqliteDb.prepare(
    `SELECT id, title, category, summary, tech_stack_json, live_url, repo_url, featured
         FROM profile_projects WHERE user_id = ? ORDER BY sort_order ASC`
  ).all(userId).map((pr) => ({
    id: pr.id,
    title: pr.title,
    category: pr.category,
    summary: pr.summary,
    techStack: safeJsonArray(pr.tech_stack_json),
    liveUrl: pr.live_url,
    repoUrl: pr.repo_url,
    featured: Boolean(pr.featured)
  }));
  let settings;
  if (includeSettings) {
    const s = sqliteDb.prepare(`SELECT * FROM profile_settings WHERE user_id = ?`).get(userId);
    settings = s ? {
      isPublic: Boolean(s.is_public),
      whoCanConnect: s.who_can_connect,
      whoCanMessage: s.who_can_message,
      visibility: s.visibility,
      emailNotifications: Boolean(s.email_notifications),
      blockedUsers: safeJsonArray(s.blocked_users_json)
    } : {
      isPublic: true,
      whoCanConnect: "everyone",
      whoCanMessage: "anyone",
      visibility: "searchable",
      emailNotifications: true,
      blockedUsers: []
    };
  }
  return {
    userId: prof.user_id,
    fullName: prof.full_name,
    username: prof.username,
    headline: prof.headline,
    bio: prof.bio,
    avatarUrl: prof.avatar_url,
    coverUrl: prof.cover_url,
    location: prof.location,
    website: prof.website,
    industry: prof.industry,
    professionalCategory: prof.professional_category,
    accountType: prof.account_type,
    languages: safeJsonArray(prof.languages_json),
    networkingGoals: safeJsonArray(prof.networking_goals_json),
    portfolioLinks: safeJsonArray(prof.portfolio_links_json),
    verified: Boolean(prof.verified),
    skills,
    experiences,
    educations,
    certifications,
    projects,
    ...settings ? { settings } : {},
    updatedAt: prof.updated_at
  };
}
function createDefaultProfileRecords(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  sqliteDb.prepare(
    `INSERT INTO profiles (
        user_id, full_name, username, headline, bio, avatar_url, cover_url,
        location, website, industry, professional_category, account_type,
        languages_json, networking_goals_json, portfolio_links_json, verified, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId,
    params.fullName,
    params.username,
    `${params.accountType} on Flick`,
    "Every new creator has a chance. Building ideas, sharing work, and growing meaningful collaborations.",
    params.avatarUrl || "",
    "/src/assets/images/profile_cover_futuristic_1796469321353.jpg",
    "Global",
    "",
    "Technology",
    "Technology",
    params.accountType,
    JSON.stringify(["English"]),
    JSON.stringify(["Collaborate on projects", "Build a professional community"]),
    JSON.stringify([]),
    0,
    now
  );
  sqliteDb.prepare(
    `INSERT INTO profile_settings (
        user_id, is_public, who_can_connect, who_can_message,
        visibility, email_notifications, blocked_users_json, updated_at
      ) VALUES (?, 1, 'everyone', 'anyone', 'searchable', 1, '[]', ?)`
  ).run(params.userId, now);
  sqliteDb.prepare(`INSERT INTO profile_skills (id, user_id, name, sort_order) VALUES (?, ?, ?, ?)`).run(crypto2.randomUUID(), params.userId, "Storytelling", 0);
}

// src/server/authRoutes.ts
var router2 = Router2();
var authStrictLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please try again in a few minutes." }
});
var RESERVED_USERNAMES = /* @__PURE__ */ new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "flick",
  "support",
  "help",
  "login",
  "signup",
  "register",
  "onboarding",
  "forgot-password",
  "reset-password",
  "verify-email",
  "profile",
  "discover",
  "create",
  "connect",
  "opportunities",
  "api",
  "me"
]);
var USERNAME_REGEX = /^[a-zA-Z0-9._]{3,30}$/;
var strongPasswordSchema = z2.string().min(8, "Password must be at least 8 characters long").max(128, "Password must be under 128 characters").regex(/[A-Z]/, "Password must include at least one uppercase letter").regex(/[a-z]/, "Password must include at least one lowercase letter").regex(/[0-9]/, "Password must include at least one number");
var registerSchema = z2.object({
  fullName: z2.string().trim().min(2, "Full name is required").max(80),
  username: z2.string().trim().regex(USERNAME_REGEX, "Username must be 3\u201330 characters using letters, numbers, dots, or underscores"),
  email: z2.string().trim().email("Enter a valid email address").max(254),
  password: strongPasswordSchema,
  confirmPassword: z2.string(),
  accountType: z2.enum(["Creator", "Professional", "Business", "Student"]).default("Creator"),
  acceptTerms: z2.literal(true, { error: "You must agree to the Terms and Privacy Policy" })
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
});
var loginSchema = z2.object({
  identifier: z2.string().trim().min(2, "Enter your email or username").max(254),
  password: z2.string().min(1, "Password is required").max(128),
  rememberMe: z2.boolean().optional().default(false),
  reactivate: z2.boolean().optional().default(false)
});
var forgotSchema = z2.object({
  email: z2.string().trim().email("Enter a valid email address").max(254)
});
var resetSchema = z2.object({
  token: z2.string().trim().min(16, "Invalid reset token").max(256),
  password: strongPasswordSchema,
  confirmPassword: z2.string()
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
});
function issueSessionForUser(userId, rememberMe, res) {
  const user = getAuthUserById(userId);
  if (!user) throw new Error("User record not found");
  const accessToken = signAccessToken({
    uid: user.id,
    email: user.email,
    role: user.role,
    username: user.username
  });
  const rawRefresh = crypto3.randomBytes(32).toString("hex");
  const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const now = Date.now();
  const expiresAt = now + maxAgeSeconds * 1e3;
  sqliteDb.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, remember_me, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto3.randomUUID(), user.id, hashToken(rawRefresh), rememberMe ? 1 : 0, expiresAt, now);
  setRefreshTokenCookie(res, rawRefresh, maxAgeSeconds);
  return { accessToken };
}
function makeUniqueUsername(seed) {
  const cleaned = seed.toLowerCase().replace(/[^a-z0-9._]/g, "").replace(/^[._]+|[._]+$/g, "").slice(0, 20);
  const base = cleaned.length >= 3 ? cleaned : "flickcreator";
  let candidate = base;
  let suffix = 1;
  while (RESERVED_USERNAMES.has(candidate.toLowerCase()) || sqliteDb.prepare(`SELECT 1 FROM auth_users WHERE username_lower = ?`).get(candidate.toLowerCase())) {
    candidate = `${base.slice(0, 22)}${suffix}`;
    suffix++;
  }
  return candidate;
}
router2.get("/check-username", (req, res) => {
  const raw = String(req.query.username || "").trim();
  if (!USERNAME_REGEX.test(raw)) {
    return res.json({
      available: false,
      reason: "Use 3\u201330 letters, numbers, dots, or underscores."
    });
  }
  const lower = raw.toLowerCase();
  if (RESERVED_USERNAMES.has(lower)) {
    return res.json({ available: false, reason: "This username is reserved." });
  }
  const existing = sqliteDb.prepare(`SELECT id FROM auth_users WHERE username_lower = ?`).get(lower);
  return res.json({
    available: !existing,
    reason: existing ? "That username is already taken." : void 0
  });
});
router2.post("/register", authStrictLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue?.message || "Please check your registration details.",
      fieldErrors: parsed.error.flatten().fieldErrors
    });
  }
  const { fullName, username, email, password, accountType } = parsed.data;
  const usernameLower = username.toLowerCase();
  const emailLower = email.toLowerCase();
  if (RESERVED_USERNAMES.has(usernameLower)) {
    return res.status(400).json({ error: "This username is reserved. Please choose another." });
  }
  const dupEmail = sqliteDb.prepare(`SELECT 1 FROM auth_users WHERE email_lower = ?`).get(emailLower);
  if (dupEmail) {
    return res.status(409).json({ error: "An account with this email address already exists." });
  }
  const dupUsername = sqliteDb.prepare(`SELECT 1 FROM auth_users WHERE username_lower = ?`).get(usernameLower);
  if (dupUsername) {
    return res.status(409).json({ error: "That username is already taken. Please try another." });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const userId = `usr_${crypto3.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb.prepare(
      `INSERT INTO auth_users (
          id, full_name, username, username_lower, email, email_lower,
          password_hash, account_type, role, email_verified, onboarding_completed,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'creator', 0, 0, 'active', ?, ?)`
    ).run(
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
      accountType
    });
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    console.error("Registration transaction failed:", err);
    return res.status(500).json({ error: "Unable to create account right now. Please try again." });
  }
  const rawVerifyToken = crypto3.randomBytes(32).toString("hex");
  const nowMs = Date.now();
  sqliteDb.prepare(
    `INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
  ).run(
    crypto3.randomUUID(),
    userId,
    hashToken(rawVerifyToken),
    nowMs + 24 * 60 * 60 * 1e3,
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
    emailProviderConfigured: mailResult.configured
  });
});
router2.post("/login", authStrictLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid credentials" });
  }
  const { identifier, password, rememberMe, reactivate } = parsed.data;
  const normalized = identifier.toLowerCase();
  const row = sqliteDb.prepare(
    `SELECT id, password_hash, status
       FROM auth_users
       WHERE email_lower = ? OR username_lower = ?`
  ).get(normalized, normalized);
  if (!row || !row.password_hash) {
    return res.status(401).json({ error: "Invalid email/username or password." });
  }
  const validPassword = await bcrypt.compare(password, row.password_hash);
  if (!validPassword) {
    return res.status(401).json({ error: "Invalid email/username or password." });
  }
  if (row.status === "deactivated") {
    if (!reactivate) {
      return res.status(403).json({
        error: "This account is currently deactivated. Confirm reactivation to sign back in.",
        code: "ACCOUNT_DEACTIVATED"
      });
    }
    sqliteDb.prepare(`UPDATE auth_users SET status = 'active', updated_at = ? WHERE id = ?`).run((/* @__PURE__ */ new Date()).toISOString(), row.id);
  }
  const { accessToken } = issueSessionForUser(row.id, rememberMe, res);
  const user = getAuthUserById(row.id);
  const profile = getFullProfileByUserId(row.id, true);
  return res.json({ accessToken, user, profile });
});
router2.post("/google", async (req, res) => {
  const header = req.headers.authorization;
  const idToken = (header?.startsWith("Bearer ") ? header.slice(7).trim() : "") || (typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "");
  if (!idToken) {
    return res.status(401).json({ error: "Google verification token is required." });
  }
  try {
    const fbUser = await verifyFirebaseToken(idToken);
    if (!fbUser.email || !fbUser.emailVerified) {
      return res.status(403).json({ error: "Verified Google email is required." });
    }
    const emailLower = fbUser.email.toLowerCase();
    const isBootstrapAdmin = emailLower === "adeolaoshoakinrinola555@gmail.com";
    let existing = sqliteDb.prepare(`SELECT id, status FROM auth_users WHERE google_uid = ? OR email_lower = ?`).get(fbUser.uid, emailLower);
    let userId;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (!existing) {
      userId = fbUser.uid;
      const fullName = fbUser.displayName?.trim() || "Flick Creator";
      const username = makeUniqueUsername(fullName);
      sqliteDb.exec("BEGIN");
      try {
        sqliteDb.prepare(
          `INSERT INTO auth_users (
              id, full_name, username, username_lower, email, email_lower,
              password_hash, account_type, role, email_verified, onboarding_completed,
              status, google_uid, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'Creator', ?, 1, 1, 'active', ?, ?, ?)`
        ).run(
          userId,
          fullName,
          username,
          username.toLowerCase(),
          fbUser.email,
          emailLower,
          isBootstrapAdmin ? "admin" : "creator",
          fbUser.uid,
          nowIso,
          nowIso
        );
        createDefaultProfileRecords({
          userId,
          fullName,
          username,
          accountType: "Creator",
          avatarUrl: fbUser.photoUrl || ""
        });
        sqliteDb.exec("COMMIT");
      } catch (err) {
        sqliteDb.exec("ROLLBACK");
        throw err;
      }
    } else {
      userId = existing.id;
      sqliteDb.prepare(
        `UPDATE auth_users
           SET google_uid = ?, email_verified = 1, status = 'active',
               role = CASE WHEN ? = 1 THEN 'admin' ELSE role END,
               updated_at = ?
           WHERE id = ?`
      ).run(fbUser.uid, isBootstrapAdmin ? 1 : 0, nowIso, userId);
    }
    const { accessToken } = issueSessionForUser(userId, true, res);
    const user = getAuthUserById(userId);
    const profile = getFullProfileByUserId(userId, true);
    return res.json({ accessToken, user, profile });
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : "Google sign-in verification failed."
    });
  }
});
router2.post("/refresh", requireCookieCsrf, (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== "string") {
    return res.status(401).json({ error: "No active session cookie." });
  }
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const row = sqliteDb.prepare(
    `SELECT rt.id, rt.user_id, rt.remember_me, rt.expires_at, rt.revoked_at, u.status
       FROM refresh_tokens rt
       JOIN auth_users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?`
  ).get(tokenHash);
  if (!row || row.revoked_at !== null || row.expires_at <= now || row.status !== "active") {
    clearRefreshTokenCookie(res);
    return res.status(401).json({ error: "Session expired or revoked. Please sign in again." });
  }
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?`).run(now, row.id);
    const { accessToken } = issueSessionForUser(row.user_id, Boolean(row.remember_me), res);
    sqliteDb.exec("COMMIT");
    const user = getAuthUserById(row.user_id);
    const profile = getFullProfileByUserId(row.user_id, true);
    return res.json({ accessToken, user, profile });
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    clearRefreshTokenCookie(res);
    return res.status(500).json({ error: "Could not refresh session." });
  }
});
router2.post("/logout", requireCookieCsrf, (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (rawToken && typeof rawToken === "string") {
    sqliteDb.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL`).run(Date.now(), hashToken(rawToken));
  }
  clearRefreshTokenCookie(res);
  return res.json({ ok: true });
});
router2.get("/me", requireAuth, (req, res) => {
  const uid = req.user.uid;
  const user = getAuthUserById(uid);
  const profile = getFullProfileByUserId(uid, true);
  if (!user) {
    return res.json({
      user: {
        id: uid,
        fullName: req.user.displayName || "Flick Creator",
        username: req.user.username || uid.slice(0, 12),
        email: req.user.email,
        accountType: "Creator",
        role: req.user.role || "creator",
        emailVerified: req.user.emailVerified,
        onboardingCompleted: true,
        status: "active",
        avatarUrl: req.user.photoUrl || ""
      },
      profile: null
    });
  }
  return res.json({ user, profile });
});
router2.post("/verify-email", authStrictLimiter, (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (!token || token.length < 16 || token.length > 256) {
    return res.status(400).json({ error: "Invalid verification token." });
  }
  const tokenHash = hashToken(token);
  const now = Date.now();
  const row = sqliteDb.prepare(
    `SELECT id, user_id, expires_at, used_at
       FROM email_verifications
       WHERE token_hash = ?`
  ).get(tokenHash);
  if (!row || row.used_at !== null || row.expires_at <= now) {
    return res.status(400).json({ error: "Verification link is invalid or has expired." });
  }
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb.prepare(`UPDATE email_verifications SET used_at = ? WHERE id = ?`).run(now, row.id);
    sqliteDb.prepare(`UPDATE auth_users SET email_verified = 1, updated_at = ? WHERE id = ?`).run((/* @__PURE__ */ new Date()).toISOString(), row.user_id);
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    return res.status(500).json({ error: "Verification failed." });
  }
  return res.json({ verified: true, message: "Your email address has been verified." });
});
router2.post("/resend-verification", authStrictLimiter, requireAuth, async (req, res) => {
  const user = getAuthUserById(req.user.uid);
  if (!user) {
    return res.status(404).json({ error: "User account not found." });
  }
  if (user.emailVerified) {
    return res.json({ alreadyVerified: true, message: "Your email is already verified." });
  }
  const rawToken = crypto3.randomBytes(32).toString("hex");
  const now = Date.now();
  sqliteDb.prepare(`UPDATE email_verifications SET used_at = ? WHERE user_id = ? AND used_at IS NULL`).run(now, user.id);
  sqliteDb.prepare(
    `INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
  ).run(crypto3.randomUUID(), user.id, hashToken(rawToken), now + 24 * 60 * 60 * 1e3, now);
  const mailResult = await sendVerificationEmail(user.email, user.fullName, rawToken);
  return res.json({
    sent: mailResult.sent,
    emailProviderConfigured: mailResult.configured,
    message: mailResult.sent ? "A fresh verification email has been sent." : "Verification request recorded. Configure RESEND_API_KEY in Secrets to dispatch outbound email."
  });
});
router2.post("/forgot-password", authStrictLimiter, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid email address" });
  }
  const emailLower = parsed.data.email.toLowerCase();
  const user = sqliteDb.prepare(`SELECT id, email, full_name, status FROM auth_users WHERE email_lower = ?`).get(emailLower);
  let configured = Boolean(process.env.RESEND_API_KEY?.trim());
  if (user && user.status === "active") {
    const rawResetToken = crypto3.randomBytes(32).toString("hex");
    const now = Date.now();
    sqliteDb.prepare(`UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL`).run(now, user.id);
    sqliteDb.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
    ).run(crypto3.randomUUID(), user.id, hashToken(rawResetToken), now + 30 * 60 * 1e3, now);
    const mailRes = await sendPasswordResetEmail(user.email, user.full_name, rawResetToken);
    configured = mailRes.configured;
  }
  return res.json({
    message: "If an account exists for that email, a single-use password reset link has been sent.",
    emailProviderConfigured: configured
  });
});
router2.post("/reset-password", authStrictLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid password reset submission.",
      fieldErrors: parsed.error.flatten().fieldErrors
    });
  }
  const { token, password } = parsed.data;
  const tokenHash = hashToken(token);
  const now = Date.now();
  const row = sqliteDb.prepare(
    `SELECT id, user_id, expires_at, used_at
       FROM password_resets
       WHERE token_hash = ?`
  ).get(tokenHash);
  if (!row || row.used_at !== null || row.expires_at <= now) {
    return res.status(400).json({ error: "This password reset link is invalid or has expired." });
  }
  const newHash = await bcrypt.hash(password, 12);
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb.prepare(`UPDATE password_resets SET used_at = ? WHERE id = ?`).run(now, row.id);
    sqliteDb.prepare(`UPDATE auth_users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(newHash, (/* @__PURE__ */ new Date()).toISOString(), row.user_id);
    sqliteDb.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`).run(now, row.user_id);
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    return res.status(500).json({ error: "Could not update password. Please try again." });
  }
  clearRefreshTokenCookie(res);
  return res.json({ ok: true, message: "Password updated successfully. You can now log in." });
});
var authRoutes_default = router2;

// src/server/profileRoutes.ts
import bcrypt2 from "bcryptjs";
import crypto5 from "crypto";
import { Router as Router4 } from "express";
import fs3 from "fs";
import multer2 from "multer";
import path3 from "path";
import { z as z3 } from "zod";

// src/server/upload.ts
import crypto4 from "crypto";
import { Router as Router3 } from "express";
import fs2 from "fs";
import multer from "multer";
import path2 from "path";
var UPLOADS_DIR = path2.resolve(process.cwd(), "uploads");
fs2.mkdirSync(UPLOADS_DIR, { recursive: true });
var ALLOWED_MIME_MAP = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};
var storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_MAP[file.mimetype] || ".bin";
    cb(null, `${crypto4.randomUUID()}${ext}`);
  }
});
var upload = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024,
    // 25 MB limit
    files: 1
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_MAP[file.mimetype]) {
      cb(new Error("Unsupported media format. Allowed: MP4, WebM, MOV, JPG, PNG, WebP."));
      return;
    }
    cb(null, true);
  }
});
var router3 = Router3();
router3.post("/", requireAuth, (req, res) => {
  upload.single("media")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : "Media upload failed"
      });
    }
    if (!req.file) {
      return res.status(400).json({ error: "No media file provided." });
    }
    const isVideo = req.file.mimetype.startsWith("video/");
    return res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      mediaType: isVideo ? "video" : "image",
      size: req.file.size,
      mimeType: req.file.mimetype
    });
  });
});
function resolveSafeUploadPath(filename) {
  if (!/^[a-zA-Z0-9_-]+\.(mp4|webm|mov|jpg|jpeg|png|webp)$/.test(filename)) {
    return null;
  }
  const resolved = path2.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path2.sep)) {
    return null;
  }
  return resolved;
}
var upload_default = router3;

// src/server/profileRoutes.ts
var router4 = Router4();
var ALLOWED_IMAGE_MIMES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};
function hasValidImageMagicBytes(filePath, mimeType) {
  try {
    const fd = fs3.openSync(filePath, "r");
    const buf = Buffer.alloc(12);
    fs3.readSync(fd, buf, 0, 12, 0);
    fs3.closeSync(fd);
    if (mimeType === "image/jpeg") {
      return buf[0] === 255 && buf[1] === 216 && buf[2] === 255;
    }
    if (mimeType === "image/png") {
      return buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71;
    }
    if (mimeType === "image/webp") {
      return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    }
    return false;
  } catch {
    return false;
  }
}
function makeImageUploader(maxBytes) {
  return multer2({
    storage: multer2.diskStorage({
      destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
      filename: (_req, file, cb) => {
        const ext = ALLOWED_IMAGE_MIMES[file.mimetype] || ".jpg";
        cb(null, `${crypto5.randomUUID()}${ext}`);
      }
    }),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_IMAGE_MIMES[file.mimetype]) {
        cb(new Error("Unsupported image format. Please use JPG, PNG, or WebP."));
        return;
      }
      cb(null, true);
    }
  });
}
var avatarUpload = makeImageUploader(5 * 1024 * 1024);
var coverUpload = makeImageUploader(10 * 1024 * 1024);
function deleteLocalUploadIfOwned(urlPath) {
  if (!urlPath || !urlPath.startsWith("/uploads/")) return;
  const filename = urlPath.slice("/uploads/".length);
  const resolved = resolveSafeUploadPath(filename);
  if (resolved && fs3.existsSync(resolved)) {
    try {
      fs3.unlinkSync(resolved);
    } catch {
    }
  }
}
function safeHttpUrl(val) {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
var safeUrlSchema = z3.string().trim().max(300).refine(safeHttpUrl, "Links must start with http:// or https://");
var profileUpdateSchema = z3.object({
  fullName: z3.string().trim().min(2, "Full name must be at least 2 characters").max(80).optional(),
  username: z3.string().trim().regex(/^[a-zA-Z0-9._]{3,30}$/, "Username must be 3\u201330 letters, numbers, dots, or underscores").optional(),
  headline: z3.string().trim().max(160).optional(),
  bio: z3.string().trim().max(1e3).optional(),
  location: z3.string().trim().max(100).optional(),
  website: safeUrlSchema.optional(),
  industry: z3.string().trim().max(80).optional(),
  professionalCategory: z3.string().trim().max(80).optional(),
  accountType: z3.enum(["Creator", "Professional", "Business", "Student"]).optional(),
  languages: z3.array(z3.string().trim().min(1).max(40)).max(15).optional(),
  networkingGoals: z3.array(z3.string().trim().min(1).max(80)).max(10).optional(),
  portfolioLinks: z3.array(safeUrlSchema).max(10).optional(),
  onboardingCompleted: z3.boolean().optional(),
  skills: z3.array(
    z3.object({
      id: z3.string().max(64).optional(),
      name: z3.string().trim().min(1).max(50)
    })
  ).max(25).optional(),
  experiences: z3.array(
    z3.object({
      id: z3.string().max(64).optional(),
      role: z3.string().trim().min(1).max(100),
      company: z3.string().trim().min(1).max(100),
      location: z3.string().trim().max(100).optional().default(""),
      startDate: z3.string().trim().max(40).optional().default(""),
      endDate: z3.string().trim().max(40).optional().default(""),
      isCurrent: z3.boolean().optional().default(false),
      summary: z3.string().trim().max(600).optional().default("")
    })
  ).max(20).optional(),
  educations: z3.array(
    z3.object({
      id: z3.string().max(64).optional(),
      school: z3.string().trim().min(1).max(120),
      degree: z3.string().trim().min(1).max(120),
      fieldOfStudy: z3.string().trim().max(120).optional().default(""),
      startYear: z3.string().trim().max(20).optional().default(""),
      endYear: z3.string().trim().max(20).optional().default("")
    })
  ).max(15).optional(),
  certifications: z3.array(
    z3.object({
      id: z3.string().max(64).optional(),
      name: z3.string().trim().min(1).max(120),
      issuer: z3.string().trim().max(120).optional().default(""),
      issueYear: z3.string().trim().max(20).optional().default(""),
      credentialUrl: safeUrlSchema.optional().default("")
    })
  ).max(20).optional(),
  projects: z3.array(
    z3.object({
      id: z3.string().max(64).optional(),
      title: z3.string().trim().min(1).max(120),
      category: z3.string().trim().max(60).optional().default("Product"),
      summary: z3.string().trim().max(600).optional().default(""),
      techStack: z3.array(z3.string().trim().max(40)).max(12).optional().default([]),
      liveUrl: safeUrlSchema.optional().default(""),
      repoUrl: safeUrlSchema.optional().default(""),
      featured: z3.boolean().optional().default(true)
    })
  ).max(20).optional(),
  settings: z3.object({
    isPublic: z3.boolean().optional(),
    whoCanConnect: z3.enum(["everyone", "verified", "mutual"]).optional(),
    whoCanMessage: z3.enum(["anyone", "connections", "nobody"]).optional(),
    visibility: z3.enum(["searchable", "followers", "hidden"]).optional(),
    emailNotifications: z3.boolean().optional(),
    blockedUsers: z3.array(z3.string().trim().min(1).max(80)).max(100).optional()
  }).optional()
});
router4.get("/me", requireAuth, (req, res) => {
  const uid = req.user.uid;
  const user = getAuthUserById(uid);
  const profile = getFullProfileByUserId(uid, true);
  if (!profile) {
    return res.status(404).json({ error: "Profile not initialized yet." });
  }
  return res.json({ user, profile });
});
router4.get("/:username", optionalAuth, (req, res) => {
  const key = String(req.params.username || "").trim();
  if (!key || key.length > 128) {
    return res.status(400).json({ error: "Invalid profile identifier." });
  }
  const targetRow = sqliteDb.prepare(
    `SELECT u.id, u.status, ps.is_public, ps.visibility, ps.blocked_users_json
       FROM auth_users u
       LEFT JOIN profile_settings ps ON ps.user_id = u.id
       WHERE u.username_lower = ? OR u.id = ?`
  ).get(key.toLowerCase(), key);
  if (!targetRow || targetRow.status !== "active") {
    return res.status(404).json({ error: "Profile not found." });
  }
  const isOwner = req.user?.uid === targetRow.id;
  const isAdmin = req.user?.role === "admin";
  if (!isOwner && !isAdmin) {
    let blockedList = [];
    try {
      blockedList = JSON.parse(targetRow.blocked_users_json || "[]");
    } catch {
      blockedList = [];
    }
    if (req.user?.username && blockedList.includes(req.user.username) || req.user?.uid && blockedList.includes(req.user.uid)) {
      return res.status(403).json({ error: "This profile is unavailable." });
    }
    if (targetRow.is_public === 0 || targetRow.visibility === "hidden") {
      const base = getFullProfileByUserId(targetRow.id, false);
      return res.json({
        profile: base ? {
          userId: base.userId,
          fullName: base.fullName,
          username: base.username,
          headline: "Private Flick Profile",
          bio: "",
          avatarUrl: base.avatarUrl,
          coverUrl: "",
          location: "",
          website: "",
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
          isPrivateRestricted: true
        } : null
      });
    }
  }
  const profile = getFullProfileByUserId(targetRow.id, isOwner);
  return res.json({ profile });
});
function handleProfileUpsert(req, res) {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || "Validation failed.",
      fieldErrors: parsed.error.flatten().fieldErrors
    });
  }
  const uid = req.user.uid;
  const data = parsed.data;
  const existingProfile = getFullProfileByUserId(uid, true);
  if (!existingProfile) {
    return res.status(404).json({ error: "Profile record not found." });
  }
  if (data.username && data.username.toLowerCase() !== existingProfile.username.toLowerCase()) {
    const dup = sqliteDb.prepare(`SELECT id FROM auth_users WHERE username_lower = ? AND id != ?`).get(data.username.toLowerCase(), uid);
    if (dup) {
      return res.status(409).json({ error: "That username is already taken." });
    }
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  sqliteDb.exec("BEGIN");
  try {
    if (data.fullName || data.username || data.accountType || data.onboardingCompleted !== void 0) {
      const nextFullName = data.fullName ?? existingProfile.fullName;
      const nextUsername = data.username ?? existingProfile.username;
      const nextAccountType = data.accountType ?? existingProfile.accountType;
      sqliteDb.prepare(
        `UPDATE auth_users
           SET full_name = ?, username = ?, username_lower = ?, account_type = ?,
               onboarding_completed = COALESCE(?, onboarding_completed), updated_at = ?
           WHERE id = ?`
      ).run(
        nextFullName,
        nextUsername,
        nextUsername.toLowerCase(),
        nextAccountType,
        data.onboardingCompleted === void 0 ? null : data.onboardingCompleted ? 1 : 0,
        nowIso,
        uid
      );
    }
    sqliteDb.prepare(
      `UPDATE profiles
         SET full_name = ?, username = ?, headline = ?, bio = ?, location = ?,
             website = ?, industry = ?, professional_category = ?, account_type = ?,
             languages_json = ?, networking_goals_json = ?, portfolio_links_json = ?,
             updated_at = ?
         WHERE user_id = ?`
    ).run(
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
        stmt.run(s.id || crypto5.randomUUID(), uid, s.name, idx);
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
          ex.id || crypto5.randomUUID(),
          uid,
          ex.role,
          ex.company,
          ex.location || "",
          ex.startDate || "",
          ex.endDate || "",
          ex.isCurrent ? 1 : 0,
          ex.summary || "",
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
          ed.id || crypto5.randomUUID(),
          uid,
          ed.school,
          ed.degree,
          ed.fieldOfStudy || "",
          ed.startYear || "",
          ed.endYear || "",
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
          c.id || crypto5.randomUUID(),
          uid,
          c.name,
          c.issuer || "",
          c.issueYear || "",
          c.credentialUrl || "",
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
          pr.id || crypto5.randomUUID(),
          uid,
          pr.title,
          pr.category || "Product",
          pr.summary || "",
          JSON.stringify(pr.techStack || []),
          pr.liveUrl || "",
          pr.repoUrl || "",
          pr.featured ? 1 : 0,
          idx
        );
      });
    }
    if (data.settings && existingProfile.settings) {
      const next = { ...existingProfile.settings, ...data.settings };
      sqliteDb.prepare(
        `UPDATE profile_settings
           SET is_public = ?, who_can_connect = ?, who_can_message = ?,
               visibility = ?, email_notifications = ?, blocked_users_json = ?, updated_at = ?
           WHERE user_id = ?`
      ).run(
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
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    console.error("Profile update failed:", err);
    return res.status(500).json({ error: "Unable to save profile updates." });
  }
  const user = getAuthUserById(uid);
  const profile = getFullProfileByUserId(uid, true);
  return res.json({ user, profile });
}
router4.put("/me", requireAuth, handleProfileUpsert);
router4.patch("/me", requireAuth, handleProfileUpsert);
router4.post("/avatar", requireAuth, (req, res) => {
  avatarUpload.single("avatar")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Avatar upload failed" });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Please select an image file." });
    }
    const savedPath = path3.resolve(UPLOADS_DIR, req.file.filename);
    if (!hasValidImageMagicBytes(savedPath, req.file.mimetype)) {
      fs3.unlinkSync(savedPath);
      return res.status(400).json({ error: "Invalid image file signature." });
    }
    const uid = req.user.uid;
    const prev = sqliteDb.prepare(`SELECT avatar_url FROM profiles WHERE user_id = ?`).get(uid);
    const newUrl = `/uploads/${req.file.filename}`;
    sqliteDb.prepare(`UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE user_id = ?`).run(newUrl, (/* @__PURE__ */ new Date()).toISOString(), uid);
    deleteLocalUploadIfOwned(prev?.avatar_url);
    return res.status(201).json({
      avatarUrl: newUrl,
      user: getAuthUserById(uid),
      profile: getFullProfileByUserId(uid, true)
    });
  });
});
router4.delete("/avatar", requireAuth, (req, res) => {
  const uid = req.user.uid;
  const prev = sqliteDb.prepare(`SELECT avatar_url FROM profiles WHERE user_id = ?`).get(uid);
  sqliteDb.prepare(`UPDATE profiles SET avatar_url = '', updated_at = ? WHERE user_id = ?`).run((/* @__PURE__ */ new Date()).toISOString(), uid);
  deleteLocalUploadIfOwned(prev?.avatar_url);
  return res.json({
    user: getAuthUserById(uid),
    profile: getFullProfileByUserId(uid, true)
  });
});
router4.post("/cover", requireAuth, (req, res) => {
  coverUpload.single("cover")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Cover upload failed" });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Please select an image file." });
    }
    const savedPath = path3.resolve(UPLOADS_DIR, req.file.filename);
    if (!hasValidImageMagicBytes(savedPath, req.file.mimetype)) {
      fs3.unlinkSync(savedPath);
      return res.status(400).json({ error: "Invalid image file signature." });
    }
    const uid = req.user.uid;
    const prev = sqliteDb.prepare(`SELECT cover_url FROM profiles WHERE user_id = ?`).get(uid);
    const newUrl = `/uploads/${req.file.filename}`;
    sqliteDb.prepare(`UPDATE profiles SET cover_url = ?, updated_at = ? WHERE user_id = ?`).run(newUrl, (/* @__PURE__ */ new Date()).toISOString(), uid);
    deleteLocalUploadIfOwned(prev?.cover_url);
    return res.status(201).json({
      coverUrl: newUrl,
      profile: getFullProfileByUserId(uid, true)
    });
  });
});
router4.delete("/cover", requireAuth, (req, res) => {
  const uid = req.user.uid;
  const prev = sqliteDb.prepare(`SELECT cover_url FROM profiles WHERE user_id = ?`).get(uid);
  sqliteDb.prepare(`UPDATE profiles SET cover_url = '', updated_at = ? WHERE user_id = ?`).run((/* @__PURE__ */ new Date()).toISOString(), uid);
  deleteLocalUploadIfOwned(prev?.cover_url);
  return res.json({
    profile: getFullProfileByUserId(uid, true)
  });
});
router4.post("/deactivate", requireAuth, (req, res) => {
  if (req.body?.confirm !== "DEACTIVATE") {
    return res.status(400).json({ error: "Type DEACTIVATE to confirm account deactivation." });
  }
  const uid = req.user.uid;
  const now = Date.now();
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb.prepare(`UPDATE auth_users SET status = 'deactivated', updated_at = ? WHERE id = ?`).run((/* @__PURE__ */ new Date()).toISOString(), uid);
    sqliteDb.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`).run(now, uid);
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    return res.status(500).json({ error: "Could not deactivate account." });
  }
  clearRefreshTokenCookie(res);
  return res.json({ ok: true });
});
router4.delete("/me", requireAuth, async (req, res) => {
  if (req.body?.confirm !== "DELETE") {
    return res.status(400).json({ error: "Type DELETE to confirm permanent account deletion." });
  }
  const uid = req.user.uid;
  const userRow = sqliteDb.prepare(`SELECT password_hash FROM auth_users WHERE id = ?`).get(uid);
  if (!userRow) {
    return res.status(404).json({ error: "Account not found." });
  }
  if (userRow.password_hash) {
    const pwd = typeof req.body?.password === "string" ? req.body.password : "";
    const matches = await bcrypt2.compare(pwd, userRow.password_hash);
    if (!matches) {
      return res.status(403).json({ error: "Incorrect password confirmation." });
    }
  }
  const media = sqliteDb.prepare(`SELECT avatar_url, cover_url FROM profiles WHERE user_id = ?`).get(uid);
  sqliteDb.prepare(`DELETE FROM auth_users WHERE id = ?`).run(uid);
  deleteLocalUploadIfOwned(media?.avatar_url);
  deleteLocalUploadIfOwned(media?.cover_url);
  clearRefreshTokenCookie(res);
  return res.json({ deleted: true });
});
var profileRoutes_default = router4;

// src/server/realtime.ts
import { Server as SocketIOServer } from "socket.io";
var onlineUsers = /* @__PURE__ */ new Map();
function setupSocketIO(httpServer) {
  const io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        callback(null, true);
      },
      methods: ["GET", "POST"],
      credentials: true
    }
  });
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== "string") {
      return next(new Error("Authentication token required"));
    }
    try {
      const user = await resolveBearerUser(`Bearer ${token}`);
      if (!user) return next(new Error("Invalid authentication session"));
      socket.user = user;
      next();
    } catch {
      next(new Error("Invalid authentication session"));
    }
  });
  io.on("connection", (socket) => {
    const user = socket.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }
    socket.join(`user:${user.uid}`);
    if (!onlineUsers.has(user.uid)) {
      onlineUsers.set(user.uid, /* @__PURE__ */ new Set());
    }
    onlineUsers.get(user.uid).add(socket.id);
    io.emit("presence:list", Array.from(onlineUsers.keys()));
    socket.on("conversation:join", (conversationId) => {
      if (typeof conversationId === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(conversationId)) {
        socket.join(`conv:${conversationId}`);
      }
    });
    socket.on("conversation:leave", (conversationId) => {
      if (typeof conversationId === "string") {
        socket.leave(`conv:${conversationId}`);
      }
    });
    socket.on(
      "message:send",
      (payload) => {
        if (!payload?.conversationId || !payload?.recipientId || !payload?.message) return;
        io.to(`conv:${payload.conversationId}`).emit("message:new", {
          conversationId: payload.conversationId,
          message: payload.message
        });
        io.to(`user:${payload.recipientId}`).emit("message:new", {
          conversationId: payload.conversationId,
          message: payload.message
        });
      }
    );
    socket.on(
      "message:typing",
      (payload) => {
        if (!payload?.conversationId) return;
        socket.to(`conv:${payload.conversationId}`).emit("message:typing", {
          conversationId: payload.conversationId,
          userId: user.uid,
          isTyping: Boolean(payload.isTyping)
        });
      }
    );
    socket.on(
      "message:read",
      (payload) => {
        if (!payload?.conversationId || !payload?.messageId) return;
        socket.to(`conv:${payload.conversationId}`).emit("message:status", {
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          status: "read"
        });
      }
    );
    socket.on(
      "notification:push",
      (payload) => {
        if (!payload?.recipientId || !payload?.notification) return;
        io.to(`user:${payload.recipientId}`).emit("notification:new", payload.notification);
      }
    );
    socket.on("disconnect", () => {
      const sockets = onlineUsers.get(user.uid);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(user.uid);
        }
      }
      io.emit("presence:list", Array.from(onlineUsers.keys()));
    });
  });
  return io;
}

// server.ts
async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3e3;
  const isProd = process.env.NODE_ENV === "production";
  app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  const apiLimiter = rateLimit2({
    windowMs: 60 * 1e3,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please slow down." }
  });
  const aiLimiter = rateLimit2({
    windowMs: 60 * 1e3,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "AI request limit reached. Please wait a moment." }
  });
  app.use("/api", apiLimiter);
  app.use("/api/auth", authRoutes_default);
  app.use("/api/profile", profileRoutes_default);
  app.use("/api/ai", aiLimiter, ai_default);
  app.use("/api/upload", upload_default);
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "flick-api" });
  });
  app.get("/uploads/:filename", (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath || !fs4.existsSync(safePath)) {
      return res.status(404).json({ error: "Media not found" });
    }
    return res.sendFile(safePath);
  });
  setupSocketIO(httpServer);
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path4.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path4.join(distDir, "index.html"));
    });
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Flick server running on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start Flick server:", err);
  process.exit(1);
});
