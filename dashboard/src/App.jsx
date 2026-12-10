import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import StatusPage from './pages/StatusPage';
import NotFound from './pages/NotFound';
import RequireAuth from './components/auth/RequireAuth';
import RequireRole from './components/auth/RequireRole';
import AppShell from './components/layout/AppShell';
import { NAV_ITEMS } from './components/layout/nav';
import FullScreenLoader from './components/ui/FullScreenLoader';
import Toaster from './components/ui/Toaster';
import { bootstrap } from './lib/session';
import { useCafe } from './hooks/useCafe';
import { applyTheme } from './theme/applyTheme';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const MenuPage = lazy(() => import('./pages/MenuPage'));
const LiveOrdersPage = lazy(() => import('./pages/LiveOrdersPage'));
const OrderHistoryPage = lazy(() => import('./pages/OrderHistoryPage'));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'));
const WalkinPage = lazy(() => import('./pages/WalkinPage'));
const WalkinBillPage = lazy(() => import('./pages/WalkinBillPage'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const StaffPage = lazy(() => import('./pages/StaffPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'));

const soonRoutes = (items) =>
  items.map((item) => (
    <Route
      key={item.to}
      path={item.to.slice(1)}
      element={<ComingSoonPage title={item.label} phase={item.phase} blurb={item.blurb} />}
    />
  ));

const SOON = NAV_ITEMS.filter((item) => item.soon);

export default function App() {
  const { data: cafe } = useCafe();
  const theme = cafe?.theme ?? null;

  useEffect(() => {
    bootstrap();
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return (
    // reducedMotion="user": animations switch off for users who requested it in their OS.
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<FullScreenLoader label="Loading..." />}>
        <Routes>
          <Route path="/status" element={<StatusPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route index element={<OverviewPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="menu" element={<MenuPage />} />
              <Route path="orders" element={<LiveOrdersPage />} />
              <Route path="history" element={<OrderHistoryPage />} />
              <Route path="history/:orderId" element={<OrderDetailPage />} />
              <Route path="walkin" element={<WalkinPage />} />
              <Route path="walkin/:billId" element={<WalkinBillPage />} />
              <Route path="feedback" element={<FeedbackPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="account" element={<AccountPage />} />
              {soonRoutes(SOON.filter((item) => !item.roles))}
            
              <Route element={<RequireRole roles={['owner']} />}>
                <Route path="staff" element={<StaffPage />} />
                {soonRoutes(SOON.filter((item) => item.roles))}
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Toaster />
    </MotionConfig>
  );
}