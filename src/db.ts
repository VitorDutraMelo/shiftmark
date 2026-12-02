import Dexie, { type Table } from 'dexie';

export type Role = 'admin' | 'worker';
export type PayType = 'hourly' | 'daily';
export type CalcMode = 'booked' | 'actual';
export type DiscountType = 'none' | 'percent' | 'fixed';
export type PunchType = 'in' | 'break_start' | 'break_end' | 'out';
export type InvoiceStatus = 'draft' | 'issued' | 'sent' | 'paid' | 'void';

export interface User {
  id: string;
  name: string;
  email: string;
  pwHash: string;
  pwSalt: string;
  role: Role;
  profession: string;
  phone: string;
  address: string;
  cscs: string;
  utr: string;
  emName: string;
  emPhone: string;
  bankName: string;
  accountName: string;
  sortCode: string;
  accountNumber: string;
  iban: string;
  taxNote: string;
  photo: string; // data URL (resized)
  color: string;
  active: boolean;
  defaultPayType: PayType;
  defaultRate: number;
  createdAt: string;
}

export interface Company {
  id: string;
  ownerId: string;
  name: string;
  address: string;
  email: string;
  phone: string;
  contact: string;
  notes: string;
  createdAt: string;
}

export interface Place {
  id: string;
  ownerId: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  createdAt: string;
}

export interface Service {
  id: string;
  groupId: string | null;
  userId: string;
  createdBy: string;
  companyId: string | null;
  companyName: string;
  companyAddress: string;
  profession: string;
  site: string;
  address: string;
  lat: number | null;
  lng: number | null;
  gpsRequired: boolean;
  radius: number;
  dates: string[];
  start: string;
  end: string;
  payType: PayType;
  rate: number;
  calcMode: CalcMode;
  paidBreak: boolean;
  overtime: boolean;
  overtimeMult: number;
  discountType: DiscountType;
  discountValue: number;
  autoInvoice: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Punch {
  id: string;
  serviceId: string;
  userId: string;
  date: string;
  type: PunchType;
  t: string;
  dist: number | null;
  lat: number | null;
  lng: number | null;
  acc: number | null;
  manual?: boolean; // typed in by the user, not clocked live
  createdAt: string;
}

export interface Expense {
  id: string;
  userId: string;
  serviceId: string | null;
  date: string;
  description: string;
  amount: number;
  createdAt: string;
}

export interface InvoiceLine {
  date: string;
  description: string;
  tin: string | null;
  tout: string | null;
  breakMin: number;
  qty: number; // hours or days
  unit: 'h' | 'day';
  rate: number;
  amount: number;
}

/** Everything printed on the invoice is frozen here once issued. */
export interface InvoiceSnapshot {
  worker: { name: string; address: string; email: string; phone: string; profession: string; cscs: string; utr: string };
  company: { name: string; address: string; email: string };
  bank: { bankName: string; accountName: string; sortCode: string; accountNumber: string; iban: string };
  site: string;
  siteAddress: string;
  service: string;
  periodFrom: string;
  periodTo: string;
  lines: InvoiceLine[];
  expenses: { date: string; description: string; amount: number }[];
  missed: number;
  gross: number;
  discountLabel: string;
  discount: number;
  expensesTotal: number;
  total: number;
  notes: string;
  taxInfo: string;
}

export interface Invoice {
  id: string;
  number: string; // '' while draft
  userId: string;
  serviceIds: string[];
  kind: 'service' | 'week' | 'month' | 'custom';
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  snap: InvoiceSnapshot;
  createdAt: string;
  issuedAt: string | null;
  sentAt: string | null;
  paidAt: string | null;
  autoKey: string | null; // prevents duplicate auto-invoices for a service
}

export interface Payment {
  id: string;
  invoiceId: string | null;
  userId: string;
  date: string;
  amount: number;
  method: string;
  note: string;
  createdAt: string;
}

export interface Meta { key: string; value: unknown }

export class ShiftDB extends Dexie {
  users!: Table<User, string>;
  companies!: Table<Company, string>;
  places!: Table<Place, string>;
  services!: Table<Service, string>;
  punches!: Table<Punch, string>;
  expenses!: Table<Expense, string>;
  invoices!: Table<Invoice, string>;
  payments!: Table<Payment, string>;
  meta!: Table<Meta, string>;

  constructor(name = 'shiftmark') {
    super(name);
    // Schema v1. Future changes MUST add .version(n+1) with an .upgrade() that keeps data.
    this.version(1).stores({
      users: 'id, &email, role',
      companies: 'id, ownerId, name',
      places: 'id, ownerId',
      services: 'id, userId, groupId, companyId, *dates',
      punches: 'id, serviceId, userId, date, [serviceId+date], t',
      expenses: 'id, userId, serviceId, date',
      invoices: 'id, userId, status, number, autoKey, createdAt',
      payments: 'id, invoiceId, userId, date',
      meta: 'key',
    });
  }
}

export const SCHEMA_VERSION = 1;
export const db = new ShiftDB();

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16);
export const nowIso = () => new Date().toISOString();

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const r = await db.meta.get(key);
  return r ? (r.value as T) : fallback;
}
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });

/** Ask the browser not to evict our data. */
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch { /* ignore */ }
  return null;
}

export async function storageInfo() {
  try {
    const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
    const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    return { persisted, usage: est?.usage ?? null, quota: est?.quota ?? null };
  } catch {
    return { persisted: null, usage: null, quota: null };
  }
}

export const COLORS = ['#8b6cf0', '#f08bb4', '#5cc6a7', '#f2a65a', '#5aa9ff', '#e8c547', '#c58cff'];

/** Password hashing for the local profile lock (PBKDF2-SHA256). Not a server-side auth system. */
export async function hashPassword(pw: string, saltHex?: string) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 120000 }, key, 256);
  return { hash: bytesToHex(new Uint8Array(bits)), salt: bytesToHex(salt) };
}
export const bytesToHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const hexToBytes = (h: string) => new Uint8Array((h.match(/.{2}/g) || []).map((x) => parseInt(x, 16)));
