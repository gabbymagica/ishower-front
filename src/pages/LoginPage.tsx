import { useState } from 'react';
import type { AuthSession } from '../types/domain.ts';
import { loginAdminPortal } from '../services/auth-service.ts';
import type { ThemeMode } from '../services/theme-service.ts';
import { Icon } from '../components/Icon.tsx';
import { Badge } from '../components/ui.tsx';

interface LoginPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLoginSuccess: (session: AuthSession) => void;
}

const DEMO_SHORTCUTS = [
  {
    label: 'Administrador Geral',
    subtitle: 'Acesso total a todos os postos, pedidos, horários e usuários',
    email: 'admin@ishower.com',
    tone: 'blue' as const,
  },
  {
    label: 'Gerente · Posto Graal BR-381',
    subtitle: 'Gerencia dados, serviços, horários e pedidos do Posto Graal',
    email: 'gerente.graal@ishower.com',
    tone: 'green' as const,
  },
  {
    label: 'Gerente · Posto Ipiranga Rota 26',
    subtitle: 'Gerencia dados, serviços, horários e pedidos do Posto Ipiranga',
    email: 'gerente.ipiranga@ishower.com',
    tone: 'amber' as const,
  },
  {
    label: 'Operador · Posto Graal BR-381',
    subtitle: 'Recepção: valida QR Codes e acompanha reservas do Posto Graal',
    email: 'operador.graal@ishower.com',
    tone: 'neutral' as const,
  },
];

export function LoginPage({ theme, onToggleTheme, onLoginSuccess }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const session = await loginAdminPortal(targetEmail, targetPassword);
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar no portal.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitCredentials(email, password);
  }

  return (
    <div className="login-shell">
      <button
        type="button"
        className="login-theme-toggle"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
        title={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
        <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
      </button>
      <div className="login-card">
        <div className="login-brand">
          <span className="login-brand-icon">
            <Icon name="drop" size={24} />
          </span>
          <div>
            <h1>iShower Portal</h1>
            <p>Acesso administrativo, gerência e recepção de postos credenciados</p>
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-banner-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-field">
            <label htmlFor="login-email">E-mail ou Usuário</label>
            <input
              id="login-email"
              type="text"
              required
              autoComplete="username"
              placeholder="ex: admin@ishower.com ou gerente.graal@ishower.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="login-password">Senha</label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Digite sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="button button-primary button-full"
            disabled={loading}
          >
            <Icon name="lock" size={17} />
            {loading ? 'Autenticando...' : 'Entrar no Portal'}
          </button>
        </form>

        <div className="demo-accounts-section">
          <div className="demo-accounts-header">
            <span className="demo-accounts-title">Acesso Rápido (Demonstração)</span>
            <span className="demo-accounts-hint">Senha padrão: 123456</span>
          </div>
          <div className="demo-accounts-list">
            {DEMO_SHORTCUTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="demo-account-btn"
                disabled={loading}
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('123456');
                  submitCredentials(acc.email, '123456');
                }}
              >
                <div>
                  <div className="demo-account-label">{acc.label}</div>
                  <div className="demo-account-subtitle">{acc.subtitle}</div>
                </div>
                <Badge tone={acc.tone}>Entrar</Badge>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
