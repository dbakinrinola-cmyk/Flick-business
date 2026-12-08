import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Check,
  CheckCheck,
  X,
  UserPlus,
  Video,
  FolderGit2,
  User as UserIcon,
  Calendar,
  Users,
  MessageSquare,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  createNotification,
  fetchConversations,
  fetchMessages,
  fetchUserConnections,
  getOrCreateConversation,
  respondToConnection,
  sendChatMessage,
} from '../lib/flickApi';
import { FlickWordmark } from '../components/FlickWordmark';
import { MediaAvatar } from '../components/MediaAvatar';
import {
  NETWORKING_GOALS,
  type CommunityItem,
  type ConnectionItem,
  type ConversationItem,
  type MessageItem,
  type Profile,
  type ProjectItem,
  type VideoPost,
} from '../types/flick';

interface ConnectPageProps {
  profiles: Profile[];
  videos: VideoPost[];
  projects: ProjectItem[];
  communities: CommunityItem[];
  onConnectClick: (target: Profile) => void;
}

export const ConnectPage: React.FC<ConnectPageProps> = ({
  profiles,
  videos,
  projects,
  communities,
  onConnectClick,
}) => {
  const { user, profile, openAuthModal } = useAuth();
  const {
    onlineUserIds,
    joinConversation,
    leaveConversation,
    emitMessage,
    emitTyping,
    emitNotification,
    onNewMessage,
    onTyping,
  } = useSocket();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'messages' | 'requests' | 'network' | 'groups'>('messages');
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [messageText, setMessageText] = useState('');
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<{
    type: 'video' | 'project' | 'profile';
    refId: string;
    title: string;
  } | null>(null);
  const [goalFilter, setGoalFilter] = useState<string>('All');
  const [rsvps, setRsvps] = useState<Set<string>>(new Set());

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchUserConnections(user.uid).then(setConnections);
    fetchConversations(user.uid).then((list) => {
      setConversations(list);
      if (list.length > 0 && !activeConv) setActiveConv(list[0]);
    });
  }, [user]);

  useEffect(() => {
    if (!activeConv) return;
    joinConversation(activeConv.id);
    fetchMessages(activeConv.id).then(setMessages);
    return () => {
      leaveConversation(activeConv.id);
    };
  }, [activeConv?.id, joinConversation, leaveConversation]);

  useEffect(() => {
    const unsubMsg = onNewMessage(({ conversationId, message }) => {
      if (activeConv?.id === conversationId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessage: message.text, lastSenderId: message.senderId }
            : c
        )
      );
    });

    const unsubTyping = onTyping(({ conversationId, userId, isTyping }) => {
      if (activeConv?.id === conversationId && userId !== user?.uid) {
        setTypingUsers((prev) => ({ ...prev, [userId]: isTyping }));
      }
    });

    return () => {
      unsubMsg();
      unsubTyping();
    };
  }, [activeConv?.id, onNewMessage, onTyping, user?.uid]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const incomingRequests = useMemo(
    () => connections.filter((c) => c.recipientId === user?.uid && c.status === 'pending'),
    [connections, user?.uid]
  );

  const acceptedConnections = useMemo(
    () => connections.filter((c) => c.status === 'accepted'),
    [connections]
  );

  const filteredSuggestions = useMemo(() => {
    return profiles.filter((p) => {
      if (p.uid === user?.uid || p.status !== 'active') return false;
      if (goalFilter !== 'All' && !p.networkingGoals.includes(goalFilter)) return false;
      return true;
    });
  }, [profiles, user?.uid, goalFilter]);

  const startConversationWith = async (other: Profile) => {
    if (!user || !profile) {
      openAuthModal('Sign in to start a real-time conversation.');
      return;
    }
    const conv = await getOrCreateConversation(profile, other);
    setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
    setActiveConv(conv);
    setTab('messages');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !activeConv) return;
    const text = messageText.trim();
    if (!text && !selectedAttachment) return;

    const recipientId = activeConv.participants.find((id) => id !== user.uid) || '';
    const finalBody = text || `Shared ${selectedAttachment?.type}: ${selectedAttachment?.title}`;
    setMessageText('');
    const attachment = selectedAttachment || undefined;
    setSelectedAttachment(null);
    emitTyping(activeConv.id, false);

    const created = await sendChatMessage(activeConv.id, profile, recipientId, finalBody, attachment);
    setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
    emitMessage(activeConv.id, recipientId, created);

    if (recipientId) {
      const notif = await createNotification({
        recipientId,
        actorId: user.uid,
        actorName: profile.displayName,
        actorPhotoUrl: profile.photoUrl,
        type: 'message',
        title: `Message from ${profile.displayName}`,
        body: finalBody.slice(0, 90),
        targetPath: '/connect',
      });
      emitNotification(recipientId, notif);
    }
  };

  const handleTypingChange = (val: string) => {
    setMessageText(val);
    if (!activeConv) return;
    emitTyping(activeConv.id, true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      emitTyping(activeConv.id, false);
    }, 1200);
  };

  const handleRequestDecision = async (conn: ConnectionItem, decision: 'accepted' | 'declined') => {
    if (!user || !profile) return;
    await respondToConnection(conn, decision);
    setConnections((prev) =>
      prev.map((c) => (c.id === conn.id ? { ...c, status: decision } : c))
    );
    if (decision === 'accepted') {
      const notif = await createNotification({
        recipientId: conn.requesterId,
        actorId: user.uid,
        actorName: profile.displayName,
        actorPhotoUrl: profile.photoUrl,
        type: 'connection_accepted',
        title: 'Connection accepted',
        body: `${profile.displayName} accepted your connection request.`,
        targetPath: '/connect',
      });
      emitNotification(conn.requesterId, notif);
    }
  };

  const events = [
    {
      id: 'evt_1',
      title: 'Emerging Founders 90-Second Video Pitch Night',
      date: 'Thu, Dec 10 · 18:00 UTC',
      host: 'Ananya Nair · Climate Hardware Founders',
    },
    {
      id: 'evt_2',
      title: 'Spatial WebGPU & Creative Engineering Critique',
      date: 'Tue, Dec 15 · 17:00 UTC',
      host: 'Maya Lin · Spatial & WebGPU Builders',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-baseline gap-2">
            <FlickWordmark size="lg" />
            <span>Connect</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Purposeful introductions, real-time messaging, and creator communities.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'messages', label: 'Messages' },
            { id: 'requests', label: `Requests (${incomingRequests.length})` },
            { id: 'network', label: 'Network' },
            { id: 'groups', label: 'Groups & Events' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real-time Socket.IO Messages Tab */}
      {tab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] overflow-hidden min-h-[540px]">
          {/* Conversations & Quick Start */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Active Threads
              </h2>
            </div>

            {!user ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Sign in to message creators and share projects in real time.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('Sign in to open real-time messaging.')}
                  className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {conversations.map((conv) => {
                  const otherId = conv.participants.find((id) => id !== user.uid) || '';
                  const otherProfile = profiles.find((p) => p.uid === otherId);
                  const otherName =
                    otherProfile?.displayName || conv.participantNames?.[otherId] || 'Creator';
                  const otherPhoto =
                    otherProfile?.photoUrl || conv.participantPhotos?.[otherId];
                  const isUnread = conv.unreadBy?.includes(user.uid);
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setActiveConv(conv)}
                      className={`w-full text-left flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                        activeConv?.id === conv.id ? 'bg-orange-50/70 dark:bg-orange-950/25' : ''
                      }`}
                    >
                      <MediaAvatar
                        src={otherPhoto}
                        name={otherName}
                        size="sm"
                        online={onlineUserIds.includes(otherId)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {otherName}
                          </p>
                          {isUnread && (
                            <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                              New
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {conv.lastMessage || 'Start a conversation'}
                        </p>
                      </div>
                    </button>
                  );
                })}

                {/* Quick-message any creator */}
                <div className="p-4 space-y-2.5 bg-slate-50/60 dark:bg-[#0B101B]/60">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Message a Creator
                  </p>
                  {profiles
                    .filter((p) => p.uid !== user.uid)
                    .slice(0, 4)
                    .map((p) => (
                      <button
                        key={p.uid}
                        type="button"
                        onClick={() => startConversationWith(p)}
                        className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] px-3 py-2 text-left hover:border-orange-500/40"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MediaAvatar src={p.photoUrl} name={p.displayName} size="xs" />
                          <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                            {p.displayName}
                          </span>
                        </div>
                        <MessageSquare className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Chat Thread */}
          <div className="lg:col-span-8 flex flex-col h-[540px]">
            {!activeConv || !user ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <MessageSquare className="h-8 w-8 text-slate-400 mb-3" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Select a conversation or start a new chat
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Share videos, projects, and profiles directly inside your real-time Socket.IO threads.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                {(() => {
                  const otherId = activeConv.participants.find((id) => id !== user.uid) || '';
                  const other = profiles.find((p) => p.uid === otherId);
                  const otherName =
                    other?.displayName || activeConv.participantNames?.[otherId] || 'Creator';
                  const isTyping = typingUsers[otherId];
                  return (
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <MediaAvatar
                          src={other?.photoUrl || activeConv.participantPhotos?.[otherId]}
                          name={otherName}
                          size="sm"
                          online={onlineUserIds.includes(otherId)}
                        />
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {otherName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isTyping
                              ? 'Typing...'
                              : onlineUserIds.includes(otherId)
                              ? 'Online now'
                              : other?.headline || 'Flick Professional'}
                          </p>
                        </div>
                      </div>
                      {other && (
                        <button
                          type="button"
                          onClick={() => navigate(`/profile/${other.uid}`)}
                          className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline"
                        >
                          View Profile
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Messages List */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {messages.map((m) => {
                    const mine = m.senderId === user.uid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                            mine
                              ? 'bg-orange-600 text-white'
                              : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] text-slate-900 dark:text-white'
                          }`}
                        >
                          {m.sharedType !== 'none' && m.sharedTitle && (
                            <div
                              className={`mb-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                                mine
                                  ? 'bg-orange-700/70 text-orange-50'
                                  : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              Shared {m.sharedType}: {m.sharedTitle}
                            </div>
                          )}
                          <p className="leading-relaxed">{m.text}</p>
                        </div>
                        {mine && (
                          <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-slate-400">
                            {m.status === 'read' ? (
                              <CheckCheck className="h-3 w-3 text-orange-500" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            <span>{m.status}</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Selected Attachment Preview */}
                {selectedAttachment && (
                  <div className="mx-4 mb-2 flex items-center justify-between rounded-xl border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-600 dark:text-orange-300">
                    <span>
                      Attaching {selectedAttachment.type}: <strong>{selectedAttachment.title}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedAttachment(null)}
                      className="p-1"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Share Picker Popover */}
                {sharePickerOpen && (
                  <div className="mx-4 mb-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] p-3 space-y-2 max-h-44 overflow-y-auto">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Share in conversation
                      </span>
                      <button type="button" onClick={() => setSharePickerOpen(false)}>
                        <X className="h-3.5 w-3.5 text-slate-400" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {videos.slice(0, 2).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setSelectedAttachment({ type: 'video', refId: v.id, title: v.title });
                            setSharePickerOpen(false);
                          }}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-2 text-left text-xs truncate"
                        >
                          <Video className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                          <span className="truncate">{v.title}</span>
                        </button>
                      ))}
                      {projects.slice(0, 2).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedAttachment({ type: 'project', refId: p.id, title: p.title });
                            setSharePickerOpen(false);
                          }}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-2 text-left text-xs truncate"
                        >
                          <FolderGit2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span className="truncate">{p.title}</span>
                        </button>
                      ))}
                      {profiles.slice(0, 2).map((pr) => (
                        <button
                          key={pr.uid}
                          type="button"
                          onClick={() => {
                            setSelectedAttachment({
                              type: 'profile',
                              refId: pr.uid,
                              title: pr.displayName,
                            });
                            setSharePickerOpen(false);
                          }}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-2 text-left text-xs truncate"
                        >
                          <UserIcon className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                          <span className="truncate">{pr.displayName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Input Bar */}
                <form
                  onSubmit={handleSend}
                  className="border-t border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setSharePickerOpen((o) => !o)}
                    title="Share video, project, or profile"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Share Item
                  </button>
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button
                    type="submit"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white hover:bg-orange-700 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Connection Requests Tab */}
      {tab === 'requests' && (
        <div className="space-y-4">
          {incomingRequests.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-8 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                No pending connection requests
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                When someone sends you a personalized "Why connect?" note, it appears here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {incomingRequests.map((conn) => {
                const sender = profiles.find((p) => p.uid === conn.requesterId);
                return (
                  <div
                    key={conn.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <MediaAvatar
                        src={sender?.photoUrl}
                        name={sender?.displayName || 'Creator'}
                        size="md"
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {sender?.displayName || 'Flick Member'}
                        </h3>
                        <p className="text-xs text-orange-600 dark:text-orange-400">
                          Goal: {conn.goal}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#080B12] rounded-xl p-3">
                      “{conn.whyConnect}”
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleRequestDecision(conn, 'declined')}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestDecision(conn, 'accepted')}
                        className="rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                      >
                        Accept
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {acceptedConnections.length > 0 && (
            <div className="pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Your Connections ({acceptedConnections.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {acceptedConnections.map((conn) => {
                  const otherId = conn.participants.find((id) => id !== user?.uid) || '';
                  const other = profiles.find((p) => p.uid === otherId);
                  if (!other) return null;
                  return (
                    <div
                      key={conn.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-3.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MediaAvatar
                          src={other.photoUrl}
                          name={other.displayName}
                          size="sm"
                          online={onlineUserIds.includes(other.uid)}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {other.displayName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{other.industry}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => startConversationWith(other)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-orange-600 dark:text-orange-400"
                      >
                        Message
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Network & Goal Matching Tab */}
      {tab === 'network' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {['All', ...NETWORKING_GOALS].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGoalFilter(g)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  goalFilter === g
                    ? 'bg-orange-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSuggestions.map((person) => (
              <div
                key={person.uid}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <MediaAvatar
                    src={person.photoUrl}
                    name={person.displayName}
                    size="md"
                    online={onlineUserIds.includes(person.uid)}
                  />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/profile/${person.uid}`)}
                      className="text-sm font-semibold text-slate-900 dark:text-white hover:underline"
                    >
                      {person.displayName}
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {person.industry} · {person.location}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {person.headline}
                    </p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Goals: {person.networkingGoals.join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => startConversationWith(person)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => onConnectClick(person)}
                    className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Connect</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Groups & Events Tab */}
      {tab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-orange-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Professional Groups
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {communities.map((c) => (
                <div key={c.id} className="py-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {c.industry} · {c.memberCount} members
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{c.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Networking Events
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((ev) => {
                const isGoing = rsvps.has(ev.id);
                return (
                  <div key={ev.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-orange-600 dark:text-orange-400 mt-0.5">{ev.date}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{ev.host}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRsvps((prev) => {
                          const next = new Set(prev);
                          if (next.has(ev.id)) next.delete(ev.id);
                          else next.add(ev.id);
                          return next;
                        })
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                        isGoing
                          ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-orange-600 text-white hover:bg-orange-700'
                      }`}
                    >
                      {isGoing ? 'Going' : 'RSVP'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
