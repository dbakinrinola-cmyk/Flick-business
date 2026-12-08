import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Pause,
  UserPlus,
  Check,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Flag,
  Send,
  X,
  BadgeCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  addVideoComment,
  createNotification,
  fetchVideoComments,
  incrementVideoShare,
  submitReport,
  toggleFollowCreator,
  toggleVideoLike,
  toggleVideoSave,
} from '../lib/flickApi';
import { MediaAvatar } from '../components/MediaAvatar';
import { VIDEO_CATEGORIES, type CommentItem, type Profile, type VideoPost } from '../types/flick';

interface HomeFeedPageProps {
  videos: VideoPost[];
  profiles: Profile[];
  followingIds: string[];
  likedIds: Set<string>;
  savedIds: Set<string>;
  onToggleFollowLocal: (targetUid: string, nextFollowing: boolean) => void;
  onToggleLikeLocal: (videoId: string, nextLiked: boolean) => void;
  onToggleSaveLocal: (videoId: string, nextSaved: boolean) => void;
  onIncrementShareLocal?: (videoId: string) => void;
  onConnectClick: (target: Profile) => void;
}

export const HomeFeedPage: React.FC<HomeFeedPageProps> = ({
  videos,
  profiles,
  followingIds,
  likedIds,
  savedIds,
  onToggleFollowLocal,
  onToggleLikeLocal,
  onToggleSaveLocal,
  onIncrementShareLocal,
  onConnectClick,
}) => {
  const { user, profile, openAuthModal } = useAuth();
  const { emitNotification } = useSocket();
  const navigate = useNavigate();

  const [selectedCategory, setSelectedCategory] = useState<string>('For You');
  const [muted, setMuted] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const [commentsTarget, setCommentsTarget] = useState<VideoPost | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<VideoPost | null>(null);
  const [reportReason, setReportReason] = useState('Misleading or spam content');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const filteredVideos = videos.filter((v) => {
    if (selectedCategory === 'For You') return true;
    if (selectedCategory === 'Following') return followingIds.includes(v.authorId);
    return v.category === selectedCategory;
  });

  // Track visible slide via IntersectionObserver
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const slides = Array.from(root.querySelectorAll<HTMLElement>('[data-slide-index]'));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idx = Number(entry.target.getAttribute('data-slide-index'));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { root, threshold: [0.65] }
    );

    slides.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [filteredVideos.length, selectedCategory]);

  // Autoplay active video and pause others
  useEffect(() => {
    filteredVideos.forEach((vid, idx) => {
      const el = videoRefs.current[vid.id];
      if (!el) return;
      if (idx === activeIndex && !pausedMap[vid.id]) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    });
  }, [activeIndex, filteredVideos, pausedMap]);

  const scrollToSlide = (idx: number) => {
    const root = containerRef.current;
    if (!root) return;
    const clamped = Math.max(0, Math.min(filteredVideos.length - 1, idx));
    const target = root.querySelector<HTMLElement>(`[data-slide-index="${clamped}"]`);
    target?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleTogglePlay = (videoId: string) => {
    setPausedMap((prev) => ({ ...prev, [videoId]: !prev[videoId] }));
  };

  const handleLike = async (vid: VideoPost) => {
    if (!user || !profile) {
      openAuthModal('Sign in to like and engage with creator videos.');
      return;
    }
    const currentlyLiked = likedIds.has(vid.id);
    onToggleLikeLocal(vid.id, !currentlyLiked);
    if (!currentlyLiked) {
      setHeartBurstId(vid.id);
      window.setTimeout(() => setHeartBurstId(null), 650);
    }
    try {
      const res = await toggleVideoLike(vid, user.uid, currentlyLiked);
      if (res.persisted && !currentlyLiked && vid.authorId !== user.uid) {
        const notif = await createNotification({
          recipientId: vid.authorId,
          actorId: user.uid,
          actorName: profile.displayName,
          actorPhotoUrl: profile.photoUrl,
          type: 'like',
          title: 'New video appreciation',
          body: `${profile.displayName} liked "${vid.title}"`,
          targetPath: '/',
        });
        emitNotification(vid.authorId, notif);
      }
    } catch {
      onToggleLikeLocal(vid.id, currentlyLiked);
    }
  };

  const handleSave = async (vid: VideoPost) => {
    if (!user) {
      openAuthModal('Sign in to save videos to your library.');
      return;
    }
    const currentlySaved = savedIds.has(vid.id);
    onToggleSaveLocal(vid.id, !currentlySaved);
    try {
      await toggleVideoSave(vid, user.uid, currentlySaved);
    } catch {
      onToggleSaveLocal(vid.id, currentlySaved);
    }
  };

  const handleFollow = async (vid: VideoPost) => {
    if (!user || !profile) {
      openAuthModal('Sign in to follow creators on Flick.');
      return;
    }
    if (vid.authorId === user.uid) return;
    const isFollowing = followingIds.includes(vid.authorId);
    onToggleFollowLocal(vid.authorId, !isFollowing);
    try {
      const res = await toggleFollowCreator(user.uid, vid.authorId, isFollowing);
      if (res.persisted && !isFollowing) {
        const notif = await createNotification({
          recipientId: vid.authorId,
          actorId: user.uid,
          actorName: profile.displayName,
          actorPhotoUrl: profile.photoUrl,
          type: 'follow',
          title: 'New follower',
          body: `${profile.displayName} started following your work.`,
          targetPath: `/profile/${user.uid}`,
        });
        emitNotification(vid.authorId, notif);
      }
    } catch {
      onToggleFollowLocal(vid.authorId, isFollowing);
    }
  };

  const handleShare = async (vid: VideoPost) => {
    const shareUrl = `${window.location.origin}/?video=${encodeURIComponent(vid.id)}`;
    onIncrementShareLocal?.(vid.id);
    if (user) {
      void incrementVideoShare(vid.id);
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareToast('Video link copied to clipboard');
      window.setTimeout(() => setShareToast(null), 2200);
    } catch {
      setShareToast('Share ready: ' + shareUrl);
      window.setTimeout(() => setShareToast(null), 2200);
    }
  };

  const openComments = async (vid: VideoPost) => {
    setCommentsTarget(vid);
    setCommentLoading(true);
    const list = await fetchVideoComments(vid.id);
    setComments(list);
    setCommentLoading(false);
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentsTarget) return;
    if (!user || !profile) {
      openAuthModal('Sign in to join the conversation.');
      return;
    }
    if (!commentText.trim()) return;
    const text = commentText.trim();
    setCommentText('');
    const created = await addVideoComment(commentsTarget, profile, text);
    setComments((prev) => [created, ...prev]);
    if (commentsTarget.authorId !== user.uid) {
      const notif = await createNotification({
        recipientId: commentsTarget.authorId,
        actorId: user.uid,
        actorName: profile.displayName,
        actorPhotoUrl: profile.photoUrl,
        type: 'comment',
        title: 'New comment on your Flick',
        body: `${profile.displayName}: "${text.slice(0, 80)}"`,
        targetPath: '/',
      });
      emitNotification(commentsTarget.authorId, notif);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    if (!user) {
      openAuthModal('Sign in to report content.');
      return;
    }
    await submitReport(user.uid, 'video', reportTarget.id, reportReason);
    setReportTarget(null);
    setShareToast('Report submitted to moderation team');
    window.setTimeout(() => setShareToast(null), 2400);
  };

  const resolveAuthorProfile = (vid: VideoPost): Profile => {
    const found = profiles.find((p) => p.uid === vid.authorId);
    if (found) return found;
    return {
      uid: vid.authorId,
      displayName: vid.authorName,
      handle: vid.authorHandle,
      headline: vid.authorHeadline || 'Creator on Flick',
      bio: '',
      location: vid.location || 'Global',
      industry: vid.category,
      photoUrl: vid.authorPhotoUrl,
      skills: [],
      networkingGoals: [],
      followersCount: 0,
      followingCount: 0,
      connectionsCount: 0,
      verified: Boolean(vid.authorVerified),
      isDemo: vid.isDemo,
      status: 'active',
    };
  };

  return (
    <div className="relative h-full w-full flex flex-col bg-[#080B12] orange:bg-[#140A04]">
      {/* Translucent Top Category Ribbon */}
      <div className="absolute top-3 left-0 right-0 z-20 px-3 sm:px-6 flex items-center justify-center pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full rounded-2xl border border-white/15 bg-black/50 backdrop-blur-md p-1">
          {['For You', 'Following', ...VIDEO_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setActiveIndex(0);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Prev/Next Vertical Controls */}
      <div className="hidden md:flex flex-col gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-20">
        <button
          type="button"
          onClick={() => scrollToSlide(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="Previous video"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-white hover:bg-white/15 disabled:opacity-30 transition-colors"
        >
          <ChevronUp className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => scrollToSlide(activeIndex + 1)}
          disabled={activeIndex >= filteredVideos.length - 1}
          aria-label="Next video"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-white hover:bg-white/15 disabled:opacity-30 transition-colors"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>

      {shareToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 rounded-xl border border-white/15 bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-xl">
          {shareToast}
        </div>
      )}

      {/* Vertical Snap Scroll Feed */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-scroll snap-y snap-mandatory no-scrollbar"
      >
        {filteredVideos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-white">
            <h3 className="text-lg font-semibold">No videos in {selectedCategory} yet</h3>
            <p className="mt-2 text-sm text-slate-400 max-w-sm">
              {selectedCategory === 'Following'
                ? 'Follow creators from the For You feed or Discover page to build your stream.'
                : 'Be the first creator to publish in this category.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/create')}
              className="mt-5 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Open Create Studio
            </button>
          </div>
        ) : (
          filteredVideos.map((vid, idx) => {
            const isLiked = likedIds.has(vid.id);
            const isSaved = savedIds.has(vid.id);
            const isFollowing = followingIds.includes(vid.authorId);
            const isPaused = Boolean(pausedMap[vid.id]);
            const isActive = idx === activeIndex;
            const authorProfile = resolveAuthorProfile(vid);

            return (
              <section
                key={vid.id}
                data-slide-index={idx}
                className="relative h-full w-full snap-start snap-always flex items-center justify-center px-0 sm:px-4 py-0 sm:py-4"
              >
                {/* Centered 9:16 Vertical Stage on Desktop / Full Viewport on Mobile */}
                <div className="relative h-full w-full sm:max-w-[440px] sm:max-h-[820px] sm:rounded-3xl overflow-hidden bg-[#0D1322] border-0 sm:border sm:border-white/10 shadow-2xl">
                  {/* Media Layer */}
                  <div
                    onClick={() => handleTogglePlay(vid.id)}
                    onDoubleClick={() => handleLike(vid)}
                    className="relative h-full w-full cursor-pointer select-none"
                  >
                    {vid.mediaType === 'video' ? (
                      <video
                        ref={(el) => {
                          videoRefs.current[vid.id] = el;
                        }}
                        src={vid.mediaUrl}
                        poster={vid.thumbnailUrl}
                        loop
                        playsInline
                        muted={muted}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <motion.img
                        src={vid.mediaUrl}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        animate={
                          isActive && !isPaused
                            ? { scale: [1, 1.05, 1] }
                            : { scale: 1 }
                        }
                        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
                        className="h-full w-full object-cover"
                      />
                    )}

                    {/* Measured Gradient Scrim for 4.5:1 text legibility */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/35" />

                    {/* Center Pause Indicator */}
                    {isPaused && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 backdrop-blur-md text-white">
                          <Play className="h-7 w-7 ml-0.5" />
                        </div>
                      </div>
                    )}

                    {/* Double-tap Heart Burst */}
                    <AnimatePresence>
                      {heartBurstId === vid.id && (
                        <motion.div
                          initial={{ scale: 0.4, opacity: 0 }}
                          animate={{ scale: 1.25, opacity: 1 }}
                          exit={{ scale: 1.5, opacity: 0 }}
                          transition={{ duration: 0.45 }}
                          className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        >
                          <Heart className="h-24 w-24 fill-rose-500 text-rose-500 drop-shadow-2xl" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Top-Right Video Controls (Play/Pause, Mute, Report) */}
                  <div className="absolute top-16 sm:top-4 right-3 z-10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePlay(vid.id)}
                      aria-label={isPaused ? 'Play' : 'Pause'}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 backdrop-blur-md text-white hover:bg-black/65 transition-colors"
                    >
                      {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? 'Unmute' : 'Mute'}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 backdrop-blur-md text-white hover:bg-black/65 transition-colors"
                    >
                      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTarget(vid)}
                      aria-label="Report video"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 backdrop-blur-md text-slate-200 hover:bg-black/65 transition-colors"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Right Vertical Action Rail */}
                  <div className="absolute right-3 bottom-6 z-10 flex flex-col items-center gap-4">
                    <div className="relative flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => navigate(`/profile/${vid.authorId}`)}
                        className="rounded-full ring-2 ring-white/40"
                      >
                        <MediaAvatar
                          src={vid.authorPhotoUrl}
                          name={vid.authorName}
                          size="md"
                        />
                      </button>
                      {user?.uid !== vid.authorId && (
                        <button
                          type="button"
                          onClick={() => handleFollow(vid)}
                          aria-label={isFollowing ? 'Following' : 'Follow creator'}
                          className={`-mt-2.5 flex h-6 w-6 items-center justify-center rounded-full text-white shadow-md transition-colors ${
                            isFollowing ? 'bg-emerald-600' : 'bg-orange-600 hover:bg-orange-700'
                          }`}
                        >
                          {isFollowing ? <Check className="h-3.5 w-3.5" /> : <UserPlus className="h-3 w-3" />}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleLike(vid)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md hover:bg-black/60 transition-colors">
                        <Heart
                          className={`h-5 w-5 ${
                            isLiked ? 'fill-rose-500 text-rose-500' : 'text-white'
                          }`}
                        />
                      </div>
                      <span className="text-[11px] font-medium tabular-nums">{vid.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openComments(vid)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md hover:bg-black/60 transition-colors">
                        <MessageCircle className="h-5 w-5" />
                      </div>
                      <span className="text-[11px] font-medium tabular-nums">{vid.commentsCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSave(vid)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md hover:bg-black/60 transition-colors">
                        <Bookmark
                          className={`h-5 w-5 ${
                            isSaved ? 'fill-orange-400 text-orange-400' : 'text-white'
                          }`}
                        />
                      </div>
                      <span className="text-[11px] font-medium tabular-nums">{vid.savesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShare(vid)}
                      className="flex flex-col items-center gap-1 text-white"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md hover:bg-black/60 transition-colors">
                        <Share2 className="h-5 w-5" />
                      </div>
                      <span className="text-[11px] font-medium tabular-nums">{vid.sharesCount}</span>
                    </button>
                  </div>

                  {/* Bottom Left Creator Info & Caption Overlay */}
                  <div className="absolute left-4 right-20 bottom-6 z-10 text-white space-y-2">
                    {/* Unboxed Typographic Metadata */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-orange-200/90 font-medium">
                      <span>{vid.category}</span>
                      {vid.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{vid.location}</span>
                        </>
                      )}
                      {vid.isDemo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-300">Showcase</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/profile/${vid.authorId}`)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
                      >
                        <span>{vid.authorName}</span>
                        {vid.authorVerified && (
                          <BadgeCheck className="h-4 w-4 text-amber-400 shrink-0" />
                        )}
                      </button>
                      <span className="text-xs text-slate-300">@{vid.authorHandle}</span>
                    </div>

                    <h2 className="text-base font-semibold leading-snug text-white">
                      {vid.title}
                    </h2>

                    <p className="text-xs text-slate-200 leading-relaxed line-clamp-3">
                      {vid.caption}
                    </p>

                    {vid.hashtags.length > 0 && (
                      <p className="text-xs text-amber-300/95 font-medium truncate">
                        {vid.hashtags.join(' ')}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {user?.uid !== vid.authorId && (
                        <button
                          type="button"
                          onClick={() => onConnectClick(authorProfile)}
                          className="rounded-lg bg-orange-600/95 hover:bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                        >
                          Connect
                        </button>
                      )}
                      {vid.projectLink && (
                        <a
                          href={vid.projectLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-200 hover:text-white underline underline-offset-2"
                        >
                          <span>View Project</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Comments Slide-Over Drawer */}
      {commentsTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md h-[75vh] sm:h-[540px] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Discussion · {commentsTarget.commentsCount}
              </h3>
              <button
                type="button"
                onClick={() => setCommentsTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {commentLoading ? (
                <p className="text-xs text-slate-500">Loading comments...</p>
              ) : comments.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Start the conversation—ask about their process or share feedback.
                </p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-3">
                    <MediaAvatar src={c.authorPhotoUrl} name={c.authorName} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {c.authorName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={submitComment}
              className="border-t border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a thoughtful comment..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="submit"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-white hover:bg-orange-700"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Report Video
            </h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option>Misleading or spam content</option>
              <option>Harassment or abusive behavior</option>
              <option>Intellectual property concern</option>
              <option>Inappropriate or unsafe media</option>
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
