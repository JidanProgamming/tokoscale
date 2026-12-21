import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { StoredSessionRecord } from '../services/databaseService';
import type { LocalAuthUser } from '../services/authService';
import {
  registerWithEmail as createSupabaseAccount,
  sendPasswordReset,
  signInWithEmail as authenticateWithEmail,
  signInWithGoogle as authenticateWithGoogle,
  toAppSession,
  toAppUser,
} from '../services/supabaseAuthService';
import { supabase } from '../services/supabaseClient';

interface AuthContextValue {
  authUser: LocalAuthUser | null;
  session: StoredSessionRecord | null;
  authLoading: boolean;
  isDemoMode: boolean;
  isPasswordRecovery: boolean;
  authError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  registerWithEmail: (fullName: string, email: string, password: string, confirmPassword: string) => Promise<boolean>;
  resetPassword: (email: string, newPassword: string, confirmPassword: string) => Promise<boolean>;
  updatePassword: (newPassword: string) => Promise<boolean>;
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
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const validateSessionNow = useCallback(async (): Promise<boolean> => {
    const { data: { user }, error } = await supabase.auth.getUser();
    const { data: { session: activeSession } } = await supabase.auth.getSession();
    if (error || !user || !activeSession) {
      setAuthUser(null);
      setSession(null);
      return false;
    }
    setAuthUser(toAppUser(user));
    setSession(toAppSession(activeSession));
    setIsDemoMode(false);
    return true;
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, activeSession) => {
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true);
      if (activeSession) {
        setAuthUser(toAppUser(activeSession.user));
        setSession(toAppSession(activeSession));
        setIsDemoMode(false);
      } else {
        setAuthUser(null);
        setSession(null);
      }
      setAuthLoading(false);
    });
    void validateSessionNow().finally(() => setAuthLoading(false));
    return () => subscription.unsubscribe();
  }, [validateSessionNow]);

  const clearAuthError = () => setAuthError(null);

  const signInWithEmail = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const result = await authenticateWithEmail(email, password);
      setAuthUser(result.user);
      setSession(result.session);
      setIsDemoMode(false);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal masuk. Silakan coba lagi.');
      return false;
    }
  };

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    try {
      await authenticateWithGoogle();
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login Google tidak dapat dimulai.');
      return false;
    }
  };

  const registerWithEmail = async (fullName: string, email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const result = await createSupabaseAccount(fullName, email, password);
      if (result.user && result.session) {
        setAuthUser(result.user);
        setSession(result.session);
        setIsDemoMode(false);
      }
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Pendaftaran gagal. Silakan coba lagi.');
      return false;
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    setAuthError(null);
    try {
      await sendPasswordReset(email);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Tautan pemulihan tidak dapat dikirim.');
      return false;
    }
  };

  const updatePassword = async (newPassword: string): Promise<boolean> => {
    setAuthError(null);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setAuthError('Kata sandi tidak dapat diperbarui. Periksa persyaratan lalu coba lagi.');
      return false;
    }
    setIsPasswordRecovery(false);
    return true;
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    setIsPasswordRecovery(false);
    setIsDemoMode(false);
    setAuthUser(null);
    setSession(null);
    setAuthError(error ? 'Sesi tidak dapat ditutup sepenuhnya. Silakan coba lagi.' : null);
  };

  const enterDemoMode = () => {
    setAuthError(null);
    setIsDemoMode(true);
  };

  const exitDemoMode = () => setIsDemoMode(false);

  return (
    <AuthContext.Provider value={{
      authUser,
      session,
      authLoading,
      isDemoMode,
      isPasswordRecovery,
      authError,
      signInWithEmail,
      signInWithGoogle,
      registerWithEmail: (fullName, email, password, _confirmPassword) => registerWithEmail(fullName, email, password),
      resetPassword: (email, _newPassword, _confirmPassword) => resetPassword(email),
      updatePassword,
      validateSessionNow,
      clearAuthError,
      logout,
      enterDemoMode,
      exitDemoMode,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
