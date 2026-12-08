import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ImageCropModal } from '../components/ImageCropModal';
import { MediaAvatar } from '../components/MediaAvatar';
import { useAuth } from '../context/AuthContext';
import {
  checkUsernameAvailability,
  deactivateAccountApi,
  deleteAccountApi,
  deleteProfileAvatarApi,
  deleteProfileCoverApi,
  fetchMyProfileApi,
  mapBackendProfileToUiProfile,
  resendVerificationApi,
  updateMyProfileApi,
  uploadProfileAvatarApi,
  uploadProfileCoverApi,
} from '../lib/authClient';
import {
  ACCOUNT_TYPES,
  NETWORKING_GOALS,
  VIDEO_CATEGORIES,
  type AccountType,
  type BackendFullProfile,
  type Profile,
  type ProfileSettingsData,
  type StructuredCertification,
  type StructuredEducation,
  type StructuredExperience,
  type StructuredProject,
  type StructuredSkill,
} from '../types/flick';

interface EditProfilePageProps {
  onProfileSynced?: (profile: Profile) => void;
}

type SectionKey = 'identity' | 'skills' | 'experience' | 'education' | 'projects' | 'settings';

interface ProfileDraft {
  fullName: string;
  username: string;
  headline: string;
  bio: string;
  location: string;
  website: string;
  industry: string;
  professionalCategory: string;
  accountType: AccountType;
  languages: string[];
  networkingGoals: string[];
  portfolioLinks: string[];
  skills: StructuredSkill[];
  experiences: StructuredExperience[];
  educations: StructuredEducation[];
  certifications: StructuredCertification[];
  projects: StructuredProject[];
  settings: ProfileSettingsData;
}

const DEFAULT_COVER = '/src/assets/images/profile_cover_futuristic_1796469321353.jpg';
const DEFAULT_AVATAR = '/src/assets/images/avatar_creator_lead_1796469321138.jpg';

function toDraft(bp: BackendFullProfile): ProfileDraft {
  return {
    fullName: bp.fullName || '',
    username: bp.username || '',
    headline: bp.headline || '',
    bio: bp.bio || '',
    location: bp.location || '',
    website: bp.website || '',
    industry: bp.industry || 'Technology',
    professionalCategory: bp.professionalCategory || 'Technology',
    accountType: bp.accountType || 'Creator',
    languages: bp.languages || [],
    networkingGoals: bp.networkingGoals || [],
    portfolioLinks: bp.portfolioLinks || [],
    skills: bp.skills || [],
    experiences: bp.experiences || [],
    educations: bp.educations || [],
    certifications: bp.certifications || [],
    projects: bp.projects || [],
    settings: bp.settings || {
      isPublic: true,
      whoCanConnect: 'everyone',
      whoCanMessage: 'anyone',
      visibility: 'searchable',
      emailNotifications: true,
      blockedUsers: [],
    },
  };
}

function swapItems<T>(arr: T[], index: number, delta: -1 | 1): T[] {
  const nextIdx = index + delta;
  if (nextIdx < 0 || nextIdx >= arr.length) return arr;
  const copy = [...arr];
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIdx, 0, moved);
  return copy;
}

function makeTempId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const EditProfilePage: React.FC<EditProfilePageProps> = ({ onProfileSynced }) => {
  const {
    user,
    authReady,
    backendProfile,
    applyBackendProfile,
    getFreshToken,
    signOut,
    openAuthModal,
  } = useAuth();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState<SectionKey>('identity');
  const [draft, setDraft] = useState<ProfileDraft | null>(() =>
    backendProfile ? toDraft(backendProfile) : null
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    backendProfile ? JSON.stringify(toDraft(backendProfile)) : ''
  );

  const [loadingInitial, setLoadingInitial] = useState(!backendProfile);
  const [saving, setSaving] = useState(false);
  const [mediaBusy, setMediaBusy] = useState<'avatar' | 'cover' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Username availability check
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [usernameReason, setUsernameReason] = useState<string | null>(null);
  const initialUsernameRef = useRef<string>(backendProfile?.username || '');

  // Quick input buffers
  const [skillInput, setSkillInput] = useState('');
  const [langInput, setLangInput] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [blockInput, setBlockInput] = useState('');

  // Image Cropper modal
  const [cropTarget, setCropTarget] = useState<{ file: File; mode: 'avatar' | 'cover' } | null>(null);

  // Account danger modals
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateText, setDeactivateText] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState<string | null>(null);

  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      if (!authReady || !user) {
        if (active) setLoadingInitial(false);
        return;
      }
      const token = await getFreshToken();
      if (!token) {
        if (active) setLoadingInitial(false);
        return;
      }
      try {
        const res = await fetchMyProfileApi(token);
        if (!active) return;
        applyBackendProfile(res.profile, res.user);
        const nextDraft = toDraft(res.profile);
        setDraft(nextDraft);
        setSavedSnapshot(JSON.stringify(nextDraft));
        initialUsernameRef.current = res.profile.username;
      } catch (err) {
        if (active && backendProfile && !draft) {
          const fallbackDraft = toDraft(backendProfile);
          setDraft(fallbackDraft);
          setSavedSnapshot(JSON.stringify(fallbackDraft));
          initialUsernameRef.current = backendProfile.username;
        } else if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load profile editor.');
        }
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    void hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  const isDirty = useMemo(() => {
    if (!draft || !savedSnapshot) return false;
    return JSON.stringify(draft) !== savedSnapshot;
  }, [draft, savedSnapshot]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Check username when modified from initial
  useEffect(() => {
    if (!draft) return;
    const candidate = draft.username.trim();
    if (!candidate || candidate.toLowerCase() === initialUsernameRef.current.toLowerCase()) {
      setUsernameStatus('idle');
      setUsernameReason(null);
      return;
    }
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(candidate);
        setUsernameStatus(res.available ? 'available' : 'taken');
        setUsernameReason(res.reason || null);
      } catch {
        setUsernameStatus('idle');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft?.username]);

  if (!authReady || loadingInitial) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
        <span>Loading profile editor...</span>
      </div>
    );
  }

  if (!user || !draft) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Sign in to edit your Flick profile
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Update your identity, showcase projects, manage privacy, and customize your public portfolio.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('Sign in to access your Flick profile editor.')}
            className="rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-700"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Create Account
          </button>
        </div>
      </div>
    );
  }

  const avatarSrc = backendProfile?.avatarUrl || user.photoURL || DEFAULT_AVATAR;
  const coverSrc = backendProfile?.coverUrl || DEFAULT_COVER;

  const updateDraft = <K extends keyof ProfileDraft>(key: K, val: ProfileDraft[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>, mode: 'avatar' | 'cover') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    const maxBytes = mode === 'avatar' ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(
        mode === 'avatar'
          ? 'Profile photograph must be 5 MB or smaller.'
          : 'Cover photograph must be 10 MB or smaller.'
      );
      return;
    }
    setError(null);
    setCropTarget({ file, mode });
    e.target.value = '';
  };

  const handleConfirmCrop = async (blob: Blob) => {
    if (!cropTarget) return;
    const mode = cropTarget.mode;
    setCropTarget(null);
    setMediaBusy(mode);
    setError(null);
    setNotice(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      if (mode === 'avatar') {
        const res = await uploadProfileAvatarApi(token, blob, 'avatar.jpg');
        applyBackendProfile(res.profile, res.user);
        onProfileSynced?.(mapBackendProfileToUiProfile(res.profile));
        setNotice('Profile photograph updated.');
      } else {
        const res = await uploadProfileCoverApi(token, blob, 'cover.jpg');
        applyBackendProfile(res.profile);
        onProfileSynced?.(mapBackendProfileToUiProfile(res.profile));
        setNotice('Cover photograph updated.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload cropped image.');
    } finally {
      setMediaBusy(null);
    }
  };

  const handleRemoveImage = async (mode: 'avatar' | 'cover') => {
    setMediaBusy(mode);
    setError(null);
    setNotice(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      if (mode === 'avatar') {
        const res = await deleteProfileAvatarApi(token);
        applyBackendProfile(res.profile, res.user);
        onProfileSynced?.(mapBackendProfileToUiProfile(res.profile));
        setNotice('Profile photograph removed.');
      } else {
        const res = await deleteProfileCoverApi(token);
        applyBackendProfile(res.profile);
        onProfileSynced?.(mapBackendProfileToUiProfile(res.profile));
        setNotice('Cover photograph removed.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove image.');
    } finally {
      setMediaBusy(null);
    }
  };

  const handleAIHeadline = async () => {
    setAiLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const res = await fetch('/api/ai/networking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'improve_headline',
          userProfile: {
            displayName: draft.fullName,
            headline: draft.headline,
            industry: draft.industry,
            skills: draft.skills.map((s) => s.name),
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.suggestions?.[0]?.detail) {
        updateDraft('headline', String(data.suggestions[0].detail).slice(0, 160));
      }
    } catch {
      // Non-fatal
    } finally {
      setAiLoading(false);
    }
  };

  const validateBeforeSave = (): string | null => {
    if (draft.fullName.trim().length < 2) {
      return 'Full name must be at least 2 characters.';
    }
    if (!/^[a-zA-Z0-9._]{3,30}$/.test(draft.username.trim())) {
      return 'Username must be 3–30 letters, numbers, dots, or underscores.';
    }
    if (usernameStatus === 'taken') {
      return usernameReason || 'That username is already taken.';
    }
    const checkUrl = (url: string) => {
      if (!url.trim()) return true;
      try {
        const parsed = new URL(url.trim());
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    };
    if (!checkUrl(draft.website)) {
      return 'Website URL must start with http:// or https://';
    }
    for (const link of draft.portfolioLinks) {
      if (link.trim() && !checkUrl(link)) {
        return `Invalid portfolio URL: ${link}`;
      }
    }
    for (const exp of draft.experiences) {
      if (!exp.role.trim() || !exp.company.trim()) {
        return 'Each experience item requires both a role and a company name.';
      }
    }
    for (const ed of draft.educations) {
      if (!ed.school.trim() || !ed.degree.trim()) {
        return 'Each education record requires both a school and a degree.';
      }
    }
    for (const cert of draft.certifications) {
      if (!cert.name.trim()) {
        return 'Each certification requires a title.';
      }
      if (!checkUrl(cert.credentialUrl)) {
        return `Certification credential URL must start with http:// or https://`;
      }
    }
    for (const proj of draft.projects) {
      if (!proj.title.trim()) {
        return 'Each project entry requires a title.';
      }
      if (!checkUrl(proj.liveUrl) || !checkUrl(proj.repoUrl)) {
        return `Project "${proj.title}" has an invalid URL (must start with http:// or https://).`;
      }
    }
    return null;
  };

  const handleSave = async () => {
    setError(null);
    setNotice(null);
    const validationErr = validateBeforeSave();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const res = await updateMyProfileApi(
        token,
        {
          fullName: draft.fullName.trim(),
          username: draft.username.trim(),
          headline: draft.headline.trim(),
          bio: draft.bio.trim(),
          location: draft.location.trim(),
          website: draft.website.trim(),
          industry: draft.industry.trim(),
          professionalCategory: draft.professionalCategory,
          accountType: draft.accountType,
          languages: draft.languages.map((l) => l.trim()).filter(Boolean),
          networkingGoals: draft.networkingGoals,
          portfolioLinks: draft.portfolioLinks.map((l) => l.trim()).filter(Boolean),
          skills: draft.skills.filter((s) => s.name.trim()),
          experiences: draft.experiences.map((e) => ({
            ...e,
            role: e.role.trim(),
            company: e.company.trim(),
            location: e.location.trim(),
            startDate: e.startDate.trim(),
            endDate: e.isCurrent ? '' : e.endDate.trim(),
            summary: e.summary.trim(),
          })),
          educations: draft.educations.map((ed) => ({
            ...ed,
            school: ed.school.trim(),
            degree: ed.degree.trim(),
            fieldOfStudy: ed.fieldOfStudy.trim(),
            startYear: ed.startYear.trim(),
            endYear: ed.endYear.trim(),
          })),
          certifications: draft.certifications.map((c) => ({
            ...c,
            name: c.name.trim(),
            issuer: c.issuer.trim(),
            issueYear: c.issueYear.trim(),
            credentialUrl: c.credentialUrl.trim(),
          })),
          projects: draft.projects.map((p) => ({
            ...p,
            title: p.title.trim(),
            category: p.category.trim() || 'Product',
            summary: p.summary.trim(),
            techStack: p.techStack.map((t) => t.trim()).filter(Boolean),
            liveUrl: p.liveUrl.trim(),
            repoUrl: p.repoUrl.trim(),
          })),
          settings: draft.settings,
        },
        'PUT'
      );

      applyBackendProfile(res.profile, res.user);
      onProfileSynced?.(mapBackendProfileToUiProfile(res.profile));
      const cleanDraft = toDraft(res.profile);
      setDraft(cleanDraft);
      setSavedSnapshot(JSON.stringify(cleanDraft));
      initialUsernameRef.current = res.profile.username;
      setUsernameStatus('idle');
      setNotice('Profile saved and published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (backendProfile) {
      const clean = toDraft(backendProfile);
      setDraft(clean);
      setSavedSnapshot(JSON.stringify(clean));
    }
    navigate('/profile');
  };

  const handleResendVerification = async () => {
    const token = await getFreshToken();
    if (!token) return;
    try {
      const res = await resendVerificationApi(token);
      setVerifyMsg(res.message);
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : 'Unable to send verification link.');
    }
  };

  const handleDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deactivateText.trim() !== 'DEACTIVATE') {
      setDangerError('Please type DEACTIVATE to confirm.');
      return;
    }
    setDangerBusy(true);
    setDangerError(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      await deactivateAccountApi(token);
      await signOut();
      navigate('/login');
    } catch (err) {
      setDangerError(err instanceof Error ? err.message : 'Could not deactivate account.');
    } finally {
      setDangerBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteText.trim() !== 'DELETE') {
      setDangerError('Please type DELETE to confirm permanent deletion.');
      return;
    }
    setDangerBusy(true);
    setDangerError(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      await deleteAccountApi(token, deletePassword || undefined);
      await signOut();
      navigate('/');
    } catch (err) {
      setDangerError(err instanceof Error ? err.message : 'Could not delete account.');
    } finally {
      setDangerBusy(false);
    }
  };

  const sections: Array<{
    key: SectionKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'identity', label: 'Identity & Media', icon: UserIcon },
    { key: 'skills', label: 'Skills & Goals', icon: Sparkles },
    { key: 'experience', label: 'Experience', icon: Briefcase },
    { key: 'education', label: 'Education & Certs', icon: GraduationCap },
    { key: 'projects', label: 'Projects & Links', icon: FolderGit2 },
    { key: 'settings', label: 'Privacy & Account', icon: Shield },
  ];

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean || draft.skills.some((s) => s.name.toLowerCase() === clean.toLowerCase())) return;
    if (draft.skills.length >= 25) return;
    updateDraft('skills', [...draft.skills, { id: makeTempId('sk'), name: clean }]);
    setSkillInput('');
  };

  const addLanguage = () => {
    const clean = langInput.trim();
    if (!clean || draft.languages.some((l) => l.toLowerCase() === clean.toLowerCase())) return;
    if (draft.languages.length >= 15) return;
    updateDraft('languages', [...draft.languages, clean]);
    setLangInput('');
  };

  const addPortfolioLink = () => {
    const clean = linkInput.trim();
    if (!clean || draft.portfolioLinks.length >= 10) return;
    updateDraft('portfolioLinks', [...draft.portfolioLinks, clean]);
    setLinkInput('');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Back to profile"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Edit Profile & Portfolio
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isDirty ? 'Unsaved edits ready to publish' : 'All changes synced'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCancel}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {isDirty ? 'Discard & Back' : 'View Profile'}
          </button>
          <button
            type="button"
            disabled={saving || !isDirty}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0 shadow-md shadow-orange-600/20"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Section Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.key;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => setActiveSection(sec.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300 hover:border-orange-500/40'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* Two-column Desktop Layout (Editor 7 cols + Live Preview 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Editor Column */}
        <div className="lg:col-span-7 space-y-6">
          {activeSection === 'identity' && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Profile & Cover Media
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload, crop, reposition, or remove your profile and cover images (JPG, PNG, WebP).
                </p>
              </div>

              {/* Cover + Avatar interactive strip */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="relative h-36 sm:h-44 bg-slate-900">
                  <img
                    src={coverSrc}
                    alt="Cover preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/35" />
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-black/70 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-white hover:bg-black/85 cursor-pointer">
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{mediaBusy === 'cover' ? 'Uploading...' : 'Change Cover'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleSelectImage(e, 'cover')}
                        className="sr-only"
                      />
                    </label>
                    {backendProfile?.coverUrl && (
                      <button
                        type="button"
                        disabled={mediaBusy === 'cover'}
                        onClick={() => handleRemoveImage('cover')}
                        className="rounded-xl bg-black/70 backdrop-blur-md px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-black/85"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 -mt-10 relative z-10 flex flex-wrap items-end justify-between gap-4">
                  <div className="flex items-end gap-3">
                    <div className="rounded-full ring-4 ring-white dark:ring-[#101827]">
                      <MediaAvatar src={avatarSrc} name={draft.fullName || 'Creator'} size="xl" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pb-1">
                      <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080B12] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-orange-500/50 cursor-pointer">
                        <Camera className="h-3.5 w-3.5" />
                        <span>{mediaBusy === 'avatar' ? 'Uploading...' : 'Upload Photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => handleSelectImage(e, 'avatar')}
                          className="sr-only"
                        />
                      </label>
                      {backendProfile?.avatarUrl && (
                        <button
                          type="button"
                          disabled={mediaBusy === 'avatar'}
                          onClick={() => handleRemoveImage('avatar')}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Core Identity Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={draft.fullName}
                    onChange={(e) => updateDraft('fullName', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    value={draft.username}
                    onChange={(e) => updateDraft('username', e.target.value.replace(/\s+/g, ''))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                  {usernameStatus === 'checking' && (
                    <p className="mt-1 text-[11px] text-slate-400">Checking availability...</p>
                  )}
                  {usernameStatus === 'available' && (
                    <p className="mt-1 text-[11px] text-emerald-500">@{draft.username} is available</p>
                  )}
                  {usernameStatus === 'taken' && (
                    <p className="mt-1 text-[11px] text-rose-500">
                      {usernameReason || 'That username is already taken.'}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Professional Headline
                  </label>
                  <button
                    type="button"
                    onClick={handleAIHeadline}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{aiLoading ? 'Refining...' : 'Polish with AI'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.headline}
                  onChange={(e) => updateDraft('headline', e.target.value)}
                  placeholder="e.g. Design Engineer · Motion Systems & Creative Code"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Biography
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={draft.bio}
                  onChange={(e) => updateDraft('bio', e.target.value)}
                  placeholder="Share your craft, achievements, and what kind of collaborators you want to meet."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={draft.location}
                    onChange={(e) => updateDraft('location', e.target.value)}
                    placeholder="London, UK"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Website
                  </label>
                  <input
                    type="url"
                    value={draft.website}
                    onChange={(e) => updateDraft('website', e.target.value)}
                    placeholder="https://yourportfolio.com"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Industry
                  </label>
                  <input
                    type="text"
                    value={draft.industry}
                    onChange={(e) => updateDraft('industry', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Professional Category
                  </label>
                  <select
                    value={draft.professionalCategory}
                    onChange={(e) => updateDraft('professionalCategory', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    {VIDEO_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Account Type
                  </label>
                  <select
                    value={draft.accountType}
                    onChange={(e) => updateDraft('accountType', e.target.value as AccountType)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'skills' && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-6">
              {/* Skills Add / Reorder / Remove */}
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Skills ({draft.skills.length}/25)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add, edit inline, reorder priority, or remove skills shown on your profile.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill();
                      }
                    }}
                    placeholder="Add a skill (e.g. TypeScript, Motion Design)"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={addSkill}
                    className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {draft.skills.map((skill, idx) => (
                    <div
                      key={skill.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] px-3 py-2"
                    >
                      <input
                        type="text"
                        value={skill.name}
                        onChange={(e) => {
                          const next = [...draft.skills];
                          next[idx] = { ...skill, name: e.target.value };
                          updateDraft('skills', next);
                        }}
                        className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => updateDraft('skills', swapItems(draft.skills, idx, -1))}
                        aria-label="Move skill up"
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.skills.length - 1}
                        onClick={() => updateDraft('skills', swapItems(draft.skills, idx, 1))}
                        aria-label="Move skill down"
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(
                            'skills',
                            draft.skills.filter((s) => s.id !== skill.id)
                          )
                        }
                        aria-label="Remove skill"
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Languages */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Languages ({draft.languages.length}/15)
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={langInput}
                    onChange={(e) => setLangInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addLanguage();
                      }
                    }}
                    placeholder="Add language (e.g. English, Japanese)"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={addLanguage}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {draft.languages.map((lang, idx) => (
                    <div
                      key={`${lang}_${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span>{lang}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(
                            'languages',
                            draft.languages.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label={`Remove ${lang}`}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Networking Goals */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Networking Goals
                </h3>
                <div className="flex flex-wrap gap-2">
                  {NETWORKING_GOALS.map((g) => {
                    const selected = draft.networkingGoals.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          updateDraft(
                            'networkingGoals',
                            selected
                              ? draft.networkingGoals.filter((x) => x !== g)
                              : [...draft.networkingGoals, g].slice(0, 10)
                          )
                        }
                        className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-orange-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'experience' && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Work Experience ({draft.experiences.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add roles, reorder chronological order, or edit details.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft('experiences', [
                      {
                        id: makeTempId('exp'),
                        role: '',
                        company: '',
                        location: '',
                        startDate: '',
                        endDate: '',
                        isCurrent: true,
                        summary: '',
                      },
                      ...draft.experiences,
                    ])
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Role</span>
                </button>
              </div>

              {draft.experiences.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No experience records added yet. Click Add Role to showcase your background.
                </p>
              ) : (
                <div className="space-y-4">
                  {draft.experiences.map((exp, idx) => (
                    <div
                      key={exp.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">
                          Role #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              updateDraft('experiences', swapItems(draft.experiences, idx, -1))
                            }
                            aria-label="Move experience up"
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.experiences.length - 1}
                            onClick={() =>
                              updateDraft('experiences', swapItems(draft.experiences, idx, 1))
                            }
                            aria-label="Move experience down"
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(
                                'experiences',
                                draft.experiences.filter((x) => x.id !== exp.id)
                              )
                            }
                            aria-label="Remove experience"
                            className="p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={exp.role}
                          onChange={(e) => {
                            const next = [...draft.experiences];
                            next[idx] = { ...exp, role: e.target.value };
                            updateDraft('experiences', next);
                          }}
                          placeholder="Role / Title *"
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={exp.company}
                          onChange={(e) => {
                            const next = [...draft.experiences];
                            next[idx] = { ...exp, company: e.target.value };
                            updateDraft('experiences', next);
                          }}
                          placeholder="Company / Studio *"
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={exp.location}
                          onChange={(e) => {
                            const next = [...draft.experiences];
                            next[idx] = { ...exp, location: e.target.value };
                            updateDraft('experiences', next);
                          }}
                          placeholder="Location (Remote / City)"
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={exp.startDate}
                          onChange={(e) => {
                            const next = [...draft.experiences];
                            next[idx] = { ...exp, startDate: e.target.value };
                            updateDraft('experiences', next);
                          }}
                          placeholder="Start (e.g. Jan 2023)"
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          disabled={exp.isCurrent}
                          value={exp.isCurrent ? 'Present' : exp.endDate}
                          onChange={(e) => {
                            const next = [...draft.experiences];
                            next[idx] = { ...exp, endDate: e.target.value };
                            updateDraft('experiences', next);
                          }}
                          placeholder="End (e.g. Dec 2024)"
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                        />
                      </div>

                      <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={exp.isCurrent}
                          onChange={(e) => {
                            const next = [...draft.experiences];
                            next[idx] = { ...exp, isCurrent: e.target.checked };
                            updateDraft('experiences', next);
                          }}
                          className="rounded accent-orange-600"
                        />
                        <span>I currently work here</span>
                      </label>

                      <textarea
                        rows={2}
                        value={exp.summary}
                        onChange={(e) => {
                          const next = [...draft.experiences];
                          next[idx] = { ...exp, summary: e.target.value };
                          updateDraft('experiences', next);
                        }}
                        placeholder="Key impact, metrics, or deliverables..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'education' && (
            <div className="space-y-6">
              {/* Education Card */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Education ({draft.educations.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Degrees, bootcamps, or academic milestones.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft('educations', [
                        {
                          id: makeTempId('edu'),
                          school: '',
                          degree: '',
                          fieldOfStudy: '',
                          startYear: '',
                          endYear: '',
                        },
                        ...draft.educations,
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Education</span>
                  </button>
                </div>

                {draft.educations.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No education records yet.</p>
                ) : (
                  <div className="space-y-4">
                    {draft.educations.map((ed, idx) => (
                      <div
                        key={ed.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-500">
                            Education #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                updateDraft('educations', swapItems(draft.educations, idx, -1))
                              }
                              aria-label="Move education up"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.educations.length - 1}
                              onClick={() =>
                                updateDraft('educations', swapItems(draft.educations, idx, 1))
                              }
                              aria-label="Move education down"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(
                                  'educations',
                                  draft.educations.filter((x) => x.id !== ed.id)
                                )
                              }
                              aria-label="Remove education"
                              className="p-1 text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={ed.school}
                            onChange={(e) => {
                              const next = [...draft.educations];
                              next[idx] = { ...ed, school: e.target.value };
                              updateDraft('educations', next);
                            }}
                            placeholder="Institution / University *"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={ed.degree}
                            onChange={(e) => {
                              const next = [...draft.educations];
                              next[idx] = { ...ed, degree: e.target.value };
                              updateDraft('educations', next);
                            }}
                            placeholder="Degree (e.g. B.Sc., MFA) *"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            value={ed.fieldOfStudy}
                            onChange={(e) => {
                              const next = [...draft.educations];
                              next[idx] = { ...ed, fieldOfStudy: e.target.value };
                              updateDraft('educations', next);
                            }}
                            placeholder="Field of study"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={ed.startYear}
                            onChange={(e) => {
                              const next = [...draft.educations];
                              next[idx] = { ...ed, startYear: e.target.value };
                              updateDraft('educations', next);
                            }}
                            placeholder="Start year"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={ed.endYear}
                            onChange={(e) => {
                              const next = [...draft.educations];
                              next[idx] = { ...ed, endYear: e.target.value };
                              updateDraft('educations', next);
                            }}
                            placeholder="End year"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Certifications Card */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Certifications ({draft.certifications.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Professional credentials, licenses, or verified honors.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft('certifications', [
                        {
                          id: makeTempId('cert'),
                          name: '',
                          issuer: '',
                          issueYear: '',
                          credentialUrl: '',
                        },
                        ...draft.certifications,
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Certification</span>
                  </button>
                </div>

                {draft.certifications.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No certifications added yet.</p>
                ) : (
                  <div className="space-y-3">
                    {draft.certifications.map((cert, idx) => (
                      <div
                        key={cert.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-500">
                            Certification #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                updateDraft(
                                  'certifications',
                                  swapItems(draft.certifications, idx, -1)
                                )
                              }
                              aria-label="Move certification up"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.certifications.length - 1}
                              onClick={() =>
                                updateDraft(
                                  'certifications',
                                  swapItems(draft.certifications, idx, 1)
                                )
                              }
                              aria-label="Move certification down"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(
                                  'certifications',
                                  draft.certifications.filter((x) => x.id !== cert.id)
                                )
                              }
                              aria-label="Remove certification"
                              className="p-1 text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={cert.name}
                            onChange={(e) => {
                              const next = [...draft.certifications];
                              next[idx] = { ...cert, name: e.target.value };
                              updateDraft('certifications', next);
                            }}
                            placeholder="Certification name *"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={cert.issuer}
                            onChange={(e) => {
                              const next = [...draft.certifications];
                              next[idx] = { ...cert, issuer: e.target.value };
                              updateDraft('certifications', next);
                            }}
                            placeholder="Issuing organization"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={cert.issueYear}
                            onChange={(e) => {
                              const next = [...draft.certifications];
                              next[idx] = { ...cert, issueYear: e.target.value };
                              updateDraft('certifications', next);
                            }}
                            placeholder="Year issued (e.g. 2025)"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="url"
                            value={cert.credentialUrl}
                            onChange={(e) => {
                              const next = [...draft.certifications];
                              next[idx] = { ...cert, credentialUrl: e.target.value };
                              updateDraft('certifications', next);
                            }}
                            placeholder="Credential URL (https://...)"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === 'projects' && (
            <div className="space-y-6">
              {/* Projects Card */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Portfolio Projects ({draft.projects.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add, reorder, or highlight your flagship projects.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft('projects', [
                        {
                          id: makeTempId('proj'),
                          title: '',
                          category: 'Product Engineering',
                          summary: '',
                          techStack: [],
                          liveUrl: '',
                          repoUrl: '',
                          featured: true,
                        },
                        ...draft.projects,
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Project</span>
                  </button>
                </div>

                {draft.projects.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No projects added yet. Showcase products, case studies, or demos.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {draft.projects.map((proj, idx) => (
                      <div
                        key={proj.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-500">
                            Project #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                updateDraft('projects', swapItems(draft.projects, idx, -1))
                              }
                              aria-label="Move project up"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.projects.length - 1}
                              onClick={() =>
                                updateDraft('projects', swapItems(draft.projects, idx, 1))
                              }
                              aria-label="Move project down"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(
                                  'projects',
                                  draft.projects.filter((x) => x.id !== proj.id)
                                )
                              }
                              aria-label="Remove project"
                              className="p-1 text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={proj.title}
                            onChange={(e) => {
                              const next = [...draft.projects];
                              next[idx] = { ...proj, title: e.target.value };
                              updateDraft('projects', next);
                            }}
                            placeholder="Project title *"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={proj.category}
                            onChange={(e) => {
                              const next = [...draft.projects];
                              next[idx] = { ...proj, category: e.target.value };
                              updateDraft('projects', next);
                            }}
                            placeholder="Category"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>

                        <textarea
                          rows={2}
                          value={proj.summary}
                          onChange={(e) => {
                            const next = [...draft.projects];
                            next[idx] = { ...proj, summary: e.target.value };
                            updateDraft('projects', next);
                          }}
                          placeholder="What problem did you solve and what did you build?"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />

                        <input
                          type="text"
                          value={proj.techStack.join(', ')}
                          onChange={(e) => {
                            const next = [...draft.projects];
                            next[idx] = {
                              ...proj,
                              techStack: e.target.value.split(',').map((s) => s.trim()),
                            };
                            updateDraft('projects', next);
                          }}
                          placeholder="Tech stack / tools (comma-separated)"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="url"
                            value={proj.liveUrl}
                            onChange={(e) => {
                              const next = [...draft.projects];
                              next[idx] = { ...proj, liveUrl: e.target.value };
                              updateDraft('projects', next);
                            }}
                            placeholder="Live demo URL (https://...)"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="url"
                            value={proj.repoUrl}
                            onChange={(e) => {
                              const next = [...draft.projects];
                              next[idx] = { ...proj, repoUrl: e.target.value };
                              updateDraft('projects', next);
                            }}
                            placeholder="Repository / Case study URL"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Portfolio Links */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  External Portfolio Links ({draft.portfolioLinks.length}/10)
                </h3>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addPortfolioLink();
                      }
                    }}
                    placeholder="https://github.com/username or Dribbble / Behance"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={addPortfolioLink}
                    className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {draft.portfolioLinks.map((lnk, idx) => (
                    <div
                      key={`${lnk}_${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] px-3 py-2 text-xs"
                    >
                      <span className="truncate text-orange-600 dark:text-orange-400">{lnk}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(
                            'portfolioLinks',
                            draft.portfolioLinks.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Remove portfolio link"
                        className="text-slate-400 hover:text-rose-500 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="space-y-6">
              {/* Verification status banner */}
              {!user.emailVerified && (
                <div className="rounded-3xl border border-orange-500/30 bg-orange-500/10 p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Mail className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Verify your email ({user.email})
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {verifyMsg || 'Confirm your email address to unlock full verification trust.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Resend Verification Link
                  </button>
                </div>
              )}

              {/* Privacy & Notification Preferences */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Privacy, Visibility & Messaging
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Control who discovers your profile, sends requests, and messages you.
                  </p>
                </div>

                <label className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Public Profile
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      When turned off, only your name and handle are shown to non-owners.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.settings.isPublic}
                    onChange={(e) =>
                      updateDraft('settings', { ...draft.settings, isPublic: e.target.checked })
                    }
                    className="h-4 w-4 accent-orange-600"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Connection Requests
                    </label>
                    <select
                      value={draft.settings.whoCanConnect}
                      onChange={(e) =>
                        updateDraft('settings', {
                          ...draft.settings,
                          whoCanConnect: e.target.value as ProfileSettingsData['whoCanConnect'],
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="verified">Verified creators</option>
                      <option value="mutual">Mutual connections</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Direct Messages
                    </label>
                    <select
                      value={draft.settings.whoCanMessage}
                      onChange={(e) =>
                        updateDraft('settings', {
                          ...draft.settings,
                          whoCanMessage: e.target.value as ProfileSettingsData['whoCanMessage'],
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="anyone">Anyone</option>
                      <option value="connections">Connections only</option>
                      <option value="nobody">No one</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Profile Visibility
                    </label>
                    <select
                      value={draft.settings.visibility}
                      onChange={(e) =>
                        updateDraft('settings', {
                          ...draft.settings,
                          visibility: e.target.value as ProfileSettingsData['visibility'],
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="searchable">Searchable in Discover</option>
                      <option value="followers">Followers only</option>
                      <option value="hidden">Hidden</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Email Notifications
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Receive digests for connection requests, messages, and opportunity replies.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.settings.emailNotifications}
                    onChange={(e) =>
                      updateDraft('settings', {
                        ...draft.settings,
                        emailNotifications: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-orange-600"
                  />
                </label>

                {/* Blocked Users List */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Blocked Users ({draft.settings.blockedUsers.length})
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={blockInput}
                      onChange={(e) => setBlockInput(e.target.value.replace(/\s+/g, ''))}
                      placeholder="Username to block"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = blockInput.trim();
                        if (!clean || draft.settings.blockedUsers.includes(clean)) return;
                        updateDraft('settings', {
                          ...draft.settings,
                          blockedUsers: [...draft.settings.blockedUsers, clean],
                        });
                        setBlockInput('');
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Block
                    </button>
                  </div>
                  {draft.settings.blockedUsers.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {draft.settings.blockedUsers.map((bu) => (
                        <button
                          key={bu}
                          type="button"
                          onClick={() =>
                            updateDraft('settings', {
                              ...draft.settings,
                              blockedUsers: draft.settings.blockedUsers.filter((x) => x !== bu),
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300"
                        >
                          <span>@{bu}</span>
                          <X className="h-3 w-3 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Account Deactivation & Deletion */}
              <div className="rounded-3xl border border-rose-500/30 bg-white dark:bg-[#101827] p-6 space-y-4">
                <div className="flex items-center gap-2 text-rose-500">
                  <AlertTriangle className="h-4 w-4" />
                  <h3 className="text-sm font-semibold">Account Status & Danger Zone</h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Temporarily hide your account via deactivation (reversible at next sign-in) or permanently delete your account and profile records.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setDangerError(null);
                      setDeactivateText('');
                      setDeactivateOpen(true);
                    }}
                    className="rounded-xl border border-amber-500/40 px-4 py-2 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                  >
                    Deactivate Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDangerError(null);
                      setDeleteText('');
                      setDeletePassword('');
                      setDeleteOpen(true);
                    }}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Delete Account Permanently
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Live Profile Preview Column */}
        <aside className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Profile Preview
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {draft.settings.isPublic ? 'Public' : 'Private'} · {draft.accountType}
            </span>
          </div>

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] overflow-hidden shadow-lg">
            <div className="h-32 w-full bg-slate-900 relative overflow-hidden">
              <img
                src={coverSrc}
                alt="Cover live preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            </div>

            <div className="px-5 pb-5">
              <div className="-mt-10 flex items-end gap-3 relative z-10">
                <div className="rounded-full ring-4 ring-white dark:ring-[#101827]">
                  <MediaAvatar src={avatarSrc} name={draft.fullName || 'Creator'} size="lg" />
                </div>
                <div className="pb-1 min-w-0">
                  <p className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {draft.fullName || 'Your Full Name'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    @{draft.username || 'username'} · {draft.industry || 'Industry'}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
                {draft.headline || 'Add a compelling professional headline'}
              </p>

              {draft.bio && (
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                  {draft.bio}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {draft.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{draft.location}</span>
                  </span>
                )}
                {draft.website && (
                  <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
                    <Globe className="h-3.5 w-3.5" />
                    <span className="truncate max-w-[180px]">{draft.website.replace(/^https?:\/\//, '')}</span>
                  </span>
                )}
                {draft.languages.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Languages className="h-3.5 w-3.5" />
                    <span>{draft.languages.join(' · ')}</span>
                  </span>
                )}
              </div>

              {draft.skills.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-white">Skills:</strong>{' '}
                  {draft.skills.map((s) => s.name).join(' · ')}
                </div>
              )}

              {draft.networkingGoals.length > 0 && (
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">Open to:</strong>{' '}
                  {draft.networkingGoals.join(' · ')}
                </p>
              )}

              {draft.projects.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Featured Projects ({draft.projects.length})
                  </p>
                  {draft.projects.slice(0, 2).map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {p.title || 'Untitled project'}
                        </p>
                        {p.liveUrl && <ExternalLink className="h-3 w-3 text-orange-500 shrink-0" />}
                      </div>
                      {p.summary && (
                        <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">{p.summary}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-xl bg-slate-50 dark:bg-[#080B12] p-2">
                  <Briefcase className="h-3.5 w-3.5 text-orange-500 mx-auto mb-0.5" />
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                    {draft.experiences.length}
                  </span>{' '}
                  <span className="text-slate-500">Roles</span>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#080B12] p-2">
                  <GraduationCap className="h-3.5 w-3.5 text-amber-500 mx-auto mb-0.5" />
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                    {draft.educations.length}
                  </span>{' '}
                  <span className="text-slate-500">Edu</span>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#080B12] p-2">
                  <Award className="h-3.5 w-3.5 text-orange-400 mx-auto mb-0.5" />
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                    {draft.certifications.length}
                  </span>{' '}
                  <span className="text-slate-500">Certs</span>
                </div>
              </div>

              {draft.portfolioLinks.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-orange-600 dark:text-orange-400">
                  {draft.portfolioLinks.slice(0, 3).map((l, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 truncate max-w-[140px]">
                      <Link2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{l.replace(/^https?:\/\//, '')}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Crop Modal */}
      {cropTarget && (
        <ImageCropModal
          file={cropTarget.file}
          mode={cropTarget.mode}
          onCancel={() => setCropTarget(null)}
          onConfirm={(blob) => void handleConfirmCrop(blob)}
        />
      )}

      {/* Deactivate Modal */}
      {deactivateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form
            onSubmit={handleDeactivate}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Deactivate Flick Account
              </h3>
              <button
                type="button"
                onClick={() => setDeactivateOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Your profile and portfolio will be hidden from Discover and public links. You can reactivate at any time by logging back in. Type <strong>DEACTIVATE</strong> to confirm.
            </p>
            <input
              required
              type="text"
              value={deactivateText}
              onChange={(e) => setDeactivateText(e.target.value)}
              placeholder="DEACTIVATE"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
            {dangerError && <p className="text-xs text-rose-500">{dangerError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeactivateOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={dangerBusy}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {dangerBusy ? 'Deactivating...' : 'Confirm Deactivation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Permanently Modal */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form
            onSubmit={handleDeleteAccount}
            className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-white dark:bg-[#101827] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-rose-600 dark:text-rose-400">
                Delete Account Permanently
              </h3>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This permanently removes your account, skills, experience, projects, and uploaded profile images. Type <strong>DELETE</strong> below to proceed.
            </p>
            <input
              required
              type="text"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              placeholder="DELETE"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
            {user.authMode === 'jwt' && (
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Confirm password (required for password accounts)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            )}
            {dangerError && <p className="text-xs text-rose-500">{dangerError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={dangerBusy}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {dangerBusy ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
