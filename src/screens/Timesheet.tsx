import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, uid, nowIso, type User } from '../db';
import { dayInfo, dayDiscount, summarise } from '../calc';
import { addDays, fmtD, fmtT, hm, money, monthEnd, monthStart, todayStr, weekStart, fmtDS } from '../time';
import { t } from '../i18n';
import { Empty, Pill, toast, confirmDialog, errMsg } from '../ui';
import { exportTimesheetCSV } from '../backup';
import { Icon } from '../art';

type Period = 'week' | 'lastweek' | 'month' | 'lastmonth' | 'custom';

export function periodRange(p: Period, cf: string, ct: string): [string, string] {
  const T = todayStr();
  if (p === 'week') return [weekStart(T), addDays(weekStart(T), 6)];
  if (p === 'lastweek') return [addDays(weekStart(T), -7), addDays(weekStart(T), -1)];
  if (p === 'month') return [monthStart(T), monthEnd(T)];
  if (p === 'lastmonth') { const ls = monthStart(addDays(monthStart(T), -1)); return [ls, monthEnd(ls)]; }
  return [cf, ct];
}

export default function Timesheet({ me }: { me: User }) {
  const admin = me.role === 'admin';
  const T = todayStr();
  const [p, setP] = useState<Period>('week');
  const [cf, setCf] = useState(monthStart(T));
  const [ct, setCt] = useState(T);
  const [who, setWho] = useState(me.id);
  const [from, to] = periodRange(p, cf, ct);
  const data = useLiveQuery(async () => {
    const [services, punches, expenses, invoices, payments, users] = await Promise.all([
      db.services.where('userId').equals(who).toArray(), db.punches.where('userId').equals(who).toArray(),
      db.expenses.where('userId').equals(who).toArray(), db.invoices.where('userId').equals(who).toArray(),
      db.payments.where('userId').equals(who).toArray(), admin ? db.users.toArray() : Promise.resolve([me]),
    ]);
    return { services, punches, expenses, invoices, payments, users };
  }, [who, admin]);
  if (!data) return null;
  const sum = summarise(data.services, data.punches, data.expenses, from, to);
  const rows = data.services.flatMap((s) => s.dates.filter((d) => d >= from && d <= to).map((d) => ({ s, d, i: dayInfo(s, d, data.punches) }))).filter((r) => r.i.state !== 'none' || r.d < T)
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.s.start < b.s.start ? -1 : 1));
  const weeks: Record<string, typeof rows> = {};
  for (const r of rows) (weeks[weekStart(r.d)] ||= []).push(r);
  const issued = data.invoices.filter((i) => i.status !== 'draft' && i.status !== 'void');
  const paidOf = (id: string, total: number, status: string) => { const r = data.payments.filter((x) => x.invoiceId === id).reduce((a, x) => a + x.amount, 0); return status === 'paid' ? Math.max(r, total) : r; };
  const received = issued.reduce((a, i) => a + paidOf(i.id, i.snap.total, i.status), 0);
  const pending = issued.reduce((a, i) => a + Math.max(0, i.snap.total - paidOf(i.id, i.snap.total, i.status)), 0);
  const today = summarise(data.services, data.punches, data.expenses, T, T);
  const wk = summarise(data.services, data.punches, data.expenses, weekStart(T), addDays(weekStart(T), 6));
  const mo = summarise(data.services, data.punches, data.expenses, monthStart(T), monthEnd(T));
  const exps = data.expenses.filter((e) => e.date >= from && e.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));

  return (
    <>
      <div className="row between"><h1>{t('Timesheet')}</h1><button className="btn sm" onClick={() => exportTimesheetCSV(admin && who === 'all' ? null : who)}>⬇ CSV</button></div>
      {admin && data.users.length > 1 && (
        <label className="f">{t('Worker')}<select value={who} onChange={(e) => setWho(e.target.value)}>{data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
      )}
      <section className="earn">
        <div className="earn-c"><span className="ic"><Icon.coin /></span><div><span>{t('Today')}</span><b className="tnum">{money(today.net)}</b></div></div>
        <div className="earn-c"><span className="ic"><Icon.gem /></span><div><span>{t('This week')}</span><b className="tnum">{money(wk.net)}</b></div></div>
        <div className="earn-c"><span className="ic"><Icon.inv /></span><div><span>{t('This month')}</span><b className="tnum">{money(mo.net)}</b></div></div>
      </section>
      <div className="seg scroll" role="group">
        {([['week', t('This week')], ['lastweek', t('Last week')], ['month', t('This month')], ['lastmonth', t('Last month')], ['custom', t('Custom')]] as [Period, string][]).map(([k, l]) => <button key={k} aria-pressed={p === k} onClick={() => setP(k)}>{l}</button>)}
      </div>
      {p === 'custom' && (
        <div className="formgrid"><label className="f">{t('From')}<input type="date" value={cf} onChange={(e) => setCf(e.target.value)} /></label><label className="f">{t('To')}<input type="date" value={ct} onChange={(e) => setCt(e.target.value)} /></label></div>
      )}
      <p className="muted small">{fmtDS(from)} – {fmtDS(to)}</p>
      <div className="stats">
        <div className="stat"><b className="tnum">{hm(sum.minutes)}</b><span>{t('Paid time')} · {sum.days} {sum.days === 1 ? t('day') : t('days')}</span></div>
        <div className="stat"><b className="tnum">{money(sum.gross)}</b><span>{t('Gross')}</span></div>
        <div className="stat"><b className="tnum">{sum.discounts > 0 ? '−' : ''}{money(sum.discounts)}</b><span>{t('Discounts (%)')}</span></div>
        <div className="stat"><b className="tnum">{money(sum.expenses)}</b><span>{t('Expenses')}</span></div>
        <div className="stat hi"><b className="tnum">{money(sum.net)}</b><span>{t('Net')}</span></div>
        <div className="stat"><b className="tnum" style={{ color: 'var(--mint-d)' }}>{money(received)}</b><span>{t('Payments received')}</span></div>
        <div className="stat"><b className="tnum" style={{ color: 'var(--pink-d)' }}>{money(pending)}</b><span>{t('Payments pending')}</span></div>
      </div>
      <p className="muted tiny">{t('Fixed discounts are applied per invoice. Received and pending are totals of all issued invoices.')}</p>

      {Object.keys(weeks).length === 0 ? <Empty>{t('No work recorded in this period.')}</Empty> : Object.entries(weeks).map(([w, list]) => {
        const sub = list.reduce((a, r) => a + r.i.amount - dayDiscount(r.s, r.i.amount), 0);
        return (
          <section className="card stack" key={w}>
            <div className="row between"><span className="eyebrow">{t('Week of {d}', { d: fmtD(w) })}</span><b className="tnum">{money(sub)}</b></div>
            <div className="tablewrap">
              <table className="ts">
                <thead><tr><th>{t('Date')}</th><th>{t('Company')}</th><th>{t('In')}</th><th>{t('Out')}</th><th>{t('Break')}</th><th className="r">{t('Paid')}</th><th className="r">{t('Amount')}</th></tr></thead>
                <tbody>
                  {list.map(({ s, d, i }) => (
                    <tr key={s.id + d}>
                      <td>{fmtD(d)}</td><td>{s.companyName}<div className="muted tiny">{s.site}</div></td>
                      <td>{i.tin ? fmtT(i.tin) : '—'}</td><td>{i.tout ? fmtT(i.tout) : i.tin ? <Pill kind="warn">{t('open')}</Pill> : '—'}</td>
                      <td>{i.tin ? i.breakMin + 'm' : ''}</td>
                      <td className="r tnum">{i.state === 'none' ? <Pill kind="bad">{t('Missed')}</Pill> : hm(i.paidMin + i.otMin)}{i.otMin > 0 && <div className="muted tiny">OT {hm(i.otMin)}</div>}</td>
                      <td className="r tnum">{money(i.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <Expenses me={me} who={who} services={data.services} list={exps} />
    </>
  );
}

function Expenses({ me, who, services, list }: { me: User; who: string; services: { id: string; site: string; companyName: string }[]; list: { id: string; date: string; description: string; amount: number; serviceId: string | null }[] }) {
  const [f, setF] = useState({ date: todayStr(), description: '', amount: '', serviceId: '' });
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(f.amount);
    if (!f.description.trim() || !(amount > 0)) return toast(t('Enter a description and an amount.'), 'bad');
    try {
      await db.expenses.add({ id: uid(), userId: who, serviceId: f.serviceId || null, date: f.date, description: f.description.trim(), amount: Math.round(amount * 100) / 100, createdAt: nowIso() });
      setF({ ...f, description: '', amount: '' });
      toast(t('Expense added'), 'ok');
    } catch (x) { toast(errMsg(x), 'bad'); }
  };
  const del = async (id: string) => {
    if (await confirmDialog({ title: t('Delete expense?'), body: t('Invoices already issued keep their copy.'), ok: t('Delete'), danger: true })) await db.expenses.delete(id);
  };
  return (
    <section className="card stack">
      <span className="eyebrow">{t('Additional expenses')}</span>
      {list.length > 0 && (
        <div className="daylist">{list.map((e) => (
          <div className="d" key={e.id}><span>{fmtD(e.date)} · {e.description}{e.serviceId ? <span className="muted tiny"> · {services.find((s) => s.id === e.serviceId)?.site}</span> : null}</span><span className="row nowrap"><b className="tnum">{money(e.amount)}</b>{(me.role === 'admin' || who === me.id) && <button className="btn sm ghost" onClick={() => del(e.id)} aria-label={t('Delete')}>✕</button>}</span></div>
        ))}</div>
      )}
      <form className="formgrid" onSubmit={add}>
        <label className="f">{t('Date')}<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="f">{t('Description')}<input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder={t('e.g. Parking, materials')} /></label>
        <label className="f">{t('Amount (£)')}<input type="number" min={0} step={0.01} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="f">{t('Service')} <span className="hint">{t('Optional')}</span><select value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}><option value="">—</option>{services.map((s) => <option key={s.id} value={s.id}>{s.companyName} · {s.site}</option>)}</select></label>
        <button className="btn primary">+ {t('Add expense')}</button>
      </form>
    </section>
  );
}
