import React, { useMemo, useState } from 'react';
import {
  Home,
  Compass,
  Plus,
  MessageSquareHeart,
  User as UserIcon,
  Briefcase,
  Shield,
  Bell,
  Sparkles,
  Sun,
  Moon,
  LogIn,
  LogOut,
  ArrowUpRight,
  Edit3,
  Flame,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import type { OpportunityItem, Profile } from '../types/flick';
import { MediaAvatar } from './MediaAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  children: React.ReactNode;
  profiles: Profile[];
  opportunities: OpportunityItem[];
  onConnectClick: (target: Profile) => void;
  onOpenNotifications: () => void;
  onOpenAI: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  profiles,
  opportunities,
  onConnectClick,
  onOpenNotifications,
  onOpenAI,
}) => {
  const { user, profile, isAdmin, signOut } = useAuth();
  const { liveNotifications, onlineUserIds } = useSocket();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen] = useState(true);

  const unreadCount = liveNotifications.filter((n) => !n.read).length;

  const suggestedPros = useMemo(() => {
    const mySkills = new Set((profile?.skills || []).map((s) => s.toLowerCase()));
    return profiles
      .filter((p) => p.uid !== user?.uid && p.status === 'active')
      .map((p) => {
        const overlap = p.skills.filter((s) => mySkills.has(s.toLowerCase())).length;
        return { profile: p, score: overlap + (p.verified ? 0.5 : 0) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((x) => x.profile);
  }, [profiles, profile, user]);

  const trendingTopics = [
    { label: 'WebGPU & Spatial AI', category: 'Technology' },
    { label: 'Climate Hardware', category: 'Entrepreneurship' },
    { label: 'Tactile Glass UI', category: 'Design' },
    { label: 'Procedural Audio', category: 'Music' },
  ];

  const desktopNav = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/discover', label: 'Discover', icon: Compass },
    { to: '/connect', label: 'Connect', icon: MessageSquareHeart },
    { to: '/opportunities', label: 'Opportunities', icon: Briefcase },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ];

  const mobileNav = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/discover', label: 'Discover', icon: Compass },
    { to: '/create', label: 'Create', icon: Plus, isCreate: true },
    { to: '/connect', label: 'Connect', icon: MessageSquareHeart },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ];

  const isHomeFeed = location.pathname === '/';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#080B12] dark:text-[#F8FAFC] orange:bg-[#FFF3E8] orange:text-[#1C120B] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      {sidebarOpen && (
        <aside className="hidden lg:flex lg:w-64 xl:w-72 shrink-0 flex-col justify-between border-r border-slate-200/80 dark:border-slate-800/80 orange:border-orange-200/80 bg-white/80 dark:bg-[#0B101B]/90 orange:bg-[#FFF9F4]/95 backdrop-blur-xl px-4 py-5 sticky top-0 h-screen">
          <div className="space-y-6">
            {/* Brand Wordmark */}
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="flex items-center gap-2.5 text-left focus-visible:outline-none"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white font-display font-bold text-lg shadow-sm shadow-orange-500/25">
                  F
                </div>
                <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  Flick
                </span>
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                title={`Theme: ${theme} (click to switch)`}
                aria-label={`Switch theme (current: ${theme})`}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 orange:hover:bg-orange-100 transition-colors"
              >
                {theme === 'dark' ? (
                  <Flame className="h-4 w-4 text-orange-500" />
                ) : theme === 'orange' ? (
                  <Sun className="h-4 w-4 text-orange-600" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Primary Nav */}
            <nav className="space-y-1">
              {desktopNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-orange-600/10 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400 orange:bg-orange-500/15 orange:text-orange-700'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 orange:hover:bg-orange-100/70'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-amber-600/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 orange:hover:bg-orange-100/70'
                    }`
                  }
                >
                  <Shield className="h-4 w-4 shrink-0" />
                  <span>Admin</span>
                </NavLink>
              )}
            </nav>

            {/* Distinctive Create Studio CTA */}
            <button
              type="button"
              onClick={() => navigate('/create')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-500/25 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Create Studio</span>
            </button>

            {/* Quick Tools */}
            <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
              <button
                type="button"
                onClick={onOpenNotifications}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="flex items-center gap-3">
                  <Bell className="h-4 w-4" />
                  <span>Notifications</span>
                </span>
                {unreadCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenAI}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 orange:hover:bg-orange-100/70 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4 text-orange-500" />
                <span>AI Assistant</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <PWAInstallButton />
            {user && profile ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#101827]/70 p-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <MediaAvatar
                    src={profile.photoUrl}
                    name={profile.displayName}
                    size="sm"
                    online={onlineUserIds.includes(user.uid)}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {profile.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      @{profile.handle}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate('/profile/edit')}
                    title="Edit profile"
                    aria-label="Edit profile"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={signOut}
                    title="Sign out"
                    aria-label="Sign out"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white hover:border-orange-500/50 transition-colors whitespace-nowrap"
                >
                  <LogIn className="h-3.5 w-3.5 text-orange-500" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/signup')}
                  className="flex items-center justify-center rounded-xl bg-orange-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Mobile Compact Top Bar (<= 52px to stay well under 15% mobile sticky cap) */}
      <header className="lg:hidden sticky top-0 z-30 h-13 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 orange:border-orange-200/80 bg-white/85 dark:bg-[#080B12]/85 orange:bg-[#FFF9F4]/95 backdrop-blur-md px-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Flick
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigate('/opportunities')}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 orange:hover:bg-orange-100 whitespace-nowrap"
          >
            Jobs
          </button>
          <button
            type="button"
            onClick={onOpenAI}
            aria-label="Open AI Networking Assistant"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-orange-500 hover:bg-slate-100 dark:hover:bg-slate-800 orange:hover:bg-orange-100"
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 orange:hover:bg-orange-100"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-orange-500" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title={`Theme: ${theme}`}
            aria-label={`Switch theme (current: ${theme})`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 orange:hover:bg-orange-100"
          >
            {theme === 'dark' ? (
              <Flame className="h-4 w-4 text-orange-500" />
            ) : theme === 'orange' ? (
              <Sun className="h-4 w-4 text-orange-600" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Feed / Page Viewport */}
      <main
        className={`flex-1 min-w-0 ${
          isHomeFeed
            ? 'h-[calc(100dvh-7.25rem)] lg:h-screen overflow-hidden'
            : 'pb-20 lg:pb-8 overflow-y-auto'
        }`}
      >
        {children}
      </main>

      {/* Desktop Right Sidebar: Suggested Professionals, Trending Topics, Opportunities */}
      <aside className="hidden xl:flex xl:w-80 shrink-0 flex-col gap-6 border-l border-slate-200/80 dark:border-slate-800/80 orange:border-orange-200/80 bg-white/60 dark:bg-[#0B101B]/70 orange:bg-[#FFF9F4]/85 px-5 py-6 overflow-y-auto h-screen sticky top-0">
        {/* Suggested Professionals */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              Suggested Professionals
            </h3>
            <button
              type="button"
              onClick={() => navigate('/discover')}
              className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
            >
              See all
            </button>
          </div>
          <div className="space-y-3">
            {suggestedPros.map((pro) => (
              <div
                key={pro.uid}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 orange:border-orange-200/80 bg-white dark:bg-[#101827] p-3"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${pro.uid}`)}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <MediaAvatar
                    src={pro.photoUrl}
                    name={pro.displayName}
                    size="sm"
                    online={onlineUserIds.includes(pro.uid)}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {pro.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {pro.industry} · {pro.skills.slice(0, 2).join(', ')}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onConnectClick(pro)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 orange:border-orange-200 px-2.5 py-1 text-xs font-medium text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 whitespace-nowrap shrink-0"
                >
                  Connect
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Trending Topics */}
        <section className="pt-4 border-t border-slate-200/70 dark:border-slate-800/70 orange:border-orange-200/70">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-3">
            Trending Topics
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {trendingTopics.map((topic) => (
              <button
                key={topic.label}
                type="button"
                onClick={() => navigate(`/discover?q=${encodeURIComponent(topic.category)}`)}
                className="w-full flex items-center justify-between py-2.5 text-left hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {topic.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {topic.category}
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>

        {/* Featured Opportunities */}
        <section className="pt-4 border-t border-slate-200/70 dark:border-slate-800/70 orange:border-orange-200/70">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              Open Opportunities
            </h3>
            <button
              type="button"
              onClick={() => navigate('/opportunities')}
              className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
            >
              Browse
            </button>
          </div>
          <div className="space-y-2.5">
            {opportunities.slice(0, 3).map((opp) => (
              <button
                key={opp.id}
                type="button"
                onClick={() => navigate('/opportunities')}
                className="w-full text-left rounded-xl border border-slate-200/80 dark:border-slate-800/80 orange:border-orange-200/80 bg-white dark:bg-[#101827] p-3 hover:border-orange-500/40 transition-colors"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">
                  {opp.title}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {opp.company} · {opp.type} · {opp.location}
                </p>
              </button>
            ))}
          </div>
        </section>
      </aside>

      {/* Mobile Fixed Bottom Navigation (Home, Discover, Create, Connect, Profile) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 grid grid-cols-5 items-center border-t border-slate-200/80 dark:border-slate-800/80 orange:border-orange-200/80 bg-white/90 dark:bg-[#080B12]/90 orange:bg-[#FFF9F4]/95 backdrop-blur-md px-1">
        {mobileNav.map((item) => {
          const Icon = item.icon;
          if (item.isCreate) {
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => navigate('/create')}
                aria-label="Create content"
                className="mx-auto flex h-11 w-12 items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25 active:scale-95 transition-transform"
              >
                <Plus className="h-5 w-5" />
              </button>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium tracking-tight transition-colors ${
                  isActive
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <Icon className="h-5 w-5 mb-0.5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
