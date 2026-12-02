// Guards real users' data: a database written by v1.0.0 must open untouched in every later version.
import 'fake-indexeddb/auto';
import { it, expect, beforeEach } from 'vitest';
import Dexie from 'dexie';
import { readFileSync, readdirSync } from 'node:fs';
import { db } from '../src/db';
import { dayInfo } from '../src/calc';
import { recordPunch, issueInvoice, createDraft } from '../src/actions';
import { snapshot, parseBackup, restoreBackup } from '../src/backup';
import { todayStr } from '../src/time';

(globalThis as any).document = { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } };
(globalThis as any).URL.createObjectURL = () => 'blob:x';

// Frozen copy of the v1.0.0 schema. Never edit.
const V1 = {
  users: 'id, &email, role', companies: 'id, ownerId, name', places: 'id, ownerId', services: 'id, userId, groupId, companyId, *dates',
  punches: 'id, serviceId, userId, date, [serviceId+date], t', expenses: 'id, userId, serviceId, date', invoices: 'id, userId, status, number, autoKey, createdAt',
  payments: 'id, invoiceId, userId, date', meta: 'key',
};
const T = todayStr(), now = new Date().toISOString();
const svc = (id: string, dates: string[], x = {}) => ({ id, groupId: null, userId: 'u1', createdBy: 'u1', companyId: 'c1', companyName: 'Acme', companyAddress: '', profession: 'Fitter', site: 'Site', address: '', lat: null, lng: null, gpsRequired: false, radius: 200, dates, start: '08:00', end: '17:00', payType: 'hourly', rate: 18, calcMode: 'actual', paidBreak: false, overtime: false, overtimeMult: 1.5, discountType: 'percent', discountValue: 20, autoInvoice: true, notes: '', createdAt: now, updatedAt: now, ...x });
const p = (id: string, s: string, date: string, type: string, t: string) => ({ id, serviceId: s, userId: 'u1', date, type, t, dist: 12, lat: 51.5, lng: -0.1, acc: 8, createdAt: t });
const snap = { worker: { name: 'Alex', address: '', email: '', phone: '', profession: '', cscs: '', utr: '' }, company: { name: 'Acme', address: '', email: '' }, bank: {}, lines: [], expenses: [], gross: 144, discount: 28.8, expensesTotal: 0, total: 115.2 };
const DATA: Record<string, any[]> = {
  users: [{ id: 'u1', name: 'Alex', email: 'a@x.uk', pwHash: 'h', pwSalt: 's', role: 'admin', photo: 'data:image/png;base64,AAAA', color: '#8b6cf0', sortCode: '00-00-00', accountNumber: '00000000', active: true }],
  companies: [{ id: 'c1', ownerId: 'u1', name: 'Acme' }], places: [{ id: 'p1', ownerId: 'u1', name: 'Site' }],
  services: [svc('s1', ['2026-03-02']), svc('s2', [T], { payType: 'daily', rate: 150 })],
  punches: [p('a', 's1', '2026-03-02', 'in', '2026-03-02T08:00:00.000Z'), p('b', 's1', '2026-03-02', 'out', '2026-03-02T16:00:00.000Z'), p('live', 's2', T, 'in', new Date(Date.now() - 600000).toISOString())],
  expenses: [{ id: 'e1', userId: 'u1', serviceId: null, date: '2026-03-02', description: 'Parking', amount: 5 }],
  invoices: [{ id: 'i1', number: 'INV-0041', userId: 'u1', serviceIds: ['s1'], kind: 'service', status: 'paid', issueDate: '2026-03-03', dueDate: '2026-03-17', snap, createdAt: now, issuedAt: now, sentAt: null, paidAt: now, autoKey: null }],
  payments: [{ id: 'pay', invoiceId: 'i1', userId: 'u1', date: '2026-03-04', amount: 115.2 }],
  meta: [{ key: 'invoicePrefix', value: 'INV-' }, { key: 'invoiceSeq', value: 41 }],
};
const dump = async () => Object.fromEntries(await Promise.all(Object.keys(V1).map(async (t) => [t, await db.table(t).toArray()])));

beforeEach(async () => {
  db.close(); await Dexie.delete('shiftmark');
  const old = new Dexie('shiftmark'); old.version(1).stores(V1); await old.open();
  for (const t in DATA) await old.table(t).bulkAdd(structuredClone(DATA[t]));
  old.close(); await db.open();
});

it('opens a v1 database with every record and id identical', async () => {
  expect(await dump()).toEqual(DATA);
  db.close(); await db.open();
  expect(await dump()).toEqual(DATA);
});
it('a shift in progress before the update can be finished after it', async () => {
  const s = (await db.services.get('s2'))!;
  const i = dayInfo(s, T, await db.punches.toArray());
  expect(i.state).toBe('working');
  expect(i.workedMin!).toBeGreaterThan(9.9);
  await recordPunch('s2', 'u1', 'out', null, null);
  expect(dayInfo(s, T, await db.punches.toArray())).toMatchObject({ state: 'done', tin: DATA.punches[2].t, amount: 150 });
});
it('invoice numbering continues and issued invoices do not change', async () => {
  const d = await createDraft({ userId: 'u1', kind: 'service', serviceIds: ['s1'], from: '2026-03-02', to: '2026-03-02', companyName: 'Acme', companyAddress: '', companyEmail: '', notes: '', taxInfo: '', dueDays: 14 });
  expect(d.snap.total).toBe(115.2);
  expect((await issueInvoice(d.id)).number).toBe('INV-0042');
  expect(await db.invoices.get('i1')).toEqual(DATA.invoices[0]);
});
it('a v1 backup restores exactly', async () => {
  const f = await parseBackup(JSON.stringify(await snapshot()));
  await db.punches.clear();
  await restoreBackup(f);
  const d = await dump(); d.meta = d.meta.filter((m: any) => m.key !== 'lastRestoreAt');
  expect(d).toEqual(DATA);
});
it('storage names are unchanged and nothing wipes storage', () => {
  const files = ['src', 'src/screens'].flatMap((d) => readdirSync(d).filter((f) => /tsx?$/.test(f)).map((f) => readFileSync(d + '/' + f, 'utf8')));
  const src = files.join('\n');
  expect(src).not.toMatch(/localStorage\.clear|deleteDatabase|Dexie\.delete|\bdb\.delete\(/);
  expect(readFileSync('src/db.ts', 'utf8')).toContain("constructor(name = 'shiftmark')");
  expect(src).toContain("const KEY = 'shiftmark.session'");
  expect(src).toContain("localStorage.getItem('shiftmark.lang')");
  expect(readFileSync('public/sw.js', 'utf8')).not.toMatch(/indexedDB\.|localStorage/);
  const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  expect([m.id, m.start_url, m.scope]).toEqual(['./', './#/home', './']);
});
