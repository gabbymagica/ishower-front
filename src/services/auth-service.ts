import type { AuthSession, StaffUser, UserRole } from '../types/domain.ts';
import { API_BASE_URL } from './api-config.ts';
import { trackedFetch } from './backend-status.ts';

const SESSION_KEY = 'ishower_admin_session_v1';

let memorySession: AuthSession | null = null;

export function getStoredSession(): AuthSession | null {
  if (memorySession) return memorySession;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed || !parsed.email || !parsed.role || !parsed.token || parsed.token.startsWith('offline-')) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    memorySession = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession | null): void {
  memorySession = session;
  if (typeof localStorage === 'undefined') return;
  try {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function logoutAdminPortal(): void {
  saveSession(null);
}

export function getAuthHeaders(): Record<string, string> {
  const session = getStoredSession();
  if (!session?.token || session.token.startsWith('offline-')) {
    return {};
  }
  return {
    Authorization: `Bearer ${session.token}`,
  };
}

export function isSuperAdmin(session: AuthSession | null): boolean {
  return session?.role === 'SUPER_ADMIN';
}

export function isStationOperator(session: AuthSession | null): boolean {
  return session?.role === 'PARTNER_OPERATOR';
}

export function isStationManager(session: AuthSession | null): boolean {
  return session?.role === 'PARTNER_MANAGER' || session?.role === 'PARTNER_OPERATOR';
}

export function canManageStations(session: AuthSession | null): boolean {
  return session?.role === 'SUPER_ADMIN' || session?.role === 'PARTNER_MANAGER';
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Administrador Geral';
    case 'PARTNER_MANAGER':
      return 'Gerente de Posto';
    case 'PARTNER_OPERATOR':
      return 'Operador de Posto';
    case 'DRIVER':
      return 'Motorista (Cliente)';
  }
}

export function formatTopbarRoleBadge(session: AuthSession): string {
  if (session.role === 'SUPER_ADMIN') return 'Administrador Geral';
  if (session.role === 'PARTNER_OPERATOR') {
    return `Operador · ${session.stationName || 'Posto'}`;
  }
  return `Gerente · ${session.stationName || 'Posto'}`;
}

function parsePartnerAuthSession(body: Record<string, unknown>, fallbackEmail: string): AuthSession {
  const role = String(body.role ?? 'DRIVER') as UserRole;
  if (role === 'DRIVER') {
    throw new Error(
      'Contas de motorista possuem acesso apenas ao aplicativo mobile. Utilize ou cadastre uma conta de Gerente, Operador ou Administrador.',
    );
  }

  return {
    token: String(body.token ?? ''),
    userId: String(body.user_id ?? ''),
    name: String(body.name ?? fallbackEmail),
    email: String(body.email ?? fallbackEmail),
    role,
    stationId: body.station_id ? String(body.station_id) : undefined,
    stationName: body.station_name ? String(body.station_name) : undefined,
  };
}

export async function loginAdminPortal(email: string, password: string): Promise<AuthSession> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPassword = password.trim();

  if (!cleanEmail || !cleanPassword) {
    throw new Error('Informe o e-mail e a senha.');
  }

  let response: Response;
  try {
    response = await trackedFetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password: cleanPassword }),
    });
  } catch {
    throw new Error(
      'Back-end indisponível no momento. Aguarde alguns segundos enquanto o servidor inicia e tente novamente.',
    );
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('E-mail ou senha inválidos.');
    }
    throw new Error(String(body.error ?? 'Falha ao autenticar usuário.'));
  }

  const session = parsePartnerAuthSession(body, cleanEmail);
  saveSession(session);
  return session;
}

export interface PartnerSignupInput {
  name: string;
  email: string;
  password: string;
  role: 'SUPER_ADMIN' | 'PARTNER_MANAGER' | 'PARTNER_OPERATOR';
  stationId?: string;
  createStation?: boolean;
  newStation?: {
    tradeName: string;
    address: string;
    cnpj?: string;
    corporateName?: string;
    price?: number;
    operatingHours?: string;
  };
}

export async function registerPartnerPortal(input: PartnerSignupInput): Promise<AuthSession> {
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPassword = input.password.trim();

  if (!cleanName || !cleanEmail || !cleanPassword) {
    throw new Error('Preencha nome completo, e-mail e senha.');
  }
  if (cleanPassword.length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }
  if ((input.role === 'PARTNER_MANAGER' || input.role === 'PARTNER_OPERATOR') && !input.createStation && !input.stationId) {
    throw new Error('Selecione um posto credenciado para vincular à conta.');
  }
  if (input.createStation && (!input.newStation?.tradeName.trim() || !input.newStation?.address.trim())) {
    throw new Error('Informe o nome e o endereço do novo posto.');
  }

  const payload: Record<string, unknown> = {
    name: cleanName,
    email: cleanEmail,
    password: cleanPassword,
    role: input.role,
    station_id: input.createStation ? undefined : input.stationId,
    create_station: Boolean(input.createStation && input.role === 'PARTNER_MANAGER'),
    new_station:
      input.createStation && input.role === 'PARTNER_MANAGER' && input.newStation
        ? {
            trade_name: input.newStation.tradeName.trim(),
            corporate_name: input.newStation.corporateName?.trim() || input.newStation.tradeName.trim(),
            cnpj: input.newStation.cnpj?.trim() || undefined,
            address: input.newStation.address.trim(),
            price_cents: Math.round((input.newStation.price ?? 15) * 100),
            operating_hours: input.newStation.operatingHours?.trim() || '24 Horas',
          }
        : undefined,
  };

  let response: Response;
  try {
    response = await trackedFetch(`${API_BASE_URL}/auth/partner/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Back-end indisponível no momento. Aguarde o servidor iniciar para concluir o cadastro.',
    );
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    if (response.status === 409) {
      throw new Error('Este e-mail ou CNPJ já está cadastrado.');
    }
    throw new Error(String(body.error ?? 'Não foi possível criar a conta no momento.'));
  }

  const session = parsePartnerAuthSession(body, cleanEmail);
  saveSession(session);
  return session;
}

export async function fetchPublicStationsForSignup(): Promise<
  Array<{ id: string; name: string; address: string }>
> {
  const response = await trackedFetch(`${API_BASE_URL}/stations`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error('Não foi possível carregar os postos credenciados.');
  }
  const data = (await response.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(data)) return [];
  return data.map((st) => ({
    id: String(st.id ?? ''),
    name: String(st.trade_name ?? st.name ?? 'Posto credenciado'),
    address: String(st.address ?? ''),
  }));
}

export async function listStaffUsers(): Promise<StaffUser[]> {
  const response = await trackedFetch(`${API_BASE_URL}/users`, {
    headers: {
      Accept: 'application/json',
      ...getAuthHeaders(),
    },
  });

  if (!response.ok) {
    throw new Error('Não foi possível carregar a lista de usuários.');
  }

  const data = (await response.json()) as Array<Record<string, unknown>>;
  return data.map((u) => ({
    id: String(u.id ?? ''),
    name: String(u.name ?? ''),
    email: String(u.email ?? ''),
    role: String(u.role ?? 'DRIVER') as UserRole,
    active: typeof u.active === 'boolean' ? u.active : true,
    stationId: u.station_id ? String(u.station_id) : undefined,
    stationName: u.station_name ? String(u.station_name) : undefined,
  }));
}

export async function createStaffUser(input: {
  name: string;
  email: string;
  password: string;
  role: 'SUPER_ADMIN' | 'PARTNER_MANAGER' | 'PARTNER_OPERATOR';
  stationId?: string;
}): Promise<StaffUser> {
  const needsStation = input.role === 'PARTNER_MANAGER' || input.role === 'PARTNER_OPERATOR';
  const response = await trackedFetch(`${API_BASE_URL}/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      name: input.name,
      email: input.email,
      password: input.password,
      role: input.role,
      station_id: needsStation ? input.stationId : undefined,
    }),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Falha ao cadastrar usuário.'));
  }

  return {
    id: String(body.id ?? ''),
    name: String(body.name ?? input.name),
    email: String(body.email ?? input.email),
    role: String(body.role ?? input.role) as UserRole,
    active: true,
    stationId: body.station_id ? String(body.station_id) : undefined,
    stationName: body.station_name ? String(body.station_name) : undefined,
  };
}

export async function updateStaffUser(
  userId: string,
  input: {
    name?: string;
    role?: UserRole;
    stationId?: string;
    active?: boolean;
    password?: string;
  },
): Promise<StaffUser> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name;
  if (input.role !== undefined) payload.role = input.role;
  if (input.stationId !== undefined) payload.station_id = input.stationId;
  if (input.active !== undefined) payload.active = input.active;
  if (input.password !== undefined && input.password.trim()) {
    payload.password = input.password.trim();
  }

  const response = await trackedFetch(`${API_BASE_URL}/users/${userId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(String(body.error ?? 'Não foi possível atualizar o usuário.'));
  }

  return {
    id: String(body.id ?? userId),
    name: String(body.name ?? ''),
    email: String(body.email ?? ''),
    role: String(body.role ?? 'DRIVER') as UserRole,
    active: typeof body.active === 'boolean' ? body.active : true,
    stationId: body.station_id ? String(body.station_id) : undefined,
    stationName: body.station_name ? String(body.station_name) : undefined,
  };
}
