import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User, AuthResponse } from '../types/index.js';
import { api } from '../services/api.js';
import {
  disablePushNotifications,
  syncExistingPushSubscription,
} from '../utils/pushNotifications.js';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const restoreSession = async () => {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      try {
        const res = await api.get<{ success: boolean; user: User }>('/auth/me');
        if (res.user) {
          setUser(res.user);
          void syncExistingPushSubscription().catch(() => {});
        } else {
          localStorage.removeItem('token');
          setToken(null);
        }
      } catch {
        localStorage.removeItem('token');
        setToken(null);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await api.post<AuthResponse>('/auth/login', { email, password });
    if (!res.user || !res.token) {
      throw new Error(res.message || 'Login failed');
    }
    localStorage.setItem('token', res.token);
    setToken(res.token);
    setUser(res.user);
    void syncExistingPushSubscription().catch(() => {});
    return res.user;
  };

  const register = async (name: string, email: string, password: string): Promise<User> => {
    const res = await api.post<AuthResponse>('/auth/register', { name, email, password });
    if (!res.user || !res.token) {
      throw new Error(res.message || 'Registration failed');
    }
    localStorage.setItem('token', res.token);
    setToken(res.token);
    setUser(res.user);
    void syncExistingPushSubscription().catch(() => {});
    return res.user;
  };

  const logout = () => {
    const currentToken = localStorage.getItem('token');
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    if (currentToken) {
      void disablePushNotifications(currentToken).catch(() => {});
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
