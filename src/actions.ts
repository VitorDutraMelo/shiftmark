import { db, uid, nowIso, getMeta, setMeta, type Service, type Punch, type PunchType, type Invoice, type InvoiceSnapshot, type User } from './db';
import { dayInfo, allowed, invoiceLines, clashes } from './calc';
import { todayStr, addDays, ymd, round2, at } from './time';

export class UserError extends Error {}

/** Records a clock punch. Runs in a transaction and re-checks state so double taps can't create duplicates. */
export async function recordPunch(serviceId: string, userId: string, type: PunchType, pos: { lat: number; lng: number; acc: number } | null, dist: number | null) {
  const date = todayStr();
  return db.transaction('rw', db.punches, db.services, async () => {
    const s = await db.services.get(serviceId);
    if (!s || s.userId !== userId) throw new UserError('Service not found.');
    if (!s.dates.includes(date)) throw new UserError('This service is not scheduled for today.');
    const ps = await db.punches.where('[serviceId+date]').equals([serviceId, date]).toArray();
    const info = dayInfo(s, date, ps);
    if (!allowed(info.state)[type]) throw new UserError('That action is not available right now.');
    const last = ps.sort((a, b) => (a.t < b.t ? 1 : -1))[0];
    if (last && Date.now() - +new Date(last.t) < 1500) throw new UserError('Already recorded.');
    const p: Punch = {
      id: uid(), serviceId, userId, date, type, t: nowIso(), dist: dist == null ? null : Math.round(dist),
      lat: pos?.lat ?? null, lng: pos?.lng ?? null, acc: pos?.acc ?? null, createdAt: nowIso(),
    };
    await db.punches.add(p);
    return { punch: p, service: s, isLastDay: s.dates[s.dates.length - 1] === date };
  });
}

export async function saveServices(list: Service[], editingId: string | null) {
  return db.transaction('rw', [db.services, db.users, db.punches], async () => {
    for (const s of list) {
      const mine = await db.services.where('userId').equals(s.userId).toArray();
      for (const o of mine) {
        if (o.id === editingId || o.id === s.id) continue;
        const c = clashes(s, o);
        if (c.length) {
          const u = await db.users.get(s.userId);
          throw new UserError(`${u?.name || 'Worker'} already has “${o.site}” at overlapping hours on ${c.length} of these days (${c.slice(0, 4).join(', ')}${c.length > 4 ? '…' : ''}).`);
        }
      }
    }
    if (editingId) {
      const old = await db.services.get(editingId);
      if (old) {
        const used = await db.punches.where('serviceId').equals(editingId).toArray();
        const usedDates = new Set(used.map((p) => p.date));
        const s = list[0];
        const missing = [...usedDates].filter((d) => !s.dates.includes(d));
        if (missing.length) throw new UserError('You cannot remove days that already have clock records: ' + missing.join(', '));
      }
    }
    await db.services.bulkPut(list);
  });
}

export async function deleteService(id: string) {
  return db.transaction('rw', db.services, db.punches, async () => {
    const n = await db.punches.where('serviceId').equals(id).count();
    if (n) throw new UserError('This service has clock records and cannot be deleted. Its history is kept.');
    await db.services.delete(id);
  });
}

/** Deletes every booking of a collective service, only if nobody has clocked yet. */
export async function deleteGroup(groupId: string) {
  return db.transaction('rw', db.services, db.punches, async () => {
    const g = await db.services.where('groupId').equals(groupId).toArray();
    if (await db.punches.where('serviceId').anyOf(g.map((s) => s.id)).count()) throw new UserError('This service has clock records and cannot be deleted. Its history is kept.');
    await db.services.bulkDelete(g.map((s) => s.id));
  });
}

/** Manual correction of one day (forgotten check-out, shift past midnight). Marked as manual. */
export async function setManualDay(serviceId: string, date: string, tin: string, tout: string, breakMin: number) {
  if (!/^\d\d:\d\d$/.test(tin) || !/^\d\d:\d\d$/.test(tout) || tin === tout) throw new UserError('Enter valid start and finish times.');
  const a = at(date, tin), b = at(tout < tin ? addDays(date, 1) : date, tout);
  const span = (+b - +a) / 60000;
  if (!(breakMin >= 0) || breakMin >= span) throw new UserError('The break must be shorter than the shift.');
  if (+b > Date.now()) throw new UserError('You cannot record times in the future.');
  return db.transaction('rw', db.services, db.punches, async () => {
    const s = await db.services.get(serviceId);
    if (!s || !s.dates.includes(date)) throw new UserError('Service not found.');
    const old = await db.punches.where('[serviceId+date]').equals([serviceId, date]).toArray();
    await db.punches.bulkDelete(old.map((p) => p.id));
    const mk = (type: PunchType, t: Date): Punch => ({ id: uid(), serviceId, userId: s.userId, date, type, t: t.toISOString(), dist: null, lat: null, lng: null, acc: null, manual: true, createdAt: nowIso() });
    const rows = [mk('in', a), mk('out', b)];
    if (breakMin > 0) {
      const bs = new Date(+a + Math.floor((span - breakMin) / 2) * 60000);
      rows.push(mk('break_start', bs), mk('break_end', new Date(+bs + breakMin * 60000)));
    }
    await db.punches.bulkAdd(rows);
  });
}

/** Days of these services that already appear on another invoice that isn't void. */
export async function alreadyInvoiced(userId: string, serviceIds: string[], from: string, to: string) {
  const invs = (await db.invoices.where('userId').equals(userId).toArray()).filter((i) => i.status !== 'void' && i.serviceIds.some((x) => serviceIds.includes(x)));
  const svcs = (await db.services.bulkGet(serviceIds)).filter(Boolean) as Service[];
  const out = new Set<string>();
  for (const s of svcs) for (const i of invs) if (i.serviceIds.includes(s.id)) for (const l of i.snap.lines) if (s.dates.includes(l.date) && l.date >= from && l.date <= to && l.description.endsWith(s.site)) out.add(l.date);
  return [...out].sort();
}

/* ---------------- invoices ---------------- */

export interface InvoiceRequest {
  userId: string;
  kind: Invoice['kind'];
  serviceIds: string[];
  from: string;
  to: string;
  companyName: string;
  companyAddress: string;
  companyEmail: string;
  notes: string;
  taxInfo: string;
  dueDays: number;
  autoKey?: string | null;
}

export async function buildSnapshot(req: InvoiceRequest): Promise<InvoiceSnapshot> {
  const u = (await db.users.get(req.userId)) as User;
  const services = (await db.services.bulkGet(req.serviceIds)).filter(Boolean) as Service[];
  services.sort((a, b) => (a.dates[0] < b.dates[0] ? -1 : 1));
  const punches = await db.punches.where('userId').equals(req.userId).toArray();
  const lines: InvoiceSnapshot['lines'] = [];
  let missed = 0, discount = 0;
  const labels: string[] = [];
  for (const s of services) {
    const r = invoiceLines(s, punches, req.from, req.to);
    lines.push(...r.lines);
    missed += r.missed;
    const sub = r.lines.reduce((a, l) => a + l.amount, 0);
    if (s.discountType === 'percent' && s.discountValue > 0 && sub > 0) {
      discount += round2((sub * s.discountValue) / 100);
      labels.push(s.discountValue + '%' + (services.length > 1 ? ' (' + s.site + ')' : ''));
    } else if (s.discountType === 'fixed' && s.discountValue > 0 && sub > 0) {
      discount += s.discountValue;
      labels.push('£' + s.discountValue.toFixed(2) + ' fixed' + (services.length > 1 ? ' (' + s.site + ')' : ''));
    }
  }
  lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const ids = new Set(req.serviceIds);
  const exps = (await db.expenses.where('userId').equals(req.userId).toArray()).filter(
    (e) => e.date >= req.from && e.date <= req.to && (e.serviceId ? ids.has(e.serviceId) : req.kind !== 'service'),
  );
  const gross = round2(lines.reduce((a, l) => a + l.amount, 0));
  discount = Math.min(round2(discount), gross);
  const expensesTotal = round2(exps.reduce((a, e) => a + e.amount, 0));
  const first = services[0];
  const professions = [...new Set(services.map((s) => s.profession).filter(Boolean))];
  const sites = [...new Set(services.map((s) => s.site))];
  const addrs = [...new Set(services.map((s) => s.address).filter(Boolean))];
  return {
    worker: { name: u.name, address: u.address, email: u.email, phone: u.phone, profession: u.profession, cscs: u.cscs, utr: u.utr },
    company: { name: req.companyName, address: req.companyAddress, email: req.companyEmail },
    bank: { bankName: u.bankName, accountName: u.accountName || u.name, sortCode: u.sortCode, accountNumber: u.accountNumber, iban: u.iban },
    site: sites.join(', ') || (first?.site ?? ''),
    siteAddress: addrs.join(' · '),
    service: professions.join(', ') || u.profession || 'Services',
    periodFrom: req.from,
    periodTo: req.to,
    lines,
    expenses: exps.map((e) => ({ date: e.date, description: e.description, amount: e.amount })),
    missed,
    gross,
    discountLabel: labels.join(', '),
    discount,
    expensesTotal,
    total: round2(gross - discount + expensesTotal),
    notes: req.notes,
    taxInfo: req.taxInfo,
  };
}

export async function createDraft(req: InvoiceRequest): Promise<Invoice> {
  const snap = await buildSnapshot(req);
  const issue = todayStr();
  const inv: Invoice = {
    id: uid(), number: '', userId: req.userId, serviceIds: req.serviceIds, kind: req.kind, status: 'draft',
    issueDate: issue, dueDate: addDays(issue, req.dueDays), snap, createdAt: nowIso(),
    issuedAt: null, sentAt: null, paidAt: null, autoKey: req.autoKey ?? null,
  };
  await db.transaction('rw', db.invoices, async () => {
    if (inv.autoKey) {
      const ex = await db.invoices.where('autoKey').equals(inv.autoKey).first();
      if (ex) { Object.assign(inv, ex); return; }
    }
    await db.invoices.add(inv);
  });
  return inv;
}

/** Drafts can be edited freely. Issued invoices are frozen. */
export async function updateDraft(id: string, patch: Partial<Pick<Invoice, 'issueDate' | 'dueDate'>> & { snap?: Partial<InvoiceSnapshot> }) {
  await db.transaction('rw', db.invoices, async () => {
    const inv = await db.invoices.get(id);
    if (!inv) throw new UserError('Invoice not found.');
    if (inv.status !== 'draft') throw new UserError('Issued invoices cannot be changed.');
    const snap = { ...inv.snap, ...(patch.snap || {}) };
    snap.total = round2(snap.gross - snap.discount + snap.expensesTotal);
    await db.invoices.put({ ...inv, ...patch, snap });
  });
}

export async function issueInvoice(id: string) {
  return db.transaction('rw', db.invoices, db.meta, async () => {
    const inv = await db.invoices.get(id);
    if (!inv) throw new UserError('Invoice not found.');
    if (inv.status !== 'draft') return inv;
    if (!inv.snap.company.name.trim()) throw new UserError('Enter the company name before issuing.');
    if (!inv.snap.lines.length && !inv.snap.expenses.length) throw new UserError('This invoice has no completed days.');
    const seq = (await getMeta<number>('invoiceSeq', 0)) + 1;
    const prefix = await getMeta<string>('invoicePrefix', 'INV-');
    let number = prefix + String(seq).padStart(4, '0');
    let bump = seq;
    while (await db.invoices.where('number').equals(number).count()) number = prefix + String(++bump).padStart(4, '0');
    await setMeta('invoiceSeq', bump);
    const done = { ...inv, number, status: 'issued' as const, issuedAt: nowIso() };
    await db.invoices.put(done);
    return done;
  });
}

export async function setInvoiceStatus(id: string, status: 'sent' | 'paid' | 'issued' | 'void') {
  await db.transaction('rw', db.invoices, async () => {
    const inv = await db.invoices.get(id);
    if (!inv || inv.status === 'draft') throw new UserError('Issue the invoice first.');
    const patch: Partial<Invoice> = { status };
    if (status === 'sent' && !inv.sentAt) patch.sentAt = nowIso();
    if (status === 'paid') patch.paidAt = nowIso();
    if (status !== 'paid') patch.paidAt = null;
    await db.invoices.update(id, patch);
  });
}

export async function recordPayment(invoiceId: string, userId: string, amount: number, date: string, method: string, note: string) {
  await db.transaction('rw', db.invoices, db.payments, async () => {
    const inv = await db.invoices.get(invoiceId);
    if (!inv || inv.status === 'draft' || inv.status === 'void') throw new UserError('Issue the invoice first.');
    await db.payments.add({ id: uid(), invoiceId, userId, amount: round2(amount), date, method, note, createdAt: nowIso() });
    const paid = (await db.payments.where('invoiceId').equals(invoiceId).toArray()).reduce((a, p) => a + p.amount, 0);
    if (paid + 0.005 >= inv.snap.total) await db.invoices.update(invoiceId, { status: 'paid', paidAt: nowIso() });
  });
}

export async function deleteDraft(id: string) {
  const inv = await db.invoices.get(id);
  if (!inv) return;
  if (inv.status !== 'draft') throw new UserError('Issued invoices are kept for your records. You can void them instead.');
  await db.invoices.delete(id);
}

/** Auto-invoice after the final check-out of a service (review before issuing). */
export async function autoDraftForService(s: Service, userId: string) {
  if (!s.autoInvoice) return null;
  const company = s.companyId ? await db.companies.get(s.companyId) : null;
  const dueDays = await getMeta<number>('dueDays', 14);
  const u = await db.users.get(userId);
  return createDraft({
    userId, kind: 'service', serviceIds: [s.id], from: s.dates[0], to: s.dates[s.dates.length - 1],
    companyName: company?.name || s.companyName, companyAddress: company?.address || s.companyAddress, companyEmail: company?.email || '',
    notes: '', taxInfo: u?.taxNote || '', dueDays, autoKey: 'svc:' + s.id,
  });
}

export const today = () => ymd(new Date());
