import { useState } from 'react';
import { entities } from '../domain/catalog.ts';
import type { AuthSession, Order } from '../types/domain.ts';
import { useResource } from '../hooks/useResource.ts';
import {
  canManageStations,
  isStationOperator,
  isSuperAdmin,
} from '../services/auth-service.ts';
import { formatBRL, validateVoucherByCode } from '../services/admin-service.ts';
import { Icon } from '../components/Icon.tsx';
import { QrScannerModal } from '../components/QrScannerModal.tsx';
import { Badge, PageHeading } from '../components/ui.tsx';

export function OverviewPage({ session }: { session: AuthSession }) {
  const { state: stationsState } = useResource('stations');
  const { state: ordersState, reload: reloadOrders } = useResource('orders');

  const [codeInput, setCodeInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [validatedOrder, setValidatedOrder] = useState<Order | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const isAdmin = isSuperAdmin(session);
  const isOperator = isStationOperator(session);
  const canEditStations = canManageStations(session);

  const allOrders: readonly Order[] =
    ordersState.status === 'success' ? ordersState.data : [];

  const stationsCount = stationsState.status === 'success' ? stationsState.data.length : null;
  const activeStationsCount =
    stationsState.status === 'success'
      ? stationsState.data.filter((s) => s.isAvailable).length
      : null;

  const ordersCount = ordersState.status === 'success' ? ordersState.data.length : null;
  const pendingOrdersCount =
    ordersState.status === 'success'
      ? ordersState.data.filter((o) => o.status === 'ativo').length
      : null;
  const usedOrdersCount =
    ordersState.status === 'success'
      ? ordersState.data.filter((o) => o.status === 'usado').length
      : null;

  const totalTimeSlots =
    stationsState.status === 'success'
      ? stationsState.data.reduce((acc, s) => acc + s.availableTimeSlots.length, 0)
      : null;

  async function runValidation(rawCode: string) {
    if (!rawCode.trim() || validating) return;
    setValidating(true);
    setValidatedOrder(null);
    setValidationError(null);
    try {
      const order = await validateVoucherByCode(rawCode);
      setValidatedOrder(order);
      setCodeInput('');
      reloadOrders();
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Erro ao validar pedido.');
    } finally {
      setValidating(false);
    }
  }

  async function handleValidate(e: React.FormEvent) {
    e.preventDefault();
    await runValidation(codeInput);
  }

  const visibleEntities = canEditStations
    ? Object.values(entities)
    : [entities.orders];

  const pageDescription = isAdmin
    ? 'Acompanhe todos os postos credenciados da rede, valide códigos de banho e gerencie serviços, horários e equipe.'
    : isOperator
      ? `Recepção de ${session.stationName || 'sua unidade'}: valide QR Codes de motoristas e acompanhe os banhos ativos.`
      : `Gerencie os dados, serviços, horários e reservas de ${session.stationName || 'sua unidade credenciada'}.`;

  return (
    <>
      <PageHeading
        eyebrow={isOperator ? 'OPERAÇÃO DE RECEPÇÃO' : 'PAINEL ADMINISTRATIVO'}
        title="Visão geral"
        description={pageDescription}
      />

      <section className="welcome-panel" aria-labelledby="welcome-title">
        <div className="welcome-content">
          <span className="welcome-kicker">
            <span />{' '}
            {isAdmin
              ? 'GESTÃO OPERACIONAL ISHOWER'
              : (session.stationName || 'UNIDADE CREDENCIADA').toUpperCase()}
          </span>
          <h2 id="welcome-title">
            {isOperator ? (
              <>
                Liberação rápida de banhos
                <br />
                com segurança no caixa.
              </>
            ) : (
              <>
                O cuidado começa com
                <br />
                uma boa gestão.
              </>
            )}
          </h2>
          <p>
            {isOperator
              ? 'Valide reservas via código de 6 dígitos ou leitor óptico de QR Code e confira imediatamente os adicionais contratados.'
              : 'Controle a disponibilidade do atendimento, personalize serviços adicionais e valide reservas com agilidade.'}
          </p>
          <div className="welcome-actions">
            <a href="#/orders" className="button button-white">
              Gerenciar pedidos <Icon name="arrow" size={17} />
            </a>
            {canEditStations && (
              <a href="#/stations" className="button button-glass">
                {isAdmin ? 'Gerenciar postos' : 'Configurar meu posto'}
              </a>
            )}
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-orbit orbit-three" />
          <div className="art-drop">
            <Icon name="drop" size={96} />
          </div>
          <div className="art-spark spark-one" />
          <div className="art-spark spark-two" />
          <div className="art-spark spark-three" />
        </div>
        <span className="welcome-footnote">iShower / Administração</span>
      </section>

      {/* Validador Rápido de Código / QR Code */}
      <section className="panel panel-padded">
        <div className="panel-heading panel-heading-inline">
          <div>
            <h2>Validação Rápida de Reserva</h2>
            <p>
              Digite o código de 6 dígitos apresentado pelo cliente para confirmar a entrada no banho e conferir os adicionais contratados.
            </p>
          </div>
          <Badge tone="blue">Liberação de Banho</Badge>
        </div>

        <form onSubmit={handleValidate} className="validation-form">
          <div className="search-field validation-search-field">
            <Icon name="code" size={18} />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Digite o código de 6 dígitos (ex: 749281)"
              aria-label="Código do pedido"
            />
          </div>
          <button
            type="submit"
            className="button button-primary"
            disabled={validating || !codeInput.trim()}
          >
            <Icon name="check" size={17} />
            {validating ? 'Validando...' : 'Validar Código e Ver Adicionais'}
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setScannerOpen(true)}
          >
            <Icon name="qrCode" size={17} />
            Ler QR Code
          </button>
        </form>

        {validationError && (
          <div className="alert-banner alert-banner-error" role="alert" style={{ marginTop: '14px', marginBottom: 0 }}>
            {validationError}
          </div>
        )}

        {validatedOrder && (
          <div className="validation-result-card" role="status">
            <div className="validation-result-header">
              <div className="validation-result-title">
                <Icon name="check" size={20} />
                <span>Pedido Validado com Sucesso! (Código: {validatedOrder.textCode})</span>
              </div>
              <button
                type="button"
                className="button button-secondary button-sm"
                onClick={() => setValidatedOrder(null)}
              >
                Fechar
              </button>
            </div>
            <p className="validation-result-meta">
              <strong>Posto:</strong> {validatedOrder.station.name} ·{' '}
              {validatedOrder.driverName ? (
                <>
                  <strong>Motorista:</strong> {validatedOrder.driverName} ·{' '}
                </>
              ) : null}
              <strong>Horário:</strong> {validatedOrder.scheduledTime ?? 'Entrada Imediata'} ·{' '}
              <strong>Total Pago:</strong> {formatBRL(validatedOrder.totalPrice)} (validado em fase de testes)
            </p>
            <div className="validation-extras-box">
              <strong className="validation-extras-label">
                Adicionais solicitados para entregar ao cliente:
              </strong>
              {validatedOrder.extras.length === 0 ? (
                <span className="validation-extras-empty">
                  Nenhum adicional contratado (apenas banho).
                </span>
              ) : (
                <ul className="validation-extras-list">
                  {validatedOrder.extras.map((extra) => (
                    <li key={extra}>{extra}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="section-heading">
        <div>
          <h2>Resumo operacional</h2>
          <p>
            {isAdmin
              ? 'Indicadores atualizados da rede de atendimento.'
              : `Indicadores atualizados de ${session.stationName || 'sua unidade'}.`}
          </p>
        </div>
      </div>

      <div className={`metric-grid ${isOperator ? 'metric-grid-2' : ''}`}>
        {canEditStations && (
          <a className="metric-card" href="#/stations">
            <div className="metric-top">
              <span className="soft-icon">
                <Icon name="stations" size={21} />
              </span>
              <Icon name="arrow" size={17} />
            </div>
            <h3>{isAdmin ? 'Postos' : 'Minha unidade'}</h3>
            <div className="metric-value">
              {stationsCount !== null ? stationsCount : '—'}
              <span>
                {activeStationsCount !== null
                  ? isAdmin
                    ? `${activeStationsCount} disponíveis`
                    : activeStationsCount > 0
                      ? 'Disponível'
                      : 'Indisponível'
                  : 'Carregando'}
              </span>
            </div>
            <p>{isAdmin ? 'Unidades cadastradas na rede' : 'Status atual do seu posto'}</p>
          </a>
        )}

        <a className="metric-card" href="#/orders">
          <div className="metric-top">
            <span className="soft-icon">
              <Icon name="orders" size={21} />
            </span>
            <Icon name="arrow" size={17} />
          </div>
          <h3>Pedidos</h3>
          <div className="metric-value">
            {ordersCount !== null ? ordersCount : '—'}
            <span>
              {pendingOrdersCount !== null ? `${pendingOrdersCount} ativos para uso` : 'Carregando'}
            </span>
          </div>
          <p>Reservas de banho registradas</p>
        </a>

        {isOperator ? (
          <a className="metric-card" href="#/orders">
            <div className="metric-top">
              <span className="soft-icon">
                <Icon name="check" size={21} />
              </span>
              <Icon name="arrow" size={17} />
            </div>
            <h3>Banhos liberados</h3>
            <div className="metric-value">
              {usedOrdersCount !== null ? usedOrdersCount : '—'}
              <span>Validados na unidade</span>
            </div>
            <p>Vouchers concluídos no caixa</p>
          </a>
        ) : (
          <a className="metric-card" href="#/schedules">
            <div className="metric-top">
              <span className="soft-icon">
                <Icon name="schedules" size={21} />
              </span>
              <Icon name="arrow" size={17} />
            </div>
            <h3>Horários</h3>
            <div className="metric-value">
              {totalTimeSlots !== null ? totalTimeSlots : '—'}
              <span>Faixas de agendamento</span>
            </div>
            <p>{isAdmin ? 'Horários ativos nos postos' : 'Faixas configuradas no posto'}</p>
          </a>
        )}
      </div>

      <div className="overview-bottom">
        <section className="panel entities-panel">
          <div className="panel-heading">
            <div>
              <h2>Áreas de gestão</h2>
              <p>
                {isOperator
                  ? 'Acesse rapidamente a fila de reservas e validação de QR Codes.'
                  : 'Acesse rapidamente o gerenciamento de postos, serviços e reservas.'}
              </p>
            </div>
          </div>
          {visibleEntities.map((entity) => (
            <a href={`#/${entity.id}`} className="entity-row" key={entity.id}>
              <span className="soft-icon">
                <Icon name={entity.id} size={21} />
              </span>
              <div>
                <h3>{entity.label}</h3>
                <p>{entity.description}</p>
              </div>
              <Icon name="chevron" size={17} />
            </a>
          ))}
        </section>

        <section className="panel readiness-panel">
          <span className="soft-icon">
            <Icon name={isOperator ? 'qrCode' : 'schedules'} size={21} />
          </span>
          <h2>
            {isOperator ? 'Leitura de QR Code no Balcão' : 'Grade de Horários e Serviços'}
          </h2>
          <p>
            {isOperator
              ? 'Utilize a câmera do computador ou envie uma captura do voucher do motorista para liberar a cabine instantaneamente.'
              : 'Personalize os horários de funcionamento, o tempo de higienização das cabines e os itens extras oferecidos em cada unidade.'}
          </p>
          {isOperator ? (
            <button
              type="button"
              className="text-link"
              onClick={() => setScannerOpen(true)}
            >
              Abrir leitor óptico agora <Icon name="arrow" size={16} />
            </button>
          ) : (
            <a href="#/schedules" className="text-link">
              Gerenciar horários dos postos <Icon name="arrow" size={16} />
            </a>
          )}
        </section>
      </div>

      {scannerOpen && (
        <QrScannerModal
          orders={allOrders}
          onClose={() => setScannerOpen(false)}
          onScan={(scannedPayload) => runValidation(scannedPayload)}
        />
      )}
    </>
  );
}
