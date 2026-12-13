import { lazy } from 'react';
import { Route, createBrowserRouter, createRoutesFromElements } from 'react-router';
// The DOM RouterProvider wires ReactDOM.flushSync, which URL-state updates rely on (see EventsPage).
import { RouterProvider } from 'react-router/dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { ApiError } from '@/api/client';
import { SessionProvider } from '@/features/auth/session';
import { RequireAdmin, RequireAuth } from '@/features/auth/guards';
import { RootLayout } from '@/components/layout/RootLayout';
import { ErrorBoundary, RouteError } from '@/components/layout/ErrorBoundary';
import LandingPage from '@/pages/LandingPage';

const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const AccountPage = lazy(() => import('@/pages/AccountPage'));
const EventsPage = lazy(() => import('@/pages/EventsPage'));
const EventDetailPage = lazy(() => import('@/pages/EventDetailPage'));
const BookingsPage = lazy(() => import('@/pages/BookingsPage'));
const BookingDetailPage = lazy(() => import('@/pages/BookingDetailPage'));
const BookingSuccessPage = lazy(() => import('@/pages/BookingSuccessPage'));
const AdminLayout = lazy(() => import('@/pages/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard'));
const AdminEventsPage = lazy(() => import('@/pages/admin/AdminEventsPage'));
const AdminEventFormPage = lazy(() => import('@/pages/admin/AdminEventFormPage'));
const ForbiddenPage = lazy(() => import('@/pages/ForbiddenPage'));
const VerifyEmailPage = lazy(() => import('@/pages/VerifyEmailPage'));
const TermsPage = lazy(() => import('@/pages/TermsPage'));
const PrivacyPage = lazy(() => import('@/pages/PrivacyPage'));
const SupportPage = lazy(() => import('@/pages/SupportPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        // Retry transient failures only; never 4xx.
        retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      },
      mutations: { retry: false }, // bookings are not idempotent
    },
  });
}

const queryClient = createQueryClient();

// A data router, so pages can block navigation (unsaved admin edits).
const router = createBrowserRouter(
  createRoutesFromElements(<Route element={<RootLayout />} errorElement={<RouteError />}>
                  <Route index element={<LandingPage />} />
                  <Route path="login" element={<LoginPage />} />
                  <Route path="register" element={<RegisterPage />} />
                  <Route path="forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="reset-password" element={<ResetPasswordPage />} />
                  <Route path="verify-email" element={<VerifyEmailPage />} />
                  <Route path="terms" element={<TermsPage />} />
                  <Route path="privacy" element={<PrivacyPage />} />
                  <Route path="support" element={<SupportPage />} />
                  <Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} />
                  <Route path="events" element={<RequireAuth><EventsPage /></RequireAuth>} />
                  <Route path="events/:id" element={<RequireAuth><EventDetailPage /></RequireAuth>} />
                  <Route path="bookings" element={<RequireAuth><BookingsPage /></RequireAuth>} />
                  <Route path="bookings/:id" element={<RequireAuth><BookingDetailPage /></RequireAuth>} />
                  <Route path="booking/success/:id" element={<RequireAuth><BookingSuccessPage /></RequireAuth>} />
                  <Route path="admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
                    <Route index element={<AdminDashboard />} />
                    <Route path="events" element={<AdminEventsPage />} />
                    <Route path="events/new" element={<AdminEventFormPage />} />
                    <Route path="events/:id/edit" element={<AdminEventFormPage />} />
                  </Route>
                  <Route path="403" element={<ForbiddenPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
  ),
);

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <SessionProvider>
            <RouterProvider router={router} />
            <Toaster
              position="bottom-right"
              theme="system"
              toastOptions={{
                classNames: {
                  toast: '!bg-surface !text-fg !ring-1 !ring-line !border-0 !rounded-2xl !font-sans',
                  description: '!text-muted',
                },
              }}
            />
          </SessionProvider>
        </MotionConfig>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
