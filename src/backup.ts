import Dexie, { type Table } from 'dexie';
import { db, SCHEMA_VERSION, setMeta, getMeta, bytesToHex, hexToBytes } from './db';
import { dayInfo } from './calc';
import { fmtDS, fmtT, todayStr } from './time';

export const TABLES = ['users', 'companies', 'places', 'services', 'punches', 'expenses', 'invoices', 'payments', 'meta'] as const;
type TableName = (typeof TABLES)[number];
const REQUIRED: Record<TableName, string[]> = {
  users: ['id', 'name', 'email'],
  companies: ['id', 'name'],
  places: ['id', 'name'],
  services: ['id', 'userId', 'dates', 'start', 'end', 'rate'],
  punches: ['id', 'serviceId', 'userId', 'date', 'type', 't'],
  expenses: ['id', 'userId', 'date', 'amount'],
  invoices: ['id', 'userId', 'status', 'snap'],
  payments: ['id', 'userId', 'amount'],
  meta: ['key'],
};

export interface BackupFile {
  app: 'ShiftMark';
  format: 1;
  schema: number;
  exportedAt: string;
  checksum: string;
  counts: Record<string, number>;
  data: Record<TableName, unknown[]>;
}
interface EncryptedFile { app: 'ShiftMark'; format: 1; encrypted: true; kdf: { salt: string; iterations: number }; iv: string; ciphertext: string }

async function sha256(s: string) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}

export async function snapshot(): Promise<BackupFile> {
  const data = {} as Record<TableName, unknown[]>;
  await db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) data[t] = await db.table(t).toArray();
  });
  const counts: Record<string, number> = {};
  for (const t of TABLES) counts[t] = data[t].length;
  return { app: 'ShiftMark', format: 1, schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), checksum: await sha256(JSON.stringify(data)), counts, data };
}

async function deriveKey(pw: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function encrypt(json: string, pw: string): Promise<EncryptedFile> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 250000;
  const key = await deriveKey(pw, salt, iterations);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json)));
  return { app: 'ShiftMark', format: 1, encrypted: true, kdf: { salt: bytesToHex(salt), iterations }, iv: bytesToHex(iv), ciphertext: b64(ct) };
}
export async function decrypt(f: EncryptedFile, pw: string) {
  const key = await deriveKey(pw, hexToBytes(f.kdf.salt), f.kdf.iterations);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBytes(f.iv) as BufferSource }, key, unb64(f.ciphertext) as BufferSource);
    return new TextDecoder().decode(pt);
  } catch {
    throw new Error('Wrong password or damaged file.');
  }
}

export async function exportBackup(password: string | null) {
  const snap = await snapshot();
  const json = JSON.stringify(snap);
  const body = password ? JSON.stringify(await encrypt(json, password)) : json;
  const stamp = todayStr();
  download(new Blob([body], { type: 'application/json' }), `shiftmark-backup-${stamp}${password ? '-encrypted' : ''}.json`);
  await setMeta('lastBackupAt', new Date().toISOString());
  return snap.counts;
}

export function isEncrypted(o: unknown): o is EncryptedFile {
  return !!o && typeof o === 'object' && (o as EncryptedFile).encrypted === true;
}

/** Parses and fully validates a backup. Throws with a readable message; never touches the database. */
export async function parseBackup(text: string, password?: string): Promise<BackupFile> {
  let o: unknown;
  try { o = JSON.parse(text); } catch { throw new Error('This is not a valid backup file (not JSON).'); }
  if (isEncrypted(o)) {
    if (!password) throw new Error('PASSWORD_REQUIRED');
    o = JSON.parse(await decrypt(o, password));
  }
  const f = o as BackupFile;
  if (!f || f.app !== 'ShiftMark' || f.format !== 1 || typeof f.data !== 'object') throw new Error('This file is not a ShiftMark backup.');
  if (typeof f.schema !== 'number' || f.schema > SCHEMA_VERSION) throw new Error('This backup comes from a newer version of ShiftMark. Update the app first.');
  for (const t of TABLES) {
    const rows = f.data[t];
    if (!Array.isArray(rows)) throw new Error(`Backup is missing the “${t}” table.`);
    for (const r of rows) {
      if (!r || typeof r !== 'object') throw new Error(`Damaged record in “${t}”.`);
      for (const k of REQUIRED[t]) if (!(k in (r as object))) throw new Error(`Damaged record in “${t}” (missing ${k}).`);
    }
    const ids = new Set(rows.map((r) => (r as { id?: string; key?: string }).id ?? (r as { key: string }).key));
    if (ids.size !== rows.length) throw new Error(`Duplicate records in “${t}”.`);
  }
  if ((await sha256(JSON.stringify(f.data))) !== f.checksum) throw new Error('Checksum mismatch: the file was changed or is incomplete.');
  return f;
}

/** Separate database so a restore can always be undone, even if the download was blocked. */
const safetyDb = new Dexie('shiftmark-safety') as Dexie & { copies: Table<{ id: string; snap: BackupFile }, string> };
safetyDb.version(1).stores({ copies: 'id' });
export const getSafetyCopy = async () => (await safetyDb.copies.get('last'))?.snap ?? null;

/** Replaces all data with the backup, after saving a safety copy of the current state. Atomic. */
export async function restoreBackup(f: BackupFile) {
  const safety = await snapshot();
  const hasData = safety.counts.users > 0 || safety.counts.punches > 0;
  if (hasData) download(new Blob([JSON.stringify(safety)], { type: 'application/json' }), `shiftmark-before-restore-${todayStr()}.json`);
  if (hasData) await safetyDb.copies.put({ id: 'last', snap: safety }); // must succeed before anything is replaced
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) await db.table(t).clear();
    for (const t of TABLES) await db.table(t).bulkAdd(f.data[t] as never[]);
  });
  await setMeta('lastRestoreAt', new Date().toISOString());
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const toCSV = (rows: unknown[][]) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

export async function exportTimesheetCSV(userId: string | null) {
  const [services, punches, users] = await Promise.all([db.services.toArray(), db.punches.toArray(), db.users.toArray()]);
  const rows: unknown[][] = [['Date', 'Worker', 'Company', 'Service', 'Site', 'Address', 'Check in', 'Check out', 'Break (min)', 'Paid hours', 'Overtime hours', 'Pay type', 'Rate (GBP)', 'Amount (GBP)']];
  const list = services.filter((s) => !userId || s.userId === userId);
  const out: { d: string; r: unknown[] }[] = [];
  for (const s of list) {
    const u = users.find((x) => x.id === s.userId);
    for (const d of s.dates) {
      const i = dayInfo(s, d, punches);
      if (i.state === 'none') continue;
      out.push({ d, r: [fmtDS(d), u?.name, s.companyName, s.profession, s.site, s.address, i.tin ? fmtT(i.tin) : '', i.tout ? fmtT(i.tout) : '', i.breakMin, (i.paidMin / 60).toFixed(2), (i.otMin / 60).toFixed(2), s.payType, s.rate.toFixed(2), i.amount.toFixed(2)] });
    }
  }
  out.sort((a, b) => (a.d < b.d ? -1 : 1));
  rows.push(...out.map((x) => x.r));
  download(new Blob([toCSV(rows)], { type: 'text/csv' }), `shiftmark-timesheet-${todayStr()}.csv`);
}

export async function exportInvoicesCSV(userId: string | null) {
  const invs = (await db.invoices.toArray()).filter((i) => i.status !== 'draft' && (!userId || i.userId === userId));
  const pays = await db.payments.toArray();
  const rows: unknown[][] = [['Number', 'Issue date', 'Due date', 'Status', 'Worker', 'Company', 'Period from', 'Period to', 'Gross', 'Discounts', 'Expenses', 'Total', 'Received', 'Outstanding']];
  invs.sort((a, b) => (a.number < b.number ? -1 : 1));
  for (const i of invs) {
    const rec = pays.filter((p) => p.invoiceId === i.id).reduce((a, p) => a + p.amount, 0);
    const received = i.status === 'paid' ? Math.max(rec, i.snap.total) : rec;
    rows.push([i.number, fmtDS(i.issueDate), fmtDS(i.dueDate), i.status, i.snap.worker.name, i.snap.company.name, fmtDS(i.snap.periodFrom), fmtDS(i.snap.periodTo), i.snap.gross.toFixed(2), i.snap.discount.toFixed(2), i.snap.expensesTotal.toFixed(2), i.snap.total.toFixed(2), received.toFixed(2), Math.max(0, i.snap.total - received).toFixed(2)]);
  }
  download(new Blob([toCSV(rows)], { type: 'text/csv' }), `shiftmark-invoices-${todayStr()}.csv`);
}

export async function backupDue() {
  const last = await getMeta<string | null>('lastBackupAt', null);
  const hasData = (await db.punches.count()) > 0 || (await db.invoices.count()) > 0;
  if (!hasData) return false;
  if (!last) return true;
  return Date.now() - +new Date(last) > 7 * 86400000;
}
