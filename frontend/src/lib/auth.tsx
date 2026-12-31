'use client';
import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, AuthTokens } from '@/types';
import api from './api';
import { dropAlerts } from './phone';
import { useQueryClient } from '@tanstack/react-query';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      const cachedUser = localStorage.getItem('user');
      if (cachedUser) {
        try { setUser(JSON.parse(cachedUser)); } catch (e) {}
      }

      api.get('/auth/me')
        .then(res => {
          const u = res.data.data || res.data;
          setUser(u);
          localStorage.setItem('user', JSON.stringify(u));
        })
        .catch(() => {
          localStorage.clear();
          setUser(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    queryClient.clear();
    const res = await api.post<{ data: AuthTokens }>('/auth/login', { email, password });
    const { accessToken, user: userData } = res.data.data;
    localStorage.setItem('accessToken', accessToken);
    localStorage.removeItem('refreshToken'); // the refresh token is in an httpOnly cookie now
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/auth/me');
      const u = res.data.data || res.data;
      setUser(prev => prev ? { ...prev, ...u } : null);
      localStorage.setItem('user', JSON.stringify(u));
    } catch {}
  };

  const logout = async () => {
    // The alerts of this phone stop first; a slow connection must not keep anybody signed in.
    await Promise.race([dropAlerts(), new Promise(r => setTimeout(r, 1500))]);
    // Read the tokens before clearing storage: the request is sent asynchronously.
    // The API also clears the refresh cookie; an old localStorage refresh token is sent if still there.
    const accessToken = localStorage.getItem('accessToken');
    const refreshToken = localStorage.getItem('refreshToken') ?? undefined;
    api.post('/auth/logout', { refreshToken }, accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined).catch(() => {});
    localStorage.clear();
    setUser(null);
    queryClient.clear();
    window.location.href = '/login';
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
