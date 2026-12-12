import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, setBearer, setUnauthorizedHandler } from '@/api/client';
import { authApi } from '@/api/endpoints';
import type { User } from '@/types/api';

interface Session {
  user: User | null;
  isLoading: boolean;
  isAdmin: boolean;
  /** True after the user signed out on purpose (guards send them home, not to /login). */
  signedOut: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (credential: string) => Promise<User>;
  /** Adopt a session the server just issued (e.g. after a password change). */
  adopt: (s: { user: User; token: string }) => User;
  logout: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);
export const ME_KEY = ['me'] as const;

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: async ({ signal }) => {
      try {
        return (await authApi.me(signal)).user;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null; // not logged in
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  /** Drop every cached query so no user-specific data survives an account switch. */
  const dropUserData = useCallback(() => {
    // Keep the 'me' query itself (its observer stays mounted) and drop everything else.
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
  }, [qc]);

  const resetToAnonymous = useCallback(() => {
    setBearer(null);
    dropUserData();
    qc.setQueryData(ME_KEY, null);
  }, [qc, dropUserData]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (qc.getQueryData(ME_KEY)) resetToAnonymous();
    });
    return () => setUnauthorizedHandler(null);
  }, [qc, resetToAnonymous]);

  const adopt = useCallback(
    ({ user, token }: { user: User; token: string }) => {
      dropUserData();
      setSignedOut(false);
      setBearer(token);
      qc.setQueryData(ME_KEY, user);
      return user;
    },
    [qc, dropUserData],
  );
  const login = useCallback(async (email: string, password: string) => adopt(await authApi.login({ email, password })), [adopt]);
  const loginWithGoogle = useCallback(async (credential: string) => adopt(await authApi.google(credential)), [adopt]);

  const logout = useCallback(async () => {
    setSignedOut(true);
    try {
      await authApi.logout();
    } finally {
      resetToAnonymous();
    }
  }, [resetToAnonymous]);

  const value = useMemo<Session>(
    () => ({
      user: me.data ?? null,
      isLoading: me.isPending,
      isAdmin: me.data?.role === 'ADMIN',
      signedOut,
      login,
      loginWithGoogle,
      adopt,
      logout,
    }),
    [me.data, me.isPending, signedOut, login, loginWithGoogle, adopt, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}
