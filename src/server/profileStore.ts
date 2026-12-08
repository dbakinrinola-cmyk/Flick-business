import crypto from 'crypto';
import { sqliteDb } from './db.ts';

export type AccountType = 'Creator' | 'Professional' | 'Business' | 'Student';

export interface StructuredSkill {
  id: string;
  name: string;
}

export interface StructuredExperience {
  id: string;
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  summary: string;
}

export interface StructuredEducation {
  id: string;
  school: string;
  degree: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
}

export interface StructuredCertification {
  id: string;
  name: string;
  issuer: string;
  issueYear: string;
  credentialUrl: string;
}

export interface StructuredProject {
  id: string;
  title: string;
  category: string;
  summary: string;
  techStack: string[];
  liveUrl: string;
  repoUrl: string;
  featured: boolean;
}

export interface ProfileSettingsData {
  isPublic: boolean;
  whoCanConnect: 'everyone' | 'verified' | 'mutual';
  whoCanMessage: 'anyone' | 'connections' | 'nobody';
  visibility: 'searchable' | 'followers' | 'hidden';
  emailNotifications: boolean;
  blockedUsers: string[];
}

export interface FullAuthUser {
  id: string;
  fullName: string;
  username: string;
  email: string;
  accountType: AccountType;
  role: 'creator' | 'admin';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  status: 'active' | 'deactivated';
  avatarUrl: string;
}

export interface FullProfileRecord {
  userId: string;
  fullName: string;
  username: string;
  headline: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  location: string;
  website: string;
  industry: string;
  professionalCategory: string;
  accountType: AccountType;
  languages: string[];
  networkingGoals: string[];
  portfolioLinks: string[];
  verified: boolean;
  skills: StructuredSkill[];
  experiences: StructuredExperience[];
  educations: StructuredEducation[];
  certifications: StructuredCertification[];
  projects: StructuredProject[];
  settings?: ProfileSettingsData;
  updatedAt: string;
}

function safeJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function getAuthUserById(userId: string): FullAuthUser | null {
  const row = sqliteDb
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.email, u.account_type, u.role,
              u.email_verified, u.onboarding_completed, u.status, p.avatar_url
       FROM auth_users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as
    | {
        id: string;
        full_name: string;
        username: string;
        email: string;
        account_type: AccountType;
        role: 'creator' | 'admin';
        email_verified: number;
        onboarding_completed: number;
        status: 'active' | 'deactivated';
        avatar_url: string | null;
      }
    | undefined;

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
    avatarUrl: row.avatar_url || '',
  };
}

export function getFullProfileByUserId(
  userId: string,
  includeSettings: boolean
): FullProfileRecord | null {
  const prof = sqliteDb
    .prepare(`SELECT * FROM profiles WHERE user_id = ?`)
    .get(userId) as
    | {
        user_id: string;
        full_name: string;
        username: string;
        headline: string;
        bio: string;
        avatar_url: string;
        cover_url: string;
        location: string;
        website: string;
        industry: string;
        professional_category: string;
        account_type: AccountType;
        languages_json: string;
        networking_goals_json: string;
        portfolio_links_json: string;
        verified: number;
        updated_at: string;
      }
    | undefined;

  if (!prof) return null;

  const skills = (
    sqliteDb
      .prepare(`SELECT id, name FROM profile_skills WHERE user_id = ? ORDER BY sort_order ASC`)
      .all(userId) as Array<{ id: string; name: string }>
  ).map((s) => ({ id: s.id, name: s.name }));

  const experiences = (
    sqliteDb
      .prepare(
        `SELECT id, role, company, location, start_date, end_date, is_current, summary
         FROM profile_experiences WHERE user_id = ? ORDER BY sort_order ASC`
      )
      .all(userId) as Array<{
      id: string;
      role: string;
      company: string;
      location: string;
      start_date: string;
      end_date: string;
      is_current: number;
      summary: string;
    }>
  ).map((e) => ({
    id: e.id,
    role: e.role,
    company: e.company,
    location: e.location,
    startDate: e.start_date,
    endDate: e.end_date,
    isCurrent: Boolean(e.is_current),
    summary: e.summary,
  }));

  const educations = (
    sqliteDb
      .prepare(
        `SELECT id, school, degree, field_of_study, start_year, end_year
         FROM profile_educations WHERE user_id = ? ORDER BY sort_order ASC`
      )
      .all(userId) as Array<{
      id: string;
      school: string;
      degree: string;
      field_of_study: string;
      start_year: string;
      end_year: string;
    }>
  ).map((ed) => ({
    id: ed.id,
    school: ed.school,
    degree: ed.degree,
    fieldOfStudy: ed.field_of_study,
    startYear: ed.start_year,
    endYear: ed.end_year,
  }));

  const certifications = (
    sqliteDb
      .prepare(
        `SELECT id, name, issuer, issue_year, credential_url
         FROM profile_certifications WHERE user_id = ? ORDER BY sort_order ASC`
      )
      .all(userId) as Array<{
      id: string;
      name: string;
      issuer: string;
      issue_year: string;
      credential_url: string;
    }>
  ).map((c) => ({
    id: c.id,
    name: c.name,
    issuer: c.issuer,
    issueYear: c.issue_year,
    credentialUrl: c.credential_url,
  }));

  const projects = (
    sqliteDb
      .prepare(
        `SELECT id, title, category, summary, tech_stack_json, live_url, repo_url, featured
         FROM profile_projects WHERE user_id = ? ORDER BY sort_order ASC`
      )
      .all(userId) as Array<{
      id: string;
      title: string;
      category: string;
      summary: string;
      tech_stack_json: string;
      live_url: string;
      repo_url: string;
      featured: number;
    }>
  ).map((pr) => ({
    id: pr.id,
    title: pr.title,
    category: pr.category,
    summary: pr.summary,
    techStack: safeJsonArray<string>(pr.tech_stack_json),
    liveUrl: pr.live_url,
    repoUrl: pr.repo_url,
    featured: Boolean(pr.featured),
  }));

  let settings: ProfileSettingsData | undefined;
  if (includeSettings) {
    const s = sqliteDb
      .prepare(`SELECT * FROM profile_settings WHERE user_id = ?`)
      .get(userId) as
      | {
          is_public: number;
          who_can_connect: 'everyone' | 'verified' | 'mutual';
          who_can_message: 'anyone' | 'connections' | 'nobody';
          visibility: 'searchable' | 'followers' | 'hidden';
          email_notifications: number;
          blocked_users_json: string;
        }
      | undefined;

    settings = s
      ? {
          isPublic: Boolean(s.is_public),
          whoCanConnect: s.who_can_connect,
          whoCanMessage: s.who_can_message,
          visibility: s.visibility,
          emailNotifications: Boolean(s.email_notifications),
          blockedUsers: safeJsonArray<string>(s.blocked_users_json),
        }
      : {
          isPublic: true,
          whoCanConnect: 'everyone',
          whoCanMessage: 'anyone',
          visibility: 'searchable',
          emailNotifications: true,
          blockedUsers: [],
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
    languages: safeJsonArray<string>(prof.languages_json),
    networkingGoals: safeJsonArray<string>(prof.networking_goals_json),
    portfolioLinks: safeJsonArray<string>(prof.portfolio_links_json),
    verified: Boolean(prof.verified),
    skills,
    experiences,
    educations,
    certifications,
    projects,
    ...(settings ? { settings } : {}),
    updatedAt: prof.updated_at,
  };
}

export function createDefaultProfileRecords(params: {
  userId: string;
  fullName: string;
  username: string;
  accountType: AccountType;
  avatarUrl?: string;
}) {
  const now = new Date().toISOString();
  sqliteDb
    .prepare(
      `INSERT INTO profiles (
        user_id, full_name, username, headline, bio, avatar_url, cover_url,
        location, website, industry, professional_category, account_type,
        languages_json, networking_goals_json, portfolio_links_json, verified, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.userId,
      params.fullName,
      params.username,
      `${params.accountType} on Flick`,
      'Every new creator has a chance. Building ideas, sharing work, and growing meaningful collaborations.',
      params.avatarUrl || '',
      '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
      'Global',
      '',
      'Technology',
      'Technology',
      params.accountType,
      JSON.stringify(['English']),
      JSON.stringify(['Collaborate on projects', 'Build a professional community']),
      JSON.stringify([]),
      0,
      now
    );

  sqliteDb
    .prepare(
      `INSERT INTO profile_settings (
        user_id, is_public, who_can_connect, who_can_message,
        visibility, email_notifications, blocked_users_json, updated_at
      ) VALUES (?, 1, 'everyone', 'anyone', 'searchable', 1, '[]', ?)`
    )
    .run(params.userId, now);

  sqliteDb
    .prepare(`INSERT INTO profile_skills (id, user_id, name, sort_order) VALUES (?, ?, ?, ?)`)
    .run(crypto.randomUUID(), params.userId, 'Storytelling', 0);
}
