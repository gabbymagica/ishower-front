import { useState } from 'react';
import type { Station } from '../types/domain.ts';
import { useResource } from '../hooks/useResource.ts';
import {
  formatBRL,
  TIME_SLOT_REGEX,
  updateStationRecord,
} from '../services/admin-service.ts';
import { Icon } from '../components/Icon.tsx';
import { StationModal, type StationModalTab } from '../components/StationModal.tsx';
import { Badge, PageHeading, ResourceFeedback } from '../components/ui.tsx';

export function SchedulesPage() {
  const { state, reload } = useResource('stations');
  const [editingStation, setEditingStation] = useState<Station | null>(null);
  const [modalTab, setModalTab] = useState<StationModalTab>('schedules');
  const [quickSlotInputs, setQuickSlotInputs] = useState<Record<string, string>>({});
  const [savingStationId, setSavingStationId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  function openStationEditor(station: Station, tab: StationModalTab) {
    setEditingStation(station);
    setModalTab(tab);
  }

  async function handleQuickAddSlot(station: Station) {
    const raw = (quickSlotInputs[station.id] ?? '').trim();
    if (!raw || savingStationId) return;

    setFeedbackError(null);
    setFeedbackSuccess(null);

    if (!TIME_SLOT_REGEX.test(raw)) {
      setFeedbackError(
        `Horário inválido ("${raw}"). Utilize o formato 24h HH:MM, como 05:30 ou 23:45.`,
      );
      return;
    }

    if (station.availableTimeSlots.includes(raw)) {
      setQuickSlotInputs((prev) => ({ ...prev, [station.id]: '' }));
      setFeedbackError(`O horário ${raw} já está ativo em ${station.name}.`);
      return;
    }

    setSavingStationId(station.id);
    try {
      const nextSlots = [...station.availableTimeSlots, raw].sort();
      await updateStationRecord(station.id, { timeSlots: nextSlots });
      setQuickSlotInputs((prev) => ({ ...prev, [station.id]: '' }));
      setFeedbackSuccess(`Horário ${raw} adicionado em ${station.name}.`);
      reload();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Não foi possível adicionar o horário.');
    } finally {
      setSavingStationId(null);
    }
  }

  async function handleQuickRemoveSlot(station: Station, slotToRemove: string) {
    if (savingStationId) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setSavingStationId(station.id);
    try {
      const nextSlots = station.availableTimeSlots.filter((s) => s !== slotToRemove);
      await updateStationRecord(station.id, { timeSlots: nextSlots });
      setFeedbackSuccess(`Horário ${slotToRemove} removido de ${station.name}.`);
      reload();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Não foi possível remover o horário.');
    } finally {
      setSavingStationId(null);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="GESTÃO DE ATENDIMENTO"
        title="Horários e Serviços por Posto"
        description="Configure os horários de funcionamento, as faixas de agendamento disponíveis e os serviços adicionais de cada posto."
        action={
          <button type="button" className="button button-secondary" onClick={reload}>
            Atualizar dados
          </button>
        }
      />

      {feedbackError && (
        <div className="alert-banner alert-banner-error" role="alert">
          <span>{feedbackError}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => setFeedbackError(null)}
          >
            Fechar
          </button>
        </div>
      )}

      {feedbackSuccess && (
        <div className="alert-banner alert-banner-success" role="status">
          <span>{feedbackSuccess}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => setFeedbackSuccess(null)}
          >
            Fechar
          </button>
        </div>
      )}

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Quadro de horários e serviços das unidades</h2>
            <p>
              Adicione ou remova horários disponíveis diretamente abaixo ou abra o editor completo do posto.
            </p>
          </div>
          <a className="text-link" href="#/stations">
            Ir para lista de postos <Icon name="arrow" size={16} />
          </a>
        </div>

        {state.status !== 'success' ? (
          <ResourceFeedback state={state} />
        ) : (
          <div className="schedules-cards-stack">
            {state.data.map((station) => (
              <div key={station.id} className="station-schedule-card">
                <div className="station-schedule-top">
                  <div>
                    <div className="station-schedule-title-row">
                      <h3>{station.name}</h3>
                      <Badge tone={station.isAvailable ? 'green' : 'amber'}>
                        {station.isAvailable ? 'Disponível' : 'Indisponível'}
                      </Badge>
                    </div>
                    <p className="station-schedule-meta">
                      <Icon name="mapPin" size={14} /> {station.address} ·{' '}
                      <strong>Funcionamento:</strong> {station.operatingHours} ·{' '}
                      <strong>Tempo máx. banho:</strong> {station.maxShowerMinutes} min ·{' '}
                      <strong>Higienização:</strong> {station.cleaningDuration}
                    </p>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() => openStationEditor(station, 'services')}
                    >
                      <Icon name="sparkles" size={14} />
                      Editar serviços ({station.services.length})
                    </button>
                    <button
                      type="button"
                      className="button button-primary button-sm"
                      onClick={() => openStationEditor(station, 'schedules')}
                    >
                      <Icon name="clock" size={14} />
                      Configurar horários
                    </button>
                  </div>
                </div>

                {/* Station Services Summary */}
                <div className="station-schedule-section">
                  <span className="section-mini-label">
                    Preço base: <strong>{formatBRL(station.price)}</strong> · Adicionais oferecidos:
                  </span>
                  <div className="services-pills-wrap">
                    {station.services.length === 0 ? (
                      <span className="cell-secondary">Nenhum adicional cadastrado</span>
                    ) : (
                      station.services.map((srv) => (
                        <span key={srv.id || srv.name} className="service-mini-pill">
                          {srv.name} <strong>+{formatBRL(srv.priceCents / 100)}</strong>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Station Time Slots Interactive Grid */}
                <div className="station-schedule-section">
                  <div className="slot-quick-bar">
                    <span className="section-mini-label">
                      Horários habilitados para uso ({station.availableTimeSlots.length}):
                    </span>
                    <div className="slot-quick-input-group">
                      <input
                        type="text"
                        className="form-input form-input-sm"
                        placeholder="Ex: 23:00"
                        aria-label={`Adicionar horário para ${station.name}`}
                        value={quickSlotInputs[station.id] ?? ''}
                        onChange={(e) =>
                          setQuickSlotInputs((prev) => ({
                            ...prev,
                            [station.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleQuickAddSlot(station);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="button button-secondary button-sm"
                        disabled={
                          savingStationId === station.id ||
                          !(quickSlotInputs[station.id] ?? '').trim()
                        }
                        onClick={() => handleQuickAddSlot(station)}
                      >
                        <Icon name="plus" size={14} />
                        Adicionar horário
                      </button>
                    </div>
                  </div>
                  <div className="slot-pills-grid">
                    {station.availableTimeSlots.map((slot) => (
                      <span key={slot} className="slot-editable-pill">
                        <Icon name="clock" size={13} />
                        <strong>{slot}</strong>
                        <button
                          type="button"
                          title={`Remover horário ${slot}`}
                          aria-label={`Remover horário ${slot} de ${station.name}`}
                          disabled={savingStationId === station.id}
                          onClick={() => handleQuickRemoveSlot(station, slot)}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {editingStation && (
        <StationModal
          station={editingStation}
          initialTab={modalTab}
          onClose={() => setEditingStation(null)}
          onSaved={() => reload()}
        />
      )}
    </>
  );
}
