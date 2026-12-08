import React, { useEffect, useState } from 'react';
import { Shield, CheckCircle2, Ban, BadgeCheck, Database, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { seedDemoContentToFirestore } from '../lib/demoData';
import {
  adminSetProfileStatus,
  adminSetVideoStatus,
  fetchAllReports,
  resolveReport,
} from '../lib/flickApi';
import type { OpportunityItem, Profile, ReportItem, VideoPost } from '../types/flick';

interface AdminDashboardPageProps {
  profiles: Profile[];
  videos: VideoPost[];
  opportunities: OpportunityItem[];
  onRefreshData: () => Promise<void>;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  profiles,
  videos,
  opportunities,
  onRefreshData,
}) => {
  const { isAdmin } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [tab, setTab] = useState<'reports' | 'users' | 'content'>('reports');
  const [seeding, setSeeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAllReports().then(setReports).catch(() => {});
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-3">
        <Shield className="h-8 w-8 text-slate-400 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This moderation console is restricted to verified platform administrators.
        </p>
      </div>
    );
  }

  const handleSeedDemo = async () => {
    setSeeding(true);
    setStatusMsg(null);
    try {
      const count = await seedDemoContentToFirestore();
      await onRefreshData();
      setStatusMsg(`Seeded ${count} showcase records (marked isDemo: true) into Firestore.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Seeding failed');
    } finally {
      setSeeding(false);
    }
  };

  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Admin Console
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage users, verification, content moderation, opportunities, and platform analytics.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSeedDemo}
          disabled={seeding}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white hover:border-orange-500/50 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Database className="h-4 w-4 text-orange-500" />
          <span>{seeding ? 'Seeding Demo Data...' : 'Seed Demo Showcase to DB'}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-2.5 text-xs text-orange-600 dark:text-orange-300">
          {statusMsg}
        </div>
      )}

      {/* Platform Analytics KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Profiles', value: profiles.length },
          { label: 'Published Videos', value: videos.length },
          { label: 'Open Opportunities', value: opportunities.length },
          { label: 'Open Reports', value: openReportsCount },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: 'reports', label: `Reports (${reports.length})` },
          { id: 'users', label: `Users & Verification (${profiles.length})` },
          { id: 'content', label: `Videos (${videos.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-xl px-4 py-2 text-xs font-medium ${
              tab === t.id
                ? 'bg-orange-600 text-white'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Reports Moderation */}
      {tab === 'reports' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] divide-y divide-slate-100 dark:divide-slate-800">
          {reports.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No moderation reports in queue.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {r.targetType.toUpperCase()} · {r.reason}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Target: {r.targetId} · Status: {r.status}
                  </p>
                </div>
                {r.status === 'open' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await resolveReport(r.id, 'dismissed');
                        setReports((prev) =>
                          prev.map((x) => (x.id === r.id ? { ...x, status: 'dismissed' } : x))
                        );
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await resolveReport(r.id, 'resolved');
                        setReports((prev) =>
                          prev.map((x) => (x.id === r.id ? { ...x, status: 'resolved' } : x))
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Resolve</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Users & Verification */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] divide-y divide-slate-100 dark:divide-slate-800">
          {profiles.map((p) => (
            <div key={p.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {p.displayName} (@{p.handle})
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {p.industry} · {p.verified ? 'Verified' : 'Standard'} · Status: {p.status} ·{' '}
                  {p.isDemo ? 'Demo' : 'Live User'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await adminSetProfileStatus(p.uid, { verified: !p.verified });
                    await onRefreshData();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-orange-600 dark:text-orange-400"
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  <span>{p.verified ? 'Remove Verified' : 'Verify'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = p.status === 'active' ? 'suspended' : 'active';
                    await adminSetProfileStatus(p.uid, { status: nextStatus });
                    await onRefreshData();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-rose-500"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>{p.status === 'active' ? 'Suspend' : 'Restore'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Video Content Moderation */}
      {tab === 'content' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] divide-y divide-slate-100 dark:divide-slate-800">
          {videos.map((v) => (
            <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{v.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {v.authorName} · {v.category} · {v.isDemo ? 'Demo' : 'Live'}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await adminSetVideoStatus(v.id, 'removed');
                  await onRefreshData();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-rose-500 self-start sm:self-auto"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Video</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
