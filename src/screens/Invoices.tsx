import { Plus, FileText, Download, Printer, Share2, RefreshCw, Pencil, Check, Mail, PoundSterling, TriangleAlert, CircleCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, uid, nowIso, type User, type Invoice, type InvoiceStatus } from '../db';
import { dayInfo } from '../calc';
import { addDays, fmtD, fmtDS, fmtT, money, monthEnd, monthStart, todayStr, weekStart } from '../time';
import { t } from '../i18n';
import { openModal, SheetHead, Pill, Empty, toast, errMsg, confirmDialog, closeModal } from '../ui';
import { createDraft, updateDraft, issueInvoice, setInvoiceStatus, recordPayment, deleteDraft, buildSnapshot, alreadyInvoiced } from '../actions';
const pdf = () => import('../pdf');
const downloadPdf = async (i: Invoice) => (await pdf()).downloadPdf(i);
const printPdf = async (i: Invoice) => (await pdf()).printPdf(i);
const sharePdf = async (i: Invoice) => (await pdf()).sharePdf(i);
import { exportInvoicesCSV } from '../backup';

const ST: Record<InvoiceStatus, [string, 'mute' | 'pri' | 'warn' | 'ok' | 'bad']> = {
  draft: ['Draft', 'mute'], issued: ['Issued', 'pri'], sent: ['Sent', 'warn'], paid: ['Paid', 'ok'], void: ['Void', 'bad'],
};
export const StatusPill = ({ s }: { s: InvoiceStatus }) => <Pill kind={ST[s][1]}>{t(ST[s][0])}</Pill>;

export default function Invoices({ me }: { me: User }) {
  const admin = me.role === 'admin';
  const [status, setStatus] = useState<'all' | 'open' | InvoiceStatus>('all');
  const [company, setCompany] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const data = useLiveQuery(async () => {
    const [invs, pays, users] = await Promise.all([admin ? db.invoices.toArray() : db.invoices.where('userId').equals(me.id).toArray(), db.payments.toArray(), db.users.toArray()]);
    return { invs, pays, users };
  }, [admin, me.id]);
  if (!data) return null;
  const paidOf = (i: Invoice) => { const r = data.pays.filter((p) => p.invoiceId === i.id).reduce((a, p) => a + p.amount, 0); return i.status === 'paid' ? Math.max(r, i.snap.total) : r; };
  const real = data.invs.filter((i) => i.status !== 'draft' && i.status !== 'void');
  const outstanding = real.reduce((a, i) => a + Math.max(0, i.snap.total - paidOf(i)), 0);
  const received = real.reduce((a, i) => a + paidOf(i), 0);
  const overdue = real.filter((i) => i.status !== 'paid' && i.dueDate < todayStr()).length;
  const companies = [...new Set(data.invs.map((i) => i.snap.company.name).filter(Boolean))].sort();
  const list = data.invs
    .filter((i) => status === 'all' || (status === 'open' ? i.status === 'issued' || i.status === 'sent' : i.status === status))
    .filter((i) => company === 'all' || i.snap.company.name === company)
    .filter((i) => (!from || i.issueDate >= from) && (!to || i.issueDate <= to))
    .sort((a, b) => (a.status === 'draft' ? -1 : b.status === 'draft' ? 1 : a.createdAt < b.createdAt ? 1 : -1));

  return (
    <>
      <div className="page-head"><h1><FileText size={22} />{t('Invoices')}</h1><button className="btn primary" onClick={() => openModal(<NewInvoice me={me} />, true)}><Plus size={17} />{t('New invoice')}</button></div>
      <section className="card due">
        <div><div className="muted small">{t('Total due')}</div><div className="big tnum">{money(outstanding)}</div><div className="muted small">{t('Unpaid invoices')}: {real.filter((i) => i.status !== 'paid').length}</div></div>
        {outstanding > 0 && <div className="flag"><TriangleAlert size={22} />{overdue ? t('Overdue') : t('Payment due')}</div>}
        {outstanding === 0 && real.length > 0 && <div className="flag" style={{ background: '#DCFCE7', color: '#166534' }}><CircleCheck size={22} />{t('All paid')}</div>}
      </section>
      <div className="stats three">
        <div className="stat"><b className="tnum" style={{ color: 'var(--mint-d)' }}>{money(received)}</b><span>{t('Received')}</span></div>
        <div className="stat"><b className="tnum">{real.length}</b><span>{t('Issued')}</span></div>
        <div className="stat"><b className="tnum" style={{ color: overdue ? 'var(--bad)' : undefined }}>{overdue}</b><span>{t('Overdue')}</span></div>
      </div>
      <div className="seg scroll" role="group">
        {([['all', t('All')], ['draft', t('Drafts')], ['open', t('Unpaid')], ['sent', t('Sent')], ['paid', t('Paid')], ['void', t('Void')]] as const).map(([k, l]) => <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>{l}</button>)}
      </div>
      <div className="formgrid">
        <label className="f">{t('Company')}<select value={company} onChange={(e) => setCompany(e.target.value)}><option value="all">{t('All companies')}</option>{companies.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="f">{t('Issued from')}<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="f">{t('Issued to')}<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {list.length ? (
        <div className="list">
          {list.map((i) => (
            <button className="item" key={i.id} onClick={() => openInvoice(i.id)}>
              <span className="ibox"><FileText size={20} /></span>
              <div className="grow">
                <div className="t1">{i.number || t('Draft')} · {i.snap.company.name || '—'}</div>
                <div className="t2">{admin ? i.snap.worker.name + ' · ' : ''}{fmtDS(i.snap.periodFrom)} – {fmtDS(i.snap.periodTo)} · {i.snap.lines.length} {t('lines')}</div>
                <div className="t2">{t('Due')} {fmtDS(i.dueDate)}{i.status !== 'paid' && i.status !== 'draft' && i.status !== 'void' && i.dueDate < todayStr() ? ' · ' + t('Overdue') : ''}</div>
              </div>
              <div className="right"><div className="t1 tnum">{money(i.snap.total)}</div><StatusPill s={i.status} /></div>
            </button>
          ))}
        </div>
      ) : <Empty art={<FileText size={28} />}>{t('No invoices here yet. Finish a service or tap “New invoice”.')}</Empty>}
      <button className="btn ghost sm" onClick={() => exportInvoicesCSV(admin ? null : me.id)}><Download size={16} />{t('Export invoice list (CSV)')}</button>
    </>
  );
}

export function openInvoice(id: string, justMade = false) {
  openModal(<InvoiceSheet id={id} justMade={justMade} />, true);
}

function NewInvoice({ me }: { me: User }) {
  const T = todayStr();
  const admin = me.role === 'admin';
  const [kind, setKind] = useState<Invoice['kind']>('week');
  const [who, setWho] = useState(me.id);
  const [wk, setWk] = useState(addDays(weekStart(T), 0));
  const [mo, setMo] = useState(T.slice(0, 7));
  const [cf, setCf] = useState(monthStart(T));
  const [ct, setCt] = useState(T);
  const [svcId, setSvcId] = useState('');
  const [picked, setPicked] = useState<string[] | null>(null);
  const [c, setC] = useState({ id: '', name: '', address: '', email: '', save: true });
  const [notes, setNotes] = useState('');
  const [dueDays, setDueDays] = useState(14);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { getMeta<number>('dueDays', 14).then(setDueDays); }, []);
  const d = useLiveQuery(async () => {
    const [services, punches, companies, users] = await Promise.all([db.services.where('userId').equals(who).toArray(), db.punches.where('userId').equals(who).toArray(), db.companies.toArray(), db.users.toArray()]);
    return { services, punches, companies: companies.filter((x) => admin || x.ownerId === me.id), users };
  }, [who]);
  if (!d) return null;
  const svc = d.services.find((s) => s.id === svcId);
  const [from, to] = kind === 'service' ? (svc ? [svc.dates[0], svc.dates[svc.dates.length - 1]] : ['', ''])
    : kind === 'week' ? [weekStart(wk), addDays(weekStart(wk), 6)]
    : kind === 'month' ? [mo + '-01', monthEnd(mo + '-01')] : [cf, ct];
  const doneIn = (s: (typeof d.services)[number]) => s.dates.filter((x) => x >= from && x <= to && dayInfo(s, x, d.punches).state === 'done').length;
  const candidates = d.services.filter((s) => doneIn(s) > 0);
  const defaultPicked = candidates.filter((s) => !c.name || s.companyName.trim().toLowerCase() === c.name.trim().toLowerCase()).map((s) => s.id);
  const sel = kind === 'service' ? (svc ? [svc.id] : []) : (picked ?? defaultPicked).filter((id) => candidates.some((s) => s.id === id));
  const pickCompany = (id: string) => { const x = d.companies.find((y) => y.id === id); setC({ id, name: x?.name || '', address: x?.address || '', email: x?.email || '', save: false }); setPicked(null); };
  const pickService = (id: string) => {
    setSvcId(id);
    const s = d.services.find((x) => x.id === id);
    if (s) { const comp = d.companies.find((x) => x.id === s.companyId); setC({ id: comp?.id || '', name: comp?.name || s.companyName, address: comp?.address || s.companyAddress, email: comp?.email || '', save: !comp }); }
  };

  async function create() {
    setErr('');
    if (!c.name.trim()) return setErr(t('Enter the company name.'));
    if (!from || !to || from > to) return setErr(t('Choose a valid period.'));
    if (!sel.length) return setErr(t('No completed days in this period for the selected services.'));
    const dup = await alreadyInvoiced(who, sel, from, to);
    if (dup.length && !(await confirmDialog({ title: t('Already invoiced'), body: t('These days are already on another invoice: {d}. Creating this one would bill them twice.', { d: dup.map(fmtD).join(', ') }), ok: t('Create anyway'), danger: true }))) return;
    setBusy(true);
    try {
      if (c.save && !c.id) {
        const ex = d!.companies.find((x) => x.name.trim().toLowerCase() === c.name.trim().toLowerCase());
        if (!ex) await db.companies.add({ id: uid(), ownerId: me.id, name: c.name.trim(), address: c.address.trim(), email: c.email.trim(), phone: '', contact: '', notes: '', createdAt: nowIso() });
      }
      const u = d!.users.find((x) => x.id === who);
      const inv = await createDraft({ userId: who, kind, serviceIds: sel, from, to, companyName: c.name.trim(), companyAddress: c.address.trim(), companyEmail: c.email.trim(), notes: notes.trim(), taxInfo: u?.taxNote || '', dueDays });
      closeModal();
      setTimeout(() => openInvoice(inv.id), 0);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <SheetHead title={t('New invoice')} eyebrow={t('Draft — you can review before issuing')} />
      {admin && d.users.length > 1 && <label className="f">{t('Worker')}<select value={who} onChange={(e) => { setWho(e.target.value); setSvcId(''); setPicked(null); }}>{d.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
      <div className="seg scroll" role="group">
        {([['week', t('Weekly')], ['month', t('Monthly')], ['service', t('By service')], ['custom', t('Custom period')]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setPicked(null); }}>{l}</button>)}
      </div>
      {kind === 'week' && <label className="f">{t('Any day in the week')}<input type="date" value={wk} onChange={(e) => { setWk(e.target.value); setPicked(null); }} /></label>}
      {kind === 'month' && <label className="f">{t('Month')}<input type="month" value={mo} onChange={(e) => { setMo(e.target.value); setPicked(null); }} /></label>}
      {kind === 'custom' && <div className="formgrid"><label className="f">{t('From')}<input type="date" value={cf} onChange={(e) => { setCf(e.target.value); setPicked(null); }} /></label><label className="f">{t('To')}<input type="date" value={ct} onChange={(e) => { setCt(e.target.value); setPicked(null); }} /></label></div>}
      {kind === 'service' && (
        <label className="f">{t('Service')}<select value={svcId} onChange={(e) => pickService(e.target.value)}><option value="">—</option>
          {d.services.filter((s) => s.dates.some((x) => dayInfo(s, x, d.punches).state === 'done')).sort((a, b) => (a.dates[0] < b.dates[0] ? 1 : -1)).map((s) => <option key={s.id} value={s.id}>{s.companyName} · {s.site} · {fmtD(s.dates[0])}–{fmtD(s.dates[s.dates.length - 1])}</option>)}
        </select></label>
      )}
      {from && to && <p className="muted small">{t('Period')}: {fmtDS(from)} – {fmtDS(to)}</p>}
      <fieldset className="box stack">
        <legend>{t('Bill to')}</legend>
        {d.companies.length > 0 && <label className="f">{t('Saved companies')}<select value={c.id} onChange={(e) => pickCompany(e.target.value)}><option value="">{t('Type manually…')}</option>{d.companies.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
        <label className="f">{t('Company name')}<input value={c.name} onChange={(e) => { setC({ ...c, name: e.target.value, id: '' }); setPicked(null); }} /></label>
        <div className="formgrid">
          <label className="f">{t('Company address')}<input value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} /></label>
          <label className="f">{t('Company email')} <span className="hint">{t('Optional')}</span><input type="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} /></label>
        </div>
        {!c.id && <label className="check"><input type="checkbox" checked={c.save} onChange={(e) => setC({ ...c, save: e.target.checked })} />{t('Save company for reuse')}</label>}
      </fieldset>
      {kind !== 'service' && (
        <fieldset className="box stack">
          <legend>{t('Services included')}</legend>
          {candidates.length ? candidates.map((s) => (
            <label className="check" key={s.id}><input type="checkbox" checked={sel.includes(s.id)} onChange={() => setPicked(sel.includes(s.id) ? sel.filter((x) => x !== s.id) : [...sel, s.id])} />{s.companyName} · {s.site} · {doneIn(s)} {t('days')}</label>
          )) : <p className="muted small">{t('No completed days in this period.')}</p>}
        </fieldset>
      )}
      <div className="formgrid">
        <label className="f">{t('Payment due in (days)')}<input type="number" min={0} value={dueDays} onChange={(e) => setDueDays(Math.max(0, Number(e.target.value)))} /></label>
        <label className="f">{t('Notes')} <span className="hint">{t('Optional')}</span><input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn primary big" disabled={busy} onClick={create}>{t('Create draft & preview')}</button>
    </div>
  );
}

function InvoiceSheet({ id, justMade }: { id: string; justMade: boolean }) {
  const d = useLiveQuery(async () => {
    const inv = await db.invoices.get(id);
    return inv ? { inv, pays: await db.payments.where('invoiceId').equals(id).toArray() } : null;
  }, [id]);
  const [busy, setBusy] = useState(false);
  if (d === undefined) return null;
  if (!d) return <><SheetHead title={t('Invoice')} /><p>{t('This invoice no longer exists.')}</p></>;
  const { inv, pays } = d;
  const s = inv.snap;
  const draft = inv.status === 'draft';
  const paid = pays.reduce((a, p) => a + p.amount, 0);

  const run = async (f: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    try { await f(); if (okMsg) toast(okMsg, 'ok'); } catch (e) { toast(errMsg(e), 'bad'); } finally { setBusy(false); }
  };
  const issue = async () => {
    if (!(await confirmDialog({ title: t('Issue this invoice?'), body: t('It gets a permanent number and its contents are locked. You can still record payments or void it, but not edit it.'), ok: t('Issue invoice') }))) return;
    run(async () => { const x = await issueInvoice(inv.id); toast(t('Invoice {n} issued', { n: x.number }), 'ok'); });
  };
  const markSent = async () => {
    if (!(await confirmDialog({ title: t('Mark as sent?'), body: t('Only confirm if you have actually sent {n} to {c}. ShiftMark does not send emails.', { n: inv.number, c: s.company.name }), ok: t('Yes, I sent it') }))) return;
    run(() => setInvoiceStatus(inv.id, 'sent'), t('Marked as sent'));
  };
  const share = () => run(async () => {
    const r = await sharePdf(inv);
    if (r === 'unsupported') { await downloadPdf(inv); toast(t('Sharing isn’t supported here, so the PDF was downloaded instead.')); }
  });
  const voidIt = async () => {
    if (!(await confirmDialog({ title: t('Void invoice?'), body: t('The invoice stays in your history marked as void. Its number is not reused.'), ok: t('Void'), danger: true, typeToConfirm: 'VOID' }))) return;
    run(() => setInvoiceStatus(inv.id, 'void'), t('Invoice voided'));
  };
  const delDraft = async () => {
    if (!(await confirmDialog({ title: t('Delete draft?'), body: t('The draft is removed. Your clock records are not affected.'), ok: t('Delete'), danger: true }))) return;
    run(async () => { await deleteDraft(inv.id); closeModal(); }, t('Draft deleted'));
  };
  const recalc = () => run(async () => {
    const snap = await buildSnapshot({ userId: inv.userId, kind: inv.kind, serviceIds: inv.serviceIds, from: s.periodFrom, to: s.periodTo, companyName: s.company.name, companyAddress: s.company.address, companyEmail: s.company.email, notes: s.notes, taxInfo: s.taxInfo, dueDays: 0 });
    await updateDraft(inv.id, { snap });
  }, t('Recalculated from clock records and profile'));

  return (
    <div className="stack">
      <SheetHead title={inv.number || t('Draft invoice')} eyebrow={<StatusPill s={inv.status} />} />
      {justMade && <div className="banner ok">{t('Final check-out recorded. A draft invoice was prepared — review it, then issue it.')}</div>}
      {draft && <DraftEditor key={inv.id + inv.snap.company.name} inv={inv} />}
      <Paper inv={inv} />
      <div className="row wrap-actions">
        {draft && <button className="btn primary" disabled={busy} onClick={issue}><Check size={16} />{t('Issue invoice')}</button>}
        <button className="btn" onClick={() => downloadPdf(inv)}><Download size={16} />{t('Download PDF')}</button>
        <button className="btn" onClick={() => printPdf(inv)}><Printer size={16} />{t('Print')}</button>
        <button className="btn" onClick={share}><Share2 size={16} />{t('Share')}</button>
        {(inv.status === 'issued') && <button className="btn" disabled={busy} onClick={markSent}><Mail size={16} />{t('Mark as sent')}</button>}
        {(inv.status === 'issued' || inv.status === 'sent') && <button className="btn" disabled={busy} onClick={() => openModal(<PaymentForm invId={inv.id} userId={inv.userId} remaining={Math.max(0, s.total - paid)} />)}><PoundSterling size={16} />{t('Record payment')}</button>}
        {(inv.status === 'issued' || inv.status === 'sent') && <button className="btn ok" disabled={busy} onClick={async () => { if (await confirmDialog({ title: t('Mark as paid?'), body: t('Confirm you received the full payment of {a}.', { a: money(s.total - paid) }), ok: t('Mark as paid') })) run(() => setInvoiceStatus(inv.id, 'paid'), t('Marked as paid')); }}><Check size={16} />{t('Mark as paid')}</button>}
        {inv.status === 'paid' && <button className="btn ghost" disabled={busy} onClick={() => run(() => setInvoiceStatus(inv.id, inv.sentAt ? 'sent' : 'issued'), t('Marked as unpaid'))}>{t('Mark as unpaid')}</button>}
        {draft && <button className="btn ghost" disabled={busy} onClick={recalc}><RefreshCw size={16} />{t('Recalculate')}</button>}
        {draft && <button className="btn danger" disabled={busy} onClick={delDraft}>{t('Delete draft')}</button>}
        {!draft && inv.status !== 'void' && <button className="btn danger" disabled={busy} onClick={voidIt}>{t('Void')}</button>}
      </div>
      <div className="muted tiny">
        {inv.issuedAt && <>{t('Issued')} {fmtDS(inv.issueDate)} · </>}
        {inv.sentAt ? <>{t('Sent (confirmed by you)')} {fmtDS(inv.sentAt.slice(0, 10))} · </> : !draft ? <>{t('Not marked as sent')} · </> : null}
        {inv.paidAt && <>{t('Paid')} {fmtDS(inv.paidAt.slice(0, 10))}</>}
      </div>
      {pays.length > 0 && (
        <section className="card stack">
          <span className="eyebrow">{t('Payments')}</span>
          <div className="daylist">{pays.map((p) => <div className="d" key={p.id}><span>{fmtDS(p.date)} · {p.method || '—'}{p.note ? ' · ' + p.note : ''}</span><b className="tnum">{money(p.amount)}</b></div>)}</div>
          <div className="row between"><span className="muted">{t('Outstanding')}</span><b className="tnum">{money(Math.max(0, s.total - paid))}</b></div>
        </section>
      )}
    </div>
  );
}

function DraftEditor({ inv }: { inv: Invoice }) {
  const s = inv.snap;
  const [f, setF] = useState({ name: s.company.name, address: s.company.address, email: s.company.email, notes: s.notes, taxInfo: s.taxInfo, issueDate: inv.issueDate, dueDate: inv.dueDate, discount: String(s.discount), discountLabel: s.discountLabel });
  const save = async () => {
    try {
      const disc = Math.max(0, Math.min(parseFloat(f.discount) || 0, s.gross));
      await updateDraft(inv.id, { issueDate: f.issueDate, dueDate: f.dueDate, snap: { company: { name: f.name.trim(), address: f.address.trim(), email: f.email.trim() }, notes: f.notes, taxInfo: f.taxInfo, discount: disc, discountLabel: disc ? f.discountLabel : '' } });
      toast(t('Draft saved'), 'ok');
    } catch (e) { toast(errMsg(e), 'bad'); }
  };
  return (
    <details className="box" open={!s.company.name}>
      <summary><Pencil size={16} />{t('Edit draft details')}</summary>
      <div className="stack" style={{ marginTop: 10 }}>
        <label className="f">{t('Company name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="formgrid">
          <label className="f">{t('Company address')}<input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <label className="f">{t('Company email')}<input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="f">{t('Issue date')}<input type="date" value={f.issueDate} onChange={(e) => setF({ ...f, issueDate: e.target.value })} /></label>
          <label className="f">{t('Due date')}<input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></label>
          <label className="f">{t('Discount (£)')}<input type="number" min={0} step={0.01} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></label>
          <label className="f">{t('Discount label')}<input value={f.discountLabel} onChange={(e) => setF({ ...f, discountLabel: e.target.value })} placeholder="e.g. 20% CIS" /></label>
        </div>
        <label className="f">{t('Notes')}<textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
        <label className="f">{t('Tax information')} <span className="hint">{t('Optional — e.g. “Not VAT registered”, CIS, VAT number')}</span><textarea rows={2} value={f.taxInfo} onChange={(e) => setF({ ...f, taxInfo: e.target.value })} /></label>
        <button className="btn primary" onClick={save}>{t('Save draft')}</button>
      </div>
    </details>
  );
}

/** HTML preview mirroring the PDF: plain, white, no branding. */
export function Paper({ inv }: { inv: Invoice }) {
  const s = inv.snap;
  const hasTimes = s.lines.some((l) => l.tin);
  return (
    <article className="paper">
      {inv.status === 'draft' && <div className="wm">DRAFT</div>}
      <div className="p-top">
        <h1>INVOICE</h1>
        <table className="p-meta"><tbody>
          <tr><td>Invoice number</td><th>{inv.number || 'DRAFT'}</th></tr>
          <tr><td>Issue date</td><th>{fmtDS(inv.issueDate)}</th></tr>
          <tr><td>Due date</td><th>{fmtDS(inv.dueDate)}</th></tr>
        </tbody></table>
      </div>
      <div className="p-cols">
        <div><div className="lab">From</div><b>{s.worker.name}</b>{[s.worker.address, s.worker.email, s.worker.phone, s.worker.cscs && 'CSCS: ' + s.worker.cscs, s.worker.utr && 'UTR: ' + s.worker.utr].filter(Boolean).map((x, i) => <div key={i}>{x}</div>)}</div>
        <div><div className="lab">Bill to</div><b>{s.company.name || <span className="miss">Company name required</span>}</b>{[s.company.address, s.company.email].filter(Boolean).map((x, i) => <div key={i}>{x}</div>)}</div>
        <div><div className="lab">Work</div><b>{s.service}</b><div>{s.site}</div>{s.siteAddress && <div>{s.siteAddress}</div>}<div>Period: {fmtDS(s.periodFrom)} – {fmtDS(s.periodTo)}</div></div>
      </div>
      <div className="tablewrap">
        <table className="p-lines">
          <thead><tr><th>Date</th><th>Description</th>{hasTimes && <><th>In</th><th>Out</th><th>Break</th></>}<th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
          <tbody>{s.lines.map((l, i) => (
            <tr key={i}><td>{fmtDS(l.date)}</td><td>{l.description}</td>{hasTimes && <><td>{l.tin ? fmtT(l.tin) : ''}</td><td>{l.tout ? fmtT(l.tout) : ''}</td><td>{l.tin ? l.breakMin + ' min' : ''}</td></>}
              <td className="r">{l.unit === 'day' ? l.qty + ' day' : l.qty.toFixed(2) + ' h'}</td><td className="r">{money(l.rate)}{l.unit === 'day' ? '/day' : '/h'}</td><td className="r">{money(l.amount)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      {s.expenses.length > 0 && (
        <table className="p-lines"><thead><tr><th>Date</th><th>Additional expenses</th><th className="r">Amount</th></tr></thead>
          <tbody>{s.expenses.map((e, i) => <tr key={i}><td>{fmtDS(e.date)}</td><td>{e.description}</td><td className="r">{money(e.amount)}</td></tr>)}</tbody></table>
      )}
      <table className="p-tot"><tbody>
        <tr><td>Subtotal</td><td className="r">{money(s.gross)}</td></tr>
        {s.discount > 0 && <tr><td>Discount{s.discountLabel ? ' (' + s.discountLabel + ')' : ''}</td><td className="r">−{money(s.discount)}</td></tr>}
        {s.expensesTotal > 0 && <tr><td>Expenses</td><td className="r">{money(s.expensesTotal)}</td></tr>}
        <tr className="grand"><td>Total due</td><td className="r">{money(s.total)}</td></tr>
      </tbody></table>
      <div className="p-cols">
        <div><div className="lab">Payment details</div>
          {s.bank.accountName && <div>Account name: {s.bank.accountName}</div>}
          {s.bank.bankName && <div>Bank: {s.bank.bankName}</div>}
          {(s.bank.sortCode || s.bank.accountNumber) ? <div>Sort code: {s.bank.sortCode || '–'} · Account: {s.bank.accountNumber || '–'}</div> : <div className="miss">Add bank details in Profile</div>}
          {s.bank.iban && <div>IBAN: {s.bank.iban}</div>}
          <div>Reference: {inv.number || 'DRAFT'}</div>
        </div>
        {(s.notes || s.missed > 0) && <div><div className="lab">Notes</div>{s.notes && <div>{s.notes}</div>}{s.missed > 0 && <div className="pm">{s.missed} scheduled day{s.missed > 1 ? 's' : ''} without a complete check-in and check-out not included.</div>}</div>}
        {s.taxInfo && <div><div className="lab">Tax information</div><div>{s.taxInfo}</div></div>}
      </div>
    </article>
  );
}

function PaymentForm({ invId, userId, remaining }: { invId: string; userId: string; remaining: number }) {
  const [f, setF] = useState({ amount: remaining.toFixed(2), date: todayStr(), method: 'Bank transfer', note: '' });
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = parseFloat(f.amount);
    if (!(a > 0)) return setErr(t('Enter an amount above £0.'));
    try { await recordPayment(invId, userId, a, f.date, f.method, f.note); closeModal(); toast(t('Payment recorded'), 'ok'); } catch (x) { setErr(errMsg(x)); }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <SheetHead title={t('Record payment')} />
      <div className="formgrid">
        <label className="f">{t('Amount (£)')}<input type="number" step={0.01} min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="f">{t('Date received')}<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="f">{t('Method')}<input value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} /></label>
        <label className="f">{t('Note')}<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn primary big">{t('Save payment')}</button>
    </form>
  );
}
