import { useEffect, useState } from 'react';
import { canAccessPage, navigation, pageFromHash } from './domain/catalog.ts';
import type { AuthSession } from './types/domain.ts';
import {
  canManageStations,
  getStoredSession,
  logoutAdminPortal,
} from './services/auth-service.ts';
import { checkBackendHealth } from './services/backend-status.ts';
import { applyTheme, initTheme, type ThemeMode } from './services/theme-service.ts';
import { Layout } from './components/Layout.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { EntityPage } from './pages/EntityPage.tsx';
import { SchedulesPage } from './pages/SchedulesPage.tsx';
import { UsersPage } from './pages/UsersPage.tsx';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => initTheme());
  const [session, setSession] = useState<AuthSession | null>(() => getStoredSession());
  const [page, setPage] = useState(() => pageFromHash(window.location.hash));

  function handleToggleTheme() {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      return next;
    });
  }

  useEffect(() => {
    void checkBackendHealth();
    const onHashChange = () => setPage(pageFromHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const effectivePage = session && canAccessPage(page, session) ? page : 'overview';

  useEffect(() => {
    if (!session) {
      document.title = 'Entrar · iShower Administração';
      return;
    }
    if (effectivePage !== page) {
      window.location.hash = `#/${effectivePage}`;
    }
    document.title = `${navigation.find((item) => item.id === effectivePage)?.label} · iShower Administração`;
    document.getElementById('page-title')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [effectivePage, page, session]);

  if (!session) {
    return (
      <LoginPage
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLoginSuccess={(nextSession) => {
          const intended = pageFromHash(window.location.hash);
          const targetPage = canAccessPage(intended, nextSession) ? intended : 'overview';
          setSession(nextSession);
          setPage(targetPage);
          window.location.hash = `#/${targetPage}`;
        }}
      />
    );
  }

  function handleLogout() {
    logoutAdminPortal();
    setSession(null);
    setPage('overview');
    window.location.hash = '#/overview';
  }

  return (
    <Layout
      page={effectivePage}
      session={session}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onLogout={handleLogout}
    >
      {effectivePage === 'overview' ? (
        <OverviewPage key={session.userId} session={session} />
      ) : effectivePage === 'stations' || effectivePage === 'orders' ? (
        <EntityPage
          key={`${effectivePage}-${session.userId}`}
          id={effectivePage}
          session={session}
        />
      ) : effectivePage === 'users' && canManageStations(session) ? (
        <UsersPage key={`users-${session.userId}`} session={session} />
      ) : (
        <SchedulesPage key={`schedules-${session.userId}`} />
      )}
    </Layout>
  );
}
