import type {
  AccountType,
  BackendAuthUser,
  BackendFullProfile,
  Profile,
  ProfileSettingsData,
  StructuredCertification,
  StructuredEducation,
  StructuredExperience,
  StructuredProject,
  StructuredSkill,
} from '../types/flick';

export interface AuthSessionResponse {
  accessToken: string;
  user: BackendAuthUser;
  profile: BackendFullProfile | null;
  verificationEmailSent?: boolean;
  emailProviderConfigured?: boolean;
}

export function mapBackendProfileToUiProfile(bp: BackendFullProfile): Profile {
  return {
    uid: bp.userId,
    displayName: bp.fullName,
    handle: bp.username,
    headline: bp.headline,
    bio: bp.bio,
    location: bp.location,
    industry: bp.industry,
    professionalCategory: bp.professionalCategory,
    accountType: bp.accountType,
    website: bp.website,
    languages: bp.languages,
    portfolioLinks: bp.portfolioLinks,
    photoUrl: bp.avatarUrl || '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
    coverUrl: bp.coverUrl || '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
    skills: bp.skills.map((s) => s.name),
    networkingGoals: bp.networkingGoals,
    experience: bp.experiences.map((e) => ({
      role: e.role,
      company: e.company,
      period: e.isCurrent ? `${e.startDate || 'Start'} – Present` : `${e.startDate} – ${e.endDate}`,
      summary: e.summary,
    })),
    education: bp.educations.map((ed) => ({
      school: ed.school,
      degree: ed.fieldOfStudy ? `${ed.degree} in ${ed.fieldOfStudy}` : ed.degree,
      period: [ed.startYear, ed.endYear].filter(Boolean).join(' – '),
    })),
    certifications: bp.certifications.map((c) =>
      [c.name, c.issuer, c.issueYear].filter(Boolean).join(' · ')
    ),
    followersCount: 0,
    followingCount: 0,
    connectionsCount: 0,
    verified: bp.verified,
    isDemo: false,
    status: 'active',
  };
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || 'Request failed') as Error & {
      code?: string;
      status?: number;
    };
    err.code = (data as { code?: string }).code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function checkUsernameAvailability(
  username: string
): Promise<{ available: boolean; reason?: string }> {
  const res = await fetch(
    `/api/auth/check-username?username=${encodeURIComponent(username.trim())}`
  );
  return parseJsonOrThrow(res);
}

export async function registerAccountApi(payload: {
  fullName: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  accountType: AccountType;
  acceptTerms: boolean;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function loginAccountApi(payload: {
  identifier: string;
  password: string;
  rememberMe: boolean;
  reactivate?: boolean;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function exchangeGoogleTokenApi(
  firebaseIdToken: string
): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/google', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${firebaseIdToken}`,
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({}),
  });
  return parseJsonOrThrow(res);
}

export async function refreshSessionApi(): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  return parseJsonOrThrow(res);
}

export async function logoutSessionApi(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
  }).catch(() => {});
}

export async function fetchAuthMeApi(
  accessToken: string
): Promise<{ user: BackendAuthUser; profile: BackendFullProfile | null }> {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseJsonOrThrow(res);
}

export async function verifyEmailTokenApi(
  token: string
): Promise<{ verified: boolean; message: string }> {
  const res = await fetch('/api/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  return parseJsonOrThrow(res);
}

export async function resendVerificationApi(
  accessToken: string
): Promise<{ sent: boolean; emailProviderConfigured: boolean; message: string }> {
  const res = await fetch('/api/auth/resend-verification', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseJsonOrThrow(res);
}

export async function forgotPasswordApi(
  email: string
): Promise<{ message: string; emailProviderConfigured: boolean }> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return parseJsonOrThrow(res);
}

export async function resetPasswordApi(payload: {
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function fetchMyProfileApi(
  accessToken: string
): Promise<{ user: BackendAuthUser; profile: BackendFullProfile }> {
  const res = await fetch('/api/profile/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseJsonOrThrow(res);
}

export async function fetchPublicProfileApi(
  usernameOrId: string,
  accessToken?: string | null
): Promise<{ profile: BackendFullProfile | null }> {
  const res = await fetch(`/api/profile/${encodeURIComponent(usernameOrId)}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  return parseJsonOrThrow(res);
}

export interface ProfileUpdatePayload {
  fullName?: string;
  username?: string;
  headline?: string;
  bio?: string;
  location?: string;
  website?: string;
  industry?: string;
  professionalCategory?: string;
  accountType?: AccountType;
  languages?: string[];
  networkingGoals?: string[];
  portfolioLinks?: string[];
  onboardingCompleted?: boolean;
  skills?: StructuredSkill[];
  experiences?: StructuredExperience[];
  educations?: StructuredEducation[];
  certifications?: StructuredCertification[];
  projects?: StructuredProject[];
  settings?: Partial<ProfileSettingsData>;
}

export async function updateMyProfileApi(
  accessToken: string,
  payload: ProfileUpdatePayload,
  method: 'PUT' | 'PATCH' = 'PUT'
): Promise<{ user: BackendAuthUser; profile: BackendFullProfile }> {
  const res = await fetch('/api/profile/me', {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function uploadProfileAvatarApi(
  accessToken: string,
  blob: Blob,
  filename = 'avatar.jpg'
): Promise<{ avatarUrl: string; user: BackendAuthUser; profile: BackendFullProfile }> {
  const fd = new FormData();
  fd.append('avatar', blob, filename);
  const res = await fetch('/api/profile/avatar', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: fd,
  });
  return parseJsonOrThrow(res);
}

export async function deleteProfileAvatarApi(
  accessToken: string
): Promise<{ user: BackendAuthUser; profile: BackendFullProfile }> {
  const res = await fetch('/api/profile/avatar', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseJsonOrThrow(res);
}

export async function uploadProfileCoverApi(
  accessToken: string,
  blob: Blob,
  filename = 'cover.jpg'
): Promise<{ coverUrl: string; profile: BackendFullProfile }> {
  const fd = new FormData();
  fd.append('cover', blob, filename);
  const res = await fetch('/api/profile/cover', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: fd,
  });
  return parseJsonOrThrow(res);
}

export async function deleteProfileCoverApi(
  accessToken: string
): Promise<{ profile: BackendFullProfile }> {
  const res = await fetch('/api/profile/cover', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseJsonOrThrow(res);
}

export async function deactivateAccountApi(accessToken: string): Promise<{ ok: boolean }> {
  const res = await fetch('/api/profile/deactivate', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ confirm: 'DEACTIVATE' }),
  });
  return parseJsonOrThrow(res);
}

export async function deleteAccountApi(
  accessToken: string,
  password?: string
): Promise<{ deleted: boolean }> {
  const res = await fetch('/api/profile/me', {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ confirm: 'DELETE', password }),
  });
  return parseJsonOrThrow(res);
}
