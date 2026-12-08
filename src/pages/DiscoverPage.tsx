import React, { useMemo, useState } from 'react';
import {
  Search,
  BadgeCheck,
  ArrowUpRight,
  Users,
  Briefcase,
  UserPlus,
  Play,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { joinCommunity, toggleFollowCreator } from '../lib/flickApi';
import { MediaAvatar } from '../components/MediaAvatar';
import type {
  CommunityItem,
  OpportunityItem,
  Profile,
  ProjectItem,
  VideoPost,
} from '../types/flick';

interface DiscoverPageProps {
  videos: VideoPost[];
  profiles: Profile[];
  projects: ProjectItem[];
  opportunities: OpportunityItem[];
  communities: CommunityItem[];
  followingIds: string[];
  onToggleFollowLocal: (targetUid: string, nextFollowing: boolean) => void;
  onConnectClick: (target: Profile) => void;
}

type DiscoverFilter =
  | 'All'
  | 'Videos'
  | 'People'
  | 'Projects'
  | 'Jobs'
  | 'Companies'
  | 'Skills'
  | 'Industries';

export const DiscoverPage: React.FC<DiscoverPageProps> = ({
  videos,
  profiles,
  projects,
  opportunities,
  communities,
  followingIds,
  onToggleFollowLocal,
  onConnectClick,
}) => {
  const [searchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [filter, setFilter] = useState<DiscoverFilter>('All');
  const [joinedCommunities, setJoinedCommunities] = useState<Set<string>>(new Set());
  const { user, profile, openAuthModal } = useAuth();
  const { onlineUserIds } = useSocket();
  const navigate = useNavigate();

  const q = queryText.trim().toLowerCase();

  // Creator-first fairness ranking: boosts emerging creators (fewer followers) + skill diversity
  const rankedCreators = useMemo(() => {
    return profiles
      .filter((p) => p.uid !== user?.uid && p.status === 'active')
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.headline.toLowerCase().includes(q) ||
          p.industry.toLowerCase().includes(q) ||
          p.skills.some((s) => s.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const emergingBonusA = a.followersCount < 1000 ? 35 : 10;
        const emergingBonusB = b.followersCount < 1000 ? 35 : 10;
        return emergingBonusB + b.skills.length - (emergingBonusA + a.skills.length);
      });
  }, [profiles, user, q]);

  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.caption.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.authorName.toLowerCase().includes(q) ||
        v.hashtags.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [videos, q]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [projects, q]);

  const filteredOpps = useMemo(() => {
    return opportunities.filter((o) => {
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        o.company.toLowerCase().includes(q) ||
        o.industry.toLowerCase().includes(q) ||
        o.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [opportunities, q]);

  const trendingSkills = useMemo(() => {
    const map = new Map<string, number>();
    profiles.forEach((p) => p.skills.forEach((s) => map.set(s, (map.get(s) || 0) + 1)));
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [profiles]);

  const popularIndustries = useMemo(() => {
    const map = new Map<string, number>();
    profiles.forEach((p) => map.set(p.industry, (map.get(p.industry) || 0) + 1));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [profiles]);

  const handleFollow = async (targetUid: string) => {
    if (!user) {
      openAuthModal('Sign in to follow creators.');
      return;
    }
    const isFollowing = followingIds.includes(targetUid);
    onToggleFollowLocal(targetUid, !isFollowing);
    await toggleFollowCreator(user.uid, targetUid, isFollowing).catch(() =>
      onToggleFollowLocal(targetUid, isFollowing)
    );
  };

  const handleJoinCommunity = async (commId: string) => {
    if (!user || !profile) {
      openAuthModal('Sign in to join professional communities.');
      return;
    }
    setJoinedCommunities((prev) => new Set(prev).add(commId));
    await joinCommunity(commId, profile).catch(() => {});
  };

  const filters: DiscoverFilter[] = [
    'All',
    'Videos',
    'People',
    'Projects',
    'Jobs',
    'Companies',
    'Skills',
    'Industries',
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {/* Header & Search */}
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Discover Talent & Ideas
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Surfacing emerging creators, live project demos, communities, and career roles.
          </p>
        </div>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search creators, skills, companies, projects, or industries..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        {/* Segmented Filter Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {filters.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300 hover:border-orange-500/40'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Trending Skills & Industries Strip */}
      {(filter === 'All' || filter === 'Skills' || filter === 'Industries') && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Trending Skills
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trendingSkills.map(([skill, count]) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => setQueryText(skill)}
                  className="w-full flex items-center justify-between py-2 text-left text-sm hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">{skill}</span>
                  <span className="text-xs text-slate-500 tabular-nums">{count} creators</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Popular Industries
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {popularIndustries.map(([industry, count]) => (
                <button
                  key={industry}
                  type="button"
                  onClick={() => setQueryText(industry)}
                  className="w-full flex items-center justify-between py-2 text-left text-sm hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">{industry}</span>
                  <span className="text-xs text-slate-500 tabular-nums">{count} profiles</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Emerging Talents & Recommended Creators */}
      {(filter === 'All' || filter === 'People') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Emerging Talents & Creators
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Ranked for relevance and craft
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rankedCreators.map((person) => {
              const isFollowing = followingIds.includes(person.uid);
              return (
                <div
                  key={person.uid}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/profile/${person.uid}`)}
                      className="shrink-0"
                    >
                      <MediaAvatar
                        src={person.photoUrl}
                        name={person.displayName}
                        size="md"
                        online={onlineUserIds.includes(person.uid)}
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/profile/${person.uid}`)}
                          className="text-sm font-semibold text-slate-900 dark:text-white hover:underline truncate"
                        >
                          {person.displayName}
                        </button>
                        {person.verified && (
                          <BadgeCheck className="h-4 w-4 text-orange-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {person.industry} · {person.location}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                        {person.headline}
                      </p>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {person.skills.slice(0, 4).join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {person.followersCount} followers · {person.connectionsCount} connections
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleFollow(person.uid)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isFollowing
                            ? 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onConnectClick(person)}
                        className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Connect</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Trending Professional Videos */}
      {(filter === 'All' || filter === 'Videos') && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Trending Professional Videos
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredVideos.map((vid) => (
              <button
                key={vid.id}
                type="button"
                onClick={() => navigate('/')}
                className="group relative aspect-[9/16] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-left"
              >
                <img
                  src={vid.thumbnailUrl || vid.mediaUrl}
                  alt={vid.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <div className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white">
                  <Play className="h-3.5 w-3.5 ml-0.5" />
                </div>
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <p className="text-[11px] text-amber-300 font-medium truncate">
                    {vid.category}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold line-clamp-2 leading-snug">
                    {vid.title}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-300 truncate">
                    {vid.authorName} · {vid.likesCount} likes
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Featured Projects */}
      {(filter === 'All' || filter === 'Projects') && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Featured Projects
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => (
              <div
                key={proj.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] overflow-hidden flex flex-col"
              >
                {proj.coverUrl && (
                  <div className="aspect-[16/9] bg-slate-900 overflow-hidden">
                    <img
                      src={proj.coverUrl}
                      alt={proj.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <p className="text-xs text-orange-600 dark:text-orange-400 font-medium">
                      {proj.category} · {proj.ownerName}
                    </p>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {proj.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {proj.summary}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 truncate">
                      {proj.techStack.slice(0, 3).join(' · ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/profile/${proj.ownerId}`)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>Creator</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Professional Communities & Career Opportunities */}
      {(filter === 'All' || filter === 'Companies' || filter === 'Jobs') && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-orange-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Professional Communities
                </h2>
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {communities.map((comm) => {
                const joined = joinedCommunities.has(comm.id);
                return (
                  <div key={comm.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {comm.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {comm.industry} · {comm.memberCount} members
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {comm.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinCommunity(comm.id)}
                      disabled={joined}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                        joined
                          ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {joined ? 'Joined' : 'Join'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-amber-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Career & Co-Founder Opportunities
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/opportunities')}
                className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline"
              >
                All roles
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOpps.slice(0, 4).map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => navigate('/opportunities')}
                  className="w-full text-left py-3.5 flex items-start justify-between gap-3 hover:opacity-90 transition-opacity"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {opp.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {opp.company} · {opp.type} · {opp.location}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 shrink-0 mt-1" />
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
