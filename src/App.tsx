import { useEffect, useState, useSyncExternalStore } from 'react';
import { Logo, Icon } from './art';
import { Overlays, avatarOf } from './ui';
import { useMe } from './session';
import { t, useLang } from './i18n';
import Auth from './screens/Auth';
import Home from './screens/Home';
import Calendar from './screens/Calendar';
import Timesheet from './screens/Timesheet';
import Invoices from './screens/Invoices';
import Profile from './screens/Profile';
import Team from './screens/Team';

export type Tab = 'home' | 'calendar' | 'timesheet' | 'invoices' | 'profile' | 'team';
const subs = new Set<() => void>();
window.addEventListener('hashchange', () => subs.forEach((f) => f()));
const readTab = () => (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home') as Tab;
export const useTab = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, readTab);
export function go(tab: Tab) { if (readTab() !== tab) location.hash = '#/' + tab; window.scrollTo(0, 0); }

export default function App() {
  useLang();
  const me = useMe();
  const tab = useTab();
  const [ready, setReady] = useState(false);
  useEffect(() => { const i = setTimeout(() => setReady(true), 350); return () => clearTimeout(i); }, []);
  useEffect(() => {
    if (!ready) return;
    const el = document.getElementById('splash');
    el?.classList.add('gone');
    const i = setTimeout(() => el?.remove(), 600);
    return () => clearTimeout(i);
  }, [ready]);
  const [upd, setUpd] = useState<ServiceWorker | null>(null);
  useEffect(() => { const f = (e: Event) => setUpd((e as CustomEvent).detail); window.addEventListener('sm-update', f); return () => window.removeEventListener('sm-update', f); }, []);
  const updateBar = upd && (
    <div className="update-bar"><span>{t('A new version of ShiftMark is ready. Your data is kept.')}</span><button className="btn sm primary" onClick={() => upd.postMessage('SKIP_WAITING')}>{t('Update')}</button></div>
  );

  if (me === undefined) return null;
  if (!me) return (<>{updateBar}<Auth /><Overlays /></>);

  const admin = me.role === 'admin';
  const tabs: [Tab, string, () => JSX.Element][] = [
    ['home', t('Home'), Icon.home],
    ['calendar', t('Calendar'), Icon.cal],
    ['timesheet', t('Timesheet'), Icon.sheet],
    ['invoices', t('Invoices'), Icon.inv],
    ...(admin ? [['team', t('Team'), Icon.team] as [Tab, string, () => JSX.Element]] : []),
    ['profile', t('Profile'), Icon.me],
  ];
  const cur = tabs.some((x) => x[0] === tab) ? tab : 'home';

  return (
    <>
      {updateBar}
      <header className="top">
        <div className="wrap">
          <button className="plain" onClick={() => go('home')} aria-label="ShiftMark"><Logo size={34} /></button>
          <button className="who plain" onClick={() => go('profile')}>
            <div style={{ textAlign: 'right', minWidth: 0 }}>
              <div className="nm">{me.name}</div>
              <div className="role">{admin ? t('Admin') : t('Worker')}{me.profession ? ' · ' + me.profession : ''}</div>
            </div>
            {avatarOf(me)}
          </button>
        </div>
      </header>
      <main className="wrap" key={cur}>
        {cur === 'home' && <Home me={me} />}
        {cur === 'calendar' && <Calendar me={me} />}
        {cur === 'timesheet' && <Timesheet me={me} />}
        {cur === 'invoices' && <Invoices me={me} />}
        {cur === 'team' && <Team me={me} />}
        {cur === 'profile' && <Profile me={me} />}
      </main>
      <nav className="tabs" aria-label={t('Sections')}>
        <div className="in">
          {tabs.map(([k, label, Ic]) => (
            <button key={k} onClick={() => go(k)} aria-current={cur === k ? 'page' : undefined}>
              <span className="ic"><Ic /></span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
      <Overlays />
    </>
  );
}
