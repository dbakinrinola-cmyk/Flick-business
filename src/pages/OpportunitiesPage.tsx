import React, { useMemo, useState } from 'react';
import { Briefcase, Plus, Search, X, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  applyToOpportunity,
  createNotification,
  createOpportunity,
} from '../lib/flickApi';
import { MediaAvatar } from '../components/MediaAvatar';
import {
  OPPORTUNITY_TYPES,
  type OpportunityItem,
  type OpportunityType,
} from '../types/flick';

interface OpportunitiesPageProps {
  opportunities: OpportunityItem[];
  onOpportunityCreated: (opp: OpportunityItem) => void;
}

export const OpportunitiesPage: React.FC<OpportunitiesPageProps> = ({
  opportunities,
  onOpportunityCreated,
}) => {
  const { user, profile, openAuthModal } = useAuth();
  const { emitNotification } = useSocket();
  const navigate = useNavigate();

  const [typeFilter, setTypeFilter] = useState<'all' | OpportunityType>('all');
  const [searchText, setSearchText] = useState('');
  const [applyTarget, setApplyTarget] = useState<OpportunityItem | null>(null);
  const [applyNote, setApplyNote] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());

  const [postOpen, setPostOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newType, setNewType] = useState<OpportunityType>('collaboration');
  const [newIndustry, setNewIndustry] = useState('Technology');
  const [newLocation, setNewLocation] = useState('Remote');
  const [newComp, setNewComp] = useState('');
  const [newSkills, setNewSkills] = useState('TypeScript, Product Design');
  const [newDesc, setNewDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (typeFilter !== 'all' && o.type !== typeFilter) return false;
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        o.company.toLowerCase().includes(q) ||
        o.industry.toLowerCase().includes(q) ||
        o.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [opportunities, typeFilter, searchText]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    if (!user || !profile) {
      openAuthModal('Sign in to apply or express interest.');
      return;
    }
    if (!applyNote.trim()) return;
    setSubmitting(true);
    try {
      const res = await applyToOpportunity(
        applyTarget.id,
        profile,
        applyNote.trim(),
        portfolioUrl.trim() || undefined
      );
      setAppliedIds((prev) => new Set(prev).add(applyTarget.id));
      if (res.persisted && applyTarget.creatorId !== user.uid) {
        const notif = await createNotification({
          recipientId: applyTarget.creatorId,
          actorId: user.uid,
          actorName: profile.displayName,
          actorPhotoUrl: profile.photoUrl,
          type: 'opportunity',
          title: 'New opportunity application',
          body: `${profile.displayName} applied for "${applyTarget.title}"`,
          targetPath: '/opportunities',
        });
        emitNotification(applyTarget.creatorId, notif);
      }
      setApplyTarget(null);
      setApplyNote('');
      setPortfolioUrl('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      openAuthModal('Sign in to publish an opportunity.');
      return;
    }
    if (!newTitle.trim() || !newCompany.trim() || !newDesc.trim()) return;
    setSubmitting(true);
    try {
      const created = await createOpportunity({
        creatorId: user.uid,
        creatorName: profile.displayName,
        creatorPhotoUrl: profile.photoUrl,
        company: newCompany.trim(),
        title: newTitle.trim(),
        description: newDesc.trim(),
        type: newType,
        industry: newIndustry.trim(),
        location: newLocation.trim(),
        ...(newComp.trim() ? { compensation: newComp.trim() } : {}),
        skills: newSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12),
        status: 'open',
        isDemo: false,
      });
      onOpportunityCreated(created);
      setPostOpen(false);
      setNewTitle('');
      setNewCompany('');
      setNewDesc('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Opportunities
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Jobs, freelance contracts, internships, mentorships, and co-founder searches.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) openAuthModal('Sign in to publish an opportunity on Flick.');
            else setPostOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-orange-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Publish Opportunity</span>
        </button>
      </div>

      {/* Search & Type Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by role, company, industry, or skill..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(['all', ...OPPORTUNITY_TYPES] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                typeFilter === t
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300'
              }`}
            >
              {t === 'cofounder' ? 'Co-founder' : t}
            </button>
          ))}
        </div>
      </div>

      {/* Opportunity Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((opp) => {
          const applied = appliedIds.has(opp.id);
          return (
            <div
              key={opp.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MediaAvatar src={opp.creatorPhotoUrl} name={opp.creatorName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-orange-600 dark:text-orange-400 capitalize truncate">
                        {opp.type === 'cofounder' ? 'Co-founder' : opp.type} · {opp.company}
                      </p>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                        {opp.title}
                      </h2>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {opp.industry} · {opp.location}
                  {opp.compensation ? ` · ${opp.compensation}` : ''}
                </p>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {opp.description}
                </p>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {opp.skills.join(' · ')}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${opp.creatorId}`)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Posted by {opp.creatorName}
                </button>
                <button
                  type="button"
                  disabled={applied}
                  onClick={() => setApplyTarget(opp)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    applied
                      ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-orange-600 text-white hover:bg-orange-700'
                  }`}
                >
                  {applied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Applied</span>
                    </>
                  ) : (
                    <>
                      <Briefcase className="h-3.5 w-3.5" />
                      <span>Apply / Express Interest</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Apply Modal */}
      {applyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleApply}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Apply to {applyTarget.title}
                </h3>
                <p className="text-xs text-slate-500">{applyTarget.company}</p>
              </div>
              <button
                type="button"
                onClick={() => setApplyTarget(null)}
                className="p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Why are you a strong fit?
              </label>
              <textarea
                rows={4}
                required
                value={applyNote}
                onChange={(e) => setApplyNote(e.target.value)}
                placeholder="Share relevant work, demos, or how you would contribute..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Portfolio / Project Link (optional)
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Publish Opportunity Modal */}
      {postOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateOpp}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Publish an Opportunity
              </h3>
              <button type="button" onClick={() => setPostOpen(false)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Role Title
                </label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Founding Product Engineer"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Company / Studio
                </label>
                <input
                  required
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="Northstar Labs"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Type
                </label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as OpportunityType)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {OPPORTUNITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Industry
                </label>
                <input
                  required
                  value={newIndustry}
                  onChange={(e) => setNewIndustry(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Location
                </label>
                <input
                  required
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Compensation / Terms
                </label>
                <input
                  value={newComp}
                  onChange={(e) => setNewComp(e.target.value)}
                  placeholder="$120k + equity or Fixed sprint"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  value={newSkills}
                  onChange={(e) => setNewSkills(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={4}
                required
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPostOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                {submitting ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
