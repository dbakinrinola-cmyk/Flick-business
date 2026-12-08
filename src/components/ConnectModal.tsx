import React, { useState } from 'react';
import { Sparkles, X, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { createNotification, sendConnectionRequest } from '../lib/flickApi';
import { NETWORKING_GOALS, type Profile } from '../types/flick';
import { MediaAvatar } from './MediaAvatar';

interface ConnectModalProps {
  target: Profile | null;
  onClose: () => void;
  onConnected?: (targetUid: string) => void;
}

export const ConnectModal: React.FC<ConnectModalProps> = ({ target, onClose, onConnected }) => {
  const { user, profile, openAuthModal, getFreshToken } = useAuth();
  const { emitNotification } = useSocket();
  const [goal, setGoal] = useState<string>(NETWORKING_GOALS[6]);
  const [whyConnect, setWhyConnect] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!target) return null;

  const handleDraftWithAI = async () => {
    if (!user || !profile) {
      openAuthModal('Sign in to draft personalized intros with the AI Networking Assistant.');
      return;
    }
    setAiLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch('/api/ai/networking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'draft_intro',
          userProfile: {
            displayName: profile.displayName,
            headline: profile.headline,
            industry: profile.industry,
            skills: profile.skills,
            networkingGoals: profile.networkingGoals,
          },
          targetProfile: {
            uid: target.uid,
            displayName: target.displayName,
            headline: target.headline,
            bio: target.bio,
            industry: target.industry,
            skills: target.skills,
          },
          customPrompt: `Networking goal: ${goal}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not draft introduction');
      const suggestion = data.suggestions?.[0];
      if (suggestion) {
        setWhyConnect(suggestion.draftMessage || suggestion.detail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI draft failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      openAuthModal('Sign in to send a professional connection request.');
      return;
    }
    if (whyConnect.trim().length < 8) {
      setError('Please add a brief "Why connect?" note (at least 8 characters).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { persisted } = await sendConnectionRequest(
        user.uid,
        target.uid,
        whyConnect.trim(),
        goal
      );
      if (persisted) {
        const notif = await createNotification({
          recipientId: target.uid,
          actorId: user.uid,
          actorName: profile.displayName,
          actorPhotoUrl: profile.photoUrl,
          type: 'connection_request',
          title: 'New connection request',
          body: `${profile.displayName} wants to connect (${goal}): "${whyConnect.trim().slice(0, 80)}"`,
          targetPath: '/connect',
        });
        emitNotification(target.uid, notif);
      }
      onConnected?.(target.uid);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <MediaAvatar src={target.photoUrl} name={target.displayName} size="md" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Connect with {target.displayName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {target.headline}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close connection modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Networking goal
            </label>
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              {NETWORKING_GOALS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Why connect?
              </label>
              <button
                type="button"
                onClick={handleDraftWithAI}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{aiLoading ? 'Drafting...' : 'Draft with AI'}</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={whyConnect}
              onChange={(e) => setWhyConnect(e.target.value)}
              placeholder="I watched your AI product demonstration and would love to collaborate on a similar project."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-500">{error}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? 'Sending...' : 'Send Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
