import { useEffect, useState } from 'react';
import type { Station, StationServiceItem } from '../types/domain.ts';
import {
  addStationService,
  createStationRecord,
  deleteStationServiceItem,
  formatBRL,
  TIME_SLOT_REGEX,
  updateStationRecord,
  updateStationServiceItem,
} from '../services/admin-service.ts';
import { AddressLocationPicker } from './AddressLocationPicker.tsx';
import { Icon } from './Icon.tsx';
import { Badge } from './ui.tsx';

export type StationModalTab = 'details' | 'services' | 'schedules';

interface StationModalProps {
  station: Station | null;
  initialTab?: StationModalTab;
  onClose: () => void;
  onSaved: () => void;
}

const DEFAULT_SLOTS = [
  '06:00',
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
];

const FULL_DAY_SLOTS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

function parseNonNegativeNumber(raw: string, fallback: number): number {
  const parsed = Number.parseFloat(raw.replace(',', '.'));
  if (Number.isNaN(parsed) || parsed < 0) return fallback;
  return parsed;
}

export function StationModal({
  station,
  initialTab = 'details',
  onClose,
  onSaved,
}: StationModalProps) {
  const isEditing = station !== null;
  const [activeTab, setActiveTab] = useState<StationModalTab>(initialTab);

  // Station details state
  const [tradeName, setTradeName] = useState(station?.name ?? '');
  const [corporateName, setCorporateName] = useState(
    station?.corporateName ?? (station?.name ? `${station.name} Ltda` : ''),
  );
  const [cnpj, setCnpj] = useState(station?.cnpj ?? '');
  const [address, setAddress] = useState(station?.address ?? '');
  const [lat, setLat] = useState(station?.lat ?? -19.9333);
  const [lng, setLng] = useState(station?.lng ?? -43.9711);
  const [price, setPrice] = useState(station ? station.price.toFixed(2) : '15.00');
  const [isAvailable, setIsAvailable] = useState(station?.isAvailable ?? true);

  // Schedule state
  const [operatingHours, setOperatingHours] = useState(station?.operatingHours ?? '24 Horas');
  const [maxShowerMinutes, setMaxShowerMinutes] = useState(
    String(station?.maxShowerMinutes ?? 25),
  );
  const [cleaningDuration, setCleaningDuration] = useState(
    station?.cleaningDuration ?? '25 - 40 min',
  );
  const [timeSlots, setTimeSlots] = useState<string[]>(
    station?.availableTimeSlots ? [...station.availableTimeSlots] : [...DEFAULT_SLOTS],
  );
  const [newSlotInput, setNewSlotInput] = useState('');

  // Services state
  const [services, setServices] = useState<StationServiceItem[]>(
    station?.services
      ? [...station.services]
      : [
          {
            id: 'draft-1',
            name: 'Toalha',
            description: 'Toalha de banho higienizada',
            priceCents: 500,
            price: 5,
            active: true,
          },
          {
            id: 'draft-2',
            name: 'Sabonete',
            description: 'Sabonete individual',
            priceCents: 200,
            price: 2,
            active: true,
          },
        ],
  );
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('5.00');
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editServiceName, setEditServiceName] = useState('');
  const [editServiceDesc, setEditServiceDesc] = useState('');
  const [editServicePrice, setEditServicePrice] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleSaveStation(e: React.FormEvent) {
    e.preventDefault();
    if (!tradeName.trim() || !cnpj.trim() || !address.trim()) {
      setError('Preencha o nome do posto, o CNPJ e o endereço.');
      setActiveTab('details');
      return;
    }

    const parsedPrice = Number.parseFloat(price.replace(',', '.'));
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError('Informe um preço base válido (maior ou igual a zero).');
      setActiveTab('details');
      return;
    }

    const parsedMaxMin = Number.parseInt(maxShowerMinutes, 10);
    const validMaxMin = Number.isNaN(parsedMaxMin) || parsedMaxMin <= 0 ? 25 : parsedMaxMin;

    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      if (isEditing && station) {
        await updateStationRecord(station.id, {
          tradeName: tradeName.trim(),
          corporateName: corporateName.trim() || `${tradeName.trim()} Ltda`,
          cnpj: cnpj.trim(),
          address: address.trim(),
          price: parsedPrice,
          operatingHours: operatingHours.trim() || '24 Horas',
          maxShowerMinutes: validMaxMin,
          cleaningDuration: cleaningDuration.trim() || '25 - 40 min',
          timeSlots,
          lat,
          lng,
          active: isAvailable,
        });
      } else {
        await createStationRecord({
          tradeName: tradeName.trim(),
          corporateName: corporateName.trim() || `${tradeName.trim()} Ltda`,
          cnpj: cnpj.trim(),
          address: address.trim(),
          price: parsedPrice,
          operatingHours: operatingHours.trim() || '24 Horas',
          maxShowerMinutes: validMaxMin,
          cleaningDuration: cleaningDuration.trim() || '25 - 40 min',
          timeSlots,
          lat,
          lng,
          active: isAvailable,
          services: services.map((s) => ({
            name: s.name,
            description: s.description,
            price: s.price,
          })),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar dados do posto.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newServiceName.trim();
    if (!cleanName) return;
    const parsedPrice = parseNonNegativeNumber(newServicePrice, 0);

    setError(null);
    setFeedback(null);

    if (isEditing && station) {
      setSaving(true);
      try {
        const created = await addStationService(station.id, {
          name: cleanName,
          description: newServiceDesc.trim(),
          price: parsedPrice,
          active: true,
        });
        setServices((prev) => [...prev, created]);
        setNewServiceName('');
        setNewServiceDesc('');
        setNewServicePrice('5.00');
        setFeedback(`Serviço "${created.name}" adicionado ao posto.`);
        onSaved();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao adicionar serviço.');
      } finally {
        setSaving(false);
      }
    } else {
      const draft: StationServiceItem = {
        id: `draft-${Date.now()}`,
        name: cleanName,
        description: newServiceDesc.trim(),
        priceCents: Math.round(parsedPrice * 100),
        price: parsedPrice,
        active: true,
      };
      setServices((prev) => [...prev, draft]);
      setNewServiceName('');
      setNewServiceDesc('');
      setNewServicePrice('5.00');
      setFeedback(`Serviço "${draft.name}" incluído na lista inicial do posto.`);
    }
  }

  function startEditingService(srv: StationServiceItem) {
    setEditingServiceId(srv.id);
    setEditServiceName(srv.name);
    setEditServiceDesc(srv.description);
    setEditServicePrice(srv.price.toFixed(2));
  }

  async function handleSaveServiceEdit(srv: StationServiceItem) {
    const cleanName = editServiceName.trim();
    if (!cleanName) return;
    const parsedPrice = parseNonNegativeNumber(editServicePrice, 0);

    setError(null);
    setFeedback(null);

    if (isEditing && station) {
      setSaving(true);
      try {
        const updated = await updateStationServiceItem(station.id, srv.id, {
          name: cleanName,
          description: editServiceDesc.trim(),
          price: parsedPrice,
          active: srv.active,
        });
        setServices((prev) => prev.map((item) => (item.id === srv.id ? updated : item)));
        setEditingServiceId(null);
        setFeedback(`Serviço "${updated.name}" atualizado com sucesso.`);
        onSaved();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar serviço.');
      } finally {
        setSaving(false);
      }
    } else {
      setServices((prev) =>
        prev.map((item) =>
          item.id === srv.id
            ? {
                ...item,
                name: cleanName,
                description: editServiceDesc.trim(),
                price: parsedPrice,
                priceCents: Math.round(parsedPrice * 100),
              }
            : item,
        ),
      );
      setEditingServiceId(null);
    }
  }

  async function handleDeleteService(srv: StationServiceItem) {
    setError(null);
    setFeedback(null);

    if (isEditing && station) {
      setSaving(true);
      try {
        await deleteStationServiceItem(station.id, srv.id);
        setServices((prev) => prev.filter((item) => item.id !== srv.id));
        setFeedback(`Serviço "${srv.name}" removido do posto.`);
        onSaved();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao remover serviço.');
      } finally {
        setSaving(false);
      }
    } else {
      setServices((prev) => prev.filter((item) => item.id !== srv.id));
    }
  }

  function handleAddTimeSlot() {
    const clean = newSlotInput.trim();
    if (!clean) return;
    setError(null);
    if (!TIME_SLOT_REGEX.test(clean)) {
      setError(`Horário inválido ("${clean}"). Use o formato 24h HH:MM (ex: 05:30 ou 23:30).`);
      return;
    }
    if (!timeSlots.includes(clean)) {
      const next = [...timeSlots, clean].sort();
      setTimeSlots(next);
    }
    setNewSlotInput('');
  }

  function handleRemoveTimeSlot(slot: string) {
    setTimeSlots((prev) => prev.filter((s) => s !== slot));
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <p className="eyebrow">
              {isEditing ? 'EDIÇÃO DE POSTO CREDENCIADO' : 'CADASTRO DE POSTO'}
            </p>
            <h2 id="station-modal-title">{isEditing ? station.name : 'Cadastrar Novo Posto'}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar janela"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'details'}
            className={`modal-tab ${activeTab === 'details' ? 'active' : ''}`}
            onClick={() => setActiveTab('details')}
          >
            <Icon name="stations" size={16} />
            Dados e Localização
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'services'}
            className={`modal-tab ${activeTab === 'services' ? 'active' : ''}`}
            onClick={() => setActiveTab('services')}
          >
            <Icon name="sparkles" size={16} />
            Serviços e Adicionais ({services.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedules'}
            className={`modal-tab ${activeTab === 'schedules' ? 'active' : ''}`}
            onClick={() => setActiveTab('schedules')}
          >
            <Icon name="clock" size={16} />
            Horários de Uso ({timeSlots.length})
          </button>
        </div>

        {error && (
          <div className="modal-alert modal-alert-error" role="alert">
            {error}
          </div>
        )}
        {feedback && (
          <div className="modal-alert modal-alert-success" role="status">
            {feedback}
          </div>
        )}

        <div className="modal-body">
          {activeTab === 'details' && (
            <form
              id="station-main-form"
              onSubmit={handleSaveStation}
              className="station-form-stack"
            >
              <div className="form-grid-3">
                <div className="form-group">
                  <label className="form-label" htmlFor="station-trade-name">
                    Nome do Posto (Nome Fantasia)
                  </label>
                  <input
                    id="station-trade-name"
                    className="form-input"
                    type="text"
                    required
                    placeholder="Ex: Posto Graal - BR 381"
                    value={tradeName}
                    onChange={(e) => setTradeName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="station-corp-name">
                    Razão Social
                  </label>
                  <input
                    id="station-corp-name"
                    className="form-input"
                    type="text"
                    placeholder="Ex: Graal Rodovias S.A."
                    value={corporateName}
                    onChange={(e) => setCorporateName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="station-cnpj">
                    CNPJ
                  </label>
                  <input
                    id="station-cnpj"
                    className="form-input"
                    type="text"
                    required
                    placeholder="00.000.000/0001-00"
                    value={cnpj}
                    onChange={(e) => setCnpj(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="station-base-price">
                    Preço Base do Banho (R$)
                  </label>
                  <input
                    id="station-base-price"
                    className="form-input"
                    type="number"
                    step="0.50"
                    min="0"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="station-status-select">
                    Status de Atendimento
                  </label>
                  <select
                    id="station-status-select"
                    className="form-input"
                    value={isAvailable ? 'true' : 'false'}
                    onChange={(e) => setIsAvailable(e.target.value === 'true')}
                  >
                    <option value="true">Disponível para reservas</option>
                    <option value="false">Indisponível / Em manutenção</option>
                  </select>
                </div>
              </div>

              <AddressLocationPicker
                stationName={tradeName}
                address={address}
                lat={lat}
                lng={lng}
                onChange={(next) => {
                  setAddress(next.address);
                  setLat(next.lat);
                  setLng(next.lng);
                }}
              />
            </form>
          )}

          {activeTab === 'services' && (
            <div className="services-manager-stack">
              <div className="services-manager-intro">
                <div>
                  <h3>Catálogo de Serviços e Adicionais do Posto</h3>
                  <p>
                    Defina quais itens ou serviços extras (como toalha, sabonete, kit higiene, secador) o cliente pode incluir na reserva deste posto e seus respectivos valores.
                  </p>
                </div>
                <Badge tone="blue">
                  Preço base do banho: {formatBRL(parseNonNegativeNumber(price, 0))}
                </Badge>
              </div>

              <form onSubmit={handleAddService} className="service-add-box">
                <h4>Adicionar novo serviço ou adicional</h4>
                <div className="service-add-grid">
                  <div className="form-group">
                    <label className="form-label" htmlFor="new-service-name">
                      Nome do Serviço / Adicional
                    </label>
                    <input
                      id="new-service-name"
                      className="form-input"
                      type="text"
                      required
                      placeholder="Ex: Shampoo, Kit Higiene, Chinelo..."
                      value={newServiceName}
                      onChange={(e) => setNewServiceName(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="new-service-desc">
                      Descrição para o cliente
                    </label>
                    <input
                      id="new-service-desc"
                      className="form-input"
                      type="text"
                      placeholder="Ex: Embalagem individual lacrada"
                      value={newServiceDesc}
                      onChange={(e) => setNewServiceDesc(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="new-service-price">
                      Valor Adicional (R$)
                    </label>
                    <input
                      id="new-service-price"
                      className="form-input"
                      type="number"
                      step="0.50"
                      min="0"
                      required
                      value={newServicePrice}
                      onChange={(e) => setNewServicePrice(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={saving || !newServiceName.trim()}
                  >
                    <Icon name="plus" size={16} />
                    Adicionar serviço
                  </button>
                </div>
              </form>

              <div className="services-list-container">
                {services.length === 0 ? (
                  <div className="empty-services-box">
                    Nenhum serviço adicional cadastrado neste posto.
                  </div>
                ) : (
                  <table className="records-table services-subtable">
                    <thead>
                      <tr>
                        <th>Serviço / Adicional</th>
                        <th>Descrição</th>
                        <th>Valor</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {services.map((srv) => {
                        const isRowEditing = editingServiceId === srv.id;
                        return (
                          <tr key={srv.id}>
                            <td data-label="Serviço">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  className="form-input"
                                  aria-label="Editar nome do serviço"
                                  value={editServiceName}
                                  onChange={(e) => setEditServiceName(e.target.value)}
                                />
                              ) : (
                                <strong>{srv.name}</strong>
                              )}
                            </td>
                            <td data-label="Descrição">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  className="form-input"
                                  aria-label="Editar descrição do serviço"
                                  value={editServiceDesc}
                                  onChange={(e) => setEditServiceDesc(e.target.value)}
                                />
                              ) : (
                                <span className="muted-text">
                                  {srv.description || 'Sem descrição'}
                                </span>
                              )}
                            </td>
                            <td data-label="Valor">
                              {isRowEditing ? (
                                <input
                                  type="number"
                                  step="0.50"
                                  min="0"
                                  className="form-input form-input-sm"
                                  aria-label="Editar valor do serviço"
                                  value={editServicePrice}
                                  onChange={(e) => setEditServicePrice(e.target.value)}
                                />
                              ) : (
                                <Badge tone="blue">+ {formatBRL(srv.price)}</Badge>
                              )}
                            </td>
                            <td data-label="Ações">
                              <div className="row-actions">
                                {isRowEditing ? (
                                  <>
                                    <button
                                      type="button"
                                      className="button button-primary button-sm"
                                      disabled={saving}
                                      onClick={() => handleSaveServiceEdit(srv)}
                                    >
                                      Salvar
                                    </button>
                                    <button
                                      type="button"
                                      className="button button-secondary button-sm"
                                      onClick={() => setEditingServiceId(null)}
                                    >
                                      Cancelar
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      className="button button-secondary button-sm"
                                      onClick={() => startEditingService(srv)}
                                    >
                                      <Icon name="edit" size={14} />
                                      Editar
                                    </button>
                                    <button
                                      type="button"
                                      className="button button-danger-outline button-sm"
                                      disabled={saving}
                                      onClick={() => handleDeleteService(srv)}
                                    >
                                      <Icon name="trash" size={14} />
                                      Remover
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === 'schedules' && (
            <div className="schedules-manager-stack">
              <div className="form-grid-3">
                <div className="form-group">
                  <label className="form-label" htmlFor="station-op-hours">
                    Horário de Funcionamento
                  </label>
                  <input
                    id="station-op-hours"
                    className="form-input"
                    type="text"
                    placeholder="Ex: 24 Horas ou 06:00 - 22:00"
                    value={operatingHours}
                    onChange={(e) => setOperatingHours(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="station-max-minutes">
                    Tempo Máximo de Banho (minutos)
                  </label>
                  <input
                    id="station-max-minutes"
                    className="form-input"
                    type="number"
                    min="5"
                    max="120"
                    value={maxShowerMinutes}
                    onChange={(e) => setMaxShowerMinutes(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="station-cleaning">
                    Intervalo de Higienização
                  </label>
                  <input
                    id="station-cleaning"
                    className="form-input"
                    type="text"
                    placeholder="Ex: 15 min ou 25 - 40 min"
                    value={cleaningDuration}
                    onChange={(e) => setCleaningDuration(e.target.value)}
                  />
                </div>
              </div>

              <div className="slot-manager-card">
                <div className="slot-manager-header">
                  <div>
                    <h4>Grade de Horários para Agendamento</h4>
                    <p>
                      Adicione ou remova os horários em que as cabines deste posto podem ser reservadas pelos clientes.
                    </p>
                  </div>
                  <div className="slot-presets">
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() => setTimeSlots([...DEFAULT_SLOTS])}
                    >
                      Padrão (06h às 22h)
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() => setTimeSlots([...FULL_DAY_SLOTS])}
                    >
                      24 Horas (00h às 23h)
                    </button>
                  </div>
                </div>

                <div className="slot-add-row">
                  <input
                    type="text"
                    className="form-input slot-add-input"
                    placeholder="Novo horário (ex: 05:30)"
                    aria-label="Novo horário disponível"
                    value={newSlotInput}
                    onChange={(e) => setNewSlotInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTimeSlot();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={handleAddTimeSlot}
                    disabled={!newSlotInput.trim()}
                  >
                    <Icon name="plus" size={16} />
                    Adicionar horário
                  </button>
                </div>

                <div className="slot-pills-grid">
                  {timeSlots.length === 0 ? (
                    <p className="muted-text">Nenhum horário configurado.</p>
                  ) : (
                    timeSlots.map((slot) => (
                      <span key={slot} className="slot-editable-pill">
                        <Icon name="clock" size={13} />
                        <strong>{slot}</strong>
                        <button
                          type="button"
                          aria-label={`Remover horário ${slot}`}
                          onClick={() => handleRemoveTimeSlot(slot)}
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={saving}
            onClick={handleSaveStation}
          >
            <Icon name="check" size={17} />
            {saving
              ? 'Salvando alterações...'
              : isEditing
                ? 'Salvar alterações do posto'
                : 'Concluir cadastro do posto'}
          </button>
        </div>
      </div>
    </div>
  );
}
