import { useState } from 'react';
import type { AuthSession } from '../types/domain.ts';
import { loginAdminPortal } from '../services/auth-service.ts';
import type { ThemeMode } from '../services/theme-service.ts';
import { BackendStatusBanner } from '../components/BackendStatusBanner.tsx';
import { Icon } from '../components/Icon.tsx';

interface LoginPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLoginSuccess: (session: AuthSession) => void;
}

export function LoginPage({ theme, onToggleTheme, onLoginSuccess }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const session = await loginAdminPortal(email, password);
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar no portal.');
    } finally {
      setLoading(false);
    }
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

        <BackendStatusBanner compact />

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
              placeholder="seu.email@empresa.com"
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

        <p className="login-access-note">
          Contas de operação e gerência são cadastradas no portal pelo Gerente do posto ou Administrador Geral.
        </p>
      </div>
    </div>
  );
}
