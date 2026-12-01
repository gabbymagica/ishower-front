import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { canAccessPage, navigation } from '../domain/catalog.ts';
import type { AuthSession, PageId } from '../types/domain.ts';
import {
  formatRoleLabel,
  formatTopbarRoleBadge,
  isStationOperator,
  isSuperAdmin,
} from '../services/auth-service.ts';
import type { ThemeMode } from '../services/theme-service.ts';
import { BackendStatusBanner } from './BackendStatusBanner.tsx';
import { Icon } from './Icon.tsx';
import { Badge } from './ui.tsx';

export function Layout({
  page,
  session,
  theme,
  onToggleTheme,
  onLogout,
  children,
}: {
  page: PageId;
  session: AuthSession;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const visibleNavigation = navigation.filter((item) => canAccessPage(item.id, session));
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);

  const closeForNavigation = (destination: PageId) => {
    setMenuOpen(false);
    if (destination === page) {
      requestAnimationFrame(() =>
        document.getElementById('page-title')?.focus({ preventScroll: true }),
      );
    }
  };

  useEffect(() => {
    setMenuOpen(false);
  }, [page]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 961px)');
    const onResize = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener('change', onResize);
    return () => desktop.removeEventListener('change', onResize);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = requestAnimationFrame(() =>
      sidebar.current?.querySelector<HTMLButtonElement>('button')?.focus(),
    );
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggle.current?.focus();
      }
      if (event.key === 'Tab') {
        const elements = sidebar.current?.querySelectorAll<HTMLElement>('a[href], button');
        const first = elements?.[0];
        const last = elements?.[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const roleBadgeTone = isSuperAdmin(session)
    ? 'blue'
    : isStationOperator(session)
      ? 'amber'
      : 'green';

  return (
    <div className="app-layout">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Ir para o conteúdo
      </a>
      {menuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => {
            setMenuOpen(false);
            toggle.current?.focus();
          }}
        />
      )}
      <aside
        ref={sidebar}
        id="sidebar"
        className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}
        aria-label="Navegação principal"
        role={menuOpen ? 'dialog' : undefined}
        aria-modal={menuOpen ? true : undefined}
      >
        <div className="brand">
          <a
            href="#/overview"
            aria-label="iShower — Visão geral"
            onClick={() => closeForNavigation('overview')}
          >
            <span className="brand-symbol">
              <Icon name="drop" size={24} />
            </span>
            <span>
              iShower<span className="brand-caption">ADMINISTRAÇÃO</span>
            </span>
          </a>
          <button
            type="button"
            className="icon-button sidebar-close"
            aria-label="Fechar navegação"
            onClick={() => {
              setMenuOpen(false);
              toggle.current?.focus();
            }}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="workspace">
          <span className="workspace-icon">
            <Icon name="stations" size={18} />
          </span>
          <div className="workspace-info">
            <strong>{session.name}</strong>
            <small>
              {isSuperAdmin(session)
                ? 'Rede completa iShower'
                : session.stationName || formatRoleLabel(session.role)}
            </small>
          </div>
        </div>

        <nav>
          <div className="nav-group">
            <p className="nav-label">GESTÃO</p>
            {visibleNavigation.map((item) => (
              <a
                key={item.id}
                href={`#/${item.id}`}
                onClick={() => closeForNavigation(item.id)}
                className={`nav-item ${page === item.id ? 'active' : ''}`}
                aria-current={page === item.id ? 'page' : undefined}
              >
                <Icon name={item.id} size={19} />
                <span>{item.label}</span>
                {page === item.id && <span className="active-marker" />}
              </a>
            ))}
          </div>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-status">
            <span className="status-light" />
            <div className="workspace-info">
              <strong>{formatRoleLabel(session.role)}</strong>
              <p>
                {isSuperAdmin(session)
                  ? 'Acesso total à rede'
                  : session.stationName || 'Escopo do posto'}
              </p>
            </div>
          </div>
          <button type="button" className="sidebar-logout-btn" onClick={onLogout}>
            <Icon name="logout" size={16} />
            Sair da conta
          </button>
          <div className="sidebar-footer">
            <Icon name="drop" size={14} />
            <span>iShower · Área administrativa</span>
          </div>
        </div>
      </aside>

      <div className="main-layout">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              type="button"
              ref={toggle}
              className="icon-button menu-toggle"
              aria-label="Abrir navegação"
              aria-expanded={menuOpen}
              aria-controls="sidebar"
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="menu" />
            </button>
            <span>Administração</span>
            <Icon name="chevron" size={14} />
            <strong>{navigation.find((item) => item.id === page)?.label}</strong>
          </div>
          <div className="topbar-actions">
            <Badge tone={roleBadgeTone} className="topbar-role-badge">
              {formatTopbarRoleBadge(session)}
            </Badge>
            <button
              type="button"
              className="icon-button theme-toggle-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={onLogout}
              aria-label="Sair"
            >
              <Icon name="logout" size={14} />
              Sair
            </button>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="main-content">
          <BackendStatusBanner />
          {children}
        </main>
        <footer className="main-footer">
          <span>
            iShower <span className="footer-divider">/</span> Administração
          </span>
          <span>Gestão de postos, serviços, horários e reservas</span>
        </footer>
      </div>
    </div>
  );
}
