import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import type { Role } from '@raktech/shared';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppShell } from './components/AppShell';
import { AccessDeniedState, LoadingState } from './components/States';
import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { WorkspaceSectionPage } from './pages/WorkspaceSectionPage';
import { AdminClubsPage } from './pages/admin/AdminClubsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminUploadPage } from './pages/admin/AdminUploadPage';
import { AdminReviewPage } from './pages/admin/AdminReviewPage';
import { AdminChangeRequestsPage } from './pages/admin/AdminChangeRequestsPage';
import { MatchCenterPage } from './pages/matchCenter/MatchCenterPage';
import { PlayersPage } from './pages/players/PlayersPage';
import { PlayerProfilePage } from './pages/players/PlayerProfilePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: Role[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <LoadingState />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <AccessDeniedState />;
  }
  return <>{children}</>;
}

function DefaultHomeRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <LoadingState />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'ADMIN') return <Navigate to="/admin/clubs" replace />;
  if (user.role === 'BOARDROOM') return <Navigate to="/boardroom" replace />;
  return <Navigate to="/season" replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <ThemeProvider>
            <BrowserRouter>
              <Routes>
                {/* Public auth routes (no public sign-up) */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/set-password" element={<SetPasswordPage />} />

                {/* Authenticated App Shell */}
                <Route
                  element={
                    <RoleGuard allowedRoles={['ADMIN', 'TECH_STAFF', 'BOARDROOM']}>
                      <AppShell />
                    </RoleGuard>
                  }
                >
                  {/* Technical Staff routes (no boardroom) */}
                  <Route
                    path="/season"
                    element={
                      <RoleGuard allowedRoles={['TECH_STAFF']}>
                        <WorkspaceSectionPage titleKey="nav.season" sectionKind="club" />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/match-center"
                    element={
                      <RoleGuard allowedRoles={['TECH_STAFF']}>
                        <MatchCenterPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/players"
                    element={
                      <RoleGuard allowedRoles={['TECH_STAFF']}>
                        <PlayersPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/players/:playerId"
                    element={
                      <RoleGuard allowedRoles={['TECH_STAFF']}>
                        <PlayerProfilePage />
                      </RoleGuard>
                    }
                  />

                  {/* Boardroom route (read-only) */}
                  <Route
                    path="/boardroom"
                    element={
                      <RoleGuard allowedRoles={['BOARDROOM']}>
                        <WorkspaceSectionPage titleKey="nav.boardroom" sectionKind="boardroom" />
                      </RoleGuard>
                    }
                  />

                  {/* Admin routes (RakTech branding only) */}
                  <Route
                    path="/admin/clubs"
                    element={
                      <RoleGuard allowedRoles={['ADMIN']}>
                        <AdminClubsPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/users"
                    element={
                      <RoleGuard allowedRoles={['ADMIN']}>
                        <AdminUsersPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/upload"
                    element={
                      <RoleGuard allowedRoles={['ADMIN']}>
                        <AdminUploadPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/review"
                    element={
                      <RoleGuard allowedRoles={['ADMIN']}>
                        <AdminReviewPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/requests"
                    element={
                      <RoleGuard allowedRoles={['ADMIN']}>
                        <AdminChangeRequestsPage />
                      </RoleGuard>
                    }
                  />
                </Route>

                <Route path="*" element={<DefaultHomeRedirect />} />
              </Routes>
            </BrowserRouter>
          </ThemeProvider>
        </AuthProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
