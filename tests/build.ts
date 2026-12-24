import type { Field, FieldKey, Invoice, Line } from '../src/core/types';

const field = (value: string): Field => ({ value, raw: value, boxes: [], sure: true, how: 'test' });

export const line = (description: string, quantity: string, unitPrice: string, amount: string): Line => ({ description, quantity, unitPrice, amount, boxes: [] });

/** A clean Brightwell invoice for PO-20417 that passes every check. Tests change one thing at a time. */
export function invoice(change: Partial<Record<FieldKey, string | null>> = {}, more: Partial<Invoice> = {}): Invoice {
  const values: Partial<Record<FieldKey, string | null>> = {
    vendorName: 'Brightwell Packaging Co.',
    taxId: '00-1840221',
    invoiceNumber: 'BP-90001',
    invoiceDate: '2026-12-14',
    poNumber: 'PO-20417',
    subtotal: '2414.00',
    tax: '175.02',
    total: '2589.02',
    bankAccount: '0000417722',
    ...change,
  };
  const fields: Invoice['fields'] = {};
  for (const [key, value] of Object.entries(values) as [FieldKey, string | null][]) if (value !== null) fields[key] = field(value);
  return {
    fields,
    lines: [
      line('Corrugated box 12 x 12 x 8', '2000', '0.64', '1280.00'),
      line('Kraft paper tape, 3 in roll', '120', '3.15', '378.00'),
      line('Stretch wrap, 18 in', '40', '18.90', '756.00'),
    ],
    currency: 'USD',
    taxIncluded: false,
    source: 'text',
    pageCount: 1,
    largerAmounts: [],
    otherNumbers: [],
    text: '',
    ...more,
  };
}

/** One amount, no lines, no tax: the shortest invoice for a given PO. */
export const oneAmount = (vendor: Partial<Record<FieldKey, string | null>>, total: string, more: Partial<Invoice> = {}) =>
  invoice({ subtotal: null, tax: null, bankAccount: null, ...vendor, total }, { lines: [], ...more });

export const QUILLON = { vendorName: 'Quillon Industrial Supply', taxId: '00-4058812', invoiceNumber: 'QIS-9', poNumber: 'PO-20396' };
export const ODETTE = { vendorName: 'Odette Refrigeration', taxId: '00-6640915', invoiceNumber: 'OR-9', poNumber: 'PO-20409' };
export const CARROW = { vendorName: 'Carrow & Finch Cleaning Services', taxId: '00-2716054', invoiceNumber: 'CF-9', poNumber: 'PO-20388' };
export const TESSALY = { vendorName: 'Tessaly Freight Lines', taxId: '00-3391780', invoiceNumber: 'TFL-9', poNumber: null };
