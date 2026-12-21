import type { Session, User } from '@supabase/supabase-js';
import { getAuthRedirectUrl, supabase } from './supabaseClient';
import type { LocalAuthUser } from './authService';
import type { StoredSessionRecord } from './databaseService';

export function toAppUser(user: User): LocalAuthUser {
  const displayName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'Pengguna TokoScale';

  return {
    id: user.id,
    uid: user.id,
    username: displayName,
    email: user.email ?? '',
    displayName,
    createdAt: user.created_at,
  };
}

export function toAppSession(session: Session): StoredSessionRecord {
  return {
    sessionId: `supabase_${session.user.id}_${session.expires_at ?? 'active'}`,
    userId: session.user.id,
    rememberMe: true,
    createdAt: new Date(session.user.created_at).toISOString(),
    expiresAt: new Date((session.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000).toISOString(),
  };
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    if (error.code === 'email_not_confirmed') {
      throw new Error('Konfirmasi email Anda melalui tautan yang telah dikirim sebelum masuk.');
    }
    throw new Error('Email atau kata sandi tidak valid.');
  }
  if (!data.user || !data.session) throw new Error('Sesi login tidak dapat dibuat.');
  return { user: toAppUser(data.user), session: toAppSession(data.session) };
}

export async function registerWithEmail(fullName: string, email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
      data: { full_name: fullName.trim() },
    },
  });
  if (error) {
    if (error.message.toLowerCase().includes('password')) {
      throw new Error('Kata sandi belum memenuhi persyaratan.');
    }
    throw new Error('Pendaftaran tidak dapat diproses. Periksa data dan coba lagi.');
  }
  return {
    user: data.user ? toAppUser(data.user) : null,
    session: data.session ? toAppSession(data.session) : null,
  };
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: getAuthRedirectUrl() },
  });
  if (error) throw new Error('Login Google tidak dapat dimulai. Silakan coba lagi.');
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getAuthRedirectUrl(),
  });
  if (error) throw new Error('Tautan pemulihan tidak dapat dikirim. Periksa email dan coba lagi.');
}
