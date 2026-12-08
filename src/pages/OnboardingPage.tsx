import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Mail, Plus, X, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { FlickWordmark } from '../components/FlickWordmark';
import { useAuth } from '../context/AuthContext';
import { resendVerificationApi, updateMyProfileApi } from '../lib/authClient';
import { NETWORKING_GOALS, VIDEO_CATEGORIES, type Profile } from '../types/flick';

interface OnboardingPageProps {
  onProfileSynced?: (profile: Profile) => void;
}

export const OnboardingPage: React.FC<OnboardingPageProps> = ({ onProfileSynced }) => {
  const { user, backendProfile, getFreshToken, applyBackendProfile } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [headline, setHeadline] = useState(backendProfile?.headline || '');
  const [industry, setIndustry] = useState(backendProfile?.industry || 'Technology');
  const [professionalCategory, setProfessionalCategory] = useState(
    backendProfile?.professionalCategory || 'Technology'
  );
  const [location, setLocation] = useState(backendProfile?.location || '');
  const [bio, setBio] = useState(backendProfile?.bio || '');

  const [skillInput, setSkillInput] = useState('');
  const [skills, setSkills] = useState<string[]>(
    backendProfile?.skills.map((s) => s.name) || ['Product Strategy', 'Storytelling']
  );
  const [languagesRaw, setLanguagesRaw] = useState(
    (backendProfile?.languages || ['English']).join(', ')
  );
  const [goals, setGoals] = useState<string[]>(
    backendProfile?.networkingGoals || ['Collaborate on projects']
  );

  const [isPublic, setIsPublic] = useState(true);
  const [whoCanConnect, setWhoCanConnect] = useState<'everyone' | 'verified' | 'mutual'>('everyone');
  const [whoCanMessage, setWhoCanMessage] = useState<'anyone' | 'connections' | 'nobody'>('anyone');

  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean || skills.includes(clean) || skills.length >= 20) return;
    setSkills((prev) => [...prev, clean]);
    setSkillInput('');
  };

  const handleResendVerify = async () => {
    const token = await getFreshToken();
    if (!token) return;
    try {
      const res = await resendVerificationApi(token);
      setVerifyMsg(res.message);
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : 'Unable to send verification email.');
    }
  };

  const handleComplete = async () => {
    setSaving(true);
    setError(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please log in again.');

      const languages = languagesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      const res = await updateMyProfileApi(
        token,
        {
          headline: headline.trim() || `${user?.accountType || 'Creator'} on Flick`,
          industry: industry.trim() || 'Technology',
          professionalCategory,
          location: location.trim() || 'Global',
          bio: bio.trim(),
          skills: skills.map((name, idx) => ({ id: `sk_${idx}_${Date.now()}`, name })),
          languages,
          networkingGoals: goals,
          onboardingCompleted: true,
          settings: {
            isPublic,
            whoCanConnect,
            whoCanMessage,
          },
        },
        'PATCH'
      );

      applyBackendProfile(res.profile, res.user);
      if (onProfileSynced) {
        onProfileSynced({
          uid: res.user.id,
          displayName: res.profile.fullName,
          handle: res.profile.username,
          headline: res.profile.headline,
          bio: res.profile.bio,
          location: res.profile.location,
          industry: res.profile.industry,
          photoUrl: res.profile.avatarUrl || '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
          coverUrl: res.profile.coverUrl,
          skills: res.profile.skills.map((s) => s.name),
          networkingGoals: res.profile.networkingGoals,
          followersCount: 0,
          followingCount: 0,
          connectionsCount: 0,
          verified: res.profile.verified,
          isDemo: false,
          status: 'active',
        });
      }
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save onboarding details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080B12] orange:bg-[#FFF3E8] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 orange:border-orange-200 bg-white dark:bg-[#101827] p-6 sm:p-10 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="inline-flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 font-display font-bold text-base text-white shadow-sm shadow-orange-500/25">
              F
            </div>
            <FlickWordmark size="md" />
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Professional Onboarding
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
              Step {step} of 3 · Professional Setup
            </p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {step === 1 && 'Shape your professional identity'}
              {step === 2 && 'Highlight your skills & goals'}
              {step === 3 && 'Privacy preferences & launch'}
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-2 w-8 rounded-full transition-colors ${
                  step >= n ? 'bg-orange-600' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Professional Headline
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Full-Stack Engineer · Building creator productivity tools"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Industry
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={professionalCategory}
                  onChange={(e) => setProfessionalCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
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
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="London, UK"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Short Biography
              </label>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell creators and collaborators what you are working on..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Core Skills
              </label>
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
                  placeholder="Add a skill (e.g. TypeScript, UI Design)"
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => setSkills((prev) => prev.filter((s) => s !== skill))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <span>{skill}</span>
                    <X className="h-3 w-3 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Languages (comma-separated)
              </label>
              <input
                type="text"
                value={languagesRaw}
                onChange={(e) => setLanguagesRaw(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                What brings you to Flick?
              </label>
              <div className="flex flex-wrap gap-2">
                {NETWORKING_GOALS.map((g) => {
                  const selected = goals.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() =>
                        setGoals((prev) =>
                          prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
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

        {step === 3 && (
          <div className="space-y-5">
            {!user?.emailVerified && (
              <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Mail className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Confirm your email ({user?.email})
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {verifyMsg || 'Check your inbox for your single-use verification link.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResendVerify}
                  className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 shrink-0"
                >
                  Resend Link
                </button>
              </div>
            )}

            <div className="space-y-4">
              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Public Creator Profile
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Allow professionals and recruiters to discover your profile on Flick.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 accent-orange-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Who can send connection requests
                  </label>
                  <select
                    value={whoCanConnect}
                    onChange={(e) => setWhoCanConnect(e.target.value as typeof whoCanConnect)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="everyone">Everyone on Flick</option>
                    <option value="verified">Verified creators</option>
                    <option value="mutual">Mutual connections</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Who can direct message you
                  </label>
                  <select
                    value={whoCanMessage}
                    onChange={(e) => setWhoCanMessage(e.target.value as typeof whoCanMessage)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="anyone">Anyone</option>
                    <option value="connections">Connections only</option>
                    <option value="nobody">No one</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-medium text-slate-500 hover:underline"
            >
              Skip for now
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-700"
            >
              <span>Continue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleComplete}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-6 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 shadow-lg shadow-orange-600/20"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Finishing setup...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Launch Flick Feed</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
