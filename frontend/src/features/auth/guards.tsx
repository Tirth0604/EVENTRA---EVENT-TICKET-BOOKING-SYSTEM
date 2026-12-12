import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSession } from './session';
import { FullPageLoader } from '@/components/layout/FullPageLoader';

/** UX-only guard: the API enforces authentication and roles on every request. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading, signedOut } = useSession();
  const location = useLocation();
  if (isLoading) return <FullPageLoader />;
  if (!user && signedOut) return <Navigate to="/" replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isLoading, isAdmin, signedOut } = useSession();
  const location = useLocation();
  if (isLoading) return <FullPageLoader />;
  if (!user && signedOut) return <Navigate to="/" replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) return <Navigate to="/403" replace />;
  return <>{children}</>;
}
