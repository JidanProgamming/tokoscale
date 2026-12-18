import { Request, Response, NextFunction } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { firebaseAdminAuth } from '../lib/firebase-admin.ts';
import {
  createRequestSupabaseClient,
  hasSupabaseServiceRoleKey,
  supabaseAuthClient,
} from '../lib/supabase-admin.ts';
import { getOrCreateUserAndBusiness } from '../db/repository.ts';

export interface VerifiedAuthIdentity {
  uid: string;
  email: string;
  fullName: string;
  photoUrl: string;
  provider: 'firebase' | 'supabase';
}

export interface AuthRequest extends Request {
  user?: VerifiedAuthIdentity;
  supabase?: SupabaseClient;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    fullName: string;
    photoUrl: string;
    preferredLanguage: string;
  };
  businessId?: number;
}

function peekJwtIssuer(token: string): string {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return '';
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof payload?.iss === 'string' ? payload.iss : '';
  } catch {
    return '';
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' });
    return;
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Token sesi tidak ditemukan. Silakan masuk kembali.' });
    return;
  }

  const providerHeader = req.headers['x-auth-provider'];
  const issuer = peekJwtIssuer(token);
  const preferFirebase =
    providerHeader === 'firebase' || issuer.includes('securetoken.google.com');

  let identity: VerifiedAuthIdentity | null = null;

  try {
    if (preferFirebase) {
      const decoded = await firebaseAdminAuth.verifyIdToken(token);
      const email = decoded.email || '';
      const fullName =
        String(decoded.name || '').trim() ||
        (email ? email.split('@')[0] : 'Pemilik Bisnis');
      identity = {
        uid: decoded.uid,
        email,
        fullName,
        photoUrl: String(decoded.picture || ''),
        provider: 'firebase',
      };
    } else {
      const { data, error } = await supabaseAuthClient.auth.getUser(token);
      if (error || !data.user) {
        res.status(401).json({ error: 'Sesi berakhir atau tidak valid. Silakan masuk kembali.' });
        return;
      }
      const supabaseUser = data.user;
      const metadata = (supabaseUser.user_metadata || {}) as Record<string, any>;
      const email = supabaseUser.email || '';
      const fullName =
        String(metadata.full_name || metadata.name || '').trim() ||
        (email ? email.split('@')[0] : 'Pemilik Bisnis');
      identity = {
        uid: supabaseUser.id,
        email,
        fullName,
        photoUrl: String(metadata.avatar_url || metadata.picture || ''),
        provider: 'supabase',
      };
    }
  } catch (error: any) {
    console.error('Error verifying auth token:', error);
    res.status(401).json({ error: 'Sesi berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }

  try {
    req.user = identity;
    const requestSupabase = createRequestSupabaseClient(token, identity.provider);
    req.supabase = requestSupabase;

    const synced = await getOrCreateUserAndBusiness(
      requestSupabase,
      identity.uid,
      identity.email,
      identity.fullName,
      identity.photoUrl
    );

    req.dbUser = synced.user;
    req.businessId = synced.business.id;
    next();
  } catch (error: any) {
    console.error('Error syncing authenticated user with Supabase database:', error);
    if (error?.statusCode === 403 && identity.provider === 'firebase' && !hasSupabaseServiceRoleKey) {
      res.status(403).json({
        error:
          'Login Google (Firebase) berhasil, namun server memerlukan SUPABASE_SERVICE_ROLE_KEY di Secrets untuk membaca/menulis data ke database Supabase saat RLS aktif.',
      });
      return;
    }
    const statusCode =
      error?.statusCode && Number.isInteger(error.statusCode) ? error.statusCode : 500;
    res.status(statusCode).json({
      error: error?.message || 'Gagal menghubungkan akun dengan database Supabase.',
    });
  }
};
