import { useQueryClient } from '@tanstack/react-query';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { setAuthToken, setUnauthorizedHandler } from '../api/client';
import { api } from '../api/endpoints';
import type {
  ChangePasswordInput,
  LoginInput,
  ProfileInput,
  RegisterInput,
} from '../api/endpoints';
import type { LocalFile, User } from '../api/types';
import { removeKey, readJson, writeJson } from '../storage/cache';
import { STORAGE_KEYS } from '../storage/keys';
import { clearToken, loadToken, saveToken } from '../storage/secure';
import { useTheme } from '../theme/ThemeProvider';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  applyUser: (user: User) => Promise<void>;
  updateProfile: (input: ProfileInput) => Promise<User>;
  uploadAvatar: (file: LocalFile) => Promise<User>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUserState] = useState<User | null>(null);
  const bootstrapped = useRef(false);

  const persistUser = useCallback(async (next: User) => {
    setUserState(next);
    await writeJson(STORAGE_KEYS.cachedUser, next).catch(() => undefined);
  }, []);

  const userId = user?.id;

  const clearLocalSession = useCallback(async () => {
    setAuthToken(null);
    setUserState(null);
    setStatus('unauthenticated');
    queryClient.clear();

    const keys: string[] = [STORAGE_KEYS.cachedUser, STORAGE_KEYS.queryCache];
    if (userId) {
      keys.push(
        STORAGE_KEYS.activeTrip(userId),
        STORAGE_KEYS.offlineQueue(userId),
      );
    }

    await Promise.allSettled([
      ...keys.map(key => removeKey(key)),
      clearToken(),
    ]);
  }, [queryClient, userId]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearLocalSession().catch(() => undefined);
    });

    return () => setUnauthorizedHandler(null);
  }, [clearLocalSession]);

  useEffect(() => {
    if (bootstrapped.current) {
      return;
    }
    bootstrapped.current = true;
    let mounted = true;

    async function bootstrap() {
      try {
        const [token, cached] = await Promise.all([
          loadToken(),
          readJson<User>(STORAGE_KEYS.cachedUser),
        ]);

        if (!mounted) {
          return;
        }

        if (!token) {
          setStatus('unauthenticated');
          return;
        }

        setAuthToken(token);

        if (cached) {
          setUserState(cached);
          setStatus('authenticated');
        }

        try {
          const fresh = await api.auth.me();

          if (!mounted) {
            return;
          }

          await persistUser(fresh);
          setStatus('authenticated');
        } catch {
          if (mounted && !cached) {
            await clearLocalSession();
          }
        }
      } catch {
        if (mounted) {
          setStatus('unauthenticated');
        }
      }
    }

    bootstrap().catch(() => undefined);

    return () => {
      mounted = false;
    };
  }, [clearLocalSession, persistUser]);

  useEffect(() => {
    if (user?.theme && user.theme !== theme.mode) {
      theme.setMode(user.theme);
    }
  }, [theme, user?.theme]);

  const login = useCallback(
    async (input: LoginInput) => {
      const session = await api.auth.login({
        device_name: 'GoaSplit Mobile',
        ...input,
      });

      queryClient.clear();
      setAuthToken(session.token);
      setStatus('authenticated');
      await saveToken(session.token).catch(() => undefined);
      await persistUser(session.user);
    },
    [persistUser, queryClient],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const session = await api.auth.register({
        device_name: 'GoaSplit Mobile',
        ...input,
      });

      queryClient.clear();
      setAuthToken(session.token);
      setStatus('authenticated');
      await saveToken(session.token).catch(() => undefined);
      await persistUser(session.user);
    },
    [persistUser, queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {}

    await clearLocalSession();
  }, [clearLocalSession]);

  const logoutAll = useCallback(async () => {
    try {
      await api.auth.logoutAll();
    } catch {}

    await clearLocalSession();
  }, [clearLocalSession]);

  const refreshUser = useCallback(async () => {
    const fresh = await api.auth.me();
    await persistUser(fresh);

    return fresh;
  }, [persistUser]);

  const applyUser = useCallback(
    async (next: User) => {
      await persistUser(next);
    },
    [persistUser],
  );

  const updateProfile = useCallback(
    async (input: ProfileInput) => {
      const next = await api.auth.updateProfile(input);
      await persistUser(next);

      return next;
    },
    [persistUser],
  );

  const uploadAvatar = useCallback(
    async (file: LocalFile) => {
      const next = await api.auth.uploadAvatar(file);
      await persistUser(next);

      return next;
    },
    [persistUser],
  );

  const changePassword = useCallback(async (input: ChangePasswordInput) => {
    await api.auth.changePassword(input);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isAuthenticated: status === 'authenticated',
      isLoading: status === 'loading',
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      applyUser,
      updateProfile,
      uploadAvatar,
      changePassword,
    }),
    [
      applyUser,
      changePassword,
      login,
      logout,
      logoutAll,
      refreshUser,
      register,
      status,
      updateProfile,
      uploadAvatar,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}
