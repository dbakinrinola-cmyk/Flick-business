import React, { useState } from 'react';
import { Sparkles, X, ArrowRight, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { OpportunityItem, Profile } from '../types/flick';

interface AIAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  profiles: Profile[];
  opportunities: OpportunityItem[];
  onConnectTarget?: (p: Profile) => void;
  onApplyHeadline?: (headline: string) => void;
}

interface AISuggestion {
  id?: string;
  title: string;
  detail: string;
  draftMessage?: string;
}

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({
  open,
  onClose,
  profiles,
  opportunities,
  onConnectTarget,
  onApplyHeadline,
}) => {
  const { user, profile, openAuthModal, getFreshToken } = useAuth();
  const [action, setAction] = useState<
    'recommend_people' | 'improve_headline' | 'recommend_opportunities' | 'summarize_profile'
  >('recommend_people');
  const [customPrompt, setCustomPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ summary: string; suggestions: AISuggestion[] } | null>(null);

  if (!open) return null;

  const runAssistant = async () => {
    if (!user || !profile) {
      openAuthModal('Sign in to use Flick’s AI Networking Assistant.');
      return;
    }
    setLoading(true);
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
          action,
          userProfile: {
            displayName: profile.displayName,
            headline: profile.headline,
            industry: profile.industry,
            skills: profile.skills,
            networkingGoals: profile.networkingGoals,
          },
          candidates: profiles
            .filter((p) => p.uid !== user.uid)
            .slice(0, 15)
            .map((p) => ({
              uid: p.uid,
              displayName: p.displayName,
              headline: p.headline,
              industry: p.industry,
              skills: p.skills,
              networkingGoals: p.networkingGoals,
            })),
          opportunities: opportunities.slice(0, 12).map((o) => ({
            id: o.id,
            title: o.title,
            company: o.company,
            type: o.type,
            skills: o.skills,
          })),
          customPrompt: customPrompt.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assistant request failed');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm">
      <div className="h-full w-full max-w-lg border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-orange-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                AI Networking Assistant
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Suggests connections & intros. Never sends without your approval.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI assistant"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'recommend_people', label: 'Recommend People' },
              { id: 'improve_headline', label: 'Improve Headline' },
              { id: 'recommend_opportunities', label: 'Match Opportunities' },
              { id: 'summarize_profile', label: 'Profile Insights' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAction(tab.id as typeof action)}
                className={`rounded-xl px-3 py-2 text-xs font-medium text-left transition-colors whitespace-nowrap truncate ${
                  action === tab.id
                    ? 'bg-orange-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Optional focus or goal
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="e.g. Find WebGPU or climate hardware collaborators"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="button"
                onClick={runAssistant}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <span>{loading ? 'Thinking...' : 'Analyze'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-500">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 pt-2">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {result.summary}
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800">
                {result.suggestions?.map((item, idx) => {
                  const matchedProfile = item.id
                    ? profiles.find((p) => p.uid === item.id)
                    : undefined;
                  return (
                    <div key={idx} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </h4>
                        {matchedProfile && onConnectTarget && (
                          <button
                            type="button"
                            onClick={() => {
                              onConnectTarget(matchedProfile);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-orange-700 whitespace-nowrap shrink-0"
                          >
                            <UserPlus className="h-3 w-3" />
                            <span>Connect</span>
                          </button>
                        )}
                        {action === 'improve_headline' && onApplyHeadline && (
                          <button
                            type="button"
                            onClick={() => onApplyHeadline(item.detail)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 whitespace-nowrap shrink-0"
                          >
                            Use Headline
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.detail}
                      </p>
                      {item.draftMessage && (
                        <p className="rounded-xl bg-slate-50 dark:bg-[#080B12] p-2.5 text-xs text-slate-700 dark:text-slate-300 italic">
                          “{item.draftMessage}”
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
