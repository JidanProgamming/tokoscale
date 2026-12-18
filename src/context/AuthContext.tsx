import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { firebaseAuth, googleAuthProvider } from '../lib/firebase';
import { supabase } from '../lib/supabase';

export interface UnifiedAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  provider: 'firebase' | 'supabase';
}

interface RegisterResult {
  ok: boolean;
  needsEmailConfirmation?: boolean;
}

interface AuthContextValue {
  authUser: UnifiedAuthUser | null;
  authLoading: boolean;
  isDemoMode: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string, rememberMe: boolean) => Promise<boolean>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<RegisterResult>;
  resetPassword: (email: string) => Promise<boolean>;
  clearAuthError: () => void;
  logout: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseGoogleError(err: any, fallback: string): string {
  const code = err?.code as string | undefined;
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai. Silakan coba lagi.';
    case 'auth/popup-blocked':
      return 'Popup login Google diblokir oleh browser. Izinkan popup untuk melanjutkan.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan popup login Google dibatalkan. Silakan coba kembali.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah saat menghubungi Google/Firebase. Coba lagi.';
    case 'auth/unauthorized-domain':
      return 'Domain ini belum diotorisasi di Firebase Authentication. Hubungi administrator.';
    case 'auth/operation-not-allowed':
      return 'Provider Google Login belum diaktifkan pada proyek Firebase.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba lagi.';
    default:
      return fallback;
  }
}

function mapSupabaseAuthError(err: any, fallback: string): string {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '').toLowerCase();

  if (msg.includes('invalid login credentials') || code === 'invalid_credentials') {
    return 'Email atau kata sandi salah. Silakan periksa kembali.';
  }
  if (msg.includes('email not confirmed') || code === 'email_not_confirmed') {
    return 'Email belum dikonfirmasi. Silakan periksa kotak masuk email Anda dan klik tautan verifikasi.';
  }
  if (msg.includes('user already registered') || code === 'user_already_exists') {
    return 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'Format alamat email tidak valid.';
  }
  if (msg.includes('password should be at least') || code === 'weak_password') {
    return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (
    msg.includes('rate limit') ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    err?.status === 429
  ) {
    return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba lagi.';
  }
  if (msg.includes('signups not allowed')) {
    return 'Pendaftaran akun baru saat ini dinonaktifkan pada pengaturan Supabase Auth.';
  }
  if (msg.includes('fetch') || msg.includes('network')) {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda dan coba lagi.';
  }

  return err?.message ? String(err.message) : fallback;
}

function fromFirebaseUser(user: FirebaseUser): UnifiedAuthUser {
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'Pemilik Bisnis',
    photoURL: user.photoURL || '',
    provider: 'firebase',
  };
}

function fromSupabaseUser(user: SupabaseUser): UnifiedAuthUser {
  const meta = (user.user_metadata || {}) as Record<string, any>;
  return {
    uid: user.id,
    email: user.email || '',
    displayName:
      String(meta.full_name || meta.name || '').trim() ||
      user.email?.split('@')[0] ||
      'Pemilik Bisnis',
    photoURL: String(meta.avatar_url || meta.picture || ''),
    provider: 'supabase',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [sbUser, setSbUser] = useState<SupabaseUser | null>(null);
  const [fbReady, setFbReady] = useState(false);
  const [sbReady, setSbReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const unsubFirebase = onAuthStateChanged(firebaseAuth, (user) => {
      if (!active) return;
      setFbUser(user);
      if (user) {
        setIsDemoMode(false);
      }
      setFbReady(true);
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const user = data.session?.user ?? null;
        setSbUser(user);
        if (user) {
          setIsDemoMode(false);
        }
        setSbReady(true);
      })
      .catch(() => {
        if (active) setSbReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const user = session?.user ?? null;
      setSbUser(user);
      if (user) {
        setIsDemoMode(false);
      }
      setSbReady(true);
    });

    return () => {
      active = false;
      unsubFirebase();
      subscription.unsubscribe();
    };
  }, []);

  const authLoading = !(fbReady && sbReady);
  const authUser: UnifiedAuthUser | null = fbUser
    ? fromFirebaseUser(fbUser)
    : sbUser
    ? fromSupabaseUser(sbUser)
    : null;

  const clearAuthError = () => setAuthError(null);

  // Google Login separated to Firebase Auth
  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await setPersistence(firebaseAuth, browserLocalPersistence);
      const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
      if (sbUser) {
        await supabase.auth.signOut().catch(() => {});
        setSbUser(null);
      }
      setFbUser(cred.user);
      setIsDemoMode(false);
    } catch (err: any) {
      console.error('Firebase Google sign-in error:', err);
      setAuthError(
        mapFirebaseGoogleError(
          err,
          'Gagal masuk dengan Google melalui Firebase. Periksa koneksi internet dan coba lagi.'
        )
      );
    }
  };

  // Email & Password Login uses Supabase Auth
  const signInWithEmail = async (
    email: string,
    password: string,
    _rememberMe: boolean
  ): Promise<boolean> => {
    setAuthError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setAuthError(
          mapSupabaseAuthError(error, 'Gagal masuk. Periksa kembali email dan kata sandi Anda.')
        );
        return false;
      }
      if (firebaseAuth.currentUser) {
        await firebaseSignOut(firebaseAuth).catch(() => {});
        setFbUser(null);
      }
      if (data.user) {
        setSbUser(data.user);
        setIsDemoMode(false);
      }
      return true;
    } catch (err: any) {
      console.error('Supabase email sign-in error:', err);
      setAuthError(
        mapSupabaseAuthError(err, 'Gagal masuk. Periksa kembali email dan kata sandi Anda.')
      );
      return false;
    }
  };

  const registerWithEmail = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<RegisterResult> => {
    setAuthError(null);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim() || 'Pemilik Bisnis',
          },
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        setAuthError(mapSupabaseAuthError(error, 'Gagal mendaftarkan akun. Silakan coba lagi.'));
        return { ok: false };
      }

      if (data.session && data.user) {
        if (firebaseAuth.currentUser) {
          await firebaseSignOut(firebaseAuth).catch(() => {});
          setFbUser(null);
        }
        setSbUser(data.user);
        setIsDemoMode(false);
        return { ok: true, needsEmailConfirmation: false };
      }

      return { ok: true, needsEmailConfirmation: true };
    } catch (err: any) {
      console.error('Supabase email registration error:', err);
      setAuthError(mapSupabaseAuthError(err, 'Gagal mendaftarkan akun. Silakan coba lagi.'));
      return { ok: false };
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) {
        setAuthError(
          mapSupabaseAuthError(
            error,
            'Gagal mengirim tautan atur ulang kata sandi. Periksa email Anda.'
          )
        );
        return false;
      }
      return true;
    } catch (err: any) {
      console.error('Password reset error:', err);
      setAuthError(
        mapSupabaseAuthError(err, 'Gagal mengirim tautan atur ulang kata sandi. Periksa email Anda.')
      );
      return false;
    }
  };

  const logout = async () => {
    setIsDemoMode(false);
    await Promise.allSettled([firebaseSignOut(firebaseAuth), supabase.auth.signOut()]);
    setFbUser(null);
    setSbUser(null);
  };

  const enterDemoMode = () => {
    setAuthError(null);
    setIsDemoMode(true);
  };

  const exitDemoMode = () => {
    setIsDemoMode(false);
  };

  const getIdToken = async (): Promise<string | null> => {
    if (firebaseAuth.currentUser) {
      return await firebaseAuth.currentUser.getIdToken();
    }
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  };

  return (
    <AuthContext.Provider
      value={{
        authUser,
        authLoading,
        isDemoMode,
        authError,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        clearAuthError,
        logout,
        enterDemoMode,
        exitDemoMode,
        getIdToken,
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
