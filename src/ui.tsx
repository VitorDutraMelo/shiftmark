import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { t } from './i18n';

/* ---------- tiny global store for toasts, modal, fx ---------- */
type Toast = { id: number; msg: string; kind: 'ok' | 'bad' | 'info' };
type Modal = { id: number; node: ReactNode; wide?: boolean; onClose?: () => void };
const state = { toasts: [] as Toast[], modals: [] as Modal[], fx: null as null | { kind: 'in' | 'out' | 'break' | 'done'; id: number } };
const subs = new Set<() => void>();
const emit = () => { Object.assign(state, { ...state }); snap = { ...state }; subs.forEach((f) => f()); };
let snap = { ...state };
const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap);

let tid = 0;
export function toast(msg: string, kind: Toast['kind'] = 'info') {
  const id = ++tid;
  state.toasts = [...state.toasts, { id, msg, kind }].slice(-3);
  emit();
  setTimeout(() => { state.toasts = state.toasts.filter((x) => x.id !== id); emit(); }, kind === 'bad' ? 5500 : 3200);
}
export function openModal(node: ReactNode, wide = false, onClose?: () => void) { state.modals = [...state.modals, { id: ++tid, node, wide, onClose }]; emit(); }
export function closeModal() { const top = state.modals[state.modals.length - 1]; state.modals = state.modals.slice(0, -1); emit(); top?.onClose?.(); }
export function fx(kind: 'in' | 'out' | 'break' | 'done') { state.fx = { kind, id: ++tid }; emit(); setTimeout(() => { state.fx = null; emit(); }, 1900); }

export function Overlays() {
  const s = useStore();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && state.modals.length) closeModal(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { document.body.style.overflow = s.modals.length ? 'hidden' : ''; }, [s.modals.length]);
  return (
    <>
      {s.modals.map((m, i) => (
        <div key={m.id} className="modal" style={{ zIndex: 50 + i }} onMouseDown={(e) => { if (e.target === e.currentTarget && i === s.modals.length - 1) closeModal(); }}>
          <div className={'sheet' + (m.wide ? ' wide' : '')} role="dialog" aria-modal="true">{m.node}</div>
        </div>
      ))}
      <div className="toasts" aria-live="polite">{s.toasts.map((x) => <div key={x.id} className={'toast ' + x.kind}>{x.msg}</div>)}</div>
      {s.fx && <Burst key={s.fx.id} kind={s.fx.kind} />}
    </>
  );
}

function Burst({ kind }: { kind: 'in' | 'out' | 'break' | 'done' }) {
  const label = { in: t('Journey started!'), out: t('Day complete!'), break: t('Rest time'), done: t('Quest complete!') }[kind];
  const colors = ['#f5c04a', '#f27fa8', '#8b6cf0', '#5cc6a7', '#9fd0ff'];
  return (
    <div className={'burst burst-' + kind} aria-hidden="true">
      <div className="burst-ring" />
      {Array.from({ length: 18 }).map((_, i) => (
        <i key={i} style={{ ['--a' as string]: (i * 20) + 'deg', ['--d' as string]: 90 + (i % 3) * 30 + 'px', background: colors[i % colors.length], animationDelay: (i % 4) * 0.03 + 's' }} />
      ))}
      <div className="burst-label">{label}</div>
    </div>
  );
}

export function SheetHead({ title, eyebrow }: { title: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="sheet-head">
      <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h2>{title}</h2></div>
      <button className="x" onClick={closeModal} aria-label={t('Close')}>×</button>
    </div>
  );
}

/** Confirmation dialog. Resolves true when confirmed. */
export function confirmDialog(opts: { title: string; body: ReactNode; ok: string; danger?: boolean; typeToConfirm?: string }): Promise<boolean> {
  return new Promise((res) => {
    const Inner = () => {
      const [v, setV] = useState('');
      const okEnabled = !opts.typeToConfirm || v.trim().toUpperCase() === opts.typeToConfirm.toUpperCase();
      return (
        <div className="stack">
          <div className="sheet-head"><h2>{opts.title}</h2></div>
          <div className="muted-2">{opts.body}</div>
          {opts.typeToConfirm && (
            <label className="f">{t('Type {w} to confirm', { w: opts.typeToConfirm })}<input value={v} onChange={(e) => setV(e.target.value)} autoFocus /></label>
          )}
          <div className="row end">
            <button className="btn ghost" onClick={() => { closeModal(); res(false); }}>{t('Cancel')}</button>
            <button className={'btn ' + (opts.danger ? 'danger-fill' : 'primary')} disabled={!okEnabled} onClick={() => { res(true); closeModal(); }}>{opts.ok}</button>
          </div>
        </div>
      );
    };
    openModal(<Inner />, false, () => res(false));
  });
}

export function promptPassword(title: string, body: string, confirm = false): Promise<string | null> {
  return new Promise((res) => {
    const Inner = () => {
      const [a, setA] = useState('');
      const [b, setB] = useState('');
      const [err, setErr] = useState('');
      const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (a.length < 8) return setErr(t('Use at least 8 characters.'));
        if (confirm && a !== b) return setErr(t('The two passwords don’t match.'));
        res(a); closeModal();
      };
      return (
        <form className="stack" onSubmit={submit}>
          <div className="sheet-head"><h2>{title}</h2></div>
          <p className="muted-2">{body}</p>
          <label className="f">{t('Password')}<input type="password" value={a} onChange={(e) => setA(e.target.value)} autoFocus autoComplete="new-password" /></label>
          {confirm && <label className="f">{t('Confirm password')}<input type="password" value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" /></label>}
          {err && <p className="err">{err}</p>}
          <div className="row end"><button type="button" className="btn ghost" onClick={() => { closeModal(); res(null); }}>{t('Cancel')}</button><button className="btn primary">{t('Continue')}</button></div>
        </form>
      );
    };
    openModal(<Inner />, false, () => res(null));
  });
}

export function Pill({ kind, children }: { kind: 'ok' | 'warn' | 'bad' | 'pri' | 'mute' | 'pink'; children: ReactNode }) {
  return <span className={'pill ' + kind}>{children}</span>;
}

export function Empty({ children, art }: { children: ReactNode; art?: ReactNode }) {
  return <div className="empty">{art}{children}</div>;
}

export function useNow(ms = 1000) {
  const [n, setN] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setN(new Date()), ms); return () => clearInterval(i); }, [ms]);
  return n;
}

export function avatarOf(u: { name: string; photo?: string; color?: string } | undefined, cls = '') {
  if (!u) return <span className={'avatar ' + cls} />;
  const ini = u.name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
  if (u.photo) return <span className={'avatar ' + cls} style={{ backgroundImage: `url(${u.photo})` }} role="img" aria-label={u.name} />;
  return <span className={'avatar ' + cls} style={{ background: u.color || '#8b6cf0' }} aria-hidden="true">{ini}</span>;
}

export function errMsg(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/QuotaExceeded/i.test(m)) return t('Storage is full. Export a backup and free up space on this device.');
  return t(m);
}
