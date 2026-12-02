import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type User, type Service, type PunchType } from '../db';
import { dayInfo, haversine, summarise, allowed, schedMin } from '../calc';
import { todayStr, fmtLongToday, fmtTS, fmtT, hm, hms, money, fmtDist, weekStart, monthStart, monthEnd, addDays, fmtD } from '../time';
import { Scene, Radar, Icon, Tock } from '../art';
import { t } from '../i18n';
import { useNow, Pill, toast, fx, errMsg, avatarOf, confirmDialog } from '../ui';
import { useGps, locate } from '../gps';
import { recordPunch, autoDraftForService } from '../actions';
import { openServiceForm } from './ServiceForm';
import { openInvoice } from './Invoices';
import { backupDue } from '../backup';
import { go } from '../App';

const LABEL: Record<PunchType, string> = { in: 'Checked in', break_start: 'Break started', break_end: 'Break ended', out: 'Checked out' };
const DOT: Record<PunchType, string> = { in: 'var(--mint)', break_start: 'var(--gold)', break_end: 'var(--gold)', out: 'var(--pink)' };

export default function Home({ me }: { me: User }) {
  const now = useNow(1000);
  const T = todayStr();
  const gps = useGps();
  const services = useLiveQuery(() => db.services.where('userId').equals(me.id).toArray(), [me.id]) ?? [];
  const punches = useLiveQuery(() => db.punches.where('userId').equals(me.id).toArray(), [me.id]) ?? [];
  const expenses = useLiveQuery(() => db.expenses.where('userId').equals(me.id).toArray(), [me.id]) ?? [];
  const due = useLiveQuery(() => backupDue(), [punches.length]);
  const todays = services.filter((s) => s.dates.includes(T)).sort((a, b) => (a.start < b.start ? -1 : 1));
  const [selId, setSelId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // default: the service in progress, else the next one not done
  const s: Service | undefined = useMemo(() => {
    if (selId) { const x = todays.find((y) => y.id === selId); if (x) return x; }
    const active = todays.find((x) => { const st = dayInfo(x, T, punches).state; return st === 'working' || st === 'break'; });
    return active || todays.find((x) => dayInfo(x, T, punches).state === 'none') || todays[0];
  }, [todays, selId, punches, T]);
  const info = s ? dayInfo(s, T, punches, now) : null;
  const mood = info ? (info.state === 'none' ? 'idle' : info.state) : 'idle';
  const h = Number(fmtT(now).slice(0, 2));
  const night = h < 7 || h >= 19;

  const hasCoords = !!s && s.lat != null && s.lng != null;
  useEffect(() => { if (hasCoords && !gps.pos && !gps.busy && !gps.err && gps.perm !== 'denied') locate().catch(() => {}); }, [hasCoords]); // eslint-disable-line
  const dist = hasCoords && gps.pos ? haversine(gps.pos, { lat: s!.lat!, lng: s!.lng! }) : null;
  const inside = dist != null && dist <= (s?.radius || 200);

  const wk = summarise(services, punches, expenses, weekStart(T), addDays(weekStart(T), 6));
  const mo = summarise(services, punches, expenses, monthStart(T), monthEnd(T));
  const dayEarn = info ? info.amount : 0;
  const next = services.flatMap((x) => x.dates.filter((d) => d > T).map((d) => ({ d, x }))).sort((a, b) => (a.d < b.d ? -1 : 1))[0];

  async function punch(type: PunchType) {
    if (!s || busy) return;
    setBusy(true);
    try {
      let pos = null, d: number | null = null;
      if (hasCoords) {
        try { pos = await locate(); d = haversine(pos, { lat: s.lat!, lng: s.lng! }); }
        catch (e) { if (s.gpsRequired) throw new Error(errMsg(e) + ' ' + t('GPS is required for this service.')); }
        if (s.gpsRequired && d != null && d > s.radius) {
          throw new Error(t('You are {d} from {site}. You need to be within {r} m.', { d: fmtDist(d), site: s.site, r: s.radius }));
        }
      } else if (s.gpsRequired) {
        throw new Error(t('This service requires GPS but has no map position. Edit the service and set its location.'));
      }
      if (type === 'out') {
        const ok = await confirmDialog({ title: t('Check out now?'), body: t('This finishes your day at {site}. You can’t check in again today for this service.', { site: s.site }), ok: t('Check out') });
        if (!ok) return;
      }
      const r = await recordPunch(s.id, me.id, type, pos, d);
      fx(type === 'in' ? 'in' : type === 'out' ? (r.isLastDay ? 'done' : 'out') : 'break');
      toast(t(LABEL[type]) + ' · ' + fmtT(r.punch.t) + (d != null ? ' · ' + fmtDist(d) : ''), 'ok');
      if (type === 'out' && r.isLastDay && s.autoInvoice) {
        const inv = await autoDraftForService(s, me.id);
        if (inv) setTimeout(() => openInvoice(inv.id, true), 1200);
      }
    } catch (e) {
      toast(errMsg(e), 'bad');
    } finally { setBusy(false); }
  }

  const ok = info ? allowed(info.state) : { in: false, out: false, break_start: false, break_end: false };
  const stateLabel = !info ? t('No service today') : { none: t('Waiting to start'), working: t('Working'), break: t('On a break'), done: t('Day complete') }[info.state];

  return (
    <>
      {due && (
        <div className="banner warn row between">
          <span>{t('Keep your history safe: export a backup and store it outside this browser.')}</span>
          <button className="btn sm" onClick={() => { go('profile'); setTimeout(() => document.getElementById('backup')?.scrollIntoView({ behavior: 'smooth' }), 200); }}>{t('Back up now')}</button>
        </div>
      )}
      <section className="home-hero card-scene">
        <Scene mood={mood} night={night} />
        <div className="hud">
          <div className="hud-l">
            <div className="eyebrow light">{fmtLongToday(now)}</div>
            <div className="clock tnum">{fmtTS(now)}</div>
          </div>
          <div className="hud-r">
            <span className={'status-badge st-' + (info?.state || 'none')}>{stateLabel}</span>
          </div>
        </div>
      </section>

      {todays.length > 1 && (
        <div className="seg scroll" role="group" aria-label={t('Today’s services')}>
          {todays.map((x) => <button key={x.id} aria-pressed={x.id === s?.id} onClick={() => setSelId(x.id)}>{x.start} · {x.site}</button>)}
        </div>
      )}

      {!s ? (
        <div className="quest-empty card stack center">
          <Tock mood="idle" size={90} />
          <h2>{t('No service today')}</h2>
          <p className="muted">{next ? t('Next: {site} on {date}.', { site: next.x.site, date: fmtD(next.d) }) : t('Add a service to start tracking your time, earnings and invoices.')}</p>
          <div className="row center">
            <button className="btn primary" onClick={() => openServiceForm(me, { date: T })}>+ {t('Add service for today')}</button>
            <button className="btn" onClick={() => go('calendar')}>{t('Open calendar')}</button>
          </div>
        </div>
      ) : (
        <>
          <section className="card quest stack">
            <div className="row between">
              <span className="eyebrow">{t('Today’s quest')}</span>
              {info!.state === 'working' ? <Pill kind="ok">{t('Working')}</Pill> : info!.state === 'break' ? <Pill kind="warn">{t('On a break')}</Pill> : info!.state === 'done' ? <Pill kind="pri">{t('Day complete')}</Pill> : <Pill kind="mute">{t('Not checked in')}</Pill>}
            </div>
            <div className="quest-title">
              <span className="qi"><Icon.building /></span>
              <div style={{ minWidth: 0 }}>
                <div className="site">{s.companyName || t('No company')}</div>
                <div className="muted small">{s.profession ? s.profession + ' · ' : ''}{s.site}{s.address ? ' — ' + s.address : ''}</div>
              </div>
            </div>
            <div className="timer">
              <div className="eyebrow">{t('Time worked')}</div>
              <div className="timer-v tnum">{info!.tin ? hms((info!.workedMin || 0) * 60000) : '00:00:00'}</div>
              {info!.breakMin > 0 && <div className="muted small">{t('Breaks')}: {hm(info!.breakMin)}{s.paidBreak ? ' (' + t('paid') + ')' : ' (' + t('unpaid') + ')'}</div>}
            </div>
            <div className="kv">
              <div><span>{t('Hours')}</span><b>{s.start}–{s.end}</b></div>
              <div><span>{s.payType === 'daily' ? t('Day rate') : t('Hourly rate')}</span><b>{money(s.rate)}{s.payType === 'daily' ? '' : '/h'}</b></div>
              <div><span>{t('Day')}</span><b>{s.dates.indexOf(T) + 1} / {s.dates.length}</b></div>
              <div><span>{info!.state === 'done' ? t('Earned today') : t('Estimated today')}</span><b className="gold">{money(info!.state === 'none' ? (s.payType === 'daily' ? s.rate : (schedMin(s) / 60) * s.rate) : dayEarn)}</b></div>
            </div>
            {s.dates[s.dates.length - 1] === T && s.autoInvoice && info!.state !== 'done' && <p className="hint-line">{t('Last day of this service. A draft invoice is prepared for your review when you check out.')}</p>}
          </section>

          <section className="actions">
            <button className="act act-in" disabled={!ok.in || busy} onClick={() => punch('in')}><span className="ai">▶</span>{t('Check in')}</button>
            <button className="act act-out" disabled={!ok.out || busy} onClick={() => punch('out')}><span className="ai">■</span>{t('Check out')}</button>
            <button className="act act-bs" disabled={!ok.break_start || busy} onClick={() => punch('break_start')}><span className="ai">☕</span>{t('Start break')}</button>
            <button className="act act-be" disabled={!ok.break_end || busy} onClick={() => punch('break_end')}><span className="ai">⚡</span>{t('End break')}</button>
          </section>

          <div className="grid2">
            <section className="card stack">
              <div className="row between">
                <span className="eyebrow">{t('Location')}</span>
                {!hasCoords ? <Pill kind="mute">{t('No map position')}</Pill> : dist == null ? <Pill kind="mute">{gps.busy ? t('Locating…') : t('Unknown')}</Pill> : inside ? <Pill kind="ok">{t('Inside the {r} m zone', { r: s.radius })}</Pill> : <Pill kind="bad">{t('Outside the zone')}</Pill>}
              </div>
              <div className="radar">
                <Radar dist={dist} radius={s.radius || 200} />
                <div className="txt">
                  <div className="dist tnum">{dist == null ? '—' : fmtDist(dist)}</div>
                  <p className="muted small">
                    {!hasCoords ? t('This service has no map position, so distance can’t be checked.') : gps.err ? t(gps.err) : dist == null ? t('Reading your GPS…') : t('from {site}.', { site: s.site })}
                    {' '}{s.gpsRequired ? t('GPS required: actions only work inside the zone.') : t('GPS optional for this service.')}
                  </p>
                  {gps.pos && <p className="muted tiny">{t('Accuracy ±{a} m · updated {t}', { a: Math.round(gps.pos.acc), t: fmtT(new Date(gps.pos.at)) })}</p>}
                  <button className="btn sm" disabled={gps.busy} onClick={() => locate().catch(() => {})}>{gps.pos ? t('Refresh location') : t('Locate me')}</button>
                </div>
              </div>
              <p className="muted tiny">{t('Location is checked on this device only. It is not verified by a server.')}</p>
            </section>
            <section className="card stack">
              <span className="eyebrow">{t('Today’s log')}</span>
              {info!.ps.length ? (
                <ul className="timeline">
                  {info!.ps.map((p) => (
                    <li key={p.id}><span className="t tnum">{fmtT(p.t)}</span><span className="dot" style={{ background: DOT[p.type] }} /><span className="grow">{t(LABEL[p.type])}</span><span className="muted tiny">{p.dist != null ? fmtDist(p.dist) : t('no GPS')}</span></li>
                  ))}
                </ul>
              ) : <p className="muted">{t('Nothing recorded yet today.')}</p>}
              <span className="eyebrow">{t('This service')}</span>
              <div className="daylist">
                {s.dates.map((d) => {
                  const i = dayInfo(s, d, punches, now);
                  return <div className="d" key={d}><span>{fmtD(d)}</span>{i.state === 'done' ? <span className="tnum">{hm(i.paidMin + i.otMin)} · {money(i.amount)}</span> : d === T ? <Pill kind="pri">{t('Today')}</Pill> : d < T ? (i.state === 'none' ? <Pill kind="bad">{t('Missed')}</Pill> : <Pill kind="warn">{t('Open')}</Pill>) : <span className="muted">{t('Upcoming')}</span>}</div>;
                })}
              </div>
            </section>
          </div>
        </>
      )}

      <section className="earn">
        <div className="earn-c"><span className="ic"><Icon.coin /></span><div><span>{t('Today')}</span><b className="tnum">{money(dayEarn)}</b></div></div>
        <div className="earn-c"><span className="ic"><Icon.gem /></span><div><span>{t('This week')}</span><b className="tnum">{money(wk.net)}</b></div></div>
        <div className="earn-c"><span className="ic"><Icon.inv /></span><div><span>{t('This month')}</span><b className="tnum">{money(mo.net)}</b></div></div>
      </section>

      {me.role === 'admin' && <TeamToday me={me} />}
    </>
  );
}

function TeamToday({ me }: { me: User }) {
  const T = todayStr();
  const now = useNow(30000);
  const data = useLiveQuery(async () => {
    const svcs = await db.services.where('dates').equals(T).toArray();
    const ids = svcs.map((s) => s.id);
    const ps = await db.punches.where('serviceId').anyOf(ids).toArray();
    const users = await db.users.toArray();
    const invs = (await db.invoices.orderBy('createdAt').reverse().limit(3).toArray());
    return { svcs, ps, users, invs };
  }, [T]);
  if (!data) return null;
  const others = data.svcs.filter((s) => s.userId !== me.id);
  if (!others.length && data.users.length < 2) return null;
  const st = { none: 0, working: 0, break: 0, done: 0 };
  const rows = others.map((s) => { const i = dayInfo(s, T, data.ps, now); st[i.state]++; return { s, i, u: data.users.find((u) => u.id === s.userId) }; });
  return (
    <section className="stack">
      <div className="row between"><h2>{t('Team today')}</h2><button className="btn sm primary" onClick={() => openServiceForm(me, { date: T })}>+ {t('New service')}</button></div>
      <div className="stats">
        <div className="stat"><b style={{ color: 'var(--mint-d)' }}>{st.working}</b><span>{t('Working')}</span></div>
        <div className="stat"><b style={{ color: 'var(--gold-d)' }}>{st.break}</b><span>{t('On a break')}</span></div>
        <div className="stat"><b>{st.none}</b><span>{t('Not checked in')}</span></div>
        <div className="stat"><b style={{ color: 'var(--pri)' }}>{st.done}</b><span>{t('Finished')}</span></div>
      </div>
      {rows.length ? (
        <div className="list">
          {rows.map(({ s, i, u }) => (
            <div className="item" key={s.id}>{avatarOf(u)}<div className="grow"><div className="t1">{u?.name}</div><div className="t2">{s.companyName} · {s.site} · {s.start}–{s.end}</div></div>
              {i.state === 'working' ? <Pill kind="ok">{t('In since {t}', { t: fmtT(i.tin!) })}</Pill> : i.state === 'break' ? <Pill kind="warn">{t('On a break')}</Pill> : i.state === 'done' ? <Pill kind="pri">{hm(i.paidMin + i.otMin)}</Pill> : <Pill kind="mute">{t('Not checked in')}</Pill>}
            </div>
          ))}
        </div>
      ) : <div className="empty">{t('No team services today.')}</div>}
      {data.invs.length > 0 && <><h2>{t('Latest invoices')}</h2><div className="list">{data.invs.map((i) => <button className="item" key={i.id} onClick={() => openInvoice(i.id)}><div className="grow"><div className="t1">{i.number || t('Draft')} · {i.snap.worker.name}</div><div className="t2">{i.snap.company.name}</div></div><b className="tnum">{money(i.snap.total)}</b></button>)}</div></>}
      <p className="muted tiny">{t('Team status only includes clock records made on this device.')}</p>
    </section>
  );
}
