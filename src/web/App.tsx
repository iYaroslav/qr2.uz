import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { PrefsProvider } from './lib/prefs';
import { AuthProvider, useAuth } from './lib/auth';
import { AppShell } from './components/AppShell';

const Main = lazy(() => import('./pages/Main'));
const Auth = lazy(() => import('./pages/Auth'));
const AuthCallback = lazy(() => import('./pages/Auth').then((m) => ({ default: m.AuthCallback })));
const Pricing = lazy(() => import('./pages/Pricing'));
const Legal = lazy(() => import('./pages/Legal'));
const Redirect = lazy(() => import('./pages/Redirect'));
const Bio = lazy(() => import('./pages/Bio'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Links = lazy(() => import('./pages/Links'));
const LinkEdit = lazy(() => import('./pages/LinkEdit'));
const LinkStats = lazy(() => import('./pages/LinkStats'));
const QrCodes = lazy(() => import('./pages/QrCodes'));
const BioEditor = lazy(() => import('./pages/BioEditor'));
const Domains = lazy(() => import('./pages/Domains'));
const Billing = lazy(() => import('./pages/Billing'));
const Payments = lazy(() => import('./pages/Payments'));
const Settings = lazy(() => import('./pages/Settings'));

declare global {
  interface Window { __QR2_STUB__?: { kind: 'notfound' | 'expired' | 'password' | 'blocked' | 'disabled'; slug: string } }
}

function Blank() {
  return <div className="stage" aria-busy="true" />;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Blank />;
  if (!me) return <Navigate to={'/login?next=' + encodeURIComponent(loc.pathname + loc.search)} replace />;
  return <>{children}</>;
}

export function App() {
  const stub = window.__QR2_STUB__;
  return (
    <PrefsProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Blank />}>
            {stub ? <Redirect kind={stub.kind} slug={stub.slug} /> : (
              <Routes>
                <Route path="/" element={<Main />} />
                <Route path="/login" element={<Auth mode="login" />} />
                <Route path="/signup" element={<Auth mode="signup" />} />
                <Route path="/auth/:provider" element={<AuthCallback />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/terms" element={<Legal doc="terms" />} />
                <Route path="/privacy" element={<Legal doc="privacy" />} />
                <Route path="/b/:slug" element={<Bio />} />
                <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
                  <Route index element={<Dashboard />} />
                  <Route path="links" element={<Links />} />
                  <Route path="links/new" element={<LinkEdit />} />
                  <Route path="links/:id/edit" element={<LinkEdit />} />
                  <Route path="links/:id" element={<LinkStats />} />
                  <Route path="qr" element={<QrCodes />} />
                  <Route path="pages" element={<BioEditor />} />
                  <Route path="domains" element={<Domains />} />
                  <Route path="billing" element={<Billing />} />
                  <Route path="billing/payments" element={<Payments />} />
                  <Route path="settings" element={<Settings />} />
                </Route>
                <Route path="*" element={<Redirect kind="notfound" slug={location.pathname.slice(1)} />} />
              </Routes>
            )}
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </PrefsProvider>
  );
}
