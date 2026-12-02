import { Plus, CalendarDays, BriefcaseBusiness, Pencil, FileText, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type User, type Service, type Punch } from '../db';
import { dayInfo, schedMin } from '../calc';
import { addDays, dayRange, dowShort, fmtD, fmtDL, fmtMonth, fmtT, hm, money, monthStart, todayStr, weekStart, fmtDist } from '../time';
import { t } from '../i18n';
import { openModal, SheetHead, Pill, avatarOf, confirmDialog, toast, errMsg, closeModal, Empty, uiColor } from '../ui';
import { openServiceForm } from './ServiceForm';
import { deleteService, deleteGroup, setManualDay } from '../actions';
import { openInvoice } from './Invoices';

let agendaFor: string | null = null;
export const showAgendaOf = (id: string) => { agendaFor = id; };

export default function Calendar({ me }: { me: User }) {
  const admin = me.role === 'admin';
  const T = todayStr();
  const [month, setMonth] = useState(monthStart(T));
  const [who, setWho] = useState<string>(() => { const x = agendaFor; agendaFor = null; return admin ? x ?? 'all' : me.id; });
  const [company, setCompany] = useState('all');
  const data = useLiveQuery(async () => {
    const [services, users, punches] = await Promise.all([db.services.toArray(), db.users.toArray(), admin ? db.punches.toArray() : db.punches.where('userId').equals(me.id).toArray()]);
    return { services: services.filter((s) => admin || s.userId === me.id), users, punches };
  }, [admin, me.id]);
  if (!data) return null;
  const companies = [...new Set(data.services.map((s) => s.companyName).filter(Boolean))].sort();
  const list = data.services.filter((s) => (who === 'all' || s.userId === who) && (company === 'all' || s.companyName === company));
  const byDate: Record<string, Service[]> = {};
  for (const s of list) for (const d of s.dates) (byDate[d] ||= []).push(s);
  const gridStart = weekStart(month);
  const days: string[] = [];
  for (let i = 0; i < 42; i++) { const d = addDays(gridStart, i); if (i === 35 && d.slice(0, 7) !== month.slice(0, 7)) break; days.push(d); }
  const nav = (n: number) => { const [y, m] = month.split('-').map(Number); const x = new Date(Date.UTC(y, m - 1 + n, 1)); setMonth(x.toISOString().slice(0, 10)); };
  const userOf = (id: string) => data.users.find((u) => u.id === id);
  const upcoming = list.filter((s) => s.dates[s.dates.length - 1] >= T).sort((a, b) => (a.dates.find((d) => d >= T)! < b.dates.find((d) => d >= T)! ? -1 : 1));
  const past = list.filter((s) => s.dates[s.dates.length - 1] < T).sort((a, b) => (a.dates[0] < b.dates[0] ? 1 : -1)).slice(0, 12);

  return (
    <>
      <div className="page-head"><h1><CalendarDays size={22} />{admin ? t('Calendar') : t('My agenda')}</h1><button className="btn primary" onClick={() => openServiceForm(me, { date: T, userId: who !== 'all' ? who : undefined })}><Plus size={17} />{t('New service')}</button></div>
      <div className="formgrid">
        {admin && (
          <label className="f">{t('Worker')}
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="all">{t('Everyone')}</option>
              {data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        )}
        <label className="f">{t('Company')}
          <select value={company} onChange={(e) => setCompany(e.target.value)}>
            <option value="all">{t('All companies')}</option>
            {companies.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <section className="card stack">
        <div className="calhead">
          <button className="btn sm round" onClick={() => nav(-1)} aria-label={t('Previous month')}><ChevronLeft size={18} /></button>
          <h2>{fmtMonth(month)}</h2>
          <button className="btn sm round" onClick={() => nav(1)} aria-label={t('Next month')}><ChevronRight size={18} /></button>
          <button className="btn sm ghost" onClick={() => setMonth(monthStart(T))}>{t('Today')}</button>
        </div>
        <div className="cal">
          {[1, 2, 3, 4, 5, 6, 0].map((n) => <div className="dow" key={n}>{dowShort(n)}</div>)}
          {days.map((d) => {
            const items = byDate[d] || [];
            const out = d.slice(0, 7) !== month.slice(0, 7);
            const groups: { s: Service; n: number }[] = [];
            const seen: Record<string, { s: Service; n: number }> = {};
            for (const s of items) { const k = admin && s.groupId ? s.groupId : s.id; if (seen[k]) seen[k].n++; else { seen[k] = { s, n: 1 }; groups.push(seen[k]); } }
            return (
              <button key={d} className={'c' + (out ? ' out' : '') + (d === T ? ' today' : '')} onClick={() => openDay(me, d, items, data.users, data.punches)} aria-label={fmtD(d) + ', ' + items.length}>
                <span className="n">{Number(d.slice(8))}</span>
                {groups.slice(0, 3).map((g) => {
                  const u = userOf(g.s.userId);
                  const i = dayInfo(g.s, d, data.punches);
                  return <span key={g.s.id} className={'chip' + (i.state === 'done' ? ' done' : d < T && i.state === 'none' ? ' missed' : '') + (g.n > 1 ? ' team' : '')} style={g.n > 1 ? undefined : { background: uiColor(u?.color) }}>{g.n > 1 ? g.s.site + ' ×' + g.n : admin && who === 'all' ? u?.name.split(' ')[0] : g.s.companyName || g.s.site}</span>;
                })}
                {groups.length > 3 && <span className="more">+{groups.length - 3}</span>}
              </button>
            );
          })}
        </div>
        {admin && who === 'all' && (
          <div className="legend">{data.users.filter((u) => list.some((s) => s.userId === u.id)).map((u) => <span key={u.id}><i style={{ background: uiColor(u.color) }} />{u.name}</span>)}</div>
        )}
      </section>

      <h2>{t('Upcoming services')}</h2>
      {upcoming.length ? <div className="list">{upcoming.map((s) => <ServiceRow key={s.id} s={s} me={me} u={userOf(s.userId)} punches={data.punches} showUser={admin} />)}</div>
        : <Empty art={<CalendarDays size={28} />}>{t('No upcoming services. Tap “New service” to plan your next job.')}</Empty>}
      {past.length > 0 && (<><h2>{t('Completed services')}</h2><div className="list">{past.map((s) => <ServiceRow key={s.id} s={s} me={me} u={userOf(s.userId)} punches={data.punches} showUser={admin} />)}</div></>)}
    </>
  );
}

function ServiceRow({ s, me, u, punches, showUser }: { s: Service; me: User; u?: User; punches: Punch[]; showUser: boolean }) {
  const T = todayStr();
  const done = s.dates.filter((d) => dayInfo(s, d, punches).state === 'done').length;
  const status = s.dates[s.dates.length - 1] < T || done === s.dates.length ? <Pill kind="pri">{t('Completed')}</Pill> : s.dates[0] > T ? <Pill kind="mute">{t('Upcoming')}</Pill> : <Pill kind="ok">{t('In progress')}</Pill>;
  const est = s.payType === 'daily' ? s.rate * s.dates.length : (schedMin(s) / 60) * s.rate * s.dates.length;
  return (
    <button className="item" onClick={() => openService(me, s)}>
      {showUser ? avatarOf(u) : <span className="ibox"><BriefcaseBusiness size={20} /></span>}
      <div className="grow">
        <div className="row between"><div className="t1">{(showUser ? u?.name + ' · ' : '') + (s.companyName || s.site)}</div>{status}</div>
        <div className="t2">{s.profession ? s.profession + ' · ' : ''}{s.site}{s.address ? ' — ' + s.address : ''}</div>
        <div className="t2">{dayRange(s.dates)} · {s.start}–{s.end} · {money(s.rate)}{s.payType === 'daily' ? '/' + t('day') : '/h'}</div>
        <div className="t2">{t('{a} of {b} days clocked', { a: done, b: s.dates.length })} · {t('est.')} {money(est)}</div>
      </div>
    </button>
  );
}

export function openService(me: User, s: Service) {
  openModal(<ServiceSheet me={me} id={s.id} />);
}

function ServiceSheet({ me, id }: { me: User; id: string }) {
  const d = useLiveQuery(async () => {
    const s = await db.services.get(id);
    if (!s) return null;
    const [ps, u, inv] = await Promise.all([db.punches.where('serviceId').equals(id).toArray(), db.users.get(s.userId), db.invoices.where('userId').equals(s.userId).toArray()]);
    return { s, ps, u, invs: inv.filter((i) => i.serviceIds.includes(id)) };
  }, [id]);
  if (d === undefined) return null;
  if (d === null) return <><SheetHead title={t('Service')} /><p className="muted">{t('This service was deleted.')}</p></>;
  const { s, ps, u, invs } = d;
  const T = todayStr();
  const canEdit = me.role === 'admin' || s.userId === me.id;
  const del = async () => {
    if (!(await confirmDialog({ title: t('Delete service?'), body: t('“{site}” and its {n} scheduled days will be removed from the agenda.', { site: s.site, n: s.dates.length }), ok: t('Delete'), danger: true }))) return;
    try { await deleteService(s.id); toast(t('Service deleted'), 'ok'); } catch (e) { toast(errMsg(e), 'bad'); }
  };
  const delTeam = async () => {
    if (!(await confirmDialog({ title: t('Delete team booking'), body: t('This removes the booking for everyone in the team.'), ok: t('Delete'), danger: true }))) return;
    try { await deleteGroup(s.groupId!); toast(t('Service deleted'), 'ok'); } catch (e) { toast(errMsg(e), 'bad'); }
  };
  return (
    <>
      <SheetHead title={s.companyName || s.site} eyebrow={dayRange(s.dates)} />
      {me.role === 'admin' && <div className="row">{avatarOf(u)}<b>{u?.name}</b></div>}
      <div className="kv">
        <div><span>{t('Location')}</span><b className="sm">{s.site}</b></div>
        <div><span>{t('Hours')}</span><b>{s.start}–{s.end}</b></div>
        <div><span>{s.payType === 'daily' ? t('Day rate') : t('Hourly rate')}</span><b>{money(s.rate)}</b></div>
        <div><span>GPS</span><b className="sm">{s.gpsRequired ? t('Required') + ' · ' + s.radius + ' m' : t('Optional')}</b></div>
      </div>
      {s.address && <p className="muted small">{s.address}</p>}
      <p className="muted tiny">
        {s.payType === 'hourly' ? (s.calcMode === 'booked' ? t('Paid inside scheduled hours only') : t('Paid on actual time')) : t('Paid per completed day')} · {s.paidBreak ? t('Breaks paid') : t('Breaks unpaid')}
        {s.overtime ? ' · ' + t('Overtime ×{m}', { m: s.overtimeMult }) : ''}{s.discountType !== 'none' ? ' · ' + t('Discount') + ' ' + (s.discountType === 'percent' ? s.discountValue + '%' : money(s.discountValue)) : ''}
      </p>
      {s.notes && <div><span className="eyebrow">{t('Notes')}</span><p>{s.notes}</p></div>}
      <div className="daylist">
        {s.dates.map((dd) => {
          const i = dayInfo(s, dd, ps);
          return (
            <div className="d" key={dd}>
              <span>{fmtD(dd)}</span>
              {i.state === 'done' ? <span className="tnum">{fmtT(i.tin!)}–{fmtT(i.tout!)} · {hm(i.paidMin + i.otMin)} · {money(i.amount)}</span>
                : i.state !== 'none' ? <Pill kind="warn">{t('In since {t}', { t: fmtT(i.tin!) })}</Pill>
                : dd < T ? <Pill kind="bad">{t('Missed')}</Pill> : dd === T ? <Pill kind="pri">{t('Today')}</Pill> : <span className="muted">{t('Upcoming')}</span>}
              {canEdit && dd <= T && <button className="btn sm ghost" onClick={() => openModal(<ManualDay s={s} date={dd} ps={ps} />)}><Pencil size={14} />{i.ps.some((p) => p.manual) ? t('manual') : t('Fix times')}</button>}
            </div>
          );
        })}
      </div>
      <div className="row">
        {canEdit && <button className="btn" onClick={() => openServiceForm(me, { service: s })}><Pencil size={16} />{t('Edit')}</button>}
        {invs.map((i) => <button key={i.id} className="btn" onClick={() => openInvoice(i.id)}><FileText size={16} />{i.number || t('Draft invoice')}</button>)}
        {canEdit && ps.length === 0 && <button className="btn danger" onClick={del}><Trash2 size={16} />{t('Delete')}</button>}
        {me.role === 'admin' && s.groupId && <button className="btn danger" onClick={delTeam}>{t('Delete team booking')}</button>}
      </div>
    </>
  );
}

function ManualDay({ s, date, ps }: { s: Service; date: string; ps: Punch[] }) {
  const i = dayInfo(s, date, ps);
  const [f, setF] = useState({ tin: i.tin ? fmtT(i.tin) : s.start, tout: i.tout ? fmtT(i.tout) : s.end, brk: String(i.tout ? i.breakMin : 0) });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (i.ps.length && !(await confirmDialog({ title: t('Replace clock records?'), body: t('The recorded times for this day are replaced by the ones you typed. Issued invoices do not change.'), ok: t('Replace'), danger: true }))) return;
    try { await setManualDay(s.id, date, f.tin, f.tout, parseInt(f.brk) || 0); closeModal(); toast(t('Times saved'), 'ok'); } catch (x) { toast(errMsg(x), 'bad'); }
  };
  return (
    <form className="stack" onSubmit={save}>
      <SheetHead title={t('Fix times')} eyebrow={fmtD(date)} />
      <p className="muted small">{t('For a forgotten check-in or check-out, or a shift past midnight. The day is marked as manual and has no GPS.')}</p>
      <div className="formgrid">
        <label className="f">{t('Check in')}<input type="time" value={f.tin} onChange={(e) => setF({ ...f, tin: e.target.value })} /></label>
        <label className="f">{t('Check out')}<input type="time" value={f.tout} onChange={(e) => setF({ ...f, tout: e.target.value })} /></label>
        <label className="f">{t('Break (minutes)')}<input type="number" min={0} value={f.brk} onChange={(e) => setF({ ...f, brk: e.target.value })} /></label>
      </div>
      <button className="btn primary">{t('Save')}</button>
    </form>
  );
}

function openDay(me: User, d: string, items: Service[], users: User[], punches: Punch[]) {
  const T = todayStr();
  openModal(
    <>
      <SheetHead title={fmtDL(d)} eyebrow={d === T ? t('Today') : d < T ? t('Past day') : t('Upcoming')} />
      {me.role === 'admin' && Object.values(items.reduce<Record<string, Service[]>>((a, s) => { if (s.groupId) (a[s.groupId] ||= []).push(s); return a; }, {})).filter((g) => g.length > 1).map((g) => (
        <div className="summary" key={g[0].groupId}><b>{g[0].site}</b> · {t('Team of {n}', { n: g.length })} · {t('Team cost')} <b>{money(g.reduce((a, s) => a + (s.payType === 'daily' ? s.rate : (schedMin(s) / 60) * s.rate), 0))}</b></div>
      ))}
      {!items.length && <Empty>{t('Nothing scheduled on this day.')}</Empty>}
      <div className="list">
        {items.map((s) => {
          const u = users.find((x) => x.id === s.userId);
          const i = dayInfo(s, d, punches);
          return (
            <button className="item" key={s.id} onClick={() => { closeModal(); setTimeout(() => openService(me, s), 0); }}>
              {avatarOf(u)}
              <div className="grow">
                <div className="t1">{me.role === 'admin' ? u?.name + ' · ' : ''}{s.companyName || s.site}</div>
                <div className="t2">{s.site} · {s.start}–{s.end} · {money(s.rate)}{s.payType === 'daily' ? '/' + t('day') : '/h'}</div>
                {i.ps.length > 0 && <div className="t2">{i.ps.map((p) => fmtT(p.t) + ' ' + t({ in: 'in', out: 'out', break_start: 'break', break_end: 'back' }[p.type]) + (p.dist != null ? ' (' + fmtDist(p.dist) + ')' : '')).join(' · ')}</div>}
              </div>
              {i.state === 'done' ? <Pill kind="pri">{hm(i.paidMin + i.otMin)}</Pill> : i.state !== 'none' ? <Pill kind="ok">{t('Working')}</Pill> : d < T ? <Pill kind="bad">{t('Missed')}</Pill> : <Pill kind="mute">{t('Scheduled')}</Pill>}
            </button>
          );
        })}
      </div>
      <button className="btn primary" onClick={() => { closeModal(); setTimeout(() => openServiceForm(me, { date: d }), 0); }}><Plus size={17} />{t('Add service on this day')}</button>
    </>,
  );
}
