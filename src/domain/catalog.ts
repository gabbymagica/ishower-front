import type { AuthSession, EntityDefinition, EntityId, PageId, UserRole } from '../types/domain.ts';

export const entities: Record<EntityId, EntityDefinition> = {
  stations: {
    id: 'stations',
    label: 'Postos',
    description:
      'Cadastre e edite postos credenciados, ajuste preços de banho, configure serviços adicionais e gerencie os horários de atendimento.',
  },
  orders: {
    id: 'orders',
    label: 'Pedidos',
    description:
      'Acompanhe as reservas de banho realizadas pelos motoristas, confira os adicionais contratados e valide códigos ou QR Codes.',
  },
};

export interface NavItem {
  id: PageId;
  label: string;
  adminOnly?: boolean;
  allowedRoles: readonly UserRole[];
}

export const navigation: readonly NavItem[] = [
  {
    id: 'overview',
    label: 'Visão geral',
    allowedRoles: ['SUPER_ADMIN', 'PARTNER_MANAGER', 'PARTNER_OPERATOR'],
  },
  {
    id: 'stations',
    label: 'Postos',
    allowedRoles: ['SUPER_ADMIN', 'PARTNER_MANAGER'],
  },
  {
    id: 'orders',
    label: 'Pedidos',
    allowedRoles: ['SUPER_ADMIN', 'PARTNER_MANAGER', 'PARTNER_OPERATOR'],
  },
  {
    id: 'schedules',
    label: 'Horários',
    allowedRoles: ['SUPER_ADMIN', 'PARTNER_MANAGER'],
  },
  {
    id: 'users',
    label: 'Usuários',
    adminOnly: true,
    allowedRoles: ['SUPER_ADMIN'],
  },
];

export function canAccessPage(page: PageId, session: AuthSession | null): boolean {
  if (!session) return false;
  const item = navigation.find((nav) => nav.id === page);
  if (!item) return false;
  return item.allowedRoles.includes(session.role);
}

export function pageFromHash(hash: string): PageId {
  const candidate = hash.replace(/^#\/?/, '');
  return navigation.find(({ id }) => id === candidate)?.id ?? 'overview';
}
