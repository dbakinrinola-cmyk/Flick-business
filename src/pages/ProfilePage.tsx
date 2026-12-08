import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  MapPin,
  Pin,
  Plus,
  Edit3,
  UserPlus,
  Flag,
  Ban,
  ExternalLink,
  X,
  Briefcase,
  GraduationCap,
  Award,
  Globe,
  Languages,
  Link2,
  Lock,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  fetchPublicProfileApi,
  mapBackendProfileToUiProfile,
} from '../lib/authClient';
import {
  createNotification,
  createProject,
  fetchProfileById,
  submitReport,
  toggleFollowCreator,
  toggleVideoPin,
  updatePrivacySettings,
} from '../lib/flickApi';
import { MediaAvatar } from '../components/MediaAvatar';
import type {
  BackendFullProfile,
  Profile,
  ProjectItem,
  VideoPost,
} from '../types/flick';

interface ProfilePageProps {
  profiles: Profile[];
  videos: VideoPost[];
  projects: ProjectItem[];
  followingIds: string[];
  onToggleFollowLocal: (targetUid: string, nextFollowing: boolean) => void;
  onConnectClick: (target: Profile) => void;
  onProjectCreated: (proj: ProjectItem) => void;
  onVideoUpdated: (video: VideoPost) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  profiles,
  videos,
  projects,
  followingIds,
  onToggleFollowLocal,
  onConnectClick,
  onProjectCreated,
  onVideoUpdated,
}) => {
  const { uid } = useParams<{ uid?: string }>();
  const {
    user,
    firebaseUser,
    profile: myProfile,
    backendProfile: myBackendProfile,
    privateSettings,
    idToken,
    openAuthModal,
    refreshProfile,
  } = useAuth();
  const { onlineUserIds, emitNotification } = useSocket();
  const navigate = useNavigate();

  const targetUid = uid || user?.uid;
  const isOwnProfile = Boolean(
    user &&
      targetUid &&
      (targetUid === user.uid || targetUid.toLowerCase() === user.username.toLowerCase())
  );

  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [viewedBackend, setViewedBackend] = useState<BackendFullProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [projOpen, setProjOpen] = useState(false);

  // New Project form
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState('Product Engineering');
  const [projSummary, setProjSummary] = useState('');
  const [projTech, setProjTech] = useState('TypeScript, React, Three.js');
  const [projUrl, setProjUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!targetUid) {
      setViewedProfile(null);
      setViewedBackend(null);
      return;
    }
    if (isOwnProfile && myProfile) {
      setViewedProfile(myProfile);
      setViewedBackend(myBackendProfile);
      return;
    }

    const local = profiles.find(
      (p) => p.uid === targetUid || p.handle.toLowerCase() === targetUid.toLowerCase()
    );
    if (local) {
      setViewedProfile(local);
    }

    setLoadingProfile(!local);
    fetchPublicProfileApi(targetUid, idToken)
      .then((res) => {
        if (!active) return;
        if (res.profile) {
          setViewedBackend(res.profile);
          const mapped = mapBackendProfileToUiProfile(res.profile);
          setViewedProfile((prev) =>
            prev
              ? {
                  ...prev,
                  ...mapped,
                  followersCount: prev.followersCount,
                  followingCount: prev.followingCount,
                  connectionsCount: prev.connectionsCount,
                }
              : mapped
          );
        }
      })
      .catch(async () => {
        if (!active || local) return;
        const fb = await fetchProfileById(targetUid).catch(() => null);
        if (active) setViewedProfile(fb);
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [targetUid, isOwnProfile, myProfile, myBackendProfile, profiles, idToken]);

  // Respect privacy setting for profile visit notifications (only emit Firestore doc when Firebase Auth session is active)
  useEffect(() => {
    if (!user || !firebaseUser || !myProfile || !viewedProfile || isOwnProfile || viewedProfile.isDemo) return;
    if (privateSettings?.privacyShowVisits === false) return;
    createNotification({
      recipientId: viewedProfile.uid,
      actorId: user.uid,
      actorName: myProfile.displayName,
      actorPhotoUrl: myProfile.photoUrl,
      type: 'profile_visit',
      title: 'Profile visit',
      body: `${myProfile.displayName} viewed your Flick portfolio.`,
      targetPath: `/profile/${user.uid}`,
    })
      .then((notif) => emitNotification(viewedProfile.uid, notif))
      .catch(() => {});
  }, [viewedProfile?.uid]);

  const userVideos = useMemo(() => {
    if (!viewedProfile) return [];
    return videos
      .filter((v) => v.authorId === viewedProfile.uid && v.status === 'published')
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [videos, viewedProfile]);

  const userProjects = useMemo(() => {
    if (!viewedProfile) return [];
    const fromBackend: ProjectItem[] = (viewedBackend?.projects || []).map((bp) => ({
      id: bp.id,
      ownerId: viewedProfile.uid,
      ownerName: viewedProfile.displayName,
      title: bp.title,
      summary: bp.summary,
      category: bp.category,
      techStack: bp.techStack,
      liveUrl: bp.liveUrl || undefined,
      repoUrl: bp.repoUrl || undefined,
      featured: bp.featured,
      status: 'active',
      isDemo: false,
    }));
    const fromFeed = projects.filter((p) => p.ownerId === viewedProfile.uid);
    const seen = new Set(fromBackend.map((p) => p.id));
    return [...fromBackend, ...fromFeed.filter((p) => !seen.has(p.id))];
  }, [projects, viewedProfile, viewedBackend]);

  if (!targetUid) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Your Professional Creator Portfolio
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in or create a Flick account to showcase your videos, featured projects, experience, and networking goals.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('Sign in to create and customize your Flick profile.')}
            className="rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-6 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Create Account
          </button>
        </div>
      </div>
    );
  }

  if (loadingProfile || !viewedProfile) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-12 text-sm text-slate-500">
        {loadingProfile ? 'Loading creator profile...' : 'Creator profile not found.'}
      </div>
    );
  }

  const openEditor = () => {
    navigate('/profile/edit');
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !myProfile || !projTitle.trim()) return;
    const created = await createProject({
      ownerId: user.uid,
      ownerName: myProfile.displayName,
      title: projTitle.trim(),
      summary: projSummary.trim(),
      category: projCategory.trim(),
      techStack: projTech
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12),
      ...(projUrl.trim() ? { liveUrl: projUrl.trim() } : {}),
      featured: true,
      status: 'active',
      isDemo: false,
    });
    onProjectCreated(created);
    setProjOpen(false);
    setProjTitle('');
    setProjSummary('');
  };

  const handleBlock = async () => {
    if (!user || !privateSettings) return;
    const next = Array.from(new Set([...(privateSettings.blockedUids || []), viewedProfile.uid]));
    await updatePrivacySettings(user.uid, { blockedUids: next });
    await refreshProfile();
    navigate('/');
  };

  const isFollowing = followingIds.includes(viewedProfile.uid);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {/* Cover & Identity Card */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] overflow-hidden">
        <div className="h-44 sm:h-56 w-full bg-slate-900 relative overflow-hidden">
          <img
            src={viewedProfile.coverUrl || '/src/assets/images/profile_cover_futuristic_1796469321353.jpg'}
            alt={`${viewedProfile.displayName} cover`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
        </div>

        <div className="px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="flex items-end gap-4">
              <div className="rounded-full ring-4 ring-white dark:ring-[#101827]">
                <MediaAvatar
                  src={viewedProfile.photoUrl}
                  name={viewedProfile.displayName}
                  size="xl"
                  online={onlineUserIds.includes(viewedProfile.uid)}
                />
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {viewedProfile.displayName}
                  </h1>
                  {viewedProfile.verified && (
                    <BadgeCheck className="h-5 w-5 text-orange-500 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{viewedProfile.handle} · {viewedProfile.industry}
                  {viewedProfile.accountType ? ` · ${viewedProfile.accountType}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit Profile & Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Project</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!user) {
                        openAuthModal('Sign in to follow creators.');
                        return;
                      }
                      onToggleFollowLocal(viewedProfile.uid, !isFollowing);
                      await toggleFollowCreator(user.uid, viewedProfile.uid, isFollowing).catch(() =>
                        onToggleFollowLocal(viewedProfile.uid, isFollowing)
                      );
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onConnectClick(viewedProfile)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Connect</span>
                  </button>
                  {user && (
                    <>
                      <button
                        type="button"
                        onClick={handleBlock}
                        title="Block user"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:text-rose-500"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          submitReport(user.uid, 'user', viewedProfile.uid, 'Abusive profile')
                        }
                        title="Report profile"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:text-amber-500"
                      >
                        <Flag className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <p className="mt-4 text-sm sm:text-base font-medium text-slate-900 dark:text-white">
            {viewedProfile.headline}
          </p>
          {viewedProfile.bio && (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
              {viewedProfile.bio}
            </p>
          )}

          {viewedBackend?.isPrivateRestricted && !isOwnProfile && (
            <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] p-4 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <Lock className="h-4 w-4 text-slate-400 shrink-0" />
              <span>This creator keeps their extended portfolio private.</span>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            {viewedProfile.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                <span>{viewedProfile.location}</span>
              </span>
            )}
            {viewedProfile.website && (
              <a
                href={viewedProfile.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-orange-600 dark:text-orange-400 hover:underline"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{viewedProfile.website.replace(/^https?:\/\//, '')}</span>
              </a>
            )}
            {(viewedProfile.languages || []).length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Languages className="h-3.5 w-3.5" />
                <span>{viewedProfile.languages?.join(' · ')}</span>
              </span>
            )}
            <span className="tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {viewedProfile.followersCount} followers
            </span>
            <span className="tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {viewedProfile.connectionsCount} connections
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <p className="text-slate-500 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">Skills:</strong>{' '}
              {viewedProfile.skills.join(' · ') || 'No skills listed'}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">Open to:</strong>{' '}
              {viewedProfile.networkingGoals.join(' · ') || 'Networking & collaboration'}
            </p>
            {(viewedProfile.portfolioLinks || []).length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                <strong className="text-slate-800 dark:text-slate-200">Links:</strong>
                {viewedProfile.portfolioLinks?.map((lnk, idx) => (
                  <a
                    key={idx}
                    href={lnk}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    <Link2 className="h-3 w-3" />
                    <span>{lnk.replace(/^https?:\/\//, '')}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Professional Introduction Video (if provided) */}
      {viewedProfile.introVideoUrl && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Professional Introduction Video
          </h2>
          <video
            src={viewedProfile.introVideoUrl}
            controls
            playsInline
            className="w-full max-h-96 rounded-xl bg-black object-cover"
          />
        </section>
      )}

      {/* Pinned & Published Videos */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Creator Videos ({userVideos.length})
        </h2>
        {userVideos.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No published videos yet.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {userVideos.map((vid) => (
              <div
                key={vid.id}
                className="relative aspect-[9/16] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900"
              >
                <img
                  src={vid.thumbnailUrl || vid.mediaUrl}
                  alt={vid.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                {isOwnProfile && !vid.isDemo && (
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleVideoPin(vid.id, !vid.pinned);
                      onVideoUpdated({ ...vid, pinned: !vid.pinned });
                    }}
                    title={vid.pinned ? 'Unpin video' : 'Pin video'}
                    className={`absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md ${
                      vid.pinned ? 'bg-orange-600 text-white' : 'bg-black/50 text-white'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                )}
                {vid.pinned && (
                  <span className="absolute top-3 left-3 text-[11px] font-semibold text-amber-300">
                    Pinned
                  </span>
                )}
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <p className="text-xs font-semibold line-clamp-2">{vid.title}</p>
                  <p className="mt-1 text-[11px] text-slate-300 tabular-nums">
                    {vid.likesCount} likes · {vid.category}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Featured Projects */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Featured Projects ({userProjects.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {userProjects.map((proj) => (
            <div
              key={proj.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                    {proj.category}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {proj.title}
                  </h3>
                </div>
                {proj.liveUrl && (
                  <a
                    href={proj.liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline shrink-0"
                  >
                    <span>Live</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{proj.summary}</p>
              <p className="text-xs text-slate-500">{proj.techStack.join(' · ')}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Experience, Education & Certifications */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-orange-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Experience</h3>
          </div>
          {(viewedProfile.experience || []).length === 0 ? (
            <p className="text-xs text-slate-500">No experience entries added yet.</p>
          ) : (
            <div className="space-y-3">
              {viewedProfile.experience?.map((exp, idx) => (
                <div key={idx}>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{exp.role}</p>
                  <p className="text-xs text-slate-500">
                    {exp.company} · {exp.period}
                  </p>
                  {exp.summary && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{exp.summary}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Education</h3>
          </div>
          {(viewedProfile.education || []).length === 0 ? (
            <p className="text-xs text-slate-500">No education entries added yet.</p>
          ) : (
            <div className="space-y-3">
              {viewedProfile.education?.map((ed, idx) => (
                <div key={idx}>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{ed.school}</p>
                  <p className="text-xs text-slate-500">
                    {ed.degree} · {ed.period}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-orange-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Achievements & Certifications
            </h3>
          </div>
          {(viewedProfile.certifications || []).length === 0 ? (
            <p className="text-xs text-slate-500">No certifications listed yet.</p>
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {viewedProfile.certifications?.map((c, idx) => (
                <li key={idx}>· {c}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Edit Profile is handled by dedicated /profile/edit route */}

      {/* Add Project Modal */}
      {projOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleAddProject}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Add Portfolio Project
              </h3>
              <button type="button" onClick={() => setProjOpen(false)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              placeholder="Project title"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              value={projCategory}
              onChange={(e) => setProjCategory(e.target.value)}
              placeholder="Category"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <textarea
              required
              rows={3}
              value={projSummary}
              onChange={(e) => setProjSummary(e.target.value)}
              placeholder="Concise summary of problem, build, and outcome"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              value={projTech}
              onChange={(e) => setProjTech(e.target.value)}
              placeholder="Tech stack (comma-separated)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="url"
              value={projUrl}
              onChange={(e) => setProjUrl(e.target.value)}
              placeholder="Live URL (optional)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProjOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                Add Project
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
