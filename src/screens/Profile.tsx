import { Plus, CircleUserRound, Camera, Globe, KeyRound, LogOut, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, setMeta, uid, nowIso, type User, type PayType } from '../db';
import { t, useLang, setLang } from '../i18n';
import { toast, avatarOf, confirmDialog, errMsg, openModal, SheetHead, closeModal } from '../ui';
import { setSession, changePassword } from '../session';
import { BackupPanel } from './Backup';
import { Logo } from '../art';

declare const __APP_VERSION__: string;

export default function Profile({ me }: { me: User }) {
  const lang = useLang();
  const [f, setF] = useState({ ...me, defaultRate: String(me.defaultRate || '') as unknown as number });
  useEffect(() => { setF({ ...me, defaultRate: String(me.defaultRate || '') as unknown as number }); }, [me.id]); // eslint-disable-line
  const [err, setErr] = useState('');
  const fld = (k: keyof User, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string, digits = false) => (
    <label className="f">{label}{hint && <span className="hint">{hint}</span>}
      <input value={String(f[k] ?? '')} onChange={(e) => setF({ ...f, [k]: digits ? e.target.value.replace(/\D/g, '') : e.target.value })} {...extra} />
    </label>
  );
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const email = String(f.email).trim().toLowerCase();
    if (!f.name.trim()) return setErr(t('Enter your full name.'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr(t('Enter a valid email address.'));
    try {
      await db.transaction('rw', db.users, async () => {
        const other = await db.users.where('email').equals(email).first();
        if (other && other.id !== me.id) throw new Error('Another profile already uses this email.');
        await db.users.update(me.id, {
          name: f.name.trim(), email, phone: f.phone.trim(), address: f.address.trim(), profession: f.profession.trim(), cscs: f.cscs, utr: f.utr,
          emName: f.emName.trim(), emPhone: f.emPhone.trim(), bankName: f.bankName.trim(), accountName: f.accountName.trim(), sortCode: f.sortCode.trim(),
          accountNumber: f.accountNumber, iban: f.iban.trim().toUpperCase(), taxNote: f.taxNote.trim(), defaultPayType: f.defaultPayType, defaultRate: parseFloat(String(f.defaultRate)) || 0,
        });
      });
      toast(t('Profile saved'), 'ok');
    } catch (x) { setErr(errMsg(x)); }
  };
  const photo = (file: File) => {
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const s = 320, c = document.createElement('canvas'); c.width = s; c.height = s;
        const k = Math.min(img.width, img.height);
        c.getContext('2d')!.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, s, s);
        try { await db.users.update(me.id, { photo: c.toDataURL('image/jpeg', 0.85) }); toast(t('Photo updated'), 'ok'); } catch (e) { toast(errMsg(e), 'bad'); }
      };
      img.onerror = () => toast(t('That file isn’t an image we can read.'), 'bad');
      img.src = rd.result as string;
    };
    rd.readAsDataURL(file);
  };

  return (
    <>
      <div className="page-head"><h1><CircleUserRound size={22} />{t('Profile')}</h1></div>
      <section className="card profile-card">
        {avatarOf(me, 'lg')}
        <div className="stack" style={{ gap: 6 }}>
          <h2>{me.name}</h2>
          <span className="role">{me.role === 'admin' ? t('Admin') : t('Worker')}{me.profession ? ' · ' + me.profession : ''}</span>
          <div className="row">
            <label className="btn sm" style={{ cursor: 'pointer' }}><Camera size={16} />{t('Change photo')}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && photo(e.target.files[0])} /></label>
            {me.photo && <button className="btn sm ghost" onClick={() => db.users.update(me.id, { photo: '' })}>{t('Remove')}</button>}
          </div>
        </div>
      </section>

      <form className="card stack" onSubmit={save} noValidate>
        <span className="eyebrow">{t('Personal details')}</span>
        <div className="formgrid">
          {fld('name', t('Full name'), { autoComplete: 'name' })}
          {fld('email', t('Email'), { type: 'email', autoComplete: 'email' })}
          {fld('phone', t('Phone'), { type: 'tel', autoComplete: 'tel' })}
          {fld('profession', t('Profession'))}
        </div>
        {fld('address', t('Address (shown on invoices)'), { autoComplete: 'street-address' })}
        <div className="formgrid">
          {fld('cscs', t('CSCS card number'), { inputMode: 'numeric', maxLength: 16 }, t('Optional'), true)}
          {fld('utr', t('UTR number'), { inputMode: 'numeric', maxLength: 10 }, t('Optional'), true)}
        </div>
        <span className="eyebrow">{t('Emergency contact')}</span>
        <div className="formgrid">
          {fld('emName', t('Contact name'), { placeholder: t('Name and relationship') })}
          {fld('emPhone', t('Emergency phone'), { type: 'tel' })}
        </div>
        <span className="eyebrow">{t('Bank details for invoices')}</span>
        <div className="formgrid">
          {fld('accountName', t('Account name'))}
          {fld('bankName', t('Bank'))}
          {fld('sortCode', t('Sort code'), { inputMode: 'numeric', placeholder: '00-00-00', maxLength: 8 })}
          {fld('accountNumber', t('Account number'), { inputMode: 'numeric', maxLength: 8 }, undefined, true)}
          {fld('iban', 'IBAN', {}, t('Optional'))}
        </div>
        <label className="f">{t('Tax information for invoices')} <span className="hint">{t('Optional — e.g. “Not VAT registered”, VAT number, CIS status')}</span>
          <textarea rows={2} value={f.taxNote} onChange={(e) => setF({ ...f, taxNote: e.target.value })} />
        </label>
        <span className="eyebrow">{t('Default pay for new services')}</span>
        <div className="formgrid">
          <label className="f">{t('Pay type')}<select value={f.defaultPayType} onChange={(e) => setF({ ...f, defaultPayType: e.target.value as PayType })}><option value="hourly">{t('Per hour')}</option><option value="daily">{t('Per day')}</option></select></label>
          <label className="f">{t('Rate (£)')}<input type="number" step={0.25} min={0} value={String(f.defaultRate)} onChange={(e) => setF({ ...f, defaultRate: e.target.value as unknown as number })} /></label>
        </div>
        {err && <p className="err">{err}</p>}
        <div className="row"><button className="btn primary">{t('Save profile')}</button></div>
      </form>

      <Directory me={me} />
      <BackupPanel userId={me.id} admin={me.role === 'admin'} />
      <Settings />

      <section className="card stack">
        <span className="eyebrow">{t('Account')}</span>
        <div className="row">
          <button className="btn" onClick={() => setLang(lang === 'en' ? 'pt' : 'en')}><Globe size={16} />{lang === 'en' ? 'Português (BR)' : 'English (UK)'}</button>
          <button className="btn" onClick={() => openModal(<PasswordForm userId={me.id} />)}><KeyRound size={16} />{t('Change password')}</button>
          <button className="btn" onClick={() => setSession(null)}><LogOut size={16} />{t('Log out')}</button>
        </div>
        <p className="muted tiny">{t('Logging out keeps all data on this device.')}</p>
      </section>
      <footer className="about"><Logo size={28} slogan /><p className="muted tiny">v{__APP_VERSION__} · {t('Data stays on this device. No account, no server, no tracking.')}</p></footer>
    </>
  );
}

function PasswordForm({ userId }: { userId: string }) {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [err, setErr] = useState('');
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await changePassword(userId, a, b); closeModal(); toast(t('Password changed'), 'ok'); } catch (x) { setErr(errMsg(x)); } }}>
      <SheetHead title={t('Change password')} />
      <label className="f">{t('Current password')}<input type="password" value={a} onChange={(e) => setA(e.target.value)} autoComplete="current-password" /></label>
      <label className="f">{t('New password')}<input type="password" value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" /></label>
      {err && <p className="err">{err}</p>}
      <button className="btn primary">{t('Save')}</button>
    </form>
  );
}

function Directory({ me }: { me: User }) {
  const admin = me.role === 'admin';
  const d = useLiveQuery(async () => ({
    companies: (await db.companies.toArray()).filter((c) => admin || c.ownerId === me.id).sort((a, b) => a.name.localeCompare(b.name)),
    places: (await db.places.toArray()).filter((p) => admin || p.ownerId === me.id).sort((a, b) => a.name.localeCompare(b.name)),
  }), [me.id, admin]);
  if (!d) return null;
  const editCompany = (c?: (typeof d.companies)[number]) => openModal(<CompanyForm me={me} c={c} />);
  const editPlace = (p?: (typeof d.places)[number]) => openModal(<PlaceForm me={me} p={p} />);
  return (
    <section className="card stack">
      <div className="row between"><span className="eyebrow">{t('Saved companies')}</span><button className="btn sm" onClick={() => editCompany()}><Plus size={17} />{t('Add')}</button></div>
      {d.companies.length ? <div className="daylist">{d.companies.map((c) => <button className="d linky" key={c.id} onClick={() => editCompany(c)}><span>{c.name}</span><span className="muted tiny">{c.address}</span></button>)}</div> : <p className="muted small">{t('Companies you work for appear here for quick reuse.')}</p>}
      <div className="row between"><span className="eyebrow">{t('Saved addresses')}</span><button className="btn sm" onClick={() => editPlace()}><Plus size={17} />{t('Add')}</button></div>
      {d.places.length ? <div className="daylist">{d.places.map((p) => <button className="d linky" key={p.id} onClick={() => editPlace(p)}><span>{p.name}</span><span className="muted tiny">{p.address}{p.lat != null && <MapPin size={13} />}</span></button>)}</div> : <p className="muted small">{t('Work addresses with a map position for GPS checks.')}</p>}
    </section>
  );
}

function CompanyForm({ me, c }: { me: User; c?: { id: string; name: string; address: string; email: string; phone: string; contact: string; notes: string } }) {
  const [f, setF] = useState(c || { id: '', name: '', address: '', email: '', phone: '', contact: '', notes: '' });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return toast(t('Enter the company name.'), 'bad');
    if (c) await db.companies.update(c.id, { name: f.name.trim(), address: f.address.trim(), email: f.email.trim(), phone: f.phone.trim(), contact: f.contact.trim(), notes: f.notes.trim() });
    else await db.companies.add({ ...f, id: uid(), ownerId: me.id, name: f.name.trim(), createdAt: nowIso() });
    closeModal(); toast(t('Company saved'), 'ok');
  };
  const del = async () => { if (c && await confirmDialog({ title: t('Delete company?'), body: t('Existing services and invoices keep the company name.'), ok: t('Delete'), danger: true })) { await db.companies.delete(c.id); } };
  return (
    <form className="stack" onSubmit={save}>
      <SheetHead title={c ? t('Edit company') : t('New company')} />
      <label className="f">{t('Company name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="f">{t('Company address')}<input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
      <div className="formgrid">
        <label className="f">{t('Email')}<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="f">{t('Phone')}<input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label className="f">{t('Contact person')}<input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>
      </div>
      <label className="f">{t('Notes')}<input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      <div className="row"><button className="btn primary">{t('Save')}</button>{c && <button type="button" className="btn danger" onClick={del}>{t('Delete')}</button>}</div>
    </form>
  );
}

function PlaceForm({ me, p }: { me: User; p?: { id: string; name: string; address: string; lat: number | null; lng: number | null } }) {
  const [f, setF] = useState({ name: p?.name || '', address: p?.address || '', lat: p?.lat != null ? String(p.lat) : '', lng: p?.lng != null ? String(p.lng) : '' });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = f.lat.trim() ? parseFloat(f.lat) : null, lng = f.lng.trim() ? parseFloat(f.lng) : null;
    if (!f.name.trim()) return toast(t('Enter the work location name.'), 'bad');
    if ((lat == null) !== (lng == null) || (lat != null && (isNaN(lat) || isNaN(lng!)))) return toast(t('Enter a valid latitude and longitude, or leave both empty.'), 'bad');
    if (p) await db.places.update(p.id, { name: f.name.trim(), address: f.address.trim(), lat, lng });
    else await db.places.add({ id: uid(), ownerId: me.id, name: f.name.trim(), address: f.address.trim(), lat, lng, createdAt: nowIso() });
    closeModal(); toast(t('Address saved'), 'ok');
  };
  const here = async () => { try { const { locate } = await import('../gps'); const x = await locate(); setF({ ...f, lat: x.lat.toFixed(6), lng: x.lng.toFixed(6) }); } catch (e) { toast(errMsg(e), 'bad'); } };
  const del = async () => { if (p && await confirmDialog({ title: t('Delete address?'), body: t('Existing services keep their own copy of the address.'), ok: t('Delete'), danger: true })) await db.places.delete(p.id); };
  return (
    <form className="stack" onSubmit={save}>
      <SheetHead title={p ? t('Edit address') : t('New address')} />
      <label className="f">{t('Location name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="f">{t('Full address')}<input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
      <div className="formgrid">
        <label className="f">{t('Latitude')}<input inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} /></label>
        <label className="f">{t('Longitude')}<input inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} /></label>
      </div>
      <button type="button" className="btn sm" onClick={here}><MapPin size={16} />{t('Use my current location')}</button>
      <div className="row"><button className="btn primary">{t('Save')}</button>{p && <button type="button" className="btn danger" onClick={del}>{t('Delete')}</button>}</div>
    </form>
  );
}

function Settings() {
  const [s, setS] = useState({ prefix: 'INV-', due: 14, seq: 0 });
  useEffect(() => { Promise.all([getMeta('invoicePrefix', 'INV-'), getMeta('dueDays', 14), getMeta('invoiceSeq', 0)]).then(([prefix, due, seq]) => setS({ prefix, due, seq })); }, []);
  const save = async () => {
    const prefix = s.prefix.trim().slice(0, 12) || 'INV-';
    await setMeta('invoicePrefix', prefix);
    await setMeta('dueDays', Math.max(0, Math.min(120, Number(s.due) || 0)));
    toast(t('Settings saved'), 'ok');
  };
  return (
    <section className="card stack">
      <span className="eyebrow">{t('Invoice settings')}</span>
      <div className="formgrid">
        <label className="f">{t('Number prefix')}<input value={s.prefix} onChange={(e) => setS({ ...s, prefix: e.target.value })} /></label>
        <label className="f">{t('Payment terms (days)')}<input type="number" min={0} max={120} value={s.due} onChange={(e) => setS({ ...s, due: Number(e.target.value) })} /></label>
      </div>
      <p className="muted tiny">{t('Next number: {n}. Numbers are never reused.', { n: s.prefix + String(s.seq + 1).padStart(4, '0') })}</p>
      <p className="muted tiny">{t('Currency GBP (£) · Time zone Europe/London · Weeks start on Monday · Dates DD/MM/YYYY')}</p>
      <div><button className="btn" onClick={save}>{t('Save settings')}</button></div>
    </section>
  );
}
