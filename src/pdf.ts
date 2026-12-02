import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Invoice } from './db';
import { fmtDS, fmtT, money } from './time';

/** Neutral, professional A4 invoice. No logos, no artwork. */
export function invoicePdf(inv: Invoice): jsPDF {
  const s = inv.snap;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16;
  const ink: [number, number, number] = [25, 25, 28];
  const mute: [number, number, number] = [110, 110, 118];
  const line: [number, number, number] = [215, 215, 220];
  doc.setProperties({ title: (inv.number || 'Draft invoice') + ' — ' + s.worker.name, subject: 'Invoice', author: s.worker.name, creator: 'ShiftMark' });

  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text('INVOICE', M, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const meta: [string, string][] = [
    ['Invoice number', inv.number || 'DRAFT'],
    ['Issue date', fmtDS(inv.issueDate)],
    ['Due date', fmtDS(inv.dueDate)],
  ];
  if (inv.status === 'paid' && inv.paidAt) meta.push(['Status', 'Paid']);
  let y = 16;
  for (const [k, v] of meta) {
    doc.setTextColor(...mute); doc.text(k, W - M - 42, y, { align: 'right' });
    doc.setTextColor(...ink); doc.setFont('helvetica', 'bold'); doc.text(v, W - M, y, { align: 'right' }); doc.setFont('helvetica', 'normal');
    y += 5.5;
  }
  if (inv.status === 'draft') {
    doc.setTextColor(200, 200, 205); doc.setFontSize(70); doc.setFont('helvetica', 'bold');
    doc.text('DRAFT', W / 2, 170, { align: 'center', angle: 30 });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
  }
  doc.setDrawColor(...line); doc.setLineWidth(0.3); doc.line(M, 36, W - M, 36);

  // Parties
  const col = (x: number, title: string, rows: string[], w: number) => {
    let yy = 44;
    doc.setFontSize(7.5); doc.setTextColor(...mute); doc.setFont('helvetica', 'bold');
    doc.text(title.toUpperCase(), x, yy); yy += 5;
    doc.setFontSize(9.5); doc.setTextColor(...ink);
    rows.filter(Boolean).forEach((r, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
      const parts = doc.splitTextToSize(r, w) as string[];
      doc.text(parts, x, yy); yy += 4.6 * parts.length;
    });
    return yy;
  };
  const cw = (W - 2 * M - 12) / 3;
  const y1 = col(M, 'From', [s.worker.name, s.worker.address, s.worker.email, s.worker.phone, s.worker.cscs ? 'CSCS: ' + s.worker.cscs : '', s.worker.utr ? 'UTR: ' + s.worker.utr : ''], cw);
  const y2 = col(M + cw + 6, 'Bill to', [s.company.name, s.company.address, s.company.email], cw);
  const y3 = col(M + 2 * (cw + 6), 'Work', [s.service, s.site, s.siteAddress, 'Period: ' + fmtDS(s.periodFrom) + ' – ' + fmtDS(s.periodTo)], cw);
  y = Math.max(y1, y2, y3) + 4;

  const hasTimes = s.lines.some((l) => l.tin);
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [hasTimes ? ['Date', 'Description', 'In', 'Out', 'Break', 'Qty', 'Rate', 'Amount'] : ['Date', 'Description', 'Qty', 'Rate', 'Amount']],
    body: s.lines.map((l) => {
      const qty = l.unit === 'day' ? l.qty + (l.qty === 1 ? ' day' : ' days') : l.qty.toFixed(2) + ' h';
      const rate = money(l.rate) + (l.unit === 'day' ? '/day' : '/h');
      return hasTimes
        ? [fmtDS(l.date), l.description, l.tin ? fmtT(l.tin) : '', l.tout ? fmtT(l.tout) : '', l.tin ? l.breakMin + ' min' : '', qty, rate, money(l.amount)]
        : [fmtDS(l.date), l.description, qty, rate, money(l.amount)];
    }),
    styles: { font: 'helvetica', fontSize: 8.5, textColor: ink, cellPadding: 2, lineColor: line, lineWidth: 0 },
    headStyles: { fillColor: [244, 244, 246], textColor: mute, fontStyle: 'bold', fontSize: 7.5 },
    bodyStyles: { lineWidth: { bottom: 0.2 } as never, lineColor: line },
    columnStyles: hasTimes ? { 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } } : { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    theme: 'plain',
  });
  // @ts-expect-error lastAutoTable is added by the plugin
  y = doc.lastAutoTable.finalY + 6;

  if (s.expenses.length) {
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [['Date', 'Additional expenses', 'Amount']],
      body: s.expenses.map((e) => [fmtDS(e.date), e.description, money(e.amount)]),
      styles: { font: 'helvetica', fontSize: 8.5, textColor: ink, cellPadding: 2 },
      headStyles: { fillColor: [244, 244, 246], textColor: mute, fontStyle: 'bold', fontSize: 7.5 },
      columnStyles: { 2: { halign: 'right' } },
      theme: 'plain',
    });
    // @ts-expect-error plugin
    y = doc.lastAutoTable.finalY + 6;
  }

  const totals: [string, string][] = [['Subtotal', money(s.gross)]];
  if (s.discount > 0) totals.push(['Discount' + (s.discountLabel ? ' (' + s.discountLabel + ')' : ''), '-' + money(s.discount)]);
  if (s.expensesTotal > 0) totals.push(['Expenses', money(s.expensesTotal)]);
  if (y > 240) { doc.addPage(); y = 20; }
  const tx = W - M - 80;
  doc.setFontSize(9.5);
  for (const [k, v] of totals) {
    doc.setTextColor(...mute); doc.text(doc.splitTextToSize(k, 50) as string[], tx, y);
    doc.setTextColor(...ink); doc.text(v, W - M, y, { align: 'right' }); y += 6;
  }
  doc.setDrawColor(...ink); doc.setLineWidth(0.5); doc.line(tx, y - 2, W - M, y - 2);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
  doc.text('Total due', tx, y + 4); doc.text(money(s.total), W - M, y + 4, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  const qtyTotal = s.lines.filter((l) => l.unit === 'h').reduce((a, l) => a + l.qty, 0);
  const dayTotal = s.lines.filter((l) => l.unit === 'day').reduce((a, l) => a + l.qty, 0);
  doc.setFontSize(8.5); doc.setTextColor(...mute);
  doc.text([qtyTotal ? qtyTotal.toFixed(2) + ' hours' : '', dayTotal ? dayTotal + ' days' : ''].filter(Boolean).join(' · '), M, y + 4);
  y += 16;

  const block = (title: string, rows: string[]) => {
    const r = rows.filter(Boolean);
    if (!r.length) return;
    const text = r.flatMap((x) => doc.splitTextToSize(x, W - 2 * M) as string[]);
    if (y + 8 + text.length * 4.5 > 282) { doc.addPage(); y = 20; }
    doc.setFontSize(7.5); doc.setTextColor(...mute); doc.setFont('helvetica', 'bold'); doc.text(title.toUpperCase(), M, y); y += 5;
    doc.setFontSize(9.5); doc.setTextColor(...ink); doc.setFont('helvetica', 'normal'); doc.text(text, M, y); y += text.length * 4.6 + 5;
  };
  const b = s.bank;
  block('Payment details', [
    b.accountName ? 'Account name: ' + b.accountName : '',
    b.bankName ? 'Bank: ' + b.bankName : '',
    b.sortCode || b.accountNumber ? 'Sort code: ' + (b.sortCode || '–') + '    Account number: ' + (b.accountNumber || '–') : '',
    b.iban ? 'IBAN: ' + b.iban : '',
    'Reference: ' + (inv.number || 'DRAFT'),
  ]);
  block('Notes', [s.notes, s.missed ? `${s.missed} scheduled day${s.missed > 1 ? 's' : ''} without a complete check-in and check-out ${s.missed > 1 ? 'are' : 'is'} not included.` : '']);
  block('Tax information', [s.taxInfo]);

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(...mute);
    doc.text((inv.number || 'Draft') + ' · ' + s.worker.name, M, 290);
    doc.text('Page ' + i + ' of ' + pages, W - M, 290, { align: 'right' });
  }
  return doc;
}

export const pdfName = (inv: Invoice) => (inv.number || 'draft-invoice') + '-' + inv.snap.company.name.replace(/[^\w]+/g, '-').slice(0, 30) + '.pdf';

export function downloadPdf(inv: Invoice) { invoicePdf(inv).save(pdfName(inv)); }

export function printPdf(inv: Invoice) {
  const url = URL.createObjectURL(invoicePdf(inv).output('blob'));
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  f.src = url;
  f.onload = () => {
    try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { window.open(url, '_blank'); }
  };
  document.body.appendChild(f);
  setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000);
}

/** Returns true if the system share sheet completed. Sharing does not mark the invoice as sent. */
export async function sharePdf(inv: Invoice): Promise<'shared' | 'unsupported' | 'cancelled'> {
  const file = new File([invoicePdf(inv).output('blob')], pdfName(inv), { type: 'application/pdf' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (!nav.share || !nav.canShare || !nav.canShare({ files: [file] })) return 'unsupported';
  try {
    await nav.share({ files: [file], title: inv.number || 'Invoice', text: 'Invoice ' + (inv.number || '') + ' — ' + money(inv.snap.total) });
    return 'shared';
  } catch {
    return 'cancelled';
  }
}

export function pdfBlobUrl(inv: Invoice) { return URL.createObjectURL(invoicePdf(inv).output('blob')); }
