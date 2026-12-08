import React, { useCallback, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AIAssistantDrawer } from './components/AIAssistantDrawer';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { ConnectModal } from './components/ConnectModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SplashScreen } from './components/SplashScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';
import { updateMyProfileApi } from './lib/authClient';
import {
  fetchActiveProfiles,
  fetchCommunities,
  fetchOpportunities,
  fetchProjects,
  fetchPublishedVideos,
  fetchUserFollows,
  updateOwnProfile,
} from './lib/flickApi';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ConnectPage } from './pages/ConnectPage';
import { CreateStudioPage } from './pages/CreateStudioPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { EditProfilePage } from './pages/EditProfilePage';
import { HomeFeedPage } from './pages/HomeFeedPage';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/PasswordAndVerifyPages';
import { ProfilePage } from './pages/ProfilePage';
import { SignUpPage } from './pages/SignUpPage';
import type {
  CommunityItem,
  OpportunityItem,
  Profile,
  ProjectItem,
  VideoPost,
} from './types/flick';

const queryClient = new QueryClient();

const AUTH_DEEP_LINKS = new Set([
  '/signup',
  '/onboarding',
  '/login',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
]);

const FlickWorkspace: React.FC = () => {
  const { user, firebaseUser, privateSettings, refreshProfile, getFreshToken } = useAuth();
  const location = useLocation();
  const isAuthPage = AUTH_DEEP_LINKS.has(location.pathname);

  const [showSplash, setShowSplash] = useState(() => !AUTH_DEEP_LINKS.has(window.location.pathname));
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const [connectTarget, setConnectTarget] = useState<Profile | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const loadAll = useCallback(async () => {
    const [vids, profs, projs, opps, comms] = await Promise.all([
      fetchPublishedVideos(),
      fetchActiveProfiles(),
      fetchProjects(),
      fetchOpportunities(),
      fetchCommunities(),
    ]);
    setVideos(vids);
    setProfiles(profs);
    setProjects(projs);
    setOpportunities(opps);
    setCommunities(comms);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!user) {
      setFollowingIds([]);
      return;
    }
    fetchUserFollows(user.uid).then(setFollowingIds).catch(() => setFollowingIds([]));
  }, [user]);

  const upsertLocalProfile = useCallback((synced: Profile) => {
    setProfiles((prev) => {
      const idx = prev.findIndex((p) => p.uid === synced.uid);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          ...synced,
          followersCount: copy[idx].followersCount,
          followingCount: copy[idx].followingCount,
          connectionsCount: copy[idx].connectionsCount,
        };
        return copy;
      }
      return [synced, ...prev];
    });
  }, []);

  const blockedSet = new Set(privateSettings?.blockedUids || []);
  const visibleVideos = videos.filter((v) => !blockedSet.has(v.authorId));
  const visibleProfiles = profiles.filter((p) => !blockedSet.has(p.uid));

  const handleToggleFollowLocal = (targetUid: string, nextFollowing: boolean) => {
    setFollowingIds((prev) =>
      nextFollowing
        ? Array.from(new Set([...prev, targetUid]))
        : prev.filter((id) => id !== targetUid)
    );
    setProfiles((prev) =>
      prev.map((p) =>
        p.uid === targetUid
          ? { ...p, followersCount: Math.max(0, p.followersCount + (nextFollowing ? 1 : -1)) }
          : p
      )
    );
  };

  const handleToggleLikeLocal = (videoId: string, nextLiked: boolean) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (nextLiked) next.add(videoId);
      else next.delete(videoId);
      return next;
    });
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? { ...v, likesCount: Math.max(0, v.likesCount + (nextLiked ? 1 : -1)) }
          : v
      )
    );
  };

  const handleToggleSaveLocal = (videoId: string, nextSaved: boolean) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (nextSaved) next.add(videoId);
      else next.delete(videoId);
      return next;
    });
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? { ...v, savesCount: Math.max(0, v.savesCount + (nextSaved ? 1 : -1)) }
          : v
      )
    );
  };

  const handleIncrementShareLocal = (videoId: string) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, sharesCount: v.sharesCount + 1 } : v))
    );
  };

  if (isAuthPage) {
    return (
      <>
        <Routes>
          <Route path="/signup" element={<SignUpPage onProfileSynced={upsertLocalProfile} />} />
          <Route path="/onboarding" element={<OnboardingPage onProfileSynced={upsertLocalProfile} />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Routes>
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}

      <AppShell
        profiles={visibleProfiles}
        opportunities={opportunities}
        onConnectClick={setConnectTarget}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onOpenAI={() => setAiOpen(true)}
      >
        <Routes>
          <Route
            path="/"
            element={
              <HomeFeedPage
                videos={visibleVideos}
                profiles={visibleProfiles}
                followingIds={followingIds}
                likedIds={likedIds}
                savedIds={savedIds}
                onToggleFollowLocal={handleToggleFollowLocal}
                onToggleLikeLocal={handleToggleLikeLocal}
                onToggleSaveLocal={handleToggleSaveLocal}
                onIncrementShareLocal={handleIncrementShareLocal}
                onConnectClick={setConnectTarget}
              />
            }
          />
          <Route
            path="/discover"
            element={
              <DiscoverPage
                videos={visibleVideos}
                profiles={visibleProfiles}
                projects={projects}
                opportunities={opportunities}
                communities={communities}
                followingIds={followingIds}
                onToggleFollowLocal={handleToggleFollowLocal}
                onConnectClick={setConnectTarget}
              />
            }
          />
          <Route
            path="/create"
            element={
              <CreateStudioPage
                onVideoPublished={(newVid) => {
                  setVideos((prev) => [newVid, ...prev]);
                }}
              />
            }
          />
          <Route
            path="/connect"
            element={
              <ConnectPage
                profiles={visibleProfiles}
                videos={visibleVideos}
                projects={projects}
                communities={communities}
                onConnectClick={setConnectTarget}
              />
            }
          />
          <Route
            path="/opportunities"
            element={
              <OpportunitiesPage
                opportunities={opportunities}
                onOpportunityCreated={(opp) => setOpportunities((prev) => [opp, ...prev])}
              />
            }
          />
          <Route
            path="/profile"
            element={
              <ProfilePage
                profiles={visibleProfiles}
                videos={visibleVideos}
                projects={projects}
                followingIds={followingIds}
                onToggleFollowLocal={handleToggleFollowLocal}
                onConnectClick={setConnectTarget}
                onProjectCreated={(proj) => setProjects((prev) => [proj, ...prev])}
                onVideoUpdated={(updated) =>
                  setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)))
                }
              />
            }
          />
          <Route
            path="/profile/edit"
            element={<EditProfilePage onProfileSynced={upsertLocalProfile} />}
          />
          <Route
            path="/profile/:uid"
            element={
              <ProfilePage
                profiles={visibleProfiles}
                videos={visibleVideos}
                projects={projects}
                followingIds={followingIds}
                onToggleFollowLocal={handleToggleFollowLocal}
                onConnectClick={setConnectTarget}
                onProjectCreated={(proj) => setProjects((prev) => [proj, ...prev])}
                onVideoUpdated={(updated) =>
                  setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)))
                }
              />
            }
          />
          <Route
            path="/admin"
            element={
              <AdminDashboardPage
                profiles={profiles}
                videos={videos}
                opportunities={opportunities}
                onRefreshData={loadAll}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>

      <AuthModal />
      <ConnectModal
        target={connectTarget}
        onClose={() => setConnectTarget(null)}
      />
      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
      <AIAssistantDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        profiles={visibleProfiles}
        opportunities={opportunities}
        onConnectTarget={(p) => setConnectTarget(p)}
        onApplyHeadline={async (headline) => {
          if (!user) return;
          const token = await getFreshToken();
          if (token) {
            await updateMyProfileApi(token, { headline }, 'PATCH').catch(() => {});
          }
          if (firebaseUser) {
            await updateOwnProfile(user.uid, { headline }).catch(() => {});
          }
          await refreshProfile();
          setAiOpen(false);
        }}
      />
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <SocketProvider>
              <BrowserRouter>
                <FlickWorkspace />
              </BrowserRouter>
            </SocketProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
