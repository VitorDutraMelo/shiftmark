import type { Punch, Service, InvoiceLine, Expense } from './db';
import { at, mins, round2, todayStr } from './time';

export type DayState = 'none' | 'working' | 'break' | 'done';

export interface DayInfo {
  ps: Punch[];
  tin: string | null;
  tout: string | null;
  bs: string | null;
  breakMin: number;
  state: DayState;
  workedMin: number | null; // elapsed from check-in to check-out (or now)
  paidMin: number; // regular paid minutes
  otMin: number; // overtime minutes
  amount: number; // before discounts
}

export const schedMin = (s: Pick<Service, 'start' | 'end'>) => Math.max(0, mins(s.end) - mins(s.start));

/**
 * Pay rules (configurable per service):
 *  - calcMode 'booked' (the original prototype rule): paid time counts only inside the booked hours,
 *    from the later of check-in / booked start to the earlier of check-out / booked finish.
 *  - calcMode 'actual': paid time is the real time between check-in and check-out.
 *  - paidBreak false: break minutes are deducted. paidBreak true (original rule): breaks are recorded, not deducted.
 *  - overtime: in 'booked' mode, time worked outside the booked window; in 'actual' mode, time above the scheduled length.
 *    Paid at rate × overtimeMult (daily rate is converted to an hourly equivalent).
 *  - payType 'daily': a completed day earns the daily rate.
 */
export function dayInfo(s: Service, date: string, allPunches: Punch[], now: Date = new Date()): DayInfo {
  const ps = allPunches.filter((p) => p.serviceId === s.id && p.date === date).sort((a, b) => (a.t < b.t ? -1 : 1));
  let tin: string | null = null, tout: string | null = null, bs: string | null = null, brk = 0;
  for (const p of ps) {
    if (p.type === 'in') tin = p.t;
    else if (p.type === 'break_start') bs = p.t;
    else if (p.type === 'break_end' && bs) { brk += (+new Date(p.t) - +new Date(bs)) / 60000; bs = null; }
    else if (p.type === 'out') tout = p.t;
  }
  const state: DayState = !tin ? 'none' : tout ? 'done' : bs ? 'break' : 'working';
  let workedMin: number | null = null, paidMin = 0, otMin = 0, amount = 0;
  if (tin) {
    const end = tout ? new Date(tout) : now;
    let breakAll = brk;
    if (bs) breakAll += (+end - +new Date(bs)) / 60000;
    brk = breakAll;
    workedMin = Math.max(0, (+end - +new Date(tin)) / 60000);
    const unpaidBreak = s.paidBreak ? 0 : breakAll;
    const sched = schedMin(s);
    if (s.calcMode === 'booked') {
      const s0 = Math.max(+new Date(tin), +at(date, s.start));
      const e0 = Math.min(+end, +at(date, s.end));
      const inside = Math.max(0, (e0 - s0) / 60000);
      paidMin = Math.max(0, inside - unpaidBreak);
      if (s.overtime) otMin = Math.max(0, workedMin - unpaidBreak - inside);
    } else {
      const net = Math.max(0, workedMin - unpaidBreak);
      if (s.overtime && net > sched) { paidMin = sched; otMin = net - sched; } else paidMin = net;
    }
    paidMin = Math.round(paidMin);
    otMin = Math.round(otMin);
    const mult = s.overtimeMult || 1;
    if (s.payType === 'daily') {
      const hourly = sched > 0 ? s.rate / (sched / 60) : 0;
      amount = s.rate + (otMin / 60) * hourly * mult;
    } else {
      amount = (paidMin / 60) * s.rate + (otMin / 60) * s.rate * mult;
    }
    amount = round2(amount);
  }
  return { ps, tin, tout, bs, breakMin: Math.round(brk), state, workedMin, paidMin, otMin, amount };
}

/** Percentage discount applied to a day amount, if configured. */
export function dayDiscount(s: Service, amount: number) {
  return s.discountType === 'percent' ? round2((amount * (s.discountValue || 0)) / 100) : 0;
}

export interface Summary { gross: number; discounts: number; net: number; expenses: number; minutes: number; days: number }

export function summarise(services: Service[], punches: Punch[], expenses: Expense[], from: string, to: string, includeOpen = true): Summary {
  const r: Summary = { gross: 0, discounts: 0, net: 0, expenses: 0, minutes: 0, days: 0 };
  for (const s of services) {
    for (const d of s.dates) {
      if (d < from || d > to) continue;
      const i = dayInfo(s, d, punches);
      if (i.state === 'none' || (!includeOpen && i.state !== 'done')) continue;
      r.gross += i.amount;
      r.discounts += dayDiscount(s, i.amount);
      r.minutes += i.paidMin + i.otMin;
      r.days++;
    }
  }
  for (const e of expenses) if (e.date >= from && e.date <= to) r.expenses += e.amount;
  r.gross = round2(r.gross);
  r.discounts = round2(r.discounts);
  r.expenses = round2(r.expenses);
  r.net = round2(r.gross - r.discounts + r.expenses);
  return r;
}

export function invoiceLines(s: Service, punches: Punch[], from: string, to: string) {
  const lines: InvoiceLine[] = [];
  let missed = 0;
  const T = todayStr();
  for (const d of s.dates) {
    if (d < from || d > to) continue;
    const i = dayInfo(s, d, punches);
    if (i.state !== 'done') { if (d <= T) missed++; continue; }
    const desc = (s.profession || 'Work') + ' · ' + s.site;
    if (s.payType === 'daily') {
      lines.push({ date: d, description: desc, tin: i.tin, tout: i.tout, breakMin: i.breakMin, qty: 1, unit: 'day', rate: s.rate, amount: round2(s.rate) });
    } else {
      const hours = round2(i.paidMin / 60);
      lines.push({ date: d, description: desc, tin: i.tin, tout: i.tout, breakMin: i.breakMin, qty: hours, unit: 'h', rate: s.rate, amount: round2(hours * s.rate) });
    }
    if (i.otMin > 0) {
      const sched = schedMin(s);
      const base = s.payType === 'daily' ? (sched > 0 ? s.rate / (sched / 60) : 0) : s.rate;
      const r = round2(base * (s.overtimeMult || 1));
      const h = round2(i.otMin / 60);
      lines.push({ date: d, description: 'Overtime ×' + (s.overtimeMult || 1) + ' · ' + s.site, tin: null, tout: null, breakMin: 0, qty: h, unit: 'h', rate: r, amount: round2(h * r) });
    }
  }
  return { lines, missed };
}

/** Two services clash if they share a date and their hours overlap. */
export function clashes(a: Pick<Service, 'dates' | 'start' | 'end'>, b: Pick<Service, 'dates' | 'start' | 'end'>): string[] {
  const overlap = mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end);
  if (!overlap) return [];
  const set = new Set(b.dates);
  return a.dates.filter((d) => set.has(d));
}

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, toR = (x: number) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Next valid punch types for a state. */
export function allowed(state: DayState): Record<string, boolean> {
  return { in: state === 'none', break_start: state === 'working', break_end: state === 'break', out: state === 'working' };
}
