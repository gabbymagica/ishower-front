export interface StationServiceItem {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  price: number;
  active: boolean;
}

export interface Station {
  id: string;
  cnpj?: string;
  corporateName?: string;
  tradeName?: string;
  name: string;
  address: string;
  distance: number;
  price: number;
  priceCents?: number;
  isAvailable: boolean;
  lat: number;
  lng: number;
  operatingHours: string;
  maxShowerMinutes: number;
  cleaningDuration: string;
  availableTimeSlots: string[];
  services: StationServiceItem[];
}

export type OrderStatus = 'ativo' | 'usado' | 'cancelado';

export interface Order {
  id: string;
  station: Station;
  qrCodeData: string;
  textCode: string;
  date: Date;
  extras: string[];
  totalPrice: number;
  status: OrderStatus;
  scheduledTime: string | null;
  scheduledDate: Date | null;
  driverName?: string;
  driverEmail?: string;
}

export type UserRole = 'SUPER_ADMIN' | 'PARTNER_MANAGER' | 'PARTNER_OPERATOR' | 'DRIVER';

export interface AuthSession {
  token: string;
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  stationId?: string;
  stationName?: string;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  stationId?: string;
  stationName?: string;
}

export type EntityId = 'stations' | 'orders';
export type PageId = 'overview' | EntityId | 'schedules' | 'users';

export interface EntityDefinition {
  id: EntityId;
  label: string;
  description: string;
}
