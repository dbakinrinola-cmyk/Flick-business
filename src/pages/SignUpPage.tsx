import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Upload,
  Sparkles,
  Briefcase,
  Building2,
  GraduationCap,
  Video,
  ArrowRight,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { FlickWordmark } from '../components/FlickWordmark';
import { ImageCropModal } from '../components/ImageCropModal';
import { useAuth } from '../context/AuthContext';
import { checkUsernameAvailability, uploadProfileAvatarApi } from '../lib/authClient';
import type { AccountType, Profile } from '../types/flick';

interface SignUpPageProps {
  onProfileSynced?: (profile: Profile) => void;
}

const ACCOUNT_OPTIONS: Array<{
  type: AccountType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'Creator', label: 'Creator', desc: 'Share short videos, demos & creative stories', icon: Video },
  { type: 'Professional', label: 'Professional', desc: 'Showcase career milestones & skills', icon: Briefcase },
  { type: 'Business', label: 'Business', desc: 'Discover talent & publish opportunities', icon: Building2 },
  { type: 'Student', label: 'Student', desc: 'Build a portfolio & connect with mentors', icon: GraduationCap },
];

function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password) || password.length >= 12) score++;

  if (!password) return { score: 0, label: 'Enter a password', color: 'bg-slate-300 dark:bg-slate-700' };
  if (score <= 1) return { score: 1, label: 'Weak — add uppercase & numbers', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair — add more character variety', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good — almost there', color: 'bg-orange-500' };
  return { score: 4, label: 'Strong password', color: 'bg-emerald-500' };
}

export const SignUpPage: React.FC<SignUpPageProps> = ({ onProfileSynced }) => {
  const { registerWithEmail, signInWithGoogle, applyBackendProfile } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('Creator');
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Username check state
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [usernameReason, setUsernameReason] = useState<string | null>(null);

  // Optional avatar photo with crop
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [avatarBlob, setAvatarBlob] = useState<Blob | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successStep, setSuccessStep] = useState(false);

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameStatus('idle');
      setUsernameReason(null);
      return;
    }
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(trimmed);
        setUsernameStatus(res.available ? 'available' : 'taken');
        setUsernameReason(res.reason || null);
      } catch {
        setUsernameStatus('idle');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [username]);

  const handleAvatarFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile photograph must be under 5 MB.');
      return;
    }
    setError(null);
    setCropFile(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (usernameStatus === 'taken') {
      setError(usernameReason || 'Please pick an available username.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirmation do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please agree to the Terms of Service and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await registerWithEmail({
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        accountType,
        acceptTerms,
      });

      if (avatarBlob && session.accessToken) {
        try {
          const uploaded = await uploadProfileAvatarApi(
            session.accessToken,
            avatarBlob,
            'avatar.jpg'
          );
          applyBackendProfile(uploaded.profile, uploaded.user);
        } catch {
          // Proceed to onboarding even if optional avatar upload failed
        }
      }

      if (session.profile && onProfileSynced) {
        onProfileSynced({
          uid: session.user.id,
          displayName: session.profile.fullName,
          handle: session.profile.username,
          headline: session.profile.headline,
          bio: session.profile.bio,
          location: session.profile.location,
          industry: session.profile.industry,
          photoUrl: session.profile.avatarUrl || '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
          coverUrl: session.profile.coverUrl,
          skills: session.profile.skills.map((s) => s.name),
          networkingGoals: session.profile.networkingGoals,
          followersCount: 0,
          followingCount: 0,
          connectionsCount: 0,
          verified: false,
          isDemo: false,
          status: 'active',
        });
      }

      setSuccessStep(true);
      window.setTimeout(() => {
        navigate('/onboarding');
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const session = await signInWithGoogle();
      if (session) {
        navigate(session.user.onboardingCompleted ? '/' : '/onboarding');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080B12] orange:bg-[#FFF3E8] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-slate-200 dark:border-slate-800 orange:border-orange-200 bg-white dark:bg-[#101827] overflow-hidden shadow-2xl">
        {/* Left Brand Story Column */}
        <div className="lg:col-span-5 relative bg-gradient-to-br from-[#160A04] via-[#1C0D06] to-[#0B0908] text-white p-8 sm:p-10 flex flex-col justify-between overflow-hidden">
          <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-orange-600/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl" />

          <div className="relative z-10 space-y-6">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 font-display font-bold text-lg text-white shadow-lg shadow-orange-500/30">
                F
              </div>
              <FlickWordmark size="lg" onDark />
            </Link>

            <div className="space-y-3 pt-4">
              <h1 className="text-3xl font-bold tracking-tight text-balance">
                Every new creator has a chance.
              </h1>
              <p className="text-sm text-orange-100/80 leading-relaxed">
                Share short-form demos, build a living portfolio, connect with collaborators worldwide, and unlock purposeful career opportunities.
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-8 space-y-3 border-t border-white/10 text-xs text-orange-100/80">
            <p className="font-medium text-white">Create. Share. Discover. Connect. Grow.</p>
            <p>Already have a Flick account?{' '}
              <Link to="/login" className="text-orange-400 font-semibold hover:underline">
                Sign in here
              </Link>
            </p>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-6 sm:p-10">
          {successStep ? (
            <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Welcome to Flick, {fullName.split(' ')[0]}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm">
                Your account is ready. Launching your professional onboarding...
              </p>
              <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex flex-wrap items-baseline gap-1.5">
                    <span>Create your</span>
                    <FlickWordmark size="sm" />
                    <span>account</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select your profile type and claim your handle.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignUp}
                  disabled={googleLoading}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-orange-500/50 transition-colors whitespace-nowrap"
                >
                  <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
                </button>
              </div>

              {/* Account Type Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Account Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ACCOUNT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = accountType === opt.type;
                    return (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => setAccountType(opt.type)}
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-orange-600 bg-orange-600/10 text-orange-600 dark:text-orange-400'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080B12] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <Icon className="h-4 w-4 mb-1.5" />
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Profile Photo */}
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#080B12] flex items-center justify-center shrink-0">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Sparkles className="h-5 w-5 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{avatarPreview ? 'Change Photo' : 'Add Photo (Optional)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarFileSelect}
                      className="sr-only"
                    />
                  </label>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarBlob(null);
                        setAvatarPreview(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <input
                      required
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                      placeholder="mayalin.ai"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] pl-3.5 pr-9 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      {usernameStatus === 'checking' && (
                        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                      )}
                      {usernameStatus === 'available' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                      {usernameStatus === 'taken' && (
                        <AlertCircle className="h-4 w-4 text-rose-500" />
                      )}
                    </div>
                  </div>
                  {usernameStatus === 'available' && (
                    <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                      @{username.trim()} is available
                    </p>
                  )}
                  {usernameStatus === 'taken' && usernameReason && (
                    <p className="mt-1 text-[11px] text-rose-500">{usernameReason}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maya@studio.io"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars, A-z & 0-9"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      required
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((s) => !s)}
                      aria-label={showConfirm ? 'Hide confirmation' : 'Show confirmation'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Password Strength Meter */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        strength.score >= step ? strength.color : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{strength.label}</p>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 rounded accent-orange-600"
                />
                <span>
                  I agree to Flick’s Terms of Service and Privacy Policy, and understand how my public creator profile is displayed.
                </span>
              </label>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity shadow-lg shadow-orange-600/20"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating your Flick account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>

      {cropFile && (
        <ImageCropModal
          file={cropFile}
          mode="avatar"
          onCancel={() => setCropFile(null)}
          onConfirm={(blob, preview) => {
            setAvatarBlob(blob);
            setAvatarPreview(preview);
            setCropFile(null);
          }}
        />
      )}
    </div>
  );
};
