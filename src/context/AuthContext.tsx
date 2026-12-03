import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  loginUser,
  logoutUser,
  registerUser,
  resetUserPassword,
  restoreAuthSession,
  type LocalAuthUser,
} from '../services/authService';
import { isSessionExpired } from '../services/sessionService';
import type { StoredSessionRecord } from '../services/databaseService';

interface AuthContextValue {
  authUser: LocalAuthUser | null;
  session: StoredSessionRecord | null;
  authLoading: boolean;
  isDemoMode: boolean;
  authError: string | null;
  signInWithEmail: (email: string, password: string, rememberMe: boolean) => Promise<boolean>;
  registerWithEmail: (
    fullName: string,
    email: string,
    password: string,
    confirmPassword: string
  ) => Promise<boolean>;
  resetPassword: (email: string, newPassword: string, confirmPassword: string) => Promise<boolean>;
  validateSessionNow: () => Promise<boolean>;
  clearAuthError: () => void;
  logout: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<LocalAuthUser | null>(null);
  const [session, setSession] = useState<StoredSessionRecord | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const validateSessionNow = useCallback(async (): Promise<boolean> => {
    try {
      const restored = await restoreAuthSession();
      if (restored.user && restored.session) {
        setAuthUser(restored.user);
        setSession(restored.session);
        setIsDemoMode(false);
        return true;
      }
      setAuthUser(null);
      setSession(null);
      if (restored.expired) {
        setAuthError('Sesi login Anda telah berakhir. Silakan masuk kembali.');
      }
      return false;
    } catch {
      setAuthUser(null);
      setSession(null);
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await validateSessionNow();
      if (active) setAuthLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [validateSessionNow]);

  // Periodically check session expiration & re-validate when tab gains focus
  useEffect(() => {
    if (!authUser || !session) return;

    const checkExpiry = async () => {
      if (isSessionExpired(session)) {
        await logoutUser();
        setAuthUser(null);
        setSession(null);
        setAuthError('Sesi login Anda telah berakhir. Silakan masuk kembali.');
      }
    };

    const interval = window.setInterval(checkExpiry, 30_000);
    const onFocus = () => {
      void validateSessionNow();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [authUser, session, validateSessionNow]);

  const clearAuthError = () => setAuthError(null);

  const signInWithEmail = async (
    email: string,
    password: string,
    rememberMe: boolean
  ): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await loginUser({ email, password, rememberMe });
      setAuthUser(res.user);
      setSession(res.session);
      setIsDemoMode(false);
      return true;
    } catch (err: any) {
      setAuthError(err?.message || 'Gagal masuk. Periksa kembali email dan kata sandi Anda.');
      return false;
    }
  };

  const registerWithEmail = async (
    fullName: string,
    email: string,
    password: string,
    confirmPassword: string
  ): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await registerUser({
        username: fullName,
        email,
        password,
        confirmPassword,
      });
      setAuthUser(res.user);
      setSession(res.session);
      setIsDemoMode(false);
      return true;
    } catch (err: any) {
      setAuthError(err?.message || 'Gagal mendaftarkan akun. Silakan coba lagi.');
      return false;
    }
  };

  const resetPassword = async (
    email: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<boolean> => {
    setAuthError(null);
    try {
      await resetUserPassword({ email, newPassword, confirmPassword });
      return true;
    } catch (err: any) {
      setAuthError(err?.message || 'Gagal mengatur ulang kata sandi.');
      return false;
    }
  };

  const logout = async () => {
    await logoutUser();
    setIsDemoMode(false);
    setAuthUser(null);
    setSession(null);
    setAuthError(null);
  };

  const enterDemoMode = () => {
    setAuthError(null);
    setIsDemoMode(true);
  };

  const exitDemoMode = () => {
    setIsDemoMode(false);
  };

  return (
    <AuthContext.Provider
      value={{
        authUser,
        session,
        authLoading,
        isDemoMode,
        authError,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        validateSessionNow,
        clearAuthError,
        logout,
        enterDemoMode,
        exitDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
