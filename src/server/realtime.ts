import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { resolveBearerUser, type VerifiedUser } from './auth.ts';

interface AuthedSocket extends Socket {
  user?: VerifiedUser;
}

const onlineUsers = new Map<string, Set<string>>();

export function setupSocketIO(httpServer: HttpServer) {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        callback(null, true);
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket: AuthedSocket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Authentication token required'));
    }
    try {
      const user = await resolveBearerUser(`Bearer ${token}`);
      if (!user) return next(new Error('Invalid authentication session'));
      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid authentication session'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    const user = socket.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    socket.join(`user:${user.uid}`);

    if (!onlineUsers.has(user.uid)) {
      onlineUsers.set(user.uid, new Set());
    }
    onlineUsers.get(user.uid)!.add(socket.id);
    io.emit('presence:list', Array.from(onlineUsers.keys()));

    socket.on('conversation:join', (conversationId: string) => {
      if (typeof conversationId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(conversationId)) {
        socket.join(`conv:${conversationId}`);
      }
    });

    socket.on('conversation:leave', (conversationId: string) => {
      if (typeof conversationId === 'string') {
        socket.leave(`conv:${conversationId}`);
      }
    });

    socket.on(
      'message:send',
      (payload: {
        conversationId: string;
        recipientId: string;
        message: Record<string, unknown>;
      }) => {
        if (!payload?.conversationId || !payload?.recipientId || !payload?.message) return;
        io.to(`conv:${payload.conversationId}`).emit('message:new', {
          conversationId: payload.conversationId,
          message: payload.message,
        });
        io.to(`user:${payload.recipientId}`).emit('message:new', {
          conversationId: payload.conversationId,
          message: payload.message,
        });
      }
    );

    socket.on(
      'message:typing',
      (payload: { conversationId: string; isTyping: boolean }) => {
        if (!payload?.conversationId) return;
        socket.to(`conv:${payload.conversationId}`).emit('message:typing', {
          conversationId: payload.conversationId,
          userId: user.uid,
          isTyping: Boolean(payload.isTyping),
        });
      }
    );

    socket.on(
      'message:read',
      (payload: { conversationId: string; messageId: string }) => {
        if (!payload?.conversationId || !payload?.messageId) return;
        socket.to(`conv:${payload.conversationId}`).emit('message:status', {
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          status: 'read',
        });
      }
    );

    socket.on(
      'notification:push',
      (payload: { recipientId: string; notification: Record<string, unknown> }) => {
        if (!payload?.recipientId || !payload?.notification) return;
        io.to(`user:${payload.recipientId}`).emit('notification:new', payload.notification);
      }
    );

    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(user.uid);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(user.uid);
        }
      }
      io.emit('presence:list', Array.from(onlineUsers.keys()));
    });
  });

  return io;
}
