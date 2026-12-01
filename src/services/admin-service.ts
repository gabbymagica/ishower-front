import type { EntityId, Order, OrderStatus, Station, StationServiceItem } from '../types/domain.ts';
import { API_BASE_URL } from './api-config.ts';
import { getAuthHeaders, getStoredSession, isStationManager } from './auth-service.ts';
import { trackedFetch } from './backend-status.ts';

export { API_BASE_URL };
export const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface IntegrationUnavailable {
  status: 'unavailable';
  reason: string;
}

export type ResourceState<T> =
  | { status: 'loading' }
  | { status: 'success'; data: readonly T[] }
  | { status: 'error'; message: string }
  | IntegrationUnavailable;

export interface EntityRecords {
  stations: Station;
  orders: Order;
}

export interface GeocodedLocation {
  label: string;
  address: string;
  lat: number;
  lng: number;
}

const KNOWN_LOCATIONS: readonly GeocodedLocation[] = [
  {
    label: 'Rodovia Fernão Dias (BR-381), Km 45 - Betim/MG',
    address: 'Rodovia Fernão Dias, Km 45 - Betim/MG',
    lat: -19.9554,
    lng: -44.0445,
  },
  {
    label: 'Av. Amazonas, 4500 - Contagem/MG',
    address: 'Av. Amazonas, 4500 - Contagem/MG',
    lat: -19.9333,
    lng: -43.9711,
  },
  {
    label: 'Anel Rodoviário, Km 12 - Belo Horizonte/MG',
    address: 'Anel Rodoviário, Km 12 - Belo Horizonte/MG',
    lat: -19.8967,
    lng: -43.9482,
  },
  {
    label: 'BR-040, Km 530 - Ceasa, Contagem/MG',
    address: 'BR-040, Km 530 - Ceasa, Contagem/MG',
    lat: -19.8825,
    lng: -44.0421,
  },
  {
    label: 'Via Expressa de Contagem, 3200 - Contagem/MG',
    address: 'Via Expressa de Contagem, 3200 - Contagem/MG',
    lat: -19.9218,
    lng: -44.0275,
  },
  {
    label: 'Praça Sete de Setembro - Centro, Belo Horizonte/MG',
    address: 'Praça Sete de Setembro - Centro, Belo Horizonte/MG',
    lat: -19.9191,
    lng: -43.9386,
  },
  {
    label: 'Rodovia Presidente Dutra (BR-116), Km 210 - Guarulhos/SP',
    address: 'Rodovia Presidente Dutra, Km 210 - Guarulhos/SP',
    lat: -23.4356,
    lng: -46.4731,
  },
  {
    label: 'Rodovia Anhanguera (SP-330), Km 104 - Campinas/SP',
    address: 'Rodovia Anhanguera, Km 104 - Campinas/SP',
    lat: -22.8935,
    lng: -47.1452,
  },
  {
    label: 'Rodovia Régis Bittencourt (BR-116), Km 52 - Campina Grande do Sul/PR',
    address: 'Rodovia Régis Bittencourt, Km 52 - Campina Grande do Sul/PR',
    lat: -25.3081,
    lng: -49.0294,
  },
];

export async function geocodeAddress(query: string): Promise<GeocodedLocation[]> {
  const clean = query.trim();
  if (!clean) return [...KNOWN_LOCATIONS.slice(0, 4)];

  const normalized = clean.toLocaleLowerCase('pt-BR');
  const localMatches = KNOWN_LOCATIONS.filter(
    (loc) =>
      loc.label.toLocaleLowerCase('pt-BR').includes(normalized) ||
      loc.address.toLocaleLowerCase('pt-BR').includes(normalized),
  );

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=br&limit=5&q=${encodeURIComponent(clean)}`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.ok) {
      const data = (await response.json()) as Array<{
        display_name?: string;
        lat?: string;
        lon?: string;
      }>;
      const remoteMatches: GeocodedLocation[] = data
        .map((item) => {
          const lat = Number.parseFloat(String(item.lat ?? ''));
          const lng = Number.parseFloat(String(item.lon ?? ''));
          const display = String(item.display_name ?? '').trim();
          if (Number.isNaN(lat) || Number.isNaN(lng) || !display) return null;
          const shortAddress = display.split(',').slice(0, 4).join(',').trim();
          return {
            label: display,
            address: shortAddress || display,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
          };
        })
        .filter((x): x is GeocodedLocation => x !== null);

      if (remoteMatches.length > 0) {
        return [...localMatches, ...remoteMatches].slice(0, 6);
      }
    }
  } catch {
    // Fallback determinístico caso a rede externa esteja indisponível
  }

  if (localMatches.length > 0) {
    return localMatches;
  }

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  const latOffset = ((Math.abs(hash) % 1200) - 600) / 10000;
  const lngOffset = ((Math.abs(hash >> 4) % 1200) - 600) / 10000;

  return [
    {
      label: `${clean} (Localização mapeada)`,
      address: clean,
      lat: Number((-19.9333 + latOffset).toFixed(5)),
      lng: Number((-43.9711 + lngOffset).toFixed(5)),
    },
    ...KNOWN_LOCATIONS.slice(0, 3),
  ];
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDateTime(date: Date): string {
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function parseServiceItem(raw: Record<string, unknown>): StationServiceItem {
  const priceCents = typeof raw.price_cents === 'number' ? raw.price_cents : 0;
  const price =
    typeof raw.price === 'number' ? raw.price : Number((priceCents / 100).toFixed(2));
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    priceCents,
    price,
    active: typeof raw.active === 'boolean' ? raw.active : true,
  };
}

export function parseStation(raw: Record<string, unknown>): Station {
  const priceCents = typeof raw.price_cents === 'number' ? raw.price_cents : 1500;
  const price =
    typeof raw.price === 'number' ? raw.price : Number((priceCents / 100).toFixed(2));
  const rawServices = Array.isArray(raw.services) ? raw.services : [];
  const services: StationServiceItem[] = rawServices.map((item) =>
    parseServiceItem((item ?? {}) as Record<string, unknown>),
  );

  const timeSlots = Array.isArray(raw.time_slots)
    ? raw.time_slots.map((t) => String(t))
    : [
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

  const isAvailable =
    typeof raw.is_available === 'boolean'
      ? raw.is_available
      : typeof raw.active === 'boolean'
        ? raw.active
        : true;

  return {
    id: String(raw.id ?? ''),
    cnpj: typeof raw.cnpj === 'string' ? raw.cnpj : undefined,
    corporateName: typeof raw.corporate_name === 'string' ? raw.corporate_name : undefined,
    tradeName: typeof raw.trade_name === 'string' ? raw.trade_name : undefined,
    name: String(raw.name ?? raw.trade_name ?? 'Posto iShower'),
    address: String(raw.address ?? ''),
    distance: typeof raw.distance === 'number' ? raw.distance : 2.5,
    price,
    priceCents,
    isAvailable,
    lat: typeof raw.lat === 'number' ? raw.lat : -19.9333,
    lng: typeof raw.lng === 'number' ? raw.lng : -43.9711,
    operatingHours: String(raw.operating_hours ?? '24 Horas'),
    maxShowerMinutes: typeof raw.max_shower_minutes === 'number' ? raw.max_shower_minutes : 25,
    cleaningDuration: String(raw.cleaning_duration ?? '25 - 40 min'),
    availableTimeSlots: timeSlots,
    services,
  };
}

export function parseOrder(raw: Record<string, unknown>): Order {
  const rawStatus = String(raw.status ?? 'PENDING').toUpperCase();
  let status: OrderStatus = 'usado';
  if (rawStatus === 'PENDING' || rawStatus === 'ATIVO') {
    status = 'ativo';
  } else if (rawStatus === 'CANCELLED' || rawStatus === 'REVOKED' || rawStatus === 'CANCELADO') {
    status = 'cancelado';
  }

  const totalCents = typeof raw.total_amount_cents === 'number' ? raw.total_amount_cents : 1500;
  const totalPrice =
    typeof raw.total_price === 'number'
      ? raw.total_price
      : Number((totalCents / 100).toFixed(2));

  let extras: string[] = [];
  if (Array.isArray(raw.extras)) {
    extras = raw.extras.map((e) => String(e));
  } else if (Array.isArray(raw.items)) {
    extras = raw.items
      .map((it) => String(((it ?? {}) as Record<string, unknown>).service_name ?? ''))
      .filter(Boolean);
  }

  const id = String(raw.id ?? '');
  const textCode = String(raw.text_code ?? id);
  const rawQr = String(raw.qr_code_data ?? '');
  const qrCodeData =
    rawQr && rawQr.toUpperCase().startsWith('ISHOWER:')
      ? rawQr
      : id && textCode
        ? `ISHOWER:V1:${id}:${textCode}`
        : textCode;
  const stationObj = (raw.station ?? {}) as Record<string, unknown>;

  return {
    id,
    station: parseStation(stationObj),
    qrCodeData,
    textCode,
    date: raw.generated_at ? new Date(String(raw.generated_at)) : new Date(),
    extras,
    totalPrice,
    status,
    scheduledTime: raw.scheduled_time ? String(raw.scheduled_time) : 'Entrada Imediata',
    scheduledDate: null,
    driverName: raw.driver_name ? String(raw.driver_name) : undefined,
    driverEmail: raw.driver_email ? String(raw.driver_email) : undefined,
  };
}

export function extractVoucherCodeFromPayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.toUpperCase().startsWith('ISHOWER:')) {
    const parts = trimmed.split(':');
    const last = parts[parts.length - 1]?.trim();
    if (last) return last;
  }
  return trimmed;
}

export interface LoadRecordsFilter {
  q?: string;
  status?: string;
  active?: boolean;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  limit?: number;
  offset?: number;
}

function mapStatusToServer(raw?: string): string | undefined {
  switch (raw?.trim().toLowerCase()) {
    case 'ativo':
    case 'pending':
      return 'PENDING';
    case 'usado':
    case 'used':
      return 'USED';
    case 'cancelado':
    case 'cancelled':
    case 'revoked':
      return 'CANCELLED';
    default:
      return undefined;
  }
}

export async function loadRecords<K extends EntityId>(
  entity: K,
  filter?: LoadRecordsFilter,
): Promise<ResourceState<EntityRecords[K]>> {
  const baseEndpoint =
    entity === 'stations' ? `${API_BASE_URL}/stations` : `${API_BASE_URL}/vouchers`;
  const params = new URLSearchParams();
  if (filter?.q?.trim()) {
    params.set('q', filter.q.trim());
  }
  if (entity === 'stations') {
    if (filter?.active !== undefined) {
      params.set('active', String(filter.active));
    }
    if (filter?.lat !== undefined && filter?.lng !== undefined) {
      params.set('lat', String(filter.lat));
      params.set('lng', String(filter.lng));
      if (filter.radiusKm && filter.radiusKm > 0) {
        params.set('radius_km', String(filter.radiusKm));
      }
    }
  } else {
    const serverStatus = mapStatusToServer(filter?.status);
    if (serverStatus) {
      params.set('status', serverStatus);
    }
  }
  if (filter?.limit && filter.limit > 0) {
    params.set('limit', String(filter.limit));
  }
  if (filter?.offset && filter.offset > 0) {
    params.set('offset', String(filter.offset));
  }

  const qs = params.toString();
  const endpoint = qs ? `${baseEndpoint}?${qs}` : baseEndpoint;

  try {
    const response = await trackedFetch(endpoint, {
      headers: {
        Accept: 'application/json',
        ...getAuthHeaders(),
      },
    });

    if (response.status === 401) {
      return {
        status: 'error',
        message: 'Sua sessão expirou ou requer nova autenticação. Saia e entre novamente.',
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        message: 'Não foi possível carregar os registros neste momento.',
      };
    }

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) {
      return {
        status: 'error',
        message: 'Os dados recebidos estão em um formato inválido.',
      };
    }

    const session = getStoredSession();
    const scopedStationId = isStationManager(session) ? session?.stationId : undefined;

    if (entity === 'stations') {
      const stations = payload.map((item) => parseStation(item as Record<string, unknown>));
      const filtered = scopedStationId
        ? stations.filter((st) => st.id === scopedStationId)
        : stations;
      return { status: 'success', data: filtered as unknown as readonly EntityRecords[K][] };
    }

    const orders = payload.map((item) => parseOrder(item as Record<string, unknown>));
    const filteredOrders = scopedStationId
      ? orders.filter((o) => o.station.id === scopedStationId)
      : orders;
    return { status: 'success', data: filteredOrders as unknown as readonly EntityRecords[K][] };
  } catch {
    return {
      status: 'unavailable',
      reason: 'Não foi possível estabelecer conexão com o serviço de dados no momento.',
    };
  }
}

export async function validateVoucherByCode(code: string): Promise<Order> {
  const clean = code.trim();
  if (!clean) {
    throw new Error('Informe o código do pedido.');
  }

  const response = await trackedFetch(`${API_BASE_URL}/scan/voucher`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ code: clean }),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Código não encontrado.');
    }
    if (response.status === 403) {
      throw new Error(
        String(body.error ?? 'Você não possui permissão para validar pedidos de outro posto.'),
      );
    }
    if (response.status === 409) {
      throw new Error('Este pedido já foi validado e utilizado anteriormente.');
    }
    throw new Error(String(body.error ?? 'Falha ao validar o código informado.'));
  }

  const voucherData = (body.voucher ?? body) as Record<string, unknown>;
  return parseOrder(voucherData);
}

export async function cancelVoucherRecord(voucherId: string): Promise<Order> {
  const response = await trackedFetch(`${API_BASE_URL}/vouchers/${voucherId}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Não foi possível cancelar a reserva.'));
  }

  return parseOrder(body);
}

export async function toggleStationAvailability(
  stationId: string,
  active: boolean,
): Promise<Station> {
  const session = getStoredSession();
  if (isStationManager(session) && session?.stationId && session.stationId !== stationId) {
    throw new Error('Você só possui permissão para alterar o posto ao qual está vinculado.');
  }

  const response = await trackedFetch(`${API_BASE_URL}/stations/${stationId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ active }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    throw new Error(String(body.error ?? 'Não foi possível atualizar a disponibilidade do posto.'));
  }

  const data = (await response.json()) as Record<string, unknown>;
  return parseStation(data);
}

export async function deleteStationRecord(stationId: string): Promise<void> {
  const response = await trackedFetch(`${API_BASE_URL}/stations/${stationId}`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    throw new Error(String(body.error ?? 'Não foi possível excluir o posto.'));
  }
}

export interface CreateStationInput {
  cnpj: string;
  corporateName: string;
  tradeName: string;
  address: string;
  price: number;
  operatingHours: string;
  maxShowerMinutes?: number;
  cleaningDuration?: string;
  timeSlots?: string[];
  lat: number;
  lng: number;
  active?: boolean;
  services?: Array<{
    name: string;
    description: string;
    price: number;
  }>;
}

export async function createStationRecord(input: CreateStationInput): Promise<Station> {
  const response = await trackedFetch(`${API_BASE_URL}/stations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({
      cnpj: input.cnpj,
      corporate_name: input.corporateName,
      trade_name: input.tradeName,
      address: input.address,
      price_cents: Math.round(input.price * 100),
      operating_hours: input.operatingHours || '24 Horas',
      max_shower_minutes: input.maxShowerMinutes ?? 25,
      cleaning_duration: input.cleaningDuration || '25 - 40 min',
      time_slots: input.timeSlots,
      lat: input.lat,
      lng: input.lng,
      active: input.active ?? true,
      services: input.services?.map((s) => ({
        name: s.name,
        description: s.description,
        price_cents: Math.round(s.price * 100),
        active: true,
      })),
    }),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Falha ao cadastrar posto.'));
  }

  return parseStation(body);
}

export interface UpdateStationInput {
  cnpj?: string;
  corporateName?: string;
  tradeName?: string;
  address?: string;
  price?: number;
  operatingHours?: string;
  maxShowerMinutes?: number;
  cleaningDuration?: string;
  timeSlots?: string[];
  lat?: number;
  lng?: number;
  active?: boolean;
}

export async function updateStationRecord(
  stationId: string,
  input: UpdateStationInput,
): Promise<Station> {
  const payload: Record<string, unknown> = {};
  if (input.cnpj !== undefined) payload.cnpj = input.cnpj;
  if (input.corporateName !== undefined) payload.corporate_name = input.corporateName;
  if (input.tradeName !== undefined) payload.trade_name = input.tradeName;
  if (input.address !== undefined) payload.address = input.address;
  if (input.price !== undefined) payload.price_cents = Math.round(input.price * 100);
  if (input.operatingHours !== undefined) payload.operating_hours = input.operatingHours;
  if (input.maxShowerMinutes !== undefined) payload.max_shower_minutes = input.maxShowerMinutes;
  if (input.cleaningDuration !== undefined) payload.cleaning_duration = input.cleaningDuration;
  if (input.timeSlots !== undefined) payload.time_slots = input.timeSlots;
  if (input.lat !== undefined) payload.lat = input.lat;
  if (input.lng !== undefined) payload.lng = input.lng;
  if (input.active !== undefined) payload.active = input.active;

  const response = await trackedFetch(`${API_BASE_URL}/stations/${stationId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Não foi possível salvar as alterações do posto.'));
  }

  return parseStation(body);
}

export async function addStationService(
  stationId: string,
  input: { name: string; description: string; price: number; active?: boolean },
): Promise<StationServiceItem> {
  const response = await trackedFetch(`${API_BASE_URL}/stations/${stationId}/services`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({
      name: input.name,
      description: input.description,
      price_cents: Math.round(input.price * 100),
      active: input.active ?? true,
    }),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Não foi possível adicionar o serviço ao posto.'));
  }

  return parseServiceItem(body);
}

export async function updateStationServiceItem(
  stationId: string,
  serviceId: string,
  input: { name?: string; description?: string; price?: number; active?: boolean },
): Promise<StationServiceItem> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name;
  if (input.description !== undefined) payload.description = input.description;
  if (input.price !== undefined) payload.price_cents = Math.round(input.price * 100);
  if (input.active !== undefined) payload.active = input.active;

  const response = await trackedFetch(`${API_BASE_URL}/stations/${stationId}/services/${serviceId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Não foi possível atualizar o serviço.'));
  }

  return parseServiceItem(body);
}

export async function deleteStationServiceItem(
  stationId: string,
  serviceId: string,
): Promise<void> {
  const response = await trackedFetch(`${API_BASE_URL}/stations/${stationId}/services/${serviceId}`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    throw new Error(String(body.error ?? 'Não foi possível remover o serviço.'));
  }
}
