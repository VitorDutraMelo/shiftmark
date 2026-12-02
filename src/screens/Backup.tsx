import { Lock, Upload, Download, Undo2, DatabaseBackup } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, getMeta, storageInfo, requestPersistence } from '../db';
import { exportBackup, exportInvoicesCSV, exportTimesheetCSV, parseBackup, restoreBackup, getSafetyCopy, isEncrypted } from '../backup';
import { t } from '../i18n';
import { toast, confirmDialog, promptPassword, errMsg } from '../ui';
import { fmtDateTime } from '../time';
import { setSession } from '../session';

/** Pick a file, validate it fully, confirm, then restore (with an automatic safety copy). */
export async function importFlow() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  const file: File | null = await new Promise((res) => { input.onchange = () => res(input.files?.[0] || null); input.click(); });
  if (!file) return;
  try {
    const text = await file.text();
    let pw: string | undefined;
    try { if (isEncrypted(JSON.parse(text))) pw = (await promptPassword(t('Encrypted backup'), t('Enter the password used when this backup was exported.'))) ?? undefined; } catch { /* parse error handled below */ }
    const f = await parseBackup(text, pw);
    const c = f.counts;
    const ok = await confirmDialog({
      title: t('Restore this backup?'),
      body: (
        <div className="stack">
          <p>{t('Backup from {d}', { d: fmtDateTime(f.exportedAt) })}: {c.users} {t('profiles')}, {c.services} {t('services')}, {c.punches} {t('clock records')}, {c.invoices} {t('invoices')}, {c.payments} {t('payments')}.</p>
          <p><b>{t('All current data on this device will be replaced.')}</b> {t('A safety copy of the current data is downloaded first.')}</p>
        </div>
      ),
      ok: t('Restore'), danger: true, typeToConfirm: 'RESTORE',
    });
    if (!ok) return;
    await restoreBackup(f);
    setSession(null);
    toast(t('Backup restored. Log in with your profile.'), 'ok');
  } catch (e) {
    const m = errMsg(e);
    toast(m === 'PASSWORD_REQUIRED' ? t('A password is needed for this backup.') : t('Restore cancelled: {m} Your current data was not changed.', { m }), 'bad');
  }
}

export function BackupPanel({ userId, admin }: { userId: string; admin: boolean }) {
  const last = useLiveQuery(() => getMeta<string | null>('lastBackupAt', null), []);
  const [info, setInfo] = useState<{ persisted: boolean | null; usage: number | null; quota: number | null } | null>(null);
  useEffect(() => { storageInfo().then(setInfo); }, []);
  const counts = useLiveQuery(async () => ({ p: await db.punches.count(), i: await db.invoices.count(), s: await db.services.count() }), []);

  const doExport = async (enc: boolean) => {
    try {
      let pw: string | null = null;
      if (enc) { pw = await promptPassword(t('Encrypt backup'), t('Choose a password. You will need it to restore. It can’t be recovered if you forget it.'), true); if (!pw) return; }
      await exportBackup(pw);
      toast(t('Backup downloaded. Keep a copy outside this browser (cloud drive, email to yourself, computer).'), 'ok');
    } catch (e) { toast(errMsg(e), 'bad'); }
  };
  const persist = async () => { const r = await requestPersistence(); setInfo(await storageInfo()); toast(r ? t('Persistent storage granted.') : t('The browser did not grant persistent storage. Install the app to the home screen and keep regular backups.'), r ? 'ok' : 'info'); };
  const undo = async () => {
    const c = await getSafetyCopy();
    if (!c || !(await confirmDialog({ title: t('Undo last restore?'), body: t('Brings back the data saved just before the last restore ({d}).', { d: fmtDateTime(c.exportedAt) }), ok: t('Restore'), danger: true }))) return;
    try { await restoreBackup(c); setSession(null); toast(t('Backup restored. Log in with your profile.'), 'ok'); } catch (e) { toast(errMsg(e), 'bad'); }
  };
  const safety = useLiveQuery(() => getMeta<string | null>('lastRestoreAt', null), []);
  const mb = (n: number | null) => (n == null ? '—' : (n / 1048576).toFixed(1) + ' MB');

  return (
    <section className="card stack" id="backup">
      <div className="row"><span className="ibox"><DatabaseBackup size={20} /></span><h2>{t('Backup & Restore')}</h2></div>
      <p className="muted small">{t('Your data lives only in this browser on this device ({o}). Clearing site data, uninstalling the browser or losing the phone deletes it. Export a backup regularly and keep it somewhere safe.', { o: location.host })}</p>
      <div className="kv">
        <div><span>{t('Last backup')}</span><b className="sm">{last ? fmtDateTime(last) : t('Never')}</b></div>
        <div><span>{t('Records')}</span><b className="sm">{counts ? `${counts.s} / ${counts.p} / ${counts.i}` : '—'}</b></div>
        <div><span>{t('Persistent storage')}</span><b className="sm">{info?.persisted ? t('Yes') : info?.persisted === false ? t('No') : '—'}</b></div>
        <div><span>{t('Used')}</span><b className="sm">{mb(info?.usage ?? null)}</b></div>
      </div>
      <div className="row">
        <button className="btn primary" onClick={() => doExport(true)}><Lock size={16} />{t('Export Full Backup (encrypted)')}</button>
        <button className="btn" onClick={() => doExport(false)}>{t('Export Full Backup (unencrypted)')}</button>
      </div>
      <div className="row">
        <button className="btn" onClick={importFlow}><Upload size={16} />{t('Import Backup')}</button>
        <button className="btn" onClick={() => exportTimesheetCSV(admin ? null : userId)}><Download size={16} />{t('Export Timesheet CSV')}</button>
        <button className="btn" onClick={() => exportInvoicesCSV(admin ? null : userId)}><Download size={16} />{t('Export Invoices')}</button>
        {safety && <button className="btn ghost" onClick={undo}><Undo2 size={16} />{t('Undo last restore')}</button>}
        {!info?.persisted && <button className="btn ghost" onClick={persist}>{t('Request persistent storage')}</button>}
      </div>
      <p className="muted tiny">{t('Encrypted backups use AES-256-GCM with a key derived from your password (PBKDF2, 250,000 rounds). Unencrypted backups contain your personal, bank and tax details in plain text.')}</p>
    </section>
  );
}
