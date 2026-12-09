import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from './context/AuthContext.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const AboutHelpPage = lazy(() => import('./pages/AboutHelpPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const ReportLostPage = lazy(() => import('./pages/ReportLostPage.jsx'));
const ReportFoundPage = lazy(() => import('./pages/ReportFoundPage.jsx'));
const ItemDetailsPage = lazy(() => import('./pages/ItemDetailsPage.jsx'));
const ExploreMapPage = lazy(() => import('./pages/ExploreMapPage.jsx'));
const MatchesPage = lazy(() => import('./pages/MatchesPage.jsx'));
const SubmitClaimPage = lazy(() => import('./pages/SubmitClaimPage.jsx'));
const OwnershipVerificationPage = lazy(() => import('./pages/OwnershipVerificationPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const RecoveryTrackingPage = lazy(() => import('./pages/RecoveryTrackingPage.jsx'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage.jsx'));
const PhaseNoticePage = lazy(() => import('./pages/PhaseNoticePage.jsx'));

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-600">
      <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
      Loading page...
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <MainLayout>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutHelpPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/report-lost"
                element={
                  <ProtectedRoute>
                    <ReportLostPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/report-found"
                element={
                  <ProtectedRoute>
                    <ReportFoundPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/reports/:id" element={<ItemDetailsPage />} />
              <Route path="/map" element={<ExploreMapPage />} />
              <Route path="/matches" element={<MatchesPage />} />
              <Route
                path="/claims/new"
                element={
                  <ProtectedRoute>
                    <SubmitClaimPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/claims/:id/verify"
                element={
                  <ProtectedRoute>
                    <OwnershipVerificationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recovery"
                element={
                  <ProtectedRoute>
                    <RecoveryTrackingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="*"
                element={
                  <PhaseNoticePage
                    title="Page Not Found"
                    phase="1"
                    description="The page you requested does not exist on Findora AI."
                  />
                }
              />
            </Routes>
          </Suspense>
        </MainLayout>
      </BrowserRouter>
    </AuthProvider>
  );
}
