import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800-italic.css';
import './styles.css';
import App from './App';
import { db, requestPersistence } from './db';
import { getLang } from './i18n';

document.documentElement.lang = getLang() === 'pt' ? 'pt-BR' : 'en-GB';
const root = createRoot(document.getElementById('root')!);

function Fatal({ msg }: { msg: string }) {
  return (
    <div className="wrap fatal">
      <h1>ShiftMark can’t open its storage</h1>
      <p>{msg}</p>
      <p>Your data has not been deleted. Common causes: private/incognito mode, storage disabled for this site, or the device is out of space. Close other tabs of ShiftMark and reload.</p>
      <button className="btn primary" onClick={() => location.reload()}>Reload</button>
    </div>
  );
}

db.open()
  .then(() => {
    root.render(<React.StrictMode><App /></React.StrictMode>);
    requestPersistence();
  })
  .catch((e) => {
    console.error(e);
    document.getElementById('splash')?.classList.add('gone');
    root.render(<Fatal msg={String(e?.message || e)} />);
  });

// Another tab upgraded the schema: reload to stay consistent instead of failing writes.
db.on('versionchange', () => { db.close(); location.reload(); return false; });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      const notify = (w: ServiceWorker) => window.dispatchEvent(new CustomEvent('sm-update', { detail: w }));
      if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) notify(w); });
      });
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    });
    // The very first install also fires controllerchange; only a later change is an update.
    let controlled = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!controlled) { controlled = true; return; } if (!reloaded) { reloaded = true; location.reload(); } });
  });
}
