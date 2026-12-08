import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  exchangeGoogleTokenApi,
  fetchAuthMeApi,
  loginAccountApi,
  logoutSessionApi,
  mapBackendProfileToUiProfile,
  refreshSessionApi,
  registerAccountApi,
  type AuthSessionResponse,
} from '../lib/authClient';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../lib/firebase';
import type {
  AccountType,
  BackendAuthUser,
  BackendFullProfile,
  Profile,
  UserPrivate,
} from '../types/flick';

export interface UnifiedAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  emailVerified: boolean;
  username: string;
  accountType: AccountType;
  onboardingCompleted: boolean;
  role: 'creator' | 'admin';
  authMode: 'jwt' | 'firebase';
}

interface AuthContextValue {
  user: UnifiedAuthUser | null;
  firebaseUser: FirebaseUser | null;
  profile: Profile | null;
  backendProfile: BackendFullProfile | null;
  privateSettings: UserPrivate | null;
  authReady: boolean;
  isAdmin: boolean;
  idToken: string | null;
  authModalOpen: boolean;
  authModalReason: string | null;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<AuthSessionResponse | null>;
  signInWithCredentials: (payload: {
    identifier: string;
    password: string;
    rememberMe: boolean;
    reactivate?: boolean;
  }) => Promise<AuthSessionResponse>;
  registerWithEmail: (payload: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    confirmPassword: string;
    accountType: AccountType;
    acceptTerms: boolean;
  }) => Promise<AuthSessionResponse>;
  applySession: (session: AuthSessionResponse) => void;
  applyBackendProfile: (bp: BackendFullProfile, authUser?: BackendAuthUser) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getFreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeHandle(displayName: string, uid: string) {
  const clean = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 14);
  return `${clean || 'creator'}.${uid.slice(0, 4).toLowerCase()}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UnifiedAuthUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [backendProfile, setBackendProfile] = useState<BackendFullProfile | null>(null);
  const [privateSettings, setPrivateSettings] = useState<UserPrivate | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(null);
  const authModeRef = useRef<'jwt' | 'firebase' | null>(null);
  const syncInFlightRef = useRef<Map<string, Promise<void>>>(new Map());

  const applySession = useCallback((session: AuthSessionResponse) => {
    tokenRef.current = session.accessToken;
    authModeRef.current = 'jwt';
    setIdToken(session.accessToken);

    const bu = session.user;
    setUser({
      uid: bu.id,
      email: bu.email,
      displayName: bu.fullName,
      photoURL: bu.avatarUrl || session.profile?.avatarUrl || undefined,
      emailVerified: bu.emailVerified,
      username: bu.username,
      accountType: bu.accountType,
      onboardingCompleted: bu.onboardingCompleted,
      role: bu.role,
      authMode: 'jwt',
    });

    setIsAdmin(bu.role === 'admin');
    if (session.profile) {
      setBackendProfile(session.profile);
      setProfile((prev) => ({
        ...mapBackendProfileToUiProfile(session.profile!),
        followersCount: prev?.followersCount ?? 0,
        followingCount: prev?.followingCount ?? 0,
        connectionsCount: prev?.connectionsCount ?? 0,
      }));
    }
    setAuthReady(true);
  }, []);

  const applyBackendProfile = useCallback(
    (bp: BackendFullProfile, authUser?: BackendAuthUser) => {
      setBackendProfile(bp);
      setProfile((prev) => ({
        ...mapBackendProfileToUiProfile(bp),
        followersCount: prev?.followersCount ?? 0,
        followingCount: prev?.followingCount ?? 0,
        connectionsCount: prev?.connectionsCount ?? 0,
      }));
      setUser((prev) => {
        if (!prev && !authUser) return null;
        return {
          uid: authUser?.id || prev?.uid || bp.userId,
          email: authUser?.email || prev?.email || '',
          displayName: authUser?.fullName || bp.fullName,
          photoURL: bp.avatarUrl || authUser?.avatarUrl || prev?.photoURL,
          emailVerified: authUser?.emailVerified ?? prev?.emailVerified ?? false,
          username: bp.username,
          accountType: bp.accountType,
          onboardingCompleted: authUser?.onboardingCompleted ?? prev?.onboardingCompleted ?? true,
          role: authUser?.role ?? prev?.role ?? 'creator',
          authMode: prev?.authMode || 'jwt',
        };
      });
    },
    []
  );

  const syncFirebaseUserDocs = useCallback((fbUser: FirebaseUser) => {
    const existingSync = syncInFlightRef.current.get(fbUser.uid);
    if (existingSync) {
      return existingSync;
    }

    const run = (async () => {
      const isBootstrapAdmin =
        fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;

      let adminDocExists = false;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        adminDocExists = adminSnap.exists();
      } catch {
        adminDocExists = false;
      }
      const adminStatus = isBootstrapAdmin || adminDocExists;
      setIsAdmin(adminStatus);

      const fallbackPrivate: UserPrivate = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        role: adminStatus ? 'admin' : 'creator',
        privacyShowVisits: true,
        privacyDmPreference: 'anyone',
        blockedUids: [],
        notificationsEnabled: true,
      };

      const displayName = fbUser.displayName || 'New Flick Creator';
      const fallbackProfile: Profile = {
        uid: fbUser.uid,
        displayName,
        handle: makeHandle(displayName, fbUser.uid),
        headline: 'Creator & Professional on Flick',
        bio: 'Every new creator has a chance. Sharing work, ideas, and building meaningful connections.',
        location: 'Global',
        industry: 'Technology',
        photoUrl: fbUser.photoURL || '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
        coverUrl: '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
        skills: ['Storytelling', 'Collaboration'],
        networkingGoals: ['Collaborate on projects', 'Build a professional community'],
        experience: [],
        education: [],
        certifications: [],
        followersCount: 0,
        followingCount: 0,
        connectionsCount: 0,
        verified: false,
        isDemo: false,
        status: 'active',
      };

      const userRef = doc(db, 'users', fbUser.uid);
      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          setPrivateSettings((prev) => prev || fallbackPrivate);
          setProfile((prev) => prev || fallbackProfile);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }

      if (!userSnap.exists()) {
        try {
          await setDoc(userRef, {
            ...fallbackPrivate,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setPrivateSettings(fallbackPrivate);
        } catch (err) {
          if (isFirestoreOfflineError(err)) {
            setPrivateSettings((prev) => prev || fallbackPrivate);
            return;
          }
          handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
        }
      } else {
        setPrivateSettings(userSnap.data() as UserPrivate);
      }

      const profileRef = doc(db, 'profiles', fbUser.uid);
      let profileSnap;
      try {
        profileSnap = await getDoc(profileRef);
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          setProfile((prev) => prev || fallbackProfile);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `profiles/${fbUser.uid}`);
      }

      if (!profileSnap.exists()) {
        try {
          await setDoc(profileRef, {
            ...fallbackProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(fallbackProfile);
        } catch (err) {
          if (isFirestoreOfflineError(err)) {
            setProfile((prev) => prev || fallbackProfile);
            return;
          }
          handleFirestoreError(err, OperationType.CREATE, `profiles/${fbUser.uid}`);
        }
      } else {
        setProfile(profileSnap.data() as Profile);
      }
    })();

    syncInFlightRef.current.set(fbUser.uid, run);
    return run.finally(() => {
      if (syncInFlightRef.current.get(fbUser.uid) === run) {
        syncInFlightRef.current.delete(fbUser.uid);
      }
    });
  }, []);

  // Silent session restoration via HttpOnly refresh cookie + Firebase listener
  useEffect(() => {
    let mounted = true;

    async function restoreCookieSession() {
      try {
        const session = await refreshSessionApi();
        if (mounted) {
          applySession(session);
        }
      } catch {
        // No valid cookie session; check Firebase below
      } finally {
        if (mounted) setAuthReady(true);
      }
    }

    void restoreCookieSession();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        try {
          const fbToken = await fbUser.getIdToken();
          try {
            const session = await exchangeGoogleTokenApi(fbToken);
            if (mounted) {
              applySession(session);
            }
          } catch {
            if (mounted) {
              tokenRef.current = fbToken;
              authModeRef.current = 'firebase';
              setIdToken(fbToken);
              setUser({
                uid: fbUser.uid,
                email: fbUser.email || '',
                displayName: fbUser.displayName || 'Flick Creator',
                photoURL: fbUser.photoURL || undefined,
                emailVerified: fbUser.emailVerified,
                username: makeHandle(fbUser.displayName || 'creator', fbUser.uid),
                accountType: 'Creator',
                onboardingCompleted: true,
                role:
                  fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
                  fbUser.emailVerified
                    ? 'admin'
                    : 'creator',
                authMode: 'firebase',
              });
            }
          }
          await syncFirebaseUserDocs(fbUser);
        } catch (err) {
          console.warn('Firebase auth sync warning:', err);
        } finally {
          if (mounted) setAuthReady(true);
        }
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [applySession, syncFirebaseUserDocs]);

  // Background silent refresh every 12 minutes for active JWT sessions
  useEffect(() => {
    if (!user || user.authMode !== 'jwt') return;
    const timer = window.setInterval(async () => {
      try {
        const session = await refreshSessionApi();
        applySession(session);
      } catch {
        // Let getFreshToken handle expiry if cookie was revoked
      }
    }, 12 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user, applySession]);

  const signInWithGoogle = async () => {
    const result = await signInWithPopup(auth, googleProvider);
    if (result.user) {
      const fbToken = await result.user.getIdToken();
      await syncFirebaseUserDocs(result.user).catch((err) => {
        console.warn('Firestore profile sync deferred during Google sign-in:', err);
      });
      const session = await exchangeGoogleTokenApi(fbToken);
      applySession(session);
      setAuthModalOpen(false);
      setAuthModalReason(null);
      return session;
    }
    return null;
  };

  const signInWithCredentials = async (payload: {
    identifier: string;
    password: string;
    rememberMe: boolean;
    reactivate?: boolean;
  }) => {
    const session = await loginAccountApi(payload);
    applySession(session);
    setAuthModalOpen(false);
    setAuthModalReason(null);
    return session;
  };

  const registerWithEmail = async (payload: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    confirmPassword: string;
    accountType: AccountType;
    acceptTerms: boolean;
  }) => {
    const session = await registerAccountApi(payload);
    applySession(session);
    setAuthModalOpen(false);
    setAuthModalReason(null);
    return session;
  };

  const signOut = async () => {
    await logoutSessionApi();
    if (auth.currentUser) {
      await firebaseSignOut(auth).catch(() => {});
    }
    tokenRef.current = null;
    authModeRef.current = null;
    setUser(null);
    setFirebaseUser(null);
    setProfile(null);
    setBackendProfile(null);
    setPrivateSettings(null);
    setIdToken(null);
    setIsAdmin(false);
  };

  const getFreshToken = async (): Promise<string | null> => {
    if (authModeRef.current === 'firebase' && auth.currentUser) {
      const fresh = await auth.currentUser.getIdToken();
      tokenRef.current = fresh;
      setIdToken(fresh);
      return fresh;
    }
    if (tokenRef.current) {
      try {
        const session = await refreshSessionApi();
        applySession(session);
        return session.accessToken;
      } catch {
        return tokenRef.current;
      }
    }
    return null;
  };

  const refreshProfile = async () => {
    const tok = tokenRef.current;
    if (tok) {
      try {
        const res = await fetchAuthMeApi(tok);
        if (res.profile) {
          applyBackendProfile(res.profile, res.user);
        }
      } catch {
        // Fallback to Firebase sync if present
      }
    }
    if (auth.currentUser) {
      await syncFirebaseUserDocs(auth.currentUser).catch((err) => {
        console.warn('Profile refresh Firestore sync skipped:', err);
      });
    }
  };

  const openAuthModal = (reason?: string) => {
    setAuthModalReason(reason || null);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        profile,
        backendProfile,
        privateSettings,
        authReady,
        isAdmin,
        idToken,
        authModalOpen,
        authModalReason,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        signInWithCredentials,
        registerWithEmail,
        applySession,
        applyBackendProfile,
        signOut,
        refreshProfile,
        getFreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
