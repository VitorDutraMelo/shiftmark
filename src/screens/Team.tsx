import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, hashPassword, uid, nowIso, COLORS, type User } from '../db';
import { dayInfo } from '../calc';
import { todayStr, fmtT } from '../time';
import { t } from '../i18n';
import { avatarOf, Pill, toast, confirmDialog, openModal, SheetHead, closeModal, errMsg } from '../ui';
import { openServiceForm } from './ServiceForm';
import { showAgendaOf } from './Calendar';
import { go } from '../App';

export default function Team({ me }: { me: User }) {
  const T = todayStr();
  const d = useLiveQuery(async () => {
    const [users, svcs] = await Promise.all([db.users.toArray(), db.services.where('dates').equals(T).toArray()]);
    const ps = await db.punches.where('date').equals(T).toArray();
    const all = await db.services.toArray();
    return { users: users.sort((a, b) => a.name.localeCompare(b.name)), svcs, ps, all };
  }, [T]);
  if (!d) return null;
  const toggleRole = async (u: User) => {
    if (u.role === 'admin' && d.users.filter((x) => x.role === 'admin').length < 2) return toast(t('There must be at least one admin.'), 'bad');
    if (!(await confirmDialog({ title: u.role === 'admin' ? t('Make worker?') : t('Make admin?'), body: t('Admins can schedule services for anyone and see all invoices on this device.'), ok: t('Confirm') }))) return;
    await db.users.update(u.id, { role: u.role === 'admin' ? 'worker' : 'admin' });
  };
  const toggleActive = async (u: User) => {
    if (u.id === me.id) return;
    if (!(await confirmDialog({ title: u.active ? t('Deactivate profile?') : t('Reactivate profile?'), body: t('Inactive workers can’t log in or be scheduled. Their history is kept.'), ok: t('Confirm') }))) return;
    await db.users.update(u.id, { active: !u.active });
  };
  return (
    <>
      <div className="page-head"><h1><Users size={22} />{t('Team')}</h1><button className="btn primary" onClick={() => openModal(<AddWorker />)}><Plus size={17} />{t('Add worker')}</button></div>
      <p className="muted small">{t('Team profiles live on this device only. Each worker logs in here with their own password. To use ShiftMark as a team across several phones, a future online backend is required — data does not sync between devices.')}</p>
      <div className="list">
        {d.users.map((u) => {
          const s = d.svcs.find((x) => x.userId === u.id);
          const i = s ? dayInfo(s, T, d.ps) : null;
          const days = d.all.filter((x) => x.userId === u.id).reduce((a, x) => a + x.dates.length, 0);
          return (
            <div className={'item' + (u.active ? '' : ' dim')} key={u.id}>
              {avatarOf(u)}
              <div className="grow">
                <div className="t1">{u.name} <span className="role">{u.role === 'admin' ? t('Admin') : t('Worker')}</span>{!u.active && <> <Pill kind="mute">{t('Inactive')}</Pill></>}</div>
                <div className="t2">{u.email}{u.phone ? ' · ' + u.phone : ''}{u.profession ? ' · ' + u.profession : ''}</div>
                <div className="t2">{u.cscs ? 'CSCS ' + u.cscs : t('No CSCS card')} · {u.utr ? 'UTR ' + u.utr : t('No UTR')} · {days} {t('scheduled days')}</div>
                <div className="t2">{u.emPhone ? t('Emergency') + ': ' + (u.emName ? u.emName + ' · ' : '') + u.emPhone : t('No emergency contact yet')}</div>
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  <button className="btn sm" onClick={() => openServiceForm(me, { date: T, userId: u.id })}><Plus size={17} />{t('Service')}</button>
                  <button className="btn sm" onClick={() => { showAgendaOf(u.id); go('calendar'); }}>{t('Agenda')}</button>
                  {u.id !== me.id && <button className="btn sm ghost" onClick={() => toggleRole(u)}>{u.role === 'admin' ? t('Make worker') : t('Make admin')}</button>}
                  {u.id !== me.id && <button className="btn sm ghost" onClick={() => toggleActive(u)}>{u.active ? t('Deactivate') : t('Reactivate')}</button>}
                  {u.id !== me.id && <button className="btn sm ghost" onClick={() => openModal(<ResetPw u={u} />)}>{t('Reset password')}</button>}
                </div>
              </div>
              <div className="right">
                {!s ? <Pill kind="mute">{t('Off today')}</Pill> : i!.state === 'working' ? <Pill kind="ok">{t('In since {t}', { t: fmtT(i!.tin!) })}</Pill> : i!.state === 'break' ? <Pill kind="warn">{t('On a break')}</Pill> : i!.state === 'done' ? <Pill kind="pri">{t('Finished')}</Pill> : <Pill kind="mute">{t('Not checked in')}</Pill>}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function AddWorker() {
  const [f, setF] = useState({ name: '', email: '', profession: '', pw: '' });
  const [err, setErr] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = f.email.trim().toLowerCase();
    if (!f.name.trim()) return setErr(t('Enter the full name.'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr(t('Enter a valid email address.'));
    if (f.pw.length < 6) return setErr(t('Your password needs at least 6 characters.'));
    try {
      const { hash, salt } = await hashPassword(f.pw);
      await db.transaction('rw', db.users, async () => {
        if (await db.users.where('email').equals(email).count()) throw new Error('There is already a profile with this email on this device. Log in instead.');
        const n = await db.users.count();
        await db.users.add({ id: uid(), name: f.name.trim(), email, pwHash: hash, pwSalt: salt, role: 'worker', profession: f.profession.trim(), phone: '', address: '', cscs: '', utr: '', emName: '', emPhone: '', bankName: '', accountName: '', sortCode: '', accountNumber: '', iban: '', taxNote: '', photo: '', color: COLORS[n % COLORS.length], active: true, defaultPayType: 'hourly', defaultRate: 0, createdAt: nowIso() });
      });
      closeModal(); toast(t('Worker added'), 'ok');
    } catch (x) { setErr(errMsg(x)); }
  };
  return (
    <form className="stack" onSubmit={save}>
      <SheetHead title={t('Add worker')} />
      <label className="f">{t('Full name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="f">{t('Email')}<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="f">{t('Profession')}<input value={f.profession} onChange={(e) => setF({ ...f, profession: e.target.value })} /></label>
      <label className="f">{t('Temporary password')}<input type="password" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} autoComplete="new-password" /></label>
      {err && <p className="err">{err}</p>}
      <button className="btn primary">{t('Add worker')}</button>
    </form>
  );
}

function ResetPw({ u }: { u: User }) {
  const [pw, setPw] = useState('');
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (pw.length < 6) return toast(t('Your password needs at least 6 characters.'), 'bad'); const h = await hashPassword(pw); await db.users.update(u.id, { pwHash: h.hash, pwSalt: h.salt }); closeModal(); toast(t('Password reset'), 'ok'); }}>
      <SheetHead title={t('Reset password')} eyebrow={u.name} />
      <label className="f">{t('New password')}<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
      <button className="btn primary">{t('Save')}</button>
    </form>
  );
}
