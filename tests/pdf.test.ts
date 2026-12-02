import { it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { invoicePdf } from '../src/pdf';
import type { Invoice } from '../src/db';

const line = (d: string, h: number) => ({ date: d, description: 'Carpenter · Canary Site', tin: d + 'T08:00:00.000Z', tout: d + 'T16:30:00.000Z', breakMin: 30, qty: h, unit: 'h' as const, rate: 18, amount: h * 18 });
const inv: Invoice = {
  id: 'x', number: 'INV-0007', userId: 'u', serviceIds: [], kind: 'week', status: 'issued', issueDate: '2026-03-06', dueDate: '2026-03-20',
  createdAt: '', issuedAt: '', sentAt: null, paidAt: null, autoKey: null,
  snap: {
    worker: { name: 'Sample Worker', address: '22 Example Road, London E2 0AA', email: 'worker@example.test', phone: '07700 900000', profession: 'Carpenter', cscs: '1234567890', utr: '9876543210' },
    company: { name: 'Northwind Builders Ltd', address: '10 Test Street, London E1 1AA', email: 'accounts@example.test' },
    bank: { bankName: 'Example Bank', accountName: 'Sample Worker', sortCode: '00-00-00', accountNumber: '00000000', iban: '' },
    site: 'Canary Site', siteAddress: '1 Canada Square, London', service: 'Carpenter', periodFrom: '2026-03-02', periodTo: '2026-03-06',
    lines: ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06'].map((d) => line(d, 8)),
    expenses: [{ date: '2026-03-04', description: 'Parking', amount: 12.5 }], missed: 0,
    gross: 720, discountLabel: '20% CIS', discount: 144, expensesTotal: 12.5, total: 588.5, notes: 'Thank you for your business.', taxInfo: 'Not VAT registered. CIS deduction 20%.',
  },
};

it('generates a valid A4 PDF without branding', () => {
  const doc = invoicePdf(inv);
  const buf = Buffer.from(doc.output('arraybuffer'));
  expect(buf.subarray(0, 4).toString()).toBe('%PDF');
  const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
  expect(Math.round(w)).toBe(210); expect(Math.round(h)).toBe(297);
  expect(buf.toString('latin1')).not.toMatch(/ShiftMark Logo|Tock/);
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, buf);
});
