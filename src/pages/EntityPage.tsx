import { useEffect, useState } from 'react';
import { entities } from '../domain/catalog.ts';
import type { AuthSession, EntityId, Order, OrderStatus, Station } from '../types/domain.ts';
import { useResource } from '../hooks/useResource.ts';
import { isSuperAdmin } from '../services/auth-service.ts';
import {
  cancelVoucherRecord,
  deleteStationRecord,
  formatBRL,
  formatDateTime,
  toggleStationAvailability,
  validateVoucherByCode,
} from '../services/admin-service.ts';
import { Icon } from '../components/Icon.tsx';
import { QrCodeModal } from '../components/QrCodeModal.tsx';
import { QrScannerModal } from '../components/QrScannerModal.tsx';
import { StationModal, type StationModalTab } from '../components/StationModal.tsx';
import { Badge, ConfirmModal, PageHeading, ResourceFeedback } from '../components/ui.tsx';

const PAGE_SIZE = 10;

const columns = {
  stations: [
    'Posto',
    'Localização',
    'Preço Base e Adicionais',
    'Disponibilidade',
    'Funcionamento e Grade',
    'Ações',
  ],
  orders: [
    'Código',
    'Posto e Motorista',
    'Horário / Data',
    'Adicionais Contratados',
    'Valor Total',
    'Status',
    'Ações',
  ],
};

type OrderFilter = 'todos' | OrderStatus;

export function EntityPage({ id, session }: { id: EntityId; session?: AuthSession }) {
  const canCreateOrDeleteStation = !session || isSuperAdmin(session);
  const entity = entities[id];
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('todos');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { state, reload } = useResource(
    id,
    id === 'orders'
      ? {
          q: debouncedSearch || undefined,
          status: statusFilter !== 'todos' ? statusFilter : undefined,
          limit: 100,
        }
      : {
          q: debouncedSearch || undefined,
          limit: 100,
        },
  );

  // Validation & feedback state
  const [codeInput, setCodeInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [validatedOrder, setValidatedOrder] = useState<Order | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Station modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStation, setEditingStation] = useState<Station | null>(null);
  const [modalTab, setModalTab] = useState<StationModalTab>('details');

  // QR modals state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [previewOrderQr, setPreviewOrderQr] = useState<Order | null>(null);

  // Confirm dialogs state
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmDeactivateStation, setConfirmDeactivateStation] = useState<Station | null>(null);
  const [confirmDeleteStation, setConfirmDeleteStation] = useState<Station | null>(null);
  const [confirmCancelOrder, setConfirmCancelOrder] = useState<Order | null>(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, id]);

  function openCreateStationModal() {
    setEditingStation(null);
    setModalTab('details');
    setModalOpen(true);
  }

  function openEditStationModal(station: Station, tab: StationModalTab = 'details') {
    setEditingStation(station);
    setModalTab(tab);
    setModalOpen(true);
  }

  async function handleValidateCode(codeToValidate: string) {
    if (!codeToValidate.trim() || validating) return;
    setValidating(true);
    setValidatedOrder(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      const order = await validateVoucherByCode(codeToValidate);
      setValidatedOrder(order);
      setCodeInput('');
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao validar pedido.');
    } finally {
      setValidating(false);
    }
  }

  async function runToggleStation(station: Station) {
    setActionError(null);
    setActionSuccess(null);
    setConfirmBusy(true);
    try {
      await toggleStationAvailability(station.id, !station.isAvailable);
      setActionSuccess(
        station.isAvailable
          ? `Atendimento do posto "${station.name}" pausado com sucesso.`
          : `Posto "${station.name}" reativado para reservas.`,
      );
      setConfirmDeactivateStation(null);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar posto.');
    } finally {
      setConfirmBusy(false);
    }
  }

  async function runDeleteStation(station: Station) {
    setActionError(null);
    setActionSuccess(null);
    setConfirmBusy(true);
    try {
      await deleteStationRecord(station.id);
      setActionSuccess(`Posto "${station.name}" excluído permanentemente.`);
      setConfirmDeleteStation(null);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao excluir posto.');
      setConfirmDeleteStation(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function runCancelOrder(order: Order) {
    setActionError(null);
    setActionSuccess(null);
    setConfirmBusy(true);
    try {
      await cancelVoucherRecord(order.id);
      setActionSuccess(
        `Reserva #${order.textCode} cancelada e valor estornado para a carteira do motorista.`,
      );
      setConfirmCancelOrder(null);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao cancelar reserva.');
      setConfirmCancelOrder(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  const query = search.trim().toLocaleLowerCase('pt-BR');

  const allOrders: readonly Order[] =
    id === 'orders' && state.status === 'success' ? (state.data as readonly Order[]) : [];

  const [knownCounts, setKnownCounts] = useState<{
    todos: number;
    ativo: number;
    usado: number;
    cancelado: number;
  } | null>(null);

  useEffect(() => {
    if (id !== 'orders') {
      setKnownCounts(null);
      return;
    }
    if (statusFilter === 'todos' && !debouncedSearch && state.status === 'success') {
      const list = state.data as readonly Order[];
      setKnownCounts({
        todos: list.length,
        ativo: list.filter((o) => o.status === 'ativo').length,
        usado: list.filter((o) => o.status === 'usado').length,
        cancelado: list.filter((o) => o.status === 'cancelado').length,
      });
    }
  }, [id, statusFilter, debouncedSearch, state]);

  const orderCounts = knownCounts ?? {
    todos: allOrders.length,
    ativo: allOrders.filter((o) => o.status === 'ativo').length,
    usado: allOrders.filter((o) => o.status === 'usado').length,
    cancelado: allOrders.filter((o) => o.status === 'cancelado').length,
  };

  const filteredStations: readonly Station[] =
    id === 'stations' && state.status === 'success'
      ? (state.data as readonly Station[]).filter(
          (s) =>
            !query ||
            s.name.toLocaleLowerCase('pt-BR').includes(query) ||
            s.address.toLocaleLowerCase('pt-BR').includes(query) ||
            (s.cnpj ?? '').toLocaleLowerCase('pt-BR').includes(query) ||
            s.services.some((srv) => srv.name.toLocaleLowerCase('pt-BR').includes(query)),
        )
      : [];

  const filteredOrders: readonly Order[] =
    id === 'orders'
      ? allOrders.filter((o) => {
          if (statusFilter !== 'todos' && o.status !== statusFilter) return false;
          if (!query) return true;
          return (
            o.textCode.toLocaleLowerCase('pt-BR').includes(query) ||
            o.id.toLocaleLowerCase('pt-BR').includes(query) ||
            o.station.name.toLocaleLowerCase('pt-BR').includes(query) ||
            (o.driverName ?? '').toLocaleLowerCase('pt-BR').includes(query) ||
            o.status.toLocaleLowerCase('pt-BR').includes(query) ||
            o.extras.some((ex) => ex.toLocaleLowerCase('pt-BR').includes(query))
          );
        })
      : [];

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = filteredOrders.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const activeCount = id === 'stations' ? filteredStations.length : filteredOrders.length;

  function renderOrderBadge(status: OrderStatus) {
    if (status === 'ativo') return <Badge tone="green">ATIVO</Badge>;
    if (status === 'cancelado') return <Badge tone="red">CANCELADO</Badge>;
    return <Badge tone="neutral">USADO</Badge>;
  }

  return (
    <>
      <PageHeading
        eyebrow="GESTÃO OPERACIONAL"
        title={entity.label}
        description={entity.description}
        action={
          <div className="heading-actions-row">
            {id === 'stations' && canCreateOrDeleteStation && (
              <button
                type="button"
                className="button button-primary"
                onClick={openCreateStationModal}
              >
                <Icon name="plus" size={17} />
                Novo posto
              </button>
            )}
            <button type="button" className="button button-secondary" onClick={reload}>
              Atualizar lista
            </button>
          </div>
        }
      />

      {id === 'orders' && (
        <section className="panel panel-padded">
          <div className="panel-heading panel-heading-inline">
            <div>
              <h2>Validar Código / QR Code do Pedido</h2>
              <p>
                Insira o código de 6 dígitos do cliente para confirmar a utilização e exibir os adicionais que devem ser entregues.
              </p>
            </div>
            <Badge tone="blue">Operação de Recepção</Badge>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleValidateCode(codeInput);
            }}
            className="validation-form"
          >
            <div className="search-field validation-search-field">
              <Icon name="code" size={18} />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Digite o código de 6 dígitos (ex: 749281)"
                aria-label="Código do pedido para validação"
              />
            </div>
            <button
              type="submit"
              className="button button-primary"
              disabled={validating || !codeInput.trim()}
            >
              <Icon name="check" size={17} />
              {validating ? 'Validando...' : 'Confirmar e Validar Pedido'}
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
        </section>
      )}

      {actionError && (
        <div className="alert-banner alert-banner-error" role="alert">
          <span>{actionError}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => setActionError(null)}
          >
            Dispensar
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="alert-banner alert-banner-success" role="status">
          <span>{actionSuccess}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => setActionSuccess(null)}
          >
            Dispensar
          </button>
        </div>
      )}

      {validatedOrder && (
        <div className="validation-result-card" role="status">
          <div className="validation-result-header">
            <div className="validation-result-title">
              <Icon name="check" size={20} />
              <span>
                Pedido Confirmado e Marcado como USADO! (Código: {validatedOrder.textCode})
              </span>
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
            <strong>Valor Total:</strong> {formatBRL(validatedOrder.totalPrice)} (validado em fase de testes)
          </p>
          <div className="validation-extras-box">
            <strong className="validation-extras-label">Adicionais incluídos no pedido:</strong>
            {validatedOrder.extras.length === 0 ? (
              <span className="validation-extras-empty">Nenhum adicional solicitado.</span>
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

      <section className="panel records-panel" aria-labelledby="records-title">
        <div className="panel-heading">
          <div>
            <h2 id="records-title">
              {id === 'stations' ? 'Postos credenciados' : 'Reservas e pedidos registrados'}
            </h2>
            <p>
              {id === 'stations'
                ? 'Clique em Editar, Serviços ou Horários em qualquer unidade para personalizar seu atendimento.'
                : 'Acompanhe o histórico de reservas, filtre por status, valide ou cancele vouchers ativos. Pagamentos operam em fase de testes.'}
            </p>
          </div>
        </div>

        <div className="table-toolbar">
          <div className="toolbar-left">
            <div className="search-field">
              <Icon name="search" size={17} />
              <input
                aria-label={`Pesquisar ${entity.label.toLocaleLowerCase('pt-BR')}`}
                placeholder={
                  id === 'stations'
                    ? 'Pesquisar por nome, CNPJ, endereço ou serviço'
                    : 'Pesquisar por código, posto, motorista ou adicional'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {id === 'orders' && (
              <div className="filter-tabs" role="group" aria-label="Filtrar pedidos por status">
                {(
                  [
                    { key: 'todos', label: 'Todos', count: orderCounts.todos },
                    { key: 'ativo', label: 'Ativos', count: orderCounts.ativo },
                    { key: 'usado', label: 'Usados', count: orderCounts.usado },
                    { key: 'cancelado', label: 'Cancelados', count: orderCounts.cancelado },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`filter-pill ${statusFilter === item.key ? 'active' : ''}`}
                    onClick={() => setStatusFilter(item.key)}
                  >
                    {item.label}
                    <span className="filter-pill-count">{item.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="table-toolbar-count">
            {state.status === 'success' ? `Exibindo ${activeCount} registro(s)` : 'Carregando...'}
          </p>
        </div>

        <div className="table-scroll">
          <table className="records-table">
            <caption className="sr-only">{entity.label} registrados na plataforma.</caption>
            <thead>
              <tr>
                {columns[id].map((column) => (
                  <th scope="col" key={column}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.status !== 'success' ? (
                <tr>
                  <td className="empty-state-cell" colSpan={columns[id].length}>
                    <ResourceFeedback state={state} />
                  </td>
                </tr>
              ) : id === 'stations' ? (
                filteredStations.length === 0 ? (
                  <tr>
                    <td className="empty-state-cell" colSpan={columns.stations.length}>
                      <ResourceFeedback state={{ status: 'success', data: [] }} />
                    </td>
                  </tr>
                ) : (
                  filteredStations.map((station) => (
                    <tr key={station.id}>
                      <td data-label="Posto">
                        <div className="cell-primary">{station.name}</div>
                        <div className="cell-secondary">
                          {station.corporateName ? `${station.corporateName} · ` : ''}
                          {station.cnpj ?? 'CNPJ não informado'}
                        </div>
                      </td>
                      <td data-label="Localização">
                        <div className="cell-address">
                          <Icon name="mapPin" size={15} />
                          <span>{station.address}</span>
                        </div>
                        <div className="cell-secondary">
                          Coord: {station.lat.toFixed(4)}, {station.lng.toFixed(4)}
                        </div>
                      </td>
                      <td data-label="Preço Base e Adicionais">
                        <div className="cell-primary">Banho: {formatBRL(station.price)}</div>
                        <div className="services-pills-wrap">
                          {station.services.length === 0 ? (
                            <span className="cell-secondary">Sem adicionais cadastrados</span>
                          ) : (
                            station.services.map((s) => (
                              <span key={s.id || s.name} className="service-mini-pill">
                                {s.name} <strong>+{formatBRL(s.priceCents / 100)}</strong>
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td data-label="Disponibilidade">
                        <Badge tone={station.isAvailable ? 'green' : 'amber'}>
                          {station.isAvailable ? 'Disponível' : 'Indisponível'}
                        </Badge>
                      </td>
                      <td data-label="Funcionamento e Grade">
                        <div className="cell-primary">{station.operatingHours}</div>
                        <div className="cell-secondary">
                          Banho: {station.maxShowerMinutes} min · Limpeza: {station.cleaningDuration}
                        </div>
                        <div className="cell-secondary">
                          {station.availableTimeSlots.length} horários ativos
                        </div>
                      </td>
                      <td data-label="Ações">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="button button-primary button-sm"
                            onClick={() => openEditStationModal(station, 'details')}
                          >
                            <Icon name="edit" size={14} />
                            Editar
                          </button>
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            onClick={() => openEditStationModal(station, 'services')}
                          >
                            <Icon name="sparkles" size={14} />
                            Serviços ({station.services.length})
                          </button>
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            onClick={() => openEditStationModal(station, 'schedules')}
                          >
                            <Icon name="clock" size={14} />
                            Horários
                          </button>
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            onClick={() =>
                              station.isAvailable
                                ? setConfirmDeactivateStation(station)
                                : runToggleStation(station)
                            }
                          >
                            {station.isAvailable ? 'Desativar' : 'Ativar'}
                          </button>
                          {canCreateOrDeleteStation && (
                            <button
                              type="button"
                              className="button button-danger-outline button-sm"
                              aria-label={`Excluir ${station.name}`}
                              onClick={() => setConfirmDeleteStation(station)}
                            >
                              <Icon name="trash" size={14} />
                              Excluir
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )
              ) : paginatedOrders.length === 0 ? (
                <tr>
                  <td className="empty-state-cell" colSpan={columns.orders.length}>
                    <ResourceFeedback state={{ status: 'success', data: [] }} />
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order) => {
                  const isAtivo = order.status === 'ativo';
                  return (
                    <tr key={order.id}>
                      <td data-label="Código">
                        <code className="order-code-badge">{order.textCode}</code>
                      </td>
                      <td data-label="Posto e Motorista">
                        <div className="cell-primary">{order.station.name}</div>
                        <div className="cell-secondary">
                          {order.driverName ? `${order.driverName} · ` : ''}
                          {order.station.address}
                        </div>
                      </td>
                      <td data-label="Horário / Data">
                        <div className="cell-primary">
                          {order.scheduledTime ?? 'Entrada Imediata'}
                        </div>
                        <div className="cell-secondary">{formatDateTime(order.date)}</div>
                      </td>
                      <td data-label="Adicionais Contratados">
                        {order.extras.length === 0 ? (
                          <span className="cell-secondary">Sem adicionais</span>
                        ) : (
                          <div className="extras-pills-row">
                            {order.extras.map((extra) => (
                              <Badge tone="blue" key={extra}>
                                {extra}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td data-label="Valor Total">
                        <strong className="cell-primary">{formatBRL(order.totalPrice)}</strong>
                      </td>
                      <td data-label="Status">{renderOrderBadge(order.status)}</td>
                      <td data-label="Ações">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            onClick={() => setPreviewOrderQr(order)}
                          >
                            <Icon name="qrCode" size={14} />
                            Ver QR Code
                          </button>
                          {isAtivo ? (
                            <>
                              <button
                                type="button"
                                className="button button-primary button-sm"
                                disabled={validating}
                                onClick={() => handleValidateCode(order.textCode)}
                              >
                                Validar código
                              </button>
                              <button
                                type="button"
                                className="button button-danger-outline button-sm"
                                onClick={() => setConfirmCancelOrder(order)}
                              >
                                Cancelar
                              </button>
                            </>
                          ) : (
                            <span className="cell-secondary">
                              {order.status === 'cancelado' ? 'Cancelado' : 'Já utilizado'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {id === 'orders' && filteredOrders.length > PAGE_SIZE && (
          <div className="pagination-bar">
            <span className="pagination-info">
              Página {safePage} de {totalPages} · {filteredOrders.length} reservas filtradas
            </span>
            <div className="pagination-controls">
              <button
                type="button"
                className="button button-secondary button-sm"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </button>
              <button
                type="button"
                className="button button-secondary button-sm"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Próxima
              </button>
            </div>
          </div>
        )}

        <div className="table-footer">
          <span>
            <span className="status-light" /> Total de registros:{' '}
            {state.status === 'success' ? activeCount : '—'}
          </span>
          <span>iShower · Gestão Operacional</span>
        </div>
      </section>

      {modalOpen && (
        <StationModal
          station={editingStation}
          initialTab={modalTab}
          onClose={() => setModalOpen(false)}
          onSaved={() => reload()}
        />
      )}

      {scannerOpen && id === 'orders' && (
        <QrScannerModal
          orders={allOrders}
          onClose={() => setScannerOpen(false)}
          onScan={(scannedPayload) => handleValidateCode(scannedPayload)}
        />
      )}

      {previewOrderQr && (
        <QrCodeModal
          order={previewOrderQr}
          onClose={() => setPreviewOrderQr(null)}
          onValidate={(code) => handleValidateCode(code)}
          onCancel={(ord) => {
            setPreviewOrderQr(null);
            setConfirmCancelOrder(ord);
          }}
        />
      )}

      {confirmDeactivateStation && (
        <ConfirmModal
          eyebrow="PAUSAR ATENDIMENTO"
          title={`Desativar ${confirmDeactivateStation.name}?`}
          message="Enquanto este posto estiver indisponível, motoristas não poderão realizar novas reservas de banho nele. Reservas já confirmadas continuam válidas."
          confirmLabel="Confirmar desativação"
          danger
          busy={confirmBusy}
          onConfirm={() => runToggleStation(confirmDeactivateStation)}
          onCancel={() => setConfirmDeactivateStation(null)}
        />
      )}

      {confirmDeleteStation && (
        <ConfirmModal
          eyebrow="EXCLUSÃO PERMANENTE"
          title={`Excluir ${confirmDeleteStation.name}?`}
          message="Esta ação removerá o posto e seus serviços cadastrados. Postos que já possuem histórico de reservas não podem ser excluídos e devem apenas ser desativados."
          confirmLabel="Excluir posto"
          danger
          busy={confirmBusy}
          onConfirm={() => runDeleteStation(confirmDeleteStation)}
          onCancel={() => setConfirmDeleteStation(null)}
        />
      )}

      {confirmCancelOrder && (
        <ConfirmModal
          eyebrow="CANCELAR RESERVA"
          title={`Cancelar pedido #${confirmCancelOrder.textCode}?`}
          message={`A reserva no posto ${confirmCancelOrder.station.name} (${formatBRL(confirmCancelOrder.totalPrice)}) será cancelada e o valor será estornado para a carteira do motorista.`}
          confirmLabel="Confirmar cancelamento"
          danger
          busy={confirmBusy}
          onConfirm={() => runCancelOrder(confirmCancelOrder)}
          onCancel={() => setConfirmCancelOrder(null)}
        />
      )}
    </>
  );
}
