import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import {AuthApi} from '../api';
import {setAuthToken, setUnauthorizedHandler} from '../api/client';
import {User} from '../api/types';

const TOKEN_SERVICE = 'com.goasplit.auth';
const TOKEN_FALLBACK_KEY = 'goasplit.token';
const USER_KEY = 'goasplit.user';
const REMEMBER_KEY = 'goasplit.remember';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  booting: boolean;
  signingIn: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
    mobile?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  refreshUser: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function saveToken(token: string, remember: boolean) {
  setAuthToken(token);
  await AsyncStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
  try {
    if (remember) {
      await Keychain.setGenericPassword('goasplit', token, {service: TOKEN_SERVICE});
    } else {
      await AsyncStorage.setItem(TOKEN_FALLBACK_KEY, token);
    }
  } catch {
    await AsyncStorage.setItem(TOKEN_FALLBACK_KEY, token);
  }
}

async function readToken(): Promise<string | null> {
  try {
    const stored = await Keychain.getGenericPassword({service: TOKEN_SERVICE});
    if (stored) {
      return stored.password;
    }
  } catch {
    // Keychain may be unavailable on emulators; fall back to encrypted app storage.
  }
  return AsyncStorage.getItem(TOKEN_FALLBACK_KEY);
}

async function clearToken() {
  setAuthToken(null);
  try {
    await Keychain.resetGenericPassword({service: TOKEN_SERVICE});
  } catch {
    // Ignore.
  }
  await AsyncStorage.removeMany([TOKEN_FALLBACK_KEY, USER_KEY, REMEMBER_KEY]);
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  const clearSession = useCallback(async () => {
    await clearToken();
    setTokenState(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(USER_KEY);
        if (cached) {
          setUser(JSON.parse(cached) as User);
        }
        const storedToken = await readToken();
        if (storedToken) {
          setAuthToken(storedToken);
          setTokenState(storedToken);
          const me = await AuthApi.me();
          setUser(me);
          await AsyncStorage.setItem(USER_KEY, JSON.stringify(me));
        }
      } catch {
        await clearSession();
      } finally {
        setBooting(false);
      }
    })();
  }, [clearSession]);

  const applySession = useCallback(async (nextToken: string, nextUser: User, remember: boolean) => {
    await saveToken(nextToken, remember);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setTokenState(nextToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string, remember: boolean) => {
      setSigningIn(true);
      try {
        const response = await AuthApi.login(email.trim().toLowerCase(), password, remember);
        await applySession(response.token, response.user, remember);
      } finally {
        setSigningIn(false);
      }
    },
    [applySession],
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      password_confirmation: string;
      mobile?: string;
    }) => {
      setSigningIn(true);
      try {
        const response = await AuthApi.register({
          ...payload,
          email: payload.email.trim().toLowerCase(),
          device_name: 'GoaSplit Android',
        });
        await applySession(response.token, response.user, true);
      } finally {
        setSigningIn(false);
      }
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      if (token) {
        await AuthApi.logout();
      }
    } catch {
      // Local session is cleared even when the network call fails.
    } finally {
      await clearSession();
    }
  }, [clearSession, token]);

  const updateUser = useCallback(async (next: User) => {
    setUser(next);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await AuthApi.me();
    setUser(me);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(me));
  }, []);

  const deleteAccount = useCallback(
    async (password: string) => {
      await AuthApi.deleteAccount(password);
      await clearSession();
    },
    [clearSession],
  );

  const value = useMemo(
    () => ({
      user,
      token,
      booting,
      signingIn,
      login,
      register,
      logout,
      updateUser,
      refreshUser,
      deleteAccount,
    }),
    [user, token, booting, signingIn, login, register, logout, updateUser, refreshUser, deleteAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
