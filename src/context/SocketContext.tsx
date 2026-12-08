import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import type { MessageItem, NotificationItem } from '../types/flick';

interface SocketContextValue {
  onlineUserIds: string[];
  liveNotifications: NotificationItem[];
  clearLiveNotification: (id: string) => void;
  joinConversation: (conversationId: string) => void;
  leaveConversation: (conversationId: string) => void;
  emitMessage: (conversationId: string, recipientId: string, message: MessageItem) => void;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  emitRead: (conversationId: string, messageId: string) => void;
  emitNotification: (recipientId: string, notification: NotificationItem) => void;
  onNewMessage: (handler: (payload: { conversationId: string; message: MessageItem }) => void) => () => void;
  onTyping: (handler: (payload: { conversationId: string; userId: string; isTyping: boolean }) => void) => () => void;
  onMessageStatus: (handler: (payload: { conversationId: string; messageId: string; status: 'read' }) => void) => () => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, idToken } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user || !idToken) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setOnlineUserIds([]);
      return;
    }

    const socket = io({
      path: '/socket.io',
      auth: { token: idToken },
      reconnection: true,
      reconnectionAttempts: 8,
    });

    socketRef.current = socket;

    socket.on('presence:list', (uids: string[]) => {
      if (Array.isArray(uids)) setOnlineUserIds(uids);
    });

    socket.on('notification:new', (notif: NotificationItem) => {
      setLiveNotifications((prev) => {
        if (prev.some((n) => n.id === notif.id)) return prev;
        return [notif, ...prev].slice(0, 15);
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, idToken]);

  const clearLiveNotification = useCallback((id: string) => {
    setLiveNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const joinConversation = useCallback((conversationId: string) => {
    socketRef.current?.emit('conversation:join', conversationId);
  }, []);

  const leaveConversation = useCallback((conversationId: string) => {
    socketRef.current?.emit('conversation:leave', conversationId);
  }, []);

  const emitMessage = useCallback(
    (conversationId: string, recipientId: string, message: MessageItem) => {
      socketRef.current?.emit('message:send', { conversationId, recipientId, message });
    },
    []
  );

  const emitTyping = useCallback((conversationId: string, isTyping: boolean) => {
    socketRef.current?.emit('message:typing', { conversationId, isTyping });
  }, []);

  const emitRead = useCallback((conversationId: string, messageId: string) => {
    socketRef.current?.emit('message:read', { conversationId, messageId });
  }, []);

  const emitNotification = useCallback(
    (recipientId: string, notification: NotificationItem) => {
      socketRef.current?.emit('notification:push', { recipientId, notification });
    },
    []
  );

  const onNewMessage = useCallback(
    (handler: (payload: { conversationId: string; message: MessageItem }) => void) => {
      const sock = socketRef.current;
      if (!sock) return () => {};
      sock.on('message:new', handler);
      return () => {
        sock.off('message:new', handler);
      };
    },
    []
  );

  const onTyping = useCallback(
    (handler: (payload: { conversationId: string; userId: string; isTyping: boolean }) => void) => {
      const sock = socketRef.current;
      if (!sock) return () => {};
      sock.on('message:typing', handler);
      return () => {
        sock.off('message:typing', handler);
      };
    },
    []
  );

  const onMessageStatus = useCallback(
    (handler: (payload: { conversationId: string; messageId: string; status: 'read' }) => void) => {
      const sock = socketRef.current;
      if (!sock) return () => {};
      sock.on('message:status', handler);
      return () => {
        sock.off('message:status', handler);
      };
    },
    []
  );

  return (
    <SocketContext.Provider
      value={{
        onlineUserIds,
        liveNotifications,
        clearLiveNotification,
        joinConversation,
        leaveConversation,
        emitMessage,
        emitTyping,
        emitRead,
        emitNotification,
        onNewMessage,
        onTyping,
        onMessageStatus,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
