import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from './AuthContext.js';
import { api } from '../services/api.js';

export interface LiveNotification {
  id: string;
  title: string;
  body: string;
  url?: string;
  type?: string;
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  unreadMessages: number;
  refreshUnreadCount: () => Promise<void>;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

const getSocketBaseUrl = (): string | undefined => {
  const envUrl = (import.meta.env.VITE_API_URL as string)?.trim();
  if (!envUrl || envUrl.startsWith('/')) {
    return undefined;
  }
  return envUrl.replace(/\/+$/, '').replace(/\/api$/, '');
};

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [toasts, setToasts] = useState<LiveNotification[]>([]);

  const refreshUnreadCount = useCallback(async () => {
    if (!token || !user || user.role === 'housekeeper') {
      setUnreadMessages(0);
      return;
    }
    try {
      const res = await api.get<{ success: boolean; data: { unreadCount: number } }>(
        '/messages/unread-count'
      );
      setUnreadMessages(res.data?.unreadCount || 0);
    } catch {
      // Ignore transient fetch errors
    }
  }, [token, user]);

  useEffect(() => {
    if (!token || !user) {
      setSocket(null);
      setIsConnected(false);
      setUnreadMessages(0);
      return;
    }

    void refreshUnreadCount();

    const baseUrl = getSocketBaseUrl();
    const client = io(baseUrl ?? window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    client.on('connect', () => {
      setIsConnected(true);
    });

    client.on('disconnect', () => {
      setIsConnected(false);
    });

    client.on('message:new', () => {
      void refreshUnreadCount();
    });

    client.on('conversation:updated', () => {
      void refreshUnreadCount();
    });

    client.on('notification:new', (payload: Omit<LiveNotification, 'id'>) => {
      const toastId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { ...payload, id: toastId }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toastId));
      }, 5000);
    });

    setSocket(client);

    return () => {
      client.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [token, user, refreshUnreadCount]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, unreadMessages, refreshUnreadCount }}>
      {children}
      <div className="socket-toast-stack">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={() => {
                setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                if (toast.url) {
                  navigate(toast.url);
                }
              }}
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #c8d8ce',
                borderLeft: '4px solid #294C3A',
                borderRadius: '8px',
                padding: '12px 14px',
                boxShadow: '0 8px 24px rgba(41, 45, 43, 0.14)',
                cursor: toast.url ? 'pointer' : 'default',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#294C3A' }}>
                  {toast.title}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#737873',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    padding: 0,
                  }}
                >
                  ✕
                </button>
              </div>
              <div style={{ fontSize: '0.75rem', color: '#292D2B', marginTop: '4px', lineHeight: 1.4 }}>
                {toast.body}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </SocketContext.Provider>
  );
};

export const useSocket = (): SocketContextType => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
