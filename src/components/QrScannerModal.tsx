import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import type { Order } from '../types/domain.ts';
import { extractVoucherCodeFromPayload } from '../services/admin-service.ts';
import { Icon } from './Icon.tsx';
import { Badge } from './ui.tsx';

export type ScannerTab = 'camera' | 'upload';

interface QrScannerModalProps {
  orders?: readonly Order[];
  initialTab?: ScannerTab;
  onClose: () => void;
  onScan: (scannedPayload: string) => void;
}

export function QrScannerModal({
  initialTab = 'camera',
  onClose,
  onScan,
}: QrScannerModalProps) {
  const [tab, setTab] = useState<ScannerTab>(initialTab);
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [decodedPreview, setDecodedPreview] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (tab !== 'camera') return;

    let stream: MediaStream | null = null;
    let timerId: number | null = null;
    let cancelled = false;

    async function startCamera() {
      setCameraStatus('starting');
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('unavailable');
        setCameraError(
          'A API de câmera não está disponível neste navegador/ambiente. Utilize o envio de imagem do QR Code.',
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('active');

        timerId = window.setInterval(() => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;

          const width = video.videoWidth || 640;
          const height = video.videoHeight || 480;
          if (width === 0 || height === 0) return;

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code && code.data && code.data.trim()) {
            onScan(code.data.trim());
            onClose();
          }
        }, 200);
      } catch {
        if (!cancelled) {
          setCameraStatus('unavailable');
          setCameraError(
            'Nenhuma câmera física detectada ou permissão negada. Você pode enviar a imagem de um QR Code na aba ao lado.',
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [tab]);

  function decodeQrFromDataUrl(dataUrl: string) {
    setUploadError(null);
    setDecodedPreview(null);
    setUploadedPreview(dataUrl);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setUploadError('Não foi possível processar a imagem enviada.');
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(imageData.data, imageData.width, imageData.height);
      if (result && result.data && result.data.trim()) {
        setDecodedPreview(result.data.trim());
      } else {
        setUploadError(
          'Nenhum QR Code válido foi identificado na imagem selecionada. Certifique-se de enviar uma imagem nítida do QR Code.',
        );
      }
    };
    img.onerror = () => {
      setUploadError('Formato de imagem inválido.');
    };
    img.src = dataUrl;
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        decodeQrFromDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-md">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">LEITOR ÓPTICO DE VOUCHERS</span>
            <h2 id="qr-scanner-modal-title">Ler QR Code de Reserva</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar leitor de QR Code"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'camera'}
            className={`modal-tab ${tab === 'camera' ? 'active' : ''}`}
            onClick={() => setTab('camera')}
          >
            <Icon name="camera" size={16} />
            Câmera Ao Vivo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upload'}
            className={`modal-tab ${tab === 'upload' ? 'active' : ''}`}
            onClick={() => setTab('upload')}
          >
            <Icon name="upload" size={16} />
            Enviar Imagem QR
          </button>
        </div>

        <div className="modal-body">
          {tab === 'camera' && (
            <div className="scanner-stack">
              <p className="scanner-hint">
                Posicione o QR Code apresentado no celular do motorista em frente à câmera do computador. A leitura e validação ocorrerão automaticamente.
              </p>

              <div className="scanner-viewport">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="scanner-video"
                  style={{ display: cameraStatus === 'active' ? 'block' : 'none' }}
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />

                {cameraStatus === 'active' && <div className="scanner-reticle" />}

                {cameraStatus === 'starting' && (
                  <div className="scanner-starting">
                    Iniciando câmera para leitura de QR Code...
                  </div>
                )}

                {cameraStatus === 'unavailable' && (
                  <div className="scanner-unavailable">
                    <Icon name="qrCode" size={38} />
                    <p>{cameraError}</p>
                    <button
                      type="button"
                      className="button button-primary button-sm"
                      onClick={() => setTab('upload')}
                    >
                      Enviar Imagem de QR Code
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="scanner-stack">
              <p className="scanner-hint">
                Selecione um arquivo de imagem (PNG ou JPG) contendo o QR Code do pedido. O decodificador óptico identificará o código automaticamente.
              </p>

              <label htmlFor="qr-image-upload-input" className="upload-dropzone">
                <Icon name="upload" size={26} />
                <strong>Clique para escolher a imagem do QR Code</strong>
                <span>Suporta arquivos .PNG, .JPG e capturas de tela de vouchers iShower</span>
                <input
                  id="qr-image-upload-input"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </label>

              {uploadError && (
                <div className="alert-banner alert-banner-error" role="alert">
                  {uploadError}
                </div>
              )}

              {uploadedPreview && (
                <div className="upload-preview-card">
                  <img
                    src={uploadedPreview}
                    alt="Pré-visualização do QR Code enviado"
                    className="upload-preview-img"
                  />
                  <div className="upload-preview-body">
                    <Badge tone={decodedPreview ? 'green' : 'amber'}>
                      {decodedPreview ? 'QR Code Decodificado com Sucesso' : 'Não identificado'}
                    </Badge>
                    {decodedPreview && (
                      <>
                        <div className="upload-decoded-code">
                          Código extraído: {extractVoucherCodeFromPayload(decodedPreview)}
                        </div>
                        <code className="qr-payload-code">{decodedPreview}</code>
                      </>
                    )}
                  </div>
                  {decodedPreview && (
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={() => {
                        onScan(decodedPreview);
                        onClose();
                      }}
                    >
                      <Icon name="check" size={16} />
                      Confirmar e Validar QR
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
