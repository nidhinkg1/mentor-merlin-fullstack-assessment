import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { Types } from 'mongoose';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { verifyToken } from '../utils/auth.js';
import { UserRole } from '../types/user.types.js';

export interface SocketUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

let ioInstance: SocketIOServer | null = null;

export const initSocketServer = (httpServer: HttpServer): SocketIOServer => {
  const allowedOrigins = [
    config.clientOrigin,
    config.clientOrigin.replace(/\/$/, ''),
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ];

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const cleanOrigin = origin.replace(/\/$/, '');
        if (
          allowedOrigins.includes(origin) ||
          allowedOrigins.includes(cleanOrigin) ||
          cleanOrigin.endsWith('.vercel.app')
        ) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    },
  });

  // Authenticate socket connections via JWT
  io.use(async (socket: Socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.['token'] === 'string'
          ? socket.handshake.auth['token']
          : '';
      const headerAuth = socket.handshake.headers.authorization;
      const bearerToken =
        typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')
          ? headerAuth.split(' ')[1] || ''
          : '';

      const token = authToken || bearerToken;
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.userId);
      if (!user) {
        return next(new Error('User no longer exists'));
      }

      const socketUser: SocketUser = {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      };
      socket.data['user'] = socketUser;
      next();
    } catch {
      next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data['user'] as SocketUser | undefined;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    // Personal room for direct guest updates and multi-tab sync
    void socket.join(`user:${user.id}`);

    // Shared Front Desk room for staff and admins
    if (user.role === 'staff' || user.role === 'admin') {
      void socket.join('role:staff');
    }

    // Shared Housekeeping room for housekeepers
    if (user.role === 'housekeeper') {
      void socket.join('role:housekeeper');
    }

    socket.on('conversation:join', async (conversationId: unknown) => {
      if (typeof conversationId !== 'string' || !Types.ObjectId.isValid(conversationId)) {
        return;
      }

      if (user.role === 'staff' || user.role === 'admin') {
        await socket.join(`conversation:${conversationId}`);
        return;
      }

      const ownsConversation = await Conversation.exists({
        _id: new Types.ObjectId(conversationId),
        guestId: new Types.ObjectId(user.id),
      });
      if (ownsConversation) {
        await socket.join(`conversation:${conversationId}`);
      }
    });

    socket.on('conversation:leave', (conversationId: unknown) => {
      if (typeof conversationId === 'string' && Types.ObjectId.isValid(conversationId)) {
        void socket.leave(`conversation:${conversationId}`);
      }
    });
  });

  ioInstance = io;
  console.log('[Socket.IO] Real-time messaging server initialized');
  return io;
};

export const closeSocketServer = async (): Promise<void> => {
  if (!ioInstance) return;
  const io = ioInstance;
  ioInstance = null;
  await new Promise<void>((resolve) => {
    io.close(() => resolve());
  });
};

export const emitToUser = (userId: string, event: string, payload: unknown): void => {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
};

export const emitToStaff = (event: string, payload: unknown): void => {
  if (!ioInstance) return;
  ioInstance.to('role:staff').emit(event, payload);
};

export const emitToHousekeepers = (event: string, payload: unknown): void => {
  if (!ioInstance) return;
  ioInstance.to('role:housekeeper').emit(event, payload);
};
