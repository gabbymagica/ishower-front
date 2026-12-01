import { useEffect, useState } from 'react';
import type { AuthSession } from '../types/domain.ts';
import {
  fetchPublicStationsForSignup,
  loginAdminPortal,
  registerPartnerPortal,
} from '../services/auth-service.ts';
import { useBackendStatus } from '../services/backend-status.ts';
import type { ThemeMode } from '../services/theme-service.ts';
import { BackendStatusBanner } from '../components/BackendStatusBanner.tsx';
import { Icon } from '../components/Icon.tsx';

interface LoginPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLoginSuccess: (session: AuthSession) => void;
}

type AuthMode = 'login' | 'register';
type StaffSignupRole = 'PARTNER_MANAGER' | 'PARTNER_OPERATOR' | 'SUPER_ADMIN';

interface StationOption {
  id: string;
  name: string;
  address: string;
}

export function LoginPage({ theme, onToggleTheme, onLoginSuccess }: LoginPageProps) {
  const backend = useBackendStatus();
  const [mode, setMode] = useState<AuthMode>('login');

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Signup fields
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupRole, setSignupRole] = useState<StaffSignupRole>('PARTNER_MANAGER');
  const [stationMode, setStationMode] = useState<'existing' | 'new'>('existing');
  const [stations, setStations] = useState<StationOption[]>([]);
  const [stationsLoading, setStationsLoading] = useState(false);
  const [selectedStationId, setSelectedStationId] = useState('');

  // New station inline fields (when Gerente chooses creating a station)
  const [newStationName, setNewStationName] = useState('');
  const [newStationAddress, setNewStationAddress] = useState('');
  const [newStationPrice, setNewStationPrice] = useState('15.00');
  const [newStationHours, setNewStationHours] = useState('24 Horas');
  const [newStationCnpj, setNewStationCnpj] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadStationsForSignup() {
    setStationsLoading(true);
    try {
      const list = await fetchPublicStationsForSignup();
      setStations(list);
      if (list.length > 0 && !selectedStationId) {
        setSelectedStationId(list[0]?.id ?? '');
      }
    } catch {
      // BackendStatusBanner already surfaces waking/offline state
    } finally {
      setStationsLoading(false);
    }
  }

  useEffect(() => {
    if (mode === 'register' && stations.length === 0) {
      void loadStationsForSignup();
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'register' && backend.status === 'online' && stations.length === 0 && !stationsLoading) {
      void loadStationsForSignup();
    }
  }, [backend.status, mode]);

  async function handleLoginSubmit(e: React.FormEvent) {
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

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const parsedPrice = Number.parseFloat(newStationPrice.replace(',', '.'));
      const session = await registerPartnerPortal({
        name: signupName,
        email: signupEmail,
        password: signupPassword,
        role: signupRole,
        stationId:
          signupRole === 'SUPER_ADMIN' || stationMode === 'new'
            ? undefined
            : selectedStationId,
        createStation: signupRole === 'PARTNER_MANAGER' && stationMode === 'new',
        newStation:
          signupRole === 'PARTNER_MANAGER' && stationMode === 'new'
            ? {
                tradeName: newStationName,
                address: newStationAddress,
                cnpj: newStationCnpj,
                price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 15,
                operatingHours: newStationHours,
              }
            : undefined,
      });
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a conta.');
    } finally {
      setLoading(false);
    }
  }

  const needsStationSelection =
    signupRole === 'PARTNER_MANAGER' || signupRole === 'PARTNER_OPERATOR';
  const showNewStationFields = signupRole === 'PARTNER_MANAGER' && stationMode === 'new';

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

        <div className="login-tabs" role="tablist" aria-label="Modo de acesso">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`login-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`login-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Criar Conta
          </button>
        </div>

        {error && (
          <div className="alert-banner alert-banner-error" role="alert">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="login-form">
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
        ) : (
          <form onSubmit={handleRegisterSubmit} className="login-form">
            <div className="form-field">
              <label htmlFor="signup-name">Nome completo</label>
              <input
                id="signup-name"
                type="text"
                required
                autoComplete="name"
                placeholder="Ex: Maria Oliveira"
                value={signupName}
                onChange={(e) => setSignupName(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="signup-email">E-mail de acesso</label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                placeholder="maria@empresa.com"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="signup-password">Senha</label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="signup-role">Perfil de acesso</label>
              <select
                id="signup-role"
                value={signupRole}
                onChange={(e) => {
                  const nextRole = e.target.value as StaffSignupRole;
                  setSignupRole(nextRole);
                  if (nextRole !== 'PARTNER_MANAGER') {
                    setStationMode('existing');
                  }
                }}
              >
                <option value="PARTNER_MANAGER">Gerente de Posto (Gestão da Unidade)</option>
                <option value="PARTNER_OPERATOR">Operador de Posto (Recepção e QR Code)</option>
                <option value="SUPER_ADMIN">Administrador Geral (Rede Completa)</option>
              </select>
            </div>

            {needsStationSelection && (
              <div className="signup-station-box">
                {signupRole === 'PARTNER_MANAGER' && (
                  <div className="signup-mode-row" role="group" aria-label="Vínculo do posto">
                    <button
                      type="button"
                      className={`filter-pill ${stationMode === 'existing' ? 'active' : ''}`}
                      onClick={() => setStationMode('existing')}
                    >
                      Posto existente
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${stationMode === 'new' ? 'active' : ''}`}
                      onClick={() => setStationMode('new')}
                    >
                      Cadastrar novo posto
                    </button>
                  </div>
                )}

                {!showNewStationFields ? (
                  <div className="form-field">
                    <div className="signup-label-row">
                      <label htmlFor="signup-station">Posto credenciado</label>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          void loadStationsForSignup();
                        }}
                        disabled={stationsLoading}
                      >
                        {stationsLoading ? 'Carregando...' : 'Atualizar postos'}
                      </button>
                    </div>
                    <select
                      id="signup-station"
                      required
                      value={selectedStationId}
                      onChange={(e) => setSelectedStationId(e.target.value)}
                      disabled={stationsLoading && stations.length === 0}
                    >
                      {stations.length === 0 ? (
                        <option value="">
                          {stationsLoading
                            ? 'Carregando postos...'
                            : 'Nenhum posto carregado ainda'}
                        </option>
                      ) : (
                        stations.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                ) : (
                  <div className="signup-new-station-fields">
                    <div className="form-field">
                      <label htmlFor="signup-station-name">Nome do novo posto</label>
                      <input
                        id="signup-station-name"
                        type="text"
                        required
                        placeholder="Ex: Posto Serra Azul Km 60"
                        value={newStationName}
                        onChange={(e) => setNewStationName(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="signup-station-address">Endereço do posto</label>
                      <input
                        id="signup-station-address"
                        type="text"
                        required
                        placeholder="Rodovia, Km - Cidade/UF"
                        value={newStationAddress}
                        onChange={(e) => setNewStationAddress(e.target.value)}
                      />
                    </div>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label htmlFor="signup-station-price">Preço do banho (R$)</label>
                        <input
                          id="signup-station-price"
                          type="number"
                          step="0.50"
                          min="1"
                          value={newStationPrice}
                          onChange={(e) => setNewStationPrice(e.target.value)}
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor="signup-station-hours">Funcionamento</label>
                        <input
                          id="signup-station-hours"
                          type="text"
                          value={newStationHours}
                          onChange={(e) => setNewStationHours(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="form-field">
                      <label htmlFor="signup-station-cnpj">CNPJ (opcional)</label>
                      <input
                        id="signup-station-cnpj"
                        type="text"
                        placeholder="Gerado automaticamente se ficar vazio"
                        value={newStationCnpj}
                        onChange={(e) => setNewStationCnpj(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className="button button-primary button-full"
              disabled={loading}
            >
              <Icon name="plus" size={17} />
              {loading ? 'Criando conta...' : 'Criar Conta e Entrar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
