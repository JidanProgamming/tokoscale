import { firebaseAuth } from '../lib/firebase';
import { supabase } from '../lib/supabase';

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  let token: string | null = null;
  let authProvider: 'firebase' | 'supabase' | null = null;

  if (firebaseAuth.currentUser) {
    token = await firebaseAuth.currentUser.getIdToken();
    authProvider = 'firebase';
  } else {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.access_token) {
      token = sessionData.session.access_token;
      authProvider = 'supabase';
    }
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (authProvider) {
    headers.set('X-Auth-Provider', authProvider);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as any).error)
        : 'Terjadi kesalahan saat memproses permintaan.';
    throw new Error(message);
  }

  return data as T;
}
