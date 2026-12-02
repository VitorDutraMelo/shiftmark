import { useState } from 'react';
import { Logo, Hero, Tock } from '../art';
import { logIn, signUp } from '../session';
import { t, useLang, setLang } from '../i18n';
import { errMsg } from '../ui';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { go } from '../App';
import { importFlow } from './Backup';

export default function Auth() {
  const lang = useLang();
  const count = useLiveQuery(() => db.users.count(), []);
  const [mode, setMode] = useState<'login' | 'signup' | null>(null);
  const m = mode ?? (count === 0 ? 'signup' : 'login');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '', password2: '', profession: '', cscs: '' });
  const up = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: k === 'cscs' ? e.target.value.replace(/\D/g, '') : e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      if (m === 'login') await logIn(f.email, f.password);
      else {
        if (f.password !== f.password2) throw new Error('The two passwords don’t match.');
        await signUp(f);
        go('profile');
      }
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <div className="auth-art">
        <Hero mood="idle" />
        <Tock mood="idle" size={70} />
      </div>
      <div className="auth-card card stack">
        <div className="center"><Logo size={52} slogan /></div>
        <div className="seg" role="group">
          <button type="button" aria-pressed={m === 'login'} onClick={() => { setMode('login'); setErr(''); }}>{t('Log in')}</button>
          <button type="button" aria-pressed={m === 'signup'} onClick={() => { setMode('signup'); setErr(''); }}>{t('Create profile')}</button>
        </div>
        <form className="stack" onSubmit={submit} noValidate>
          {m === 'signup' && <label className="f">{t('Full name')}<input value={f.name} onChange={up('name')} autoComplete="name" required /></label>}
          <label className="f">{t('Email')}<input type="email" value={f.email} onChange={up('email')} autoComplete={m === 'login' ? 'username' : 'email'} required /></label>
          {m === 'signup' && (
            <div className="formgrid">
              <label className="f">{t('Profession')} <span className="hint">{t('e.g. Carpenter, Fitter')}</span><input value={f.profession} onChange={up('profession')} /></label>
              <label className="f">{t('CSCS card number')} <span className="hint">{t('Optional')}</span><input inputMode="numeric" value={f.cscs} onChange={up('cscs')} maxLength={16} /></label>
            </div>
          )}
          <label className="f">{t('Password')}{m === 'signup' && <span className="hint">{t('At least 6 characters')}</span>}<input type="password" value={f.password} onChange={up('password')} autoComplete={m === 'login' ? 'current-password' : 'new-password'} required /></label>
          {m === 'signup' && <label className="f">{t('Confirm password')}<input type="password" value={f.password2} onChange={up('password2')} autoComplete="new-password" required /></label>}
          {err && <p className="err">{err}</p>}
          <button className="btn primary big" disabled={busy}>{m === 'login' ? t('Start my journey') : t('Create profile')}</button>
        </form>
        {m === 'signup' && count === 0 && <p className="note">{t('The first profile on this device is the owner (admin). You can work solo or add your team later.')}</p>}
        <p className="note">{t('Profiles and data are stored only in this browser on this device. The password locks the profile locally — it is not an online account.')}</p>
        <div className="row center">
          <button className="btn ghost sm" onClick={importFlow}>⬆ {t('Restore a backup')}</button>
          <button className="btn ghost sm" onClick={() => setLang(lang === 'en' ? 'pt' : 'en')}>{lang === 'en' ? 'Português (BR)' : 'English (UK)'}</button>
        </div>
      </div>
    </div>
  );
}
