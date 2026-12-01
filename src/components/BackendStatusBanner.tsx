import { checkBackendHealth, useBackendStatus } from '../services/backend-status.ts';
import { Icon } from './Icon.tsx';

/**
 * Displays live user feedback whenever the backend is waking from hibernation or unreachable.
 */
export function BackendStatusBanner({ compact = false }: { compact?: boolean }) {
  const { status, elapsedSeconds, message } = useBackendStatus();

  if (status === 'online' || status === 'checking') {
    return null;
  }

  const isWaking = status === 'waking';

  return (
    <div
      className={`alert-banner ${isWaking ? 'alert-banner-warning' : 'alert-banner-error'} backend-status-banner ${compact ? 'backend-status-banner-compact' : ''}`}
      role={isWaking ? 'status' : 'alert'}
    >
      <div className="backend-status-content">
        {isWaking ? (
          <span className="spinner spinner-sm" aria-hidden="true" />
        ) : (
          <Icon name="info" size={18} />
        )}
        <div>
          <strong>
            {isWaking
              ? `Back-end inativo — iniciando servidor${elapsedSeconds > 0 ? ` (${elapsedSeconds}s)` : ''}...`
              : 'Back-end indisponível no momento'}
          </strong>
          {message && <p className="backend-status-subtext">{message}</p>}
        </div>
      </div>
      <button
        type="button"
        className="button button-secondary button-sm"
        onClick={() => {
          void checkBackendHealth(true);
        }}
        disabled={isWaking}
      >
        {isWaking ? 'Aguardando...' : 'Reconectar'}
      </button>
    </div>
  );
}
