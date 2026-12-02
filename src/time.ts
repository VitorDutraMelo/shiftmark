// Dates are stored as 'YYYY-MM-DD' strings in the Europe/London calendar.
// Instants (clock punches) are stored as ISO UTC strings.
export const TZ = 'Europe/London';
export const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const p2 = (n: number) => String(n).padStart(2, '0');

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function parts(d: Date) {
  const o: Record<string, number> = {};
  for (const p of partsFmt.formatToParts(d)) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** London calendar date of an instant. */
export function ymd(d: Date = new Date()): string {
  const p = parts(d);
  return p.year + '-' + p2(p.month) + '-' + p2(p.day);
}
export const todayStr = () => ymd(new Date());

/** Pure calendar arithmetic on 'YYYY-MM-DD' (timezone independent, uses UTC internally). */
export function pd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function fromUTCDate(d: Date): string {
  return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
}
export function addDays(s: string, n: number): string {
  const d = pd(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTCDate(d);
}
export const dow = (s: string) => pd(s).getUTCDay();

/** Monday of the week containing s. */
export function weekStart(s: string): string {
  return addDays(s, -((dow(s) + 6) % 7));
}
export function monthStart(s: string) { return s.slice(0, 8) + '01'; }
export function monthEnd(s: string) {
  const d = pd(monthStart(s));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return fromUTCDate(d);
}
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let d = from;
  let guard = 0;
  while (d <= to && guard++ < 800) { out.push(d); d = addDays(d, 1); }
  return out;
}

/** Instant for a London wall-clock time on a given date (handles BST/GMT). */
export function at(date: string, hhmm: string): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // offset = London wall time − UTC at that instant
  const p = parts(new Date(guess));
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const off = asUTC - guess;
  let t = guess - off;
  // re-check once around DST transitions
  const p2_ = parts(new Date(t));
  const off2 = Date.UTC(p2_.year, p2_.month - 1, p2_.day, p2_.hour, p2_.minute) - t;
  if (off2 !== off) t = guess - off2;
  return new Date(t);
}
export const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

let LOCALE = 'en-GB';
export function setLocale(l: string) { LOCALE = l; }

const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions, utc = false) {
  const k = LOCALE + JSON.stringify(opts) + utc;
  let f = cache.get(k);
  if (!f) { f = new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone: utc ? 'UTC' : TZ }); cache.set(k, f); }
  return f;
}
/** "Mon 3 Mar" */
export const fmtD = (s: string) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }, true).format(pd(s));
/** "03/03/2026" (British) */
export const fmtDS = (s: string) => fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }, true).format(pd(s));
/** "3 March 2026" */
export const fmtDL = (s: string) => fmt({ day: 'numeric', month: 'long', year: 'numeric' }, true).format(pd(s));
export const fmtMonth = (s: string) => fmt({ month: 'long', year: 'numeric' }, true).format(pd(s));
export const fmtLongToday = (d: Date) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(d);
export const fmtT = (iso: string | Date) => fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
export const fmtTS = (d: Date) => fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(d);
export const fmtDateTime = (iso: string) => fmtDS(ymd(new Date(iso))) + ' ' + fmtT(iso);
export const dowShort = (n: number) => fmt({ weekday: 'short' }, true).format(new Date(Date.UTC(2024, 0, 7 + n)));

export function hm(min: number) {
  min = Math.max(0, Math.round(min));
  return Math.floor(min / 60) + 'h ' + p2(min % 60) + 'm';
}
export function hms(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return p2(Math.floor(s / 3600)) + ':' + p2(Math.floor((s % 3600) / 60)) + ':' + p2(s % 60);
}
export function money(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(Math.round((n || 0) * 100) / 100);
}
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const fmtDist = (m: number) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m');

export function dayRange(dates: string[]) {
  if (!dates.length) return '';
  const a = dates[0], b = dates[dates.length - 1];
  return fmtD(a) + (dates.length > 1 ? ' – ' + fmtD(b) : '') + ' · ' + dates.length + (dates.length > 1 ? ' days' : ' day');
}
