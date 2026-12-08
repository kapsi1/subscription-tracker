'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useIsDemoSession } from '@/hooks/use-demo-session';
import api from '@/lib/api';
import {
  clearAuthTokens,
  endDemoSession,
  getAccessToken,
  isDemoSession,
  setAuthTokens,
  startDemoSession,
} from '@/lib/demo-session';
import { queryClient } from '@/lib/query-client';

const clearAuthCookie = () => {
  // biome-ignore lint/suspicious/noDocumentCookie: intentional SSR auth cookie
  document.cookie = 'accessToken=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
};

const setAuthCookie = (token: string) => {
  // biome-ignore lint/suspicious/noDocumentCookie: intentional SSR auth cookie
  document.cookie = `accessToken=${token}; path=/; max-age=31536000; SameSite=Lax`;
};

export interface User {
  id: string;
  email: string;
  name: string | null;
  language: string;
  createdAt: string;
  updatedAt: string;
  defaultReminderEnabled: boolean;
  defaultReminderDays: number;
  defaultReminders: Array<{ id: string; type: 'email' | 'webpush'; value: number; unit: string }>;
  monthlyBudget: number | string | null;
  lastBudgetAlertSentAt: string | null;
  theme: string;
  accentColor: string;
  recentAccentColors: string[];
  emailNotifications: boolean;
  dailyDigest: boolean;
  previousWeekReport: boolean;
  nextWeekReport: boolean;
  dashboardSortBy: string;
  dashboardSortOrder: string;
  showPaidPayments: boolean;
  hasSeenManageHint: boolean;
  currency: string;
  avatarUrl: string | null;
  googleId: string | null;
  isDemo?: boolean;
}

interface LoginCredentials {
  email: string;
  password?: string;
}

interface RegisterCredentials {
  email: string;
  name: string;
  password?: string;
  language: string;
}

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** True while this browser tab runs a temporary demo session. */
  isDemo: boolean;
  login: (data: LoginCredentials) => Promise<void>;
  register: (data: RegisterCredentials) => Promise<void>;
  verifyEmail: (token: string) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (token: string, password: string) => Promise<void>;
  /** Starts a demo session with synthetic data, kept only in this tab. */
  startDemo: (language: string) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  isDemo: false,
  login: async () => {},
  register: async () => {},
  verifyEmail: async () => {},
  resendVerification: async () => {},
  forgotPassword: async () => {},
  resetPassword: async () => {},
  startDemo: async () => {},
  logout: () => {},
  fetchUser: async () => {},
});

export const AuthProvider = ({
  children,
  initialToken,
}: {
  children: React.ReactNode;
  initialToken?: string;
}) => {
  const router = useRouter();
  const isDemo = useIsDemoSession();
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    if (initialToken) return true;
    if (typeof window !== 'undefined') {
      return !!getAccessToken();
    }
    return false;
  });
  const [isLoading, setIsLoading] = useState(!initialToken);

  const fetchUser = useCallback(async () => {
    try {
      const res = await api.get('/users/me');
      setUser(res.data);
      setIsAuthenticated(true);
    } catch (_error) {
      setUser(null);
      setIsAuthenticated(false);
      if (isDemoSession()) {
        // The demo user expired or was removed: the demo is over.
        endDemoSession();
      } else {
        clearAuthTokens();
        clearAuthCookie();
      }
    }
  }, []);

  useEffect(() => {
    const token = getAccessToken();
    if (token) {
      fetchUser().finally(() => setIsLoading(false));
    } else {
      // A cookie without a stored token (e.g. a stale one) is not a session.
      setIsAuthenticated(false);
      setIsLoading(false);
    }

    const handleUnauthorized = () => {
      setUser(null);
      setIsAuthenticated(false);
      if (isDemoSession()) {
        endDemoSession();
      } else {
        clearAuthCookie();
      }
      router.push('/login');
    };

    window.addEventListener('unauthorized', handleUnauthorized);
    return () => window.removeEventListener('unauthorized', handleUnauthorized);
  }, [router, fetchUser]);

  const login = async (data: LoginCredentials) => {
    const res = await api.post('/auth/login', data);
    const token = res.data.accessToken;
    setAuthTokens(token, res.data.refreshToken);
    setAuthCookie(token);
    await fetchUser();
    router.push('/dashboard');
  };

  const register = async (data: RegisterCredentials) => {
    const res = await api.post('/auth/register', data);
    if (res.data.accessToken) {
      // E2E testing mode: backend auto-verified and returned tokens directly
      const token = res.data.accessToken;
      setAuthTokens(token, res.data.refreshToken);
      setAuthCookie(token);
      await fetchUser();
      router.push('/dashboard');
    }
  };

  const verifyEmail = async (token: string) => {
    const res = await api.post('/auth/verify', { token });
    const accessToken = res.data.accessToken;
    setAuthTokens(accessToken, res.data.refreshToken);
    setAuthCookie(accessToken);
    await fetchUser();
    setIsAuthenticated(true);
  };

  const resendVerification = async (email: string) => {
    await api.post('/auth/resend-verification', { email });
  };

  const forgotPassword = async (email: string) => {
    await api.post('/auth/forgot-password', { email });
  };

  const resetPassword = async (token: string, password: string) => {
    await api.post('/auth/reset-password', { token, password });
  };

  const startDemo = async (language: string) => {
    const res = await api.post('/auth/demo', { language });
    // Never store demo tokens in localStorage or the SSR cookie: the demo must
    // not outlive this tab nor replace a real session in other tabs.
    queryClient.clear();
    startDemoSession(res.data.accessToken);
    await fetchUser();
    router.push('/dashboard');
  };

  const logout = () => {
    if (isDemoSession()) {
      // Free the demo data right away instead of waiting for the cleanup cron.
      // The token is passed explicitly: request interceptors run asynchronously,
      // after endDemoSession() below has already cleared it.
      const token = getAccessToken();
      api
        .delete('/users/me', {
          data: {},
          headers: { Authorization: `Bearer ${token}` },
          _skipAuthRedirect: true,
        })
        .catch(() => {});
      endDemoSession();
      queryClient.clear();
    } else {
      clearAuthTokens();
      clearAuthCookie();
    }
    setUser(null);
    setIsAuthenticated(false);
    router.push('/login');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        isDemo,
        login,
        register,
        verifyEmail,
        resendVerification,
        forgotPassword,
        resetPassword,
        startDemo,
        logout,
        fetchUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
