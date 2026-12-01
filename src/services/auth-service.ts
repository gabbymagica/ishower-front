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

export interface StaffUsersFilter {
  role?: 'ALL' | UserRole;
  q?: string;
  limit?: number;
  offset?: number;
}

export async function listStaffUsers(filter?: StaffUsersFilter): Promise<StaffUser[]> {
  const params = new URLSearchParams();
  if (filter?.role && filter.role !== 'ALL') {
    params.set('role', filter.role);
  }
  if (filter?.q?.trim()) {
    params.set('q', filter.q.trim());
  }
  if (filter?.limit && filter.limit > 0) {
    params.set('limit', String(filter.limit));
  }
  if (filter?.offset && filter.offset > 0) {
    params.set('offset', String(filter.offset));
  }
  const qs = params.toString();
  const url = qs ? `${API_BASE_URL}/users?${qs}` : `${API_BASE_URL}/users`;

  const response = await trackedFetch(url, {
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
