import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { resolveAppMode, type AuthSession, type Club, type UserProfile } from '@raktech/shared';
import { apiClient } from '../lib/apiClient';

const TOKEN_STORAGE_KEY = 'raktech_access_token';

function resolveClientMode(): 'mock' | 'real' {
  const configured = (import.meta.env.VITE_APP_MODE as string | undefined) ?? 'mock';
  const isProdDeployment = import.meta.env.VITE_VERCEL_ENV === 'production';
  return resolveAppMode({
    VITE_APP_MODE: isProdDeployment ? 'real' : configured,
    VITE_VERCEL_ENV: import.meta.env.VITE_VERCEL_ENV as string | undefined,
    IS_PRODUCTION_DEPLOYMENT: isProdDeployment,
  });
}

interface AuthContextValue {
  user: UserProfile | null;
  club: Club | null;
  accessToken: string | null;
  mode: 'mock' | 'real';
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthSession>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem(TOKEN_STORAGE_KEY) : null,
  );
  const [mode, setMode] = useState<'mock' | 'real'>(() => resolveClientMode());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const health = await apiClient.health();
        if (active) setMode(health.mode);
      } catch {
        // Keep env-derived mode if health check temporarily fails
      }

      if (!accessToken) {
        if (active) setIsLoading(false);
        return;
      }

      try {
        const me = await apiClient.me(accessToken);
        if (active) {
          setUser(me.user);
          setClub(me.club);
          setMode(me.mode);
        }
      } catch {
        if (active) {
          window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          setAccessToken(null);
          setUser(null);
          setClub(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const login = useCallback(async (email: string, password: string) => {
    const { session } = await apiClient.login(email, password);
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, session.accessToken);
    setAccessToken(session.accessToken);
    setUser(session.user);
    setClub(session.club);
    setMode(session.mode);
    return session;
  }, []);

  const logout = useCallback(() => {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setAccessToken(null);
    setUser(null);
    setClub(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, club, accessToken, mode, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
