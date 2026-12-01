import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { ResourceState } from '../services/admin-service.ts';
import { Icon } from './Icon.tsx';

export type BadgeTone = 'neutral' | 'amber' | 'blue' | 'green' | 'red';

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span className={`badge badge-${tone} ${className}`.trim()}>
      <span className="badge-dot" />
      {children}
    </span>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 tabIndex={-1} id="page-title">
          {title}
        </h1>
        <p className="page-description">{description}</p>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  );
}

export function ResourceFeedback<T>({
  state,
  emptyLabel = 'Nenhum registro encontrado.',
}: {
  state: ResourceState<T>;
  emptyLabel?: string;
}) {
  if (state.status === 'loading')
    return (
      <div className="resource-state" role="status">
        <span className="spinner" />
        <h3>Carregando dados…</h3>
      </div>
    );
  if (state.status === 'error')
    return (
      <div className="resource-state" role="alert">
        <span className="state-icon error">
          <Icon name="info" size={27} />
        </span>
        <h3>Não foi possível carregar</h3>
        <p>{state.message}</p>
      </div>
    );
  if (state.status === 'unavailable')
    return (
      <div className="resource-state">
        <span className="state-icon">
          <Icon name="info" size={29} />
        </span>
        <h3>Serviço temporariamente indisponível</h3>
        <p>{state.reason}</p>
      </div>
    );
  if (state.data.length === 0)
    return (
      <div className="resource-state">
        <span className="state-icon">
          <Icon name="search" size={27} />
        </span>
        <h3>{emptyLabel}</h3>
        <p>Não há registros para os critérios selecionados.</p>
      </div>
    );
  return null;
}

export function ConfirmModal({
  title,
  eyebrow = 'CONFIRMAR AÇÃO',
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  eyebrow?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">{eyebrow}</span>
            <h2 id="confirm-modal-title">{title}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar confirmação"
            disabled={busy}
            onClick={onCancel}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body">
          <p className="confirm-dialog-message">{message}</p>
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`button ${danger ? 'button-danger' : 'button-primary'}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
