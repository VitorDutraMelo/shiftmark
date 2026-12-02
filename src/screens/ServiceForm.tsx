import { MapPin, Building2, CalendarDays, PoundSterling, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { db, uid, nowIso, type User, type Service, type PayType, type CalcMode, type DiscountType } from '../db';
import { addDays, datesBetween, dow, dowShort, fmtD, mins, money, todayStr, weekStart } from '../time';
import { t } from '../i18n';
import { openModal, closeModal, SheetHead, toast, errMsg, avatarOf } from '../ui';
import { saveServices } from '../actions';
import { locate } from '../gps';
import { schedMin } from '../calc';

export function openServiceForm(me: User, opts: { date?: string; service?: Service; userId?: string } = {}) {
  openModal(<ServiceForm me={me} {...opts} />, true);
}

function ServiceForm({ me, date, service, userId }: { me: User; date?: string; service?: Service; userId?: string }) {
  const admin = me.role === 'admin';
  const [users, setUsers] = useState<User[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string; address: string }[]>([]);
  const [places, setPlaces] = useState<{ id: string; name: string; address: string; lat: number | null; lng: number | null }[]>([]);
  useEffect(() => {
    db.users.toArray().then((u) => setUsers(u.filter((x) => x.active).sort((a, b) => a.name.localeCompare(b.name))));
    db.companies.toArray().then((c) => setCompanies(c.filter((x) => admin || x.ownerId === me.id).sort((a, b) => a.name.localeCompare(b.name))));
    db.places.toArray().then((p) => setPlaces(p.filter((x) => admin || x.ownerId === me.id).sort((a, b) => a.name.localeCompare(b.name))));
  }, [admin, me.id]);

  const d0 = service?.dates[0] || date || todayStr();
  const fri = addDays(weekStart(d0), 4);
  const [f, setF] = useState(() => ({
    userIds: service ? [service.userId] : [userId || me.id],
    companyId: service?.companyId || '',
    companyName: service?.companyName || '',
    companyAddress: service?.companyAddress || '',
    saveCompany: true,
    profession: service?.profession ?? me.profession,
    placeId: '',
    site: service?.site || '',
    address: service?.address || '',
    lat: service?.lat != null ? String(service.lat) : '',
    lng: service?.lng != null ? String(service.lng) : '',
    savePlace: !service,
    gpsRequired: service?.gpsRequired ?? false,
    radius: service?.radius ?? 200,
    from: service ? service.dates[0] : d0,
    to: service ? service.dates[service.dates.length - 1] : (date ? date : fri < d0 ? d0 : fri),
    dows: service ? [...new Set(service.dates.map(dow))] : date ? [dow(date)] : [1, 2, 3, 4, 5],
    excluded: [] as string[],
    start: service?.start || '08:00',
    end: service?.end || '17:00',
    payType: (service?.payType || me.defaultPayType || 'hourly') as PayType,
    rate: String(service?.rate ?? (me.defaultRate || '')),
    calcMode: (service?.calcMode || 'actual') as CalcMode,
    paidBreak: service?.paidBreak ?? false,
    overtime: service?.overtime ?? false,
    overtimeMult: String(service?.overtimeMult ?? 1.5),
    discountType: (service?.discountType || 'none') as DiscountType,
    discountValue: String(service?.discountValue ?? ''),
    autoInvoice: service?.autoInvoice ?? true,
    notes: service?.notes || '',
  }));
  // If editing, compute excluded dates (dates in range/dows not in service.dates)
  useEffect(() => {
    if (!service) return;
    const all = datesBetween(service.dates[0], service.dates[service.dates.length - 1]).filter((d) => f.dows.includes(dow(d)));
    setF((x) => ({ ...x, excluded: all.filter((d) => !service.dates.includes(d)) }));
  }, []); // eslint-disable-line
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const up = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const range = useMemo(() => (f.from && f.to && f.from <= f.to ? datesBetween(f.from, f.to).filter((d) => f.dows.includes(dow(d))) : []), [f.from, f.to, f.dows]);
  const dates = range.filter((d) => !f.excluded.includes(d));
  const per = f.start && f.end ? (mins(f.end) - mins(f.start)) / 60 : 0;
  const rate = parseFloat(f.rate) || 0;
  const est = f.payType === 'daily' ? rate * dates.length : per * rate * dates.length;

  const pickCompany = (id: string) => {
    const c = companies.find((x) => x.id === id);
    setF((x) => ({ ...x, companyId: id, companyName: c ? c.name : '', companyAddress: c ? c.address : '' }));
  };
  const pickPlace = (id: string) => {
    const p = places.find((x) => x.id === id);
    setF((x) => ({ ...x, placeId: id, site: p ? p.name : '', address: p ? p.address : '', lat: p?.lat != null ? String(p.lat) : '', lng: p?.lng != null ? String(p.lng) : '', savePlace: !p }));
  };
  const here = async () => {
    try { const p = await locate(); setF((x) => ({ ...x, lat: p.lat.toFixed(6), lng: p.lng.toFixed(6) })); toast(t('Map position set to where you are now.'), 'ok'); }
    catch (e) { toast(errMsg(e), 'bad'); }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const lat = f.lat.trim() === '' ? null : parseFloat(f.lat);
    const lng = f.lng.trim() === '' ? null : parseFloat(f.lng);
    if (!f.userIds.length) return setErr(t('Choose at least one worker.'));
    if (!f.companyName.trim()) return setErr(t('Enter the company name.'));
    if (!f.site.trim()) return setErr(t('Enter the work location name.'));
    if ((lat == null) !== (lng == null) || (lat != null && (isNaN(lat) || isNaN(lng!) || Math.abs(lat) > 90 || Math.abs(lng!) > 180))) return setErr(t('Enter a valid latitude and longitude, or leave both empty.'));
    if (f.gpsRequired && lat == null) return setErr(t('GPS required needs a map position. Use “Use my current location” or enter coordinates.'));
    if (!f.from || !f.to || f.from > f.to) return setErr(t('The end date must be on or after the start date.'));
    if (!dates.length) return setErr(t('No working days selected.'));
    if (dates.length > 366) return setErr(t('A service can have at most 366 days.'));
    if (!f.start || !f.end || mins(f.end) <= mins(f.start)) return setErr(t('The finish time must be after the start time.'));
    if (!(rate > 0)) return setErr(t('Enter a rate above £0.'));
    const dv = parseFloat(f.discountValue) || 0;
    if (f.discountType === 'percent' && (dv < 0 || dv > 100)) return setErr(t('Percentage discount must be between 0 and 100.'));
    if (f.discountType === 'fixed' && dv < 0) return setErr(t('Discount can’t be negative.'));
    setBusy(true);
    try {
      let companyId = f.companyId || null;
      if (!companyId && f.saveCompany) {
        const ex = (await db.companies.toArray()).find((c) => c.name.trim().toLowerCase() === f.companyName.trim().toLowerCase() && (admin || c.ownerId === me.id));
        companyId = ex?.id || uid();
        if (!ex) await db.companies.add({ id: companyId, ownerId: me.id, name: f.companyName.trim(), address: f.companyAddress.trim(), email: '', phone: '', contact: '', notes: '', createdAt: nowIso() });
      }
      if (!f.placeId && f.savePlace) {
        const ex = (await db.places.toArray()).find((p) => p.name.trim().toLowerCase() === f.site.trim().toLowerCase() && (admin || p.ownerId === me.id));
        if (!ex) await db.places.add({ id: uid(), ownerId: me.id, name: f.site.trim(), address: f.address.trim(), lat, lng, createdAt: nowIso() });
      }
      const gid = !service && f.userIds.length > 1 ? uid() : service?.groupId ?? null;
      const list: Service[] = f.userIds.map((u) => ({
        id: service ? service.id : uid(), groupId: gid, userId: u, createdBy: service?.createdBy || me.id,
        companyId, companyName: f.companyName.trim(), companyAddress: f.companyAddress.trim(), profession: f.profession.trim(),
        site: f.site.trim(), address: f.address.trim(), lat, lng, gpsRequired: f.gpsRequired, radius: Math.max(20, Number(f.radius) || 200),
        dates, start: f.start, end: f.end, payType: f.payType, rate, calcMode: f.calcMode, paidBreak: f.paidBreak,
        overtime: f.overtime, overtimeMult: Math.max(1, parseFloat(f.overtimeMult) || 1), discountType: f.discountType, discountValue: f.discountType === 'none' ? 0 : dv,
        autoInvoice: f.autoInvoice, notes: f.notes.trim(), createdAt: service?.createdAt || nowIso(), updatedAt: nowIso(),
      }));
      await saveServices(list, service?.id ?? null);
      closeModal();
      toast(service ? t('Service updated') : dates.length === 1 ? t('1 day added to the agenda') : t('{n} days added to the agenda', { n: dates.length }), 'ok');
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }

  const toggleUser = (id: string) => up('userIds', f.userIds.includes(id) ? f.userIds.filter((x) => x !== id) : [...f.userIds, id]);

  return (
    <>
      <SheetHead title={service ? t('Edit service') : t('New service')} />
      <form className="stack" onSubmit={submit} noValidate>
        {admin && !service && users.length > 1 && (
          <fieldset className="box stack">
            <legend><Users size={18} />{t('Who is working')} <span className="pill pri plain">{f.userIds.length}</span></legend>
            <input type="search" placeholder={t('Search by name')} value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="row"><button type="button" className="btn sm" onClick={() => up('userIds', users.filter((u) => u.role === 'worker').map((u) => u.id))}>{t('Select all workers')}</button><button type="button" className="btn sm ghost" onClick={() => up('userIds', [])}>{t('Clear')}</button></div>
            <div className="people">
              {users.filter((u) => u.name.toLowerCase().includes(q.trim().toLowerCase())).map((u) => (
                <label className="person" key={u.id}><input type="checkbox" checked={f.userIds.includes(u.id)} onChange={() => toggleUser(u.id)} />{avatarOf(u)}<span>{u.name}{u.id === me.id ? ' (' + t('me') + ')' : ''}</span></label>
              ))}
            </div>
            <p className="muted tiny">{t('Several workers = a collective service. Each one gets their own agenda entry and invoice.')}</p>
          </fieldset>
        )}

        <fieldset className="box stack">
          <legend><Building2 size={18} />{t('Company')}</legend>
          {companies.length > 0 && (
            <label className="f">{t('Saved companies')}
              <select value={f.companyId} onChange={(e) => pickCompany(e.target.value)}>
                <option value="">{t('New company…')}</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          <div className="formgrid">
            <label className="f">{t('Company name')}<input value={f.companyName} onChange={(e) => setF({ ...f, companyName: e.target.value, companyId: '' })} required /></label>
            <label className="f">{t('Company address')} <span className="hint">{t('Optional')}</span><input value={f.companyAddress} onChange={(e) => up('companyAddress', e.target.value)} /></label>
          </div>
          {!f.companyId && <label className="check"><input type="checkbox" checked={f.saveCompany} onChange={(e) => up('saveCompany', e.target.checked)} />{t('Save company for reuse')}</label>}
          <label className="f">{t('Profession / service performed')}<input value={f.profession} onChange={(e) => up('profession', e.target.value)} placeholder={t('e.g. Carpenter, Fitter, Cleaner')} /></label>
        </fieldset>

        <fieldset className="box stack">
          <legend><MapPin size={18} />{t('Work location')}</legend>
          {places.length > 0 && (
            <label className="f">{t('Saved addresses')}
              <select value={f.placeId} onChange={(e) => pickPlace(e.target.value)}>
                <option value="">{t('New address…')}</option>
                {places.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.address}</option>)}
              </select>
            </label>
          )}
          <div className="formgrid">
            <label className="f">{t('Location name')}<input value={f.site} onChange={(e) => setF({ ...f, site: e.target.value, placeId: '' })} placeholder={t('e.g. Holborn office')} /></label>
            <label className="f">{t('Full address')}<input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value, placeId: '' })} placeholder={t('Street, town, postcode')} /></label>
          </div>
          <div className="formgrid">
            <label className="f">{t('Latitude')}<input inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value, placeId: '' })} placeholder="51.5154" /></label>
            <label className="f">{t('Longitude')}<input inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value, placeId: '' })} placeholder="-0.1755" /></label>
          </div>
          <div className="row">
            <button type="button" className="btn sm" onClick={here}><MapPin size={16} />{t('Use my current location')}</button>
            {f.address && <a className="btn sm ghost" target="_blank" rel="noreferrer" href={'https://www.openstreetmap.org/search?query=' + encodeURIComponent(f.address)}>{t('Find on map')}</a>}
          </div>
          {!f.placeId && <label className="check"><input type="checkbox" checked={f.savePlace} onChange={(e) => up('savePlace', e.target.checked)} />{t('Save address for reuse')}</label>}
          <div className="formgrid">
            <label className="check"><input type="checkbox" checked={f.gpsRequired} onChange={(e) => up('gpsRequired', e.target.checked)} />{t('Require GPS to clock in/out')}</label>
            <label className="f">{t('Allowed radius (m)')}<input type="number" min={20} step={10} value={f.radius} onChange={(e) => up('radius', Number(e.target.value))} /></label>
          </div>
        </fieldset>

        <fieldset className="box stack">
          <legend><CalendarDays size={18} />{t('Schedule')}</legend>
          <div className="formgrid">
            <label className="f">{t('From')}<input type="date" value={f.from} onChange={(e) => up('from', e.target.value)} /></label>
            <label className="f">{t('To')}<input type="date" value={f.to} onChange={(e) => up('to', e.target.value)} /></label>
          </div>
          <div className="days">
            {[1, 2, 3, 4, 5, 6, 0].map((n) => (
              <label key={n}><input type="checkbox" checked={f.dows.includes(n)} onChange={() => up('dows', f.dows.includes(n) ? f.dows.filter((x) => x !== n) : [...f.dows, n])} /><span>{dowShort(n)}</span></label>
            ))}
          </div>
          {range.length > 0 && range.length <= 62 && (
            <div className="datechips">
              {range.map((d) => (
                <button type="button" key={d} className={f.excluded.includes(d) ? 'off' : ''} onClick={() => up('excluded', f.excluded.includes(d) ? f.excluded.filter((x) => x !== d) : [...f.excluded, d])}>{fmtD(d)}</button>
              ))}
            </div>
          )}
          <p className="muted tiny">{t('Tap a date to skip it.')}</p>
          <div className="formgrid">
            <label className="f">{t('Start time')}<input type="time" value={f.start} onChange={(e) => up('start', e.target.value)} /></label>
            <label className="f">{t('Finish time')}<input type="time" value={f.end} onChange={(e) => up('end', e.target.value)} /></label>
          </div>
        </fieldset>

        <fieldset className="box stack">
          <legend><PoundSterling size={18} />{t('Pay')}</legend>
          <div className="seg" role="group">
            <button type="button" aria-pressed={f.payType === 'hourly'} onClick={() => up('payType', 'hourly')}>{t('Per hour')}</button>
            <button type="button" aria-pressed={f.payType === 'daily'} onClick={() => up('payType', 'daily')}>{t('Per day')}</button>
          </div>
          <div className="formgrid">
            <label className="f">{f.payType === 'daily' ? t('Day rate (£)') : t('Hourly rate (£)')}<input type="number" min={0} step={0.25} inputMode="decimal" value={f.rate} onChange={(e) => up('rate', e.target.value)} /></label>
            {f.payType === 'hourly' && (
              <label className="f">{t('How paid hours are counted')}
                <select value={f.calcMode} onChange={(e) => up('calcMode', e.target.value as CalcMode)}>
                  <option value="actual">{t('Actual time from check-in to check-out')}</option>
                  <option value="booked">{t('Only inside the scheduled hours')}</option>
                </select>
              </label>
            )}
          </div>
          <div className="formgrid">
            <label className="check"><input type="checkbox" checked={f.paidBreak} onChange={(e) => up('paidBreak', e.target.checked)} />{t('Breaks are paid')}</label>
            <label className="check"><input type="checkbox" checked={f.overtime} onChange={(e) => up('overtime', e.target.checked)} />{t('Pay overtime')}</label>
            {f.overtime && <label className="f">{t('Overtime multiplier')}<input type="number" min={1} step={0.25} value={f.overtimeMult} onChange={(e) => up('overtimeMult', e.target.value)} /></label>}
          </div>
          <div className="formgrid">
            <label className="f">{t('Discount')}
              <select value={f.discountType} onChange={(e) => up('discountType', e.target.value as DiscountType)}>
                <option value="none">{t('No discount')}</option>
                <option value="percent">{t('Percentage (%)')}</option>
                <option value="fixed">{t('Fixed amount (£) per invoice')}</option>
              </select>
            </label>
            {f.discountType !== 'none' && <label className="f">{f.discountType === 'percent' ? '%' : '£'}<input type="number" min={0} step={0.5} value={f.discountValue} onChange={(e) => up('discountValue', e.target.value)} /></label>}
          </div>
          <label className="check"><input type="checkbox" checked={f.autoInvoice} onChange={(e) => up('autoInvoice', e.target.checked)} />{t('Prepare a draft invoice automatically after the last day')}</label>
        </fieldset>

        <label className="f">{t('Notes')} <span className="hint">{t('Optional')}</span><textarea rows={2} value={f.notes} onChange={(e) => up('notes', e.target.value)} placeholder={t('Who to ask for, parking, access…')} /></label>

        <div className="summary">
          {dates.length && per > 0 ? (
            <><b>{dates.length} {dates.length === 1 ? t('day') : t('days')}</b> · {fmtD(dates[0])}{dates.length > 1 ? ' – ' + fmtD(dates[dates.length - 1]) : ''} · {per.toFixed(1)} h/{t('day')} · {t('up to')} <b>{money(est)}</b>{f.userIds.length > 1 ? ' ' + t('each') : ''}
              {f.payType === 'hourly' && <div className="muted tiny">{t('Scheduled hours: {h} h/day', { h: (schedMin({ start: f.start, end: f.end }) / 60).toFixed(2) })}</div>}</>
          ) : t('Pick dates, days and hours to see the summary.')}
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn primary big" disabled={busy}>{service ? t('Save changes') : t('Add to agenda')}</button>
      </form>
    </>
  );
}
