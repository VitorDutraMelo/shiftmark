import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import Dexie from 'dexie';
import { db, uid, nowIso, type Service, type Punch, type User } from '../src/db';
import { dayInfo, summarise, clashes, invoiceLines } from '../src/calc';
import { at, todayStr, addDays, weekStart, ymd } from '../src/time';
import { recordPunch, createDraft, issueInvoice, updateDraft, recordPayment, saveServices, deleteService, deleteGroup, setManualDay, alreadyInvoiced, autoDraftForService } from '../src/actions';
import { snapshot, encrypt, parseBackup, restoreBackup, getSafetyCopy } from '../src/backup';

// minimal DOM stubs for download()
(globalThis as any).document = { createElement: () => ({ click() {}, remove() {}, set href(_v: string) {}, get href() { return ''; } }), body: { appendChild() {} } };
(globalThis as any).URL.createObjectURL = () => 'blob:x';
(globalThis as any).URL.revokeObjectURL = () => {};

const D = '2026-03-02'; // a Monday (GMT)
const iso = (date: string, hhmm: string) => at(date, hhmm).toISOString();
function svc(p: Partial<Service> = {}): Service {
  return {
    id: uid(), groupId: null, userId: 'u1', createdBy: 'u1', companyId: null, companyName: 'Acme Ltd', companyAddress: '1 Road', profession: 'Carpenter',
    site: 'Holborn', address: 'High Holborn', lat: 51.5, lng: -0.12, gpsRequired: false, radius: 200, dates: [D], start: '08:00', end: '17:00',
    payType: 'hourly', rate: 20, calcMode: 'actual', paidBreak: false, overtime: false, overtimeMult: 1.5, discountType: 'none', discountValue: 0,
    autoInvoice: true, notes: '', createdAt: nowIso(), updatedAt: nowIso(), ...p,
  };
}
const P = (s: Service, type: Punch['type'], hhmm: string, date = D): Punch => ({ id: uid(), serviceId: s.id, userId: s.userId, date, type, t: iso(date, hhmm), dist: 10, lat: null, lng: null, acc: null, createdAt: nowIso() });
const user = (id = 'u1'): User => ({ id, name: 'Jo Bloggs', email: id + '@x.uk', pwHash: '', pwSalt: '', role: 'admin', profession: 'Carpenter', phone: '', address: '2 Lane', cscs: '123', utr: '9', emName: '', emPhone: '', bankName: 'Monzo', accountName: 'Jo', sortCode: '04-00-04', accountNumber: '12345678', iban: '', taxNote: 'Not VAT registered', photo: '', color: '#000', active: true, defaultPayType: 'hourly', defaultRate: 0, createdAt: nowIso() });

beforeEach(async () => { await db.delete(); await db.open(); });

describe('time', () => {
  it('handles BST when converting London wall time', () => {
    expect(at('2026-07-01', '08:00').toISOString()).toBe('2026-07-01T07:00:00.000Z');
    expect(at('2026-01-15', '08:00').toISOString()).toBe('2026-01-15T08:00:00.000Z');
    expect(weekStart('2026-03-08')).toBe('2026-03-02');
    expect(ymd(new Date('2026-07-01T23:30:00Z'))).toBe('2026-07-02');
  });
});

describe('pay rules', () => {
  it('actual time minus unpaid break', () => {
    const s = svc();
    const i = dayInfo(s, D, [P(s, 'in', '08:00'), P(s, 'break_start', '12:00'), P(s, 'break_end', '12:30'), P(s, 'out', '17:00')]);
    expect(i.state).toBe('done');
    expect(i.paidMin).toBe(510);
    expect(i.amount).toBe(170);
  });
  it('original rule: booked window only, breaks paid', () => {
    const s = svc({ calcMode: 'booked', paidBreak: true });
    const i = dayInfo(s, D, [P(s, 'in', '07:40'), P(s, 'break_start', '12:00'), P(s, 'break_end', '12:30'), P(s, 'out', '17:20')]);
    expect(i.paidMin).toBe(540);
    expect(i.amount).toBe(180);
  });
  it('overtime in actual mode', () => {
    const s = svc({ overtime: true, overtimeMult: 1.5, paidBreak: true });
    const i = dayInfo(s, D, [P(s, 'in', '08:00'), P(s, 'out', '19:00')]);
    expect(i.paidMin).toBe(540);
    expect(i.otMin).toBe(120);
    expect(i.amount).toBe(180 + 2 * 30);
  });
  it('daily rate', () => {
    const s = svc({ payType: 'daily', rate: 150 });
    const i = dayInfo(s, D, [P(s, 'in', '09:00'), P(s, 'out', '13:00')]);
    expect(i.amount).toBe(150);
    const l = invoiceLines(s, [P(s, 'in', '09:00'), P(s, 'out', '13:00')], D, D);
    expect(l.lines[0]).toMatchObject({ qty: 1, unit: 'day', amount: 150 });
  });
  it('percent discount only when configured', () => {
    const s = svc();
    const ps = [P(s, 'in', '08:00'), P(s, 'out', '13:00')];
    expect(summarise([s], ps, [], D, D).discounts).toBe(0);
    const s2 = { ...s, discountType: 'percent' as const, discountValue: 20 };
    const r = summarise([s2], ps, [], D, D);
    expect(r.gross).toBe(100); expect(r.discounts).toBe(20); expect(r.net).toBe(80);
  });
  it('detects overlapping schedules only', () => {
    expect(clashes({ dates: [D], start: '08:00', end: '12:00' }, { dates: [D], start: '13:00', end: '17:00' })).toEqual([]);
    expect(clashes({ dates: [D], start: '08:00', end: '14:00' }, { dates: [D], start: '13:00', end: '17:00' })).toEqual([D]);
  });
});

describe('persistence & actions', () => {
  it('records punches in order and blocks duplicates/invalid steps', async () => {
    const T = todayStr();
    await db.users.add(user());
    const s = svc({ dates: [T] });
    await db.services.add(s);
    await expect(recordPunch(s.id, 'u1', 'out', null, null)).rejects.toThrow();
    await recordPunch(s.id, 'u1', 'in', null, null);
    await expect(recordPunch(s.id, 'u1', 'in', null, null)).rejects.toThrow();
    expect(await db.punches.count()).toBe(1);
  });
  it('prevents schedule conflicts and deleting services with history', async () => {
    await db.users.add(user());
    const a = svc();
    await saveServices([a], null);
    await expect(saveServices([svc({ start: '16:00', end: '20:00' })], null)).rejects.toThrow(/overlapping/);
    await db.punches.add(P(a, 'in', '08:00'));
    await expect(deleteService(a.id)).rejects.toThrow();
  });
  it('issues unique numbers and freezes issued invoices', async () => {
    await db.users.add(user());
    const s = svc();
    await db.services.add(s);
    await db.punches.bulkAdd([P(s, 'in', '08:00'), P(s, 'out', '16:00')]);
    const req = { userId: 'u1', kind: 'service' as const, serviceIds: [s.id], from: D, to: D, companyName: 'Acme Ltd', companyAddress: '', companyEmail: '', notes: '', taxInfo: '', dueDays: 14 };
    const a = await createDraft(req);
    expect(a.snap.total).toBe(160);
    expect(a.number).toBe('');
    const ia = await issueInvoice(a.id);
    const b = await issueInvoice((await createDraft(req)).id);
    expect(ia.number).toBe('INV-0001');
    expect(b.number).toBe('INV-0002');
    await expect(updateDraft(ia.id, { snap: { notes: 'x' } })).rejects.toThrow();
    await db.users.update('u1', { name: 'Changed' });
    expect((await db.invoices.get(ia.id))!.snap.worker.name).toBe('Jo Bloggs');
    await recordPayment(ia.id, 'u1', 100, D, 'Bank', '');
    expect((await db.invoices.get(ia.id))!.status).toBe('issued');
    await recordPayment(ia.id, 'u1', 60, D, 'Bank', '');
    expect((await db.invoices.get(ia.id))!.status).toBe('paid');
  });
  it('auto-invoice is created once per service', async () => {
    await db.users.add(user());
    const s = svc();
    await db.services.add(s);
    await db.punches.bulkAdd([P(s, 'in', '08:00'), P(s, 'out', '16:00')]);
    const x = await autoDraftForService(s, 'u1');
    const y = await autoDraftForService(s, 'u1');
    expect(x!.id).toBe(y!.id);
    expect(await db.invoices.count()).toBe(1);
  });
  it('keeps data across close/reopen and a schema upgrade', async () => {
    await db.users.add(user());
    db.close();
    class V2 extends Dexie { constructor() { super('shiftmark'); this.version(1).stores({ users: 'id, &email, role', companies: 'id, ownerId, name', places: 'id, ownerId', services: 'id, userId, groupId, companyId, *dates', punches: 'id, serviceId, userId, date, [serviceId+date], t', expenses: 'id, userId, serviceId, date', invoices: 'id, userId, status, number, autoKey, createdAt', payments: 'id, invoiceId, userId, date', meta: 'key' }); this.version(2).stores({ notes: 'id' }); } }
    const v2 = new V2();
    await v2.open();
    expect(await v2.table('users').count()).toBe(1);
    v2.close();
  });
});

describe('corrections', () => {
  it('manual day replaces records, supports past midnight, rejects bad input', async () => {
    await db.users.add(user());
    const s = svc({ start: '20:00', end: '23:00' });
    await db.services.add(s);
    await db.punches.add(P(s, 'in', '20:00'));
    await setManualDay(s.id, D, '20:00', '04:00', 30);
    const ps = await db.punches.toArray();
    expect(ps).toHaveLength(4);
    expect(dayInfo(s, D, ps).paidMin).toBe(450);
    await expect(setManualDay(s.id, D, '08:00', '09:00', 60)).rejects.toThrow();
    expect(await db.punches.count()).toBe(4);
    await createDraft({ userId: 'u1', kind: 'week', serviceIds: [s.id], from: D, to: D, companyName: 'A', companyAddress: '', companyEmail: '', notes: '', taxInfo: '', dueDays: 1 });
    expect(await alreadyInvoiced('u1', [s.id], D, D)).toEqual([D]);
  });
  it('deletes a whole team booking only without history', async () => {
    const a = svc({ groupId: 'g' }), b = svc({ groupId: 'g', userId: 'u2' });
    await db.services.bulkAdd([a, b]);
    await db.punches.add(P(a, 'in', '08:00'));
    await expect(deleteGroup('g')).rejects.toThrow();
    await db.punches.clear();
    await deleteGroup('g');
    expect(await db.services.count()).toBe(0);
  });
});

describe('backup', () => {
  it('round-trips, encrypts, validates and restores atomically', async () => {
    await db.users.add(user());
    const s = svc();
    await db.services.add(s);
    await db.punches.add(P(s, 'in', '08:00'));
    const snap = await snapshot();
    const json = JSON.stringify(snap);
    const enc = JSON.stringify(await encrypt(json, 'correct horse'));
    await expect(parseBackup(enc)).rejects.toThrow('PASSWORD_REQUIRED');
    await expect(parseBackup(enc, 'wrong pass')).rejects.toThrow(/Wrong password/);
    const parsed = await parseBackup(enc, 'correct horse');
    const tampered = JSON.parse(json); tampered.data.punches[0].t = 'x';
    await expect(parseBackup(JSON.stringify(tampered))).rejects.toThrow(/Checksum/);
    await expect(parseBackup('{"app":"Other"}')).rejects.toThrow();
    // wipe and restore
    await db.punches.clear(); await db.services.clear();
    await db.services.add(svc({ id: 'other' }));
    await restoreBackup(parsed);
    expect(await db.punches.count()).toBe(1);
    expect(await db.services.get('other')).toBeUndefined();
    expect(await db.services.get(s.id)).toBeTruthy();
    expect((await getSafetyCopy())!.data.services).toHaveLength(1);
  });
  it('never touches the DB when the file is invalid', async () => {
    await db.users.add(user());
    const before = await db.users.count();
    await expect(parseBackup('not json')).rejects.toThrow();
    expect(await db.users.count()).toBe(before);
  });
});

void vi; void addDays;
