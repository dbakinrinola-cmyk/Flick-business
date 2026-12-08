import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  Upload,
  Sparkles,
  Square,
  CircleDot,
  Send,
  Save,
  MapPin,
  Link2,
  Check,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createVideoPost, fetchUserVideos, publishDraftVideo } from '../lib/flickApi';
import { VIDEO_CATEGORIES, type VideoCategory, type VideoPost } from '../types/flick';

interface CreateStudioPageProps {
  onVideoPublished: (video: VideoPost) => void;
}

export const CreateStudioPage: React.FC<CreateStudioPageProps> = ({ onVideoPublished }) => {
  const { user, profile, openAuthModal, getFreshToken } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'upload' | 'record'>('upload');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtagsRaw, setHashtagsRaw] = useState('#BuildInPublic #FlickCreator');
  const [category, setCategory] = useState<VideoCategory>('Technology');
  const [location, setLocation] = useState('');
  const [projectLink, setProjectLink] = useState('');

  const [mediaUrl, setMediaUrl] = useState('/src/assets/images/creator_ai_demo_1796469321292.jpg');
  const [mediaType, setMediaType] = useState<'video' | 'image' | 'showcase'>('showcase');
  const [uploading, setUploading] = useState(false);

  // Camera recording state
  const [recording, setRecording] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // AI Captions
  const [aiTone, setAiTone] = useState<'inspiring' | 'concise' | 'storytelling' | 'technical'>('inspiring');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCaptions, setAiCaptions] = useState<string[]>([]);

  const [drafts, setDrafts] = useState<VideoPost[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchUserVideos(user.uid).then((list) => {
      setDrafts(list.filter((v) => v.status === 'draft'));
    });
  }, [user]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const uploadFileToServer = async (file: File | Blob, filename: string) => {
    if (!user) {
      openAuthModal('Sign in to upload media to Flick.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const formData = new FormData();
      formData.append('media', file, filename);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setMediaUrl(data.url);
      setMediaType(data.mediaType);
      setSuccessMsg('Media uploaded and optimized.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFileToServer(file, file.name);
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }
    } catch {
      setError('Camera or microphone access was denied. You can still upload a video or image file.');
    }
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCameraActive(false);
      await uploadFileToServer(blob, `flick-recording-${Date.now()}.webm`);
    };
    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const handleAICaption = async () => {
    if (!user || !profile) {
      openAuthModal('Sign in to generate AI captions and hashtags.');
      return;
    }
    const topic = title.trim() || caption.trim();
    if (topic.length < 3) {
      setError('Enter a short title or topic first so AI can tailor your captions.');
      return;
    }
    setAiLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch('/api/ai/caption', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          topic,
          category,
          tone: aiTone,
          role: profile.headline,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI caption failed');
      if (Array.isArray(data.captions)) setAiCaptions(data.captions);
      if (Array.isArray(data.hashtags) && data.hashtags.length > 0) {
        setHashtagsRaw(data.hashtags.join(' '));
      }
      if (!title.trim() && data.hookTitle) {
        setTitle(data.hookTitle);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI assistant error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveOrPublish = async (status: 'published' | 'draft') => {
    if (!user || !profile) {
      openAuthModal('Sign in to publish or save your Flick post.');
      return;
    }
    if (!title.trim()) {
      setError('Please add a title for your Flick.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const hashtags = hashtagsRaw
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .slice(0, 10);

      const created = await createVideoPost({
        authorId: user.uid,
        authorName: profile.displayName,
        authorHandle: profile.handle,
        authorHeadline: profile.headline,
        authorPhotoUrl: profile.photoUrl,
        authorVerified: profile.verified,
        title: title.trim(),
        caption: caption.trim(),
        hashtags,
        category,
        mediaUrl,
        mediaType,
        ...(mediaType === 'image' || mediaType === 'showcase' ? { thumbnailUrl: mediaUrl } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(projectLink.trim() ? { projectLink: projectLink.trim() } : {}),
        pinned: false,
        isDemo: false,
        status,
      });

      if (status === 'published') {
        onVideoPublished(created);
        navigate('/');
      } else {
        setDrafts((prev) => [created, ...prev]);
        setSuccessMsg('Saved to drafts.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save post');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Create Studio
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Record or upload demos, tutorials, career stories, and project launches.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Studio Form */}
        <div className="lg:col-span-7 space-y-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6">
          {/* Media Source Switch */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                mode === 'upload'
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Media</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('record')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                mode === 'record'
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span>Record Video</span>
            </button>
          </div>

          {mode === 'upload' ? (
            <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-[#080B12]/60 p-6 cursor-pointer hover:border-orange-500 transition-colors text-center">
              <Upload className="h-6 w-6 text-orange-500 mb-2" />
              <span className="text-sm font-medium text-slate-900 dark:text-white">
                {uploading ? 'Uploading media...' : 'Choose MP4, WebM, MOV, JPG, or PNG (max 25MB)'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Optimized for mobile and low-bandwidth streams
              </span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#080B12] p-4 space-y-3">
              <video
                ref={videoPreviewRef}
                autoPlay
                muted
                playsInline
                className="w-full aspect-video rounded-xl bg-black object-cover"
              />
              <div className="flex items-center justify-center gap-3">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Enable Camera
                  </button>
                ) : !recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <CircleDot className="h-4 w-4" />
                    <span>Start Recording</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    <Square className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                    <span>Stop & Upload</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Post Fields */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Title / Hook
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. How we reduced WebSocket sync latency by 60%"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Caption & Story
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value as typeof aiTone)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-2 py-1 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <option value="inspiring">Inspiring</option>
                    <option value="technical">Technical</option>
                    <option value="storytelling">Storytelling</option>
                    <option value="concise">Concise</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAICaption}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{aiLoading ? 'Generating...' : 'AI Captions & Tags'}</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share the context, challenge, or takeaway for creators and collaborators..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />

              {aiCaptions.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500">
                    Click any suggestion to apply:
                  </p>
                  {aiCaptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCaption(opt)}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:border-orange-500/50 transition-colors"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Professional Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VideoCategory)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {VIDEO_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Hashtags
                </label>
                <input
                  type="text"
                  value={hashtagsRaw}
                  onChange={(e) => setHashtagsRaw(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Location (optional)
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="London, UK"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Project or Portfolio Link (optional)
                </label>
                <div className="relative">
                  <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="url"
                    value={projectLink}
                    onChange={(e) => setProjectLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {error && <p className="text-xs text-rose-500">{error}</p>}
            {successMsg && (
              <p className="inline-flex items-center gap-1.5 text-xs text-emerald-500">
                <Check className="h-3.5 w-3.5" />
                <span>{successMsg}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleSaveOrPublish('draft')}
                disabled={saving || uploading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveOrPublish('published')}
                disabled={saving || uploading}
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{saving ? 'Publishing...' : 'Publish to Feed'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Live Vertical Preview */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Live Feed Preview
          </h2>
          <div className="relative mx-auto max-w-[320px] aspect-[9/16] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#080B12] shadow-2xl">
            {mediaType === 'video' ? (
              <video
                src={mediaUrl}
                controls
                muted
                loop
                playsInline
                className="h-full w-full object-cover"
              />
            ) : (
              <img
                src={mediaUrl}
                alt="Preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
            <div className="absolute bottom-5 left-4 right-4 text-white space-y-1.5">
              <p className="text-[11px] text-amber-300 font-medium">
                {category} {location ? `· ${location}` : ''}
              </p>
              <p className="text-xs font-semibold">
                {profile?.displayName || 'Your Creator Name'}
              </p>
              <h3 className="text-sm font-semibold leading-snug">
                {title || 'Your video headline appears here'}
              </h3>
              <p className="text-xs text-slate-200 line-clamp-3">
                {caption || 'Your story, takeaways, and project context appear in the overlay.'}
              </p>
              <p className="text-[11px] text-amber-300 truncate">{hashtagsRaw}</p>
            </div>
          </div>

          {/* Saved Drafts */}
          {drafts.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Saved Drafts ({drafts.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {drafts.map((d) => (
                  <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {d.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{d.category}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await publishDraftVideo(d.id);
                        setDrafts((prev) => prev.filter((x) => x.id !== d.id));
                        onVideoPublished({ ...d, status: 'published' });
                        navigate('/');
                      }}
                      className="rounded-lg bg-orange-600 px-3 py-1 text-xs font-medium text-white hover:bg-orange-700 shrink-0"
                    >
                      Publish
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
