import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEMO_COMMUNITIES,
  DEMO_OPPORTUNITIES,
  DEMO_PROFILES,
  DEMO_PROJECTS,
  DEMO_VIDEOS,
} from './demoData';
import { db, handleFirestoreError, isFirestoreOfflineError, OperationType } from './firebase';
import type {
  ApplicationItem,
  CommentItem,
  CommunityItem,
  ConnectionItem,
  ConversationItem,
  MessageItem,
  NotificationItem,
  OpportunityItem,
  Profile,
  ProjectItem,
  ReportItem,
  UserPrivate,
  VideoPost,
} from '../types/flick';

export function makeCompositeId(a: string, b: string) {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

// -------------------------------------------------------------------
// Feed & Videos
// -------------------------------------------------------------------
export async function fetchPublishedVideos(category?: string): Promise<VideoPost[]> {
  try {
    const q = category && category !== 'All'
      ? query(
          collection(db, 'videos'),
          where('status', '==', 'published'),
          where('category', '==', category),
          orderBy('createdAt', 'desc'),
          limit(30)
        )
      : query(
          collection(db, 'videos'),
          where('status', '==', 'published'),
          orderBy('createdAt', 'desc'),
          limit(30)
        );
    const snap = await getDocs(q);
    const live = snap.docs.map((d) => ({ ...(d.data() as VideoPost), id: d.id }));
    const liveIds = new Set(live.map((v) => v.id));
    const demoFiltered = DEMO_VIDEOS.filter(
      (v) => !liveIds.has(v.id) && (!category || category === 'All' || v.category === category)
    );
    return [...live, ...demoFiltered];
  } catch {
    // Fallback gracefully to Showcase items if index is warming or offline
    return DEMO_VIDEOS.filter((v) => !category || category === 'All' || v.category === category);
  }
}

export async function fetchUserVideos(uid: string): Promise<VideoPost[]> {
  try {
    const q = query(
      collection(db, 'videos'),
      where('authorId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const live = snap.docs.map((d) => ({ ...(d.data() as VideoPost), id: d.id }));
    if (live.length > 0) return live;
    return DEMO_VIDEOS.filter((v) => v.authorId === uid);
  } catch {
    return DEMO_VIDEOS.filter((v) => v.authorId === uid);
  }
}

export async function createVideoPost(
  payload: Omit<VideoPost, 'id' | 'likesCount' | 'commentsCount' | 'savesCount' | 'sharesCount' | 'createdAt' | 'updatedAt'>
): Promise<VideoPost> {
  const id = generateId('vid');
  const docRef = doc(db, 'videos', id);
  const fullData = {
    ...payload,
    id,
    likesCount: 0,
    commentsCount: 0,
    savesCount: 0,
    sharesCount: 0,
  };
  try {
    await setDoc(docRef, stripUndefined({
      ...fullData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return fullData;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videos/${id}`);
  }
}

export async function toggleVideoPin(videoId: string, pinned: boolean) {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${videoId}`);
  }
}

export async function publishDraftVideo(videoId: string) {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      status: 'published',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${videoId}`);
  }
}

export async function toggleVideoLike(video: VideoPost, userId: string, currentlyLiked: boolean) {
  const likeRef = doc(db, 'videos', video.id, 'likes', userId);
  const videoRef = doc(db, 'videos', video.id);
  try {
    const snap = await getDoc(videoRef);
    if (!snap.exists()) {
      return { persisted: false };
    }
    const nextLikes = Math.max(0, (snap.data().likesCount || 0) + (currentlyLiked ? -1 : 1));
    if (currentlyLiked) {
      await deleteDoc(likeRef);
    } else {
      await setDoc(likeRef, { userId, createdAt: serverTimestamp() });
    }
    await updateDoc(videoRef, { likesCount: nextLikes, updatedAt: serverTimestamp() });
    return { persisted: true };
  } catch (err) {
    if (isFirestoreOfflineError(err)) return { persisted: false };
    handleFirestoreError(err, OperationType.WRITE, `videos/${video.id}/likes/${userId}`);
  }
}

export async function toggleVideoSave(video: VideoPost, userId: string, currentlySaved: boolean) {
  const saveId = `${userId}_${video.id}`;
  const saveRef = doc(db, 'saves', saveId);
  const videoRef = doc(db, 'videos', video.id);
  try {
    const snap = await getDoc(videoRef);
    if (!snap.exists()) {
      return { persisted: false };
    }
    const nextSaves = Math.max(0, (snap.data().savesCount || 0) + (currentlySaved ? -1 : 1));
    if (currentlySaved) {
      await deleteDoc(saveRef);
    } else {
      await setDoc(saveRef, { userId, videoId: video.id, createdAt: serverTimestamp() });
    }
    await updateDoc(videoRef, { savesCount: nextSaves, updatedAt: serverTimestamp() });
    return { persisted: true };
  } catch (err) {
    if (isFirestoreOfflineError(err)) return { persisted: false };
    handleFirestoreError(err, OperationType.WRITE, `saves/${saveId}`);
  }
}

export async function incrementVideoShare(videoId: string): Promise<{ persisted: boolean }> {
  const videoRef = doc(db, 'videos', videoId);
  try {
    const snap = await getDoc(videoRef);
    if (!snap.exists()) {
      return { persisted: false };
    }
    await updateDoc(videoRef, {
      sharesCount: (snap.data().sharesCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });
    return { persisted: true };
  } catch {
    return { persisted: false };
  }
}

export async function fetchVideoComments(videoId: string): Promise<CommentItem[]> {
  try {
    const q = query(
      collection(db, 'videos', videoId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CommentItem), id: d.id }));
  } catch {
    return [];
  }
}

export async function addVideoComment(
  video: VideoPost,
  author: Profile,
  text: string
): Promise<CommentItem> {
  const id = generateId('cmt');
  const videoRef = doc(db, 'videos', video.id);
  const item: CommentItem = stripUndefined({
    id,
    videoId: video.id,
    authorId: author.uid,
    authorName: author.displayName,
    authorPhotoUrl: author.photoUrl,
    text,
  });
  try {
    const snap = await getDoc(videoRef);
    if (!snap.exists()) {
      return item;
    }
    await setDoc(doc(db, 'videos', video.id, 'comments', id), {
      ...item,
      createdAt: serverTimestamp(),
    });
    await updateDoc(videoRef, {
      commentsCount: (snap.data().commentsCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });
    return item;
  } catch (err) {
    if (isFirestoreOfflineError(err)) return item;
    handleFirestoreError(err, OperationType.CREATE, `videos/${video.id}/comments/${id}`);
  }
}

// -------------------------------------------------------------------
// Profiles, Follows & Connections
// -------------------------------------------------------------------
export async function fetchActiveProfiles(): Promise<Profile[]> {
  try {
    const q = query(
      collection(db, 'profiles'),
      where('status', '==', 'active'),
      limit(40)
    );
    const snap = await getDocs(q);
    const live = snap.docs.map((d) => d.data() as Profile);
    const liveUids = new Set(live.map((p) => p.uid));
    return [...live, ...DEMO_PROFILES.filter((p) => !liveUids.has(p.uid))];
  } catch {
    return DEMO_PROFILES;
  }
}

export async function fetchProfileById(uid: string): Promise<Profile | null> {
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (snap.exists()) return snap.data() as Profile;
    return DEMO_PROFILES.find((p) => p.uid === uid) || null;
  } catch {
    return DEMO_PROFILES.find((p) => p.uid === uid) || null;
  }
}

export async function updateOwnProfile(uid: string, patch: Partial<Profile>) {
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function updatePrivacySettings(uid: string, patch: Partial<UserPrivate>) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchUserFollows(uid: string): Promise<string[]> {
  try {
    const q = query(collection(db, 'follows'), where('followerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().targetId as string);
  } catch {
    return [];
  }
}

export async function toggleFollowCreator(followerId: string, targetId: string, isFollowing: boolean) {
  const followId = `${followerId}_${targetId}`;
  const targetRef = doc(db, 'profiles', targetId);
  try {
    const targetSnap = await getDoc(targetRef);
    if (!targetSnap.exists()) {
      return { persisted: false };
    }
    if (isFollowing) {
      await deleteDoc(doc(db, 'follows', followId));
      await updateDoc(targetRef, {
        followersCount: Math.max(0, (targetSnap.data().followersCount || 0) - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'follows', followId), {
        followerId,
        targetId,
        createdAt: serverTimestamp(),
      });
      await updateDoc(targetRef, {
        followersCount: (targetSnap.data().followersCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
    return { persisted: true };
  } catch (err) {
    if (isFirestoreOfflineError(err)) return { persisted: false };
    handleFirestoreError(err, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function fetchUserConnections(uid: string): Promise<ConnectionItem[]> {
  try {
    const q = query(
      collection(db, 'connections'),
      where('participants', 'array-contains', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ConnectionItem), id: d.id }));
  } catch {
    return [];
  }
}

export async function sendConnectionRequest(
  requesterId: string,
  recipientId: string,
  whyConnect: string,
  goal: string
): Promise<{ persisted: boolean; connection: ConnectionItem }> {
  const id = makeCompositeId(requesterId, recipientId);
  const participants = requesterId < recipientId ? [requesterId, recipientId] : [recipientId, requesterId];
  const connection: ConnectionItem = {
    id,
    requesterId,
    recipientId,
    participants,
    whyConnect,
    goal,
    status: 'pending',
  };
  try {
    const recipientSnap = await getDoc(doc(db, 'profiles', recipientId));
    if (!recipientSnap.exists()) {
      return { persisted: false, connection };
    }
    await setDoc(doc(db, 'connections', id), {
      requesterId,
      recipientId,
      participants,
      whyConnect,
      goal,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { persisted: true, connection };
  } catch (err) {
    if (isFirestoreOfflineError(err)) return { persisted: false, connection };
    handleFirestoreError(err, OperationType.CREATE, `connections/${id}`);
  }
}

export async function respondToConnection(
  conn: ConnectionItem,
  decision: 'accepted' | 'declined'
) {
  try {
    await updateDoc(doc(db, 'connections', conn.id), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
    if (decision === 'accepted') {
      const reqRef = doc(db, 'profiles', conn.requesterId);
      const recRef = doc(db, 'profiles', conn.recipientId);
      const [reqSnap, recSnap] = await Promise.all([getDoc(reqRef), getDoc(recRef)]);
      if (reqSnap.exists()) {
        await updateDoc(reqRef, {
          connectionsCount: (reqSnap.data().connectionsCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
      if (recSnap.exists()) {
        await updateDoc(recRef, {
          connectionsCount: (recSnap.data().connectionsCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `connections/${conn.id}`);
  }
}

// -------------------------------------------------------------------
// Projects
// -------------------------------------------------------------------
export async function fetchProjects(ownerId?: string): Promise<ProjectItem[]> {
  try {
    const q = ownerId
      ? query(collection(db, 'projects'), where('ownerId', '==', ownerId), limit(30))
      : query(collection(db, 'projects'), where('status', '==', 'active'), limit(30));
    const snap = await getDocs(q);
    const live = snap.docs.map((d) => ({ ...(d.data() as ProjectItem), id: d.id }));
    const liveIds = new Set(live.map((p) => p.id));
    const demo = DEMO_PROJECTS.filter(
      (p) => !liveIds.has(p.id) && (!ownerId || p.ownerId === ownerId)
    );
    return [...live, ...demo];
  } catch {
    return DEMO_PROJECTS.filter((p) => !ownerId || p.ownerId === ownerId);
  }
}

export async function createProject(
  payload: Omit<ProjectItem, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ProjectItem> {
  const id = generateId('proj');
  const full: ProjectItem = { ...payload, id };
  try {
    await setDoc(doc(db, 'projects', id), {
      ...full,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return full;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${id}`);
  }
}

// -------------------------------------------------------------------
// Conversations & Messages
// -------------------------------------------------------------------
export async function fetchConversations(uid: string): Promise<ConversationItem[]> {
  try {
    const q = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ConversationItem), id: d.id }));
  } catch {
    return [];
  }
}

export async function getOrCreateConversation(
  me: Profile,
  other: Profile
): Promise<ConversationItem> {
  const id = makeCompositeId(me.uid, other.uid);
  const convRef = doc(db, 'conversations', id);
  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return { ...(snap.data() as ConversationItem), id: snap.id };
    }
    const participants = me.uid < other.uid ? [me.uid, other.uid] : [other.uid, me.uid];
    const conv: ConversationItem = {
      id,
      participants,
      participantNames: { [me.uid]: me.displayName, [other.uid]: other.displayName },
      participantPhotos: { [me.uid]: me.photoUrl || '', [other.uid]: other.photoUrl || '' },
      lastMessage: '',
      lastSenderId: '',
      unreadBy: [],
    };
    await setDoc(convRef, {
      ...conv,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return conv;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${id}`);
  }
}

export async function fetchMessages(conversationId: string): Promise<MessageItem[]> {
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as MessageItem), id: d.id }));
  } catch {
    return [];
  }
}

export async function sendChatMessage(
  conversationId: string,
  sender: Profile,
  recipientId: string,
  text: string,
  shared?: { type: 'video' | 'project' | 'profile'; refId: string; title: string }
): Promise<MessageItem> {
  const id = generateId('msg');
  const msg: MessageItem = {
    id,
    conversationId,
    senderId: sender.uid,
    senderName: sender.displayName,
    text,
    sharedType: shared ? shared.type : 'none',
    ...(shared ? { sharedRefId: shared.refId, sharedTitle: shared.title } : {}),
    status: 'sent',
  };
  try {
    await setDoc(doc(db, 'conversations', conversationId, 'messages', id), {
      ...msg,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'conversations', conversationId), {
      lastMessage: text.slice(0, 140),
      lastSenderId: sender.uid,
      unreadBy: [recipientId],
      updatedAt: serverTimestamp(),
    });
    return msg;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages/${id}`);
  }
}

// -------------------------------------------------------------------
// Opportunities & Communities
// -------------------------------------------------------------------
export async function fetchOpportunities(): Promise<OpportunityItem[]> {
  try {
    const q = query(
      collection(db, 'opportunities'),
      where('status', '==', 'open'),
      limit(40)
    );
    const snap = await getDocs(q);
    const live = snap.docs.map((d) => ({ ...(d.data() as OpportunityItem), id: d.id }));
    const liveIds = new Set(live.map((o) => o.id));
    return [...live, ...DEMO_OPPORTUNITIES.filter((o) => !liveIds.has(o.id))];
  } catch {
    return DEMO_OPPORTUNITIES;
  }
}

export async function createOpportunity(
  payload: Omit<OpportunityItem, 'id' | 'createdAt' | 'updatedAt'>
): Promise<OpportunityItem> {
  const id = generateId('opp');
  const full: OpportunityItem = { ...payload, id };
  try {
    await setDoc(doc(db, 'opportunities', id), stripUndefined({
      ...full,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return full;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `opportunities/${id}`);
  }
}

export async function applyToOpportunity(
  opportunityId: string,
  applicant: Profile,
  note: string,
  portfolioUrl?: string
): Promise<{ persisted: boolean; application: ApplicationItem }> {
  const id = generateId('app');
  const application: ApplicationItem = {
    id,
    opportunityId,
    applicantId: applicant.uid,
    applicantName: applicant.displayName,
    applicantHeadline: applicant.headline,
    note,
    ...(portfolioUrl ? { portfolioUrl } : {}),
    status: 'submitted',
  };
  try {
    const oppSnap = await getDoc(doc(db, 'opportunities', opportunityId));
    if (!oppSnap.exists()) {
      return { persisted: false, application };
    }
    await setDoc(doc(db, 'opportunities', opportunityId, 'applications', id), {
      ...application,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { persisted: true, application };
  } catch (err) {
    if (isFirestoreOfflineError(err)) return { persisted: false, application };
    handleFirestoreError(err, OperationType.CREATE, `opportunities/${opportunityId}/applications/${id}`);
  }
}

export async function fetchCommunities(): Promise<CommunityItem[]> {
  try {
    const q = query(collection(db, 'communities'), where('status', '==', 'active'), limit(30));
    const snap = await getDocs(q);
    const live = snap.docs.map((d) => ({ ...(d.data() as CommunityItem), id: d.id }));
    const liveIds = new Set(live.map((c) => c.id));
    return [...live, ...DEMO_COMMUNITIES.filter((c) => !liveIds.has(c.id))];
  } catch {
    return DEMO_COMMUNITIES;
  }
}

export async function joinCommunity(communityId: string, user: Profile) {
  const commRef = doc(db, 'communities', communityId);
  try {
    const snap = await getDoc(commRef);
    if (!snap.exists()) return { persisted: false };
    await setDoc(doc(db, 'communities', communityId, 'members', user.uid), {
      userId: user.uid,
      displayName: user.displayName,
      role: 'member',
      joinedAt: serverTimestamp(),
    });
    await updateDoc(commRef, {
      memberCount: (snap.data().memberCount || 0) + 1,
    });
    return { persisted: true };
  } catch (err) {
    if (isFirestoreOfflineError(err)) return { persisted: false };
    handleFirestoreError(err, OperationType.WRITE, `communities/${communityId}/members/${user.uid}`);
  }
}

// -------------------------------------------------------------------
// Notifications & Moderation Reports
// -------------------------------------------------------------------
export async function createNotification(
  payload: Omit<NotificationItem, 'id' | 'read' | 'createdAt'>
): Promise<NotificationItem> {
  const id = generateId('notif');
  const full: NotificationItem = stripUndefined({ ...payload, id, read: false });
  try {
    await setDoc(doc(db, 'notifications', id), {
      ...full,
      createdAt: serverTimestamp(),
    });
    return full;
  } catch {
    return full;
  }
}

export async function fetchNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as NotificationItem), id: d.id }));
  } catch {
    return [];
  }
}

export async function markNotificationRead(id: string) {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function submitReport(
  reporterId: string,
  targetType: 'video' | 'user' | 'opportunity',
  targetId: string,
  reason: string,
  details?: string
): Promise<ReportItem> {
  const id = generateId('rep');
  const report: ReportItem = {
    id,
    reporterId,
    targetType,
    targetId,
    reason,
    ...(details ? { details } : {}),
    status: 'open',
  };
  try {
    await setDoc(doc(db, 'reports', id), {
      ...report,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return report;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

// -------------------------------------------------------------------
// Admin Operations
// -------------------------------------------------------------------
export async function fetchAllReports(): Promise<ReportItem[]> {
  try {
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ReportItem), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function resolveReport(reportId: string, status: 'resolved' | 'dismissed') {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminSetProfileStatus(
  uid: string,
  patch: { verified?: boolean; status?: 'active' | 'suspended' }
) {
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function adminSetVideoStatus(
  videoId: string,
  status: 'published' | 'removed'
) {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${videoId}`);
  }
}
