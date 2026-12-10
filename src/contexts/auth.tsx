import {
  createContext,
  useState,
  useContext,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { isAxiosError } from 'axios';
import type { ReactNode } from 'react';

import httpClient from '../lib/httpClient';
import { getToken, setToken, removeToken } from '../lib/tokenStorage';
import { login as authLogin } from '../services/auth/auth.service';

interface AuthContextData {
  signed: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextData | undefined>(undefined);

const LOGIN_URL = '/oauth/token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    setTokenState(null);

    delete httpClient.defaults.headers.Authorization;

    await removeToken();
  }, []);

  useEffect(() => {
    async function loadStoredToken() {
      try {
        const storedToken = await getToken();

        if (storedToken) {
          httpClient.defaults.headers.Authorization = `Bearer ${storedToken}`;
          setTokenState(storedToken);
        }
      } catch {
        // An unreadable token is treated as signed out.
      } finally {
        setLoading(false);
      }
    }

    loadStoredToken();
  }, []);

  // A 401 on an authenticated request means the token expired or was
  // revoked: sign out so the user lands on the login screen. The login
  // request itself is excluded, since its 401 means wrong credentials.
  useEffect(() => {
    const interceptorId = httpClient.interceptors.response.use(
      undefined,
      (error: unknown) => {
        if (
          isAxiosError(error) &&
          error.response?.status === 401 &&
          error.config?.url !== LOGIN_URL
        ) {
          logout();
        }

        return Promise.reject(error);
      },
    );

    return () => {
      httpClient.interceptors.response.eject(interceptorId);
    };
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const accessToken = await authLogin(email, password);

    httpClient.defaults.headers.Authorization = `Bearer ${accessToken}`;
    setTokenState(accessToken);

    await setToken(accessToken);
  }, []);

  const value = useMemo(
    () => ({ signed: !!token, loading, login, logout }),
    [token, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}
