import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Order } from '../types/domain.ts';
import { formatBRL, formatDateTime } from '../services/admin-service.ts';
import { Icon } from './Icon.tsx';
import { Badge } from './ui.tsx';

interface QrCodeModalProps {
  order: Order;
  onClose: () => void;
  onValidate?: (code: string) => void;
  onCancel?: (order: Order) => void;
}

export function QrCodeModal({ order, onClose, onValidate, onCancel }: QrCodeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const isAtivo = order.status === 'ativo';
  const isCancelado = order.status === 'cancelado';

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(order.qrCodeData || order.textCode, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [order.qrCodeData, order.textCode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `qrcode-ishower-${order.textCode}.png`;
    link.click();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">VOUCHER DE ACESSO AO BANHO</span>
            <h2 id="qr-modal-title">QR Code do Pedido #{order.textCode}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar visualização do QR Code"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-body-centered">
          <div className="qr-badges-row">
            <Badge tone={isAtivo ? 'green' : isCancelado ? 'red' : 'neutral'}>
              {isAtivo ? 'ATIVO PARA LEITURA' : isCancelado ? 'CANCELADO' : 'JÁ UTILIZADO'}
            </Badge>
            <Badge tone="blue">{order.station.name}</Badge>
          </div>

          <div className="qr-frame">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code do pedido ${order.textCode}`}
                width={210}
                height={210}
              />
            ) : (
              <div className="qr-placeholder">Gerando QR Code...</div>
            )}
            <div className="qr-caption">
              Aponte a câmera do aplicativo (perfil Gerente ou Operador) ou faça a leitura no Painel Web
            </div>
          </div>

          <div className="qr-digits-block">
            <div className="qr-digits-label">Código numérico de liberação:</div>
            <div className="qr-code-digits">{order.textCode}</div>
            <code className="qr-payload-code">{order.qrCodeData}</code>
          </div>

          <div className="qr-summary-box">
            <div>
              <strong>Posto:</strong> {order.station.name} ({order.station.address})
            </div>
            {order.driverName && (
              <div>
                <strong>Motorista:</strong> {order.driverName}
              </div>
            )}
            <div>
              <strong>Horário Agendado:</strong> {order.scheduledTime ?? 'Entrada Imediata'} ·{' '}
              <strong>Emissão:</strong> {formatDateTime(order.date)}
            </div>
            <div>
              <strong>Valor Total:</strong> {formatBRL(order.totalPrice)}
            </div>
            <div>
              <strong>Adicionais Contratados:</strong>{' '}
              {order.extras.length === 0 ? (
                <span className="muted-text">Nenhum adicional</span>
              ) : (
                <strong className="qr-extras-highlight">{order.extras.join(', ')}</strong>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer modal-footer-split">
          <button
            type="button"
            className="button button-secondary"
            onClick={handleDownloadPng}
            disabled={!qrDataUrl}
          >
            <Icon name="qrCode" size={16} />
            Baixar PNG
          </button>
          <div className="modal-footer-actions">
            {isAtivo && onCancel && (
              <button
                type="button"
                className="button button-danger-outline"
                onClick={() => onCancel(order)}
              >
                Cancelar reserva
              </button>
            )}
            <button type="button" className="button button-secondary" onClick={onClose}>
              Fechar
            </button>
            {isAtivo && onValidate && (
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  onValidate(order.qrCodeData);
                  onClose();
                }}
              >
                <Icon name="check" size={16} />
                Validar QR Agora
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
