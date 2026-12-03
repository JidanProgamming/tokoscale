import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { isSessionExpired } from '../../services/sessionService';
import type { StoredSessionRecord } from '../../services/databaseService';
import type { LocalAuthUser } from '../../services/authService';
import { LoginPage } from './LoginPage';

export function authGuard(params: {
  authUser: LocalAuthUser | null;
  session: StoredSessionRecord | null;
  isDemoMode: boolean;
}): boolean {
  if (params.isDemoMode) return true;
  if (!params.authUser || !params.session) return false;
  if (params.session.userId !== params.authUser.id) return false;
  if (isSessionExpired(params.session)) return false;
  return true;
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { authUser, session, authLoading, isDemoMode } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#166534] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#64748B]">Memeriksa sesi lokal TokoScale...</p>
        </div>
      </div>
    );
  }

  if (!authGuard({ authUser, session, isDemoMode })) {
    return <LoginPage />;
  }

  return <>{children}</>;
}
