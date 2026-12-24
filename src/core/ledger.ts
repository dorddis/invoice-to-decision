import orders from '../data/purchaseOrders.json';
import paid from '../data/paidInvoices.json';
import vendors from '../data/vendors.json';
import type Decimal from 'decimal.js';
import { D } from './money';

export interface Vendor {
  id: string;
  name: string;
  taxId: string;
  bankAccount: string;
  routing: string;
  phone: string;
  email: string;
  contact: string;
  termsDays: number;
  status: string;
}

export interface PurchaseOrder {
  id: string;
  vendorId: string;
  buyer: string;
  raised: string;
  title: string;
  status: string;
  /** Goods are ordered as needed, so the PO lists a ceiling and not exact items. */
  callOff: boolean;
  lines: { description: string; quantity: string; unitPrice: string }[];
}

/** An invoice that was already approved, either before this workspace started or by a run in it. */
export interface ApprovedInvoice {
  vendorId: string;
  number: string;
  date: string;
  poId: string;
  net: string;
  tax: string;
  total: string;
  bankAccount: string;
  description: string;
  period: string;
  workRef: string;
  paidOn: string;
  runId?: number;
}

export interface Ledger {
  vendors: Vendor[];
  orders: PurchaseOrder[];
  approved: ApprovedInvoice[];
}

export const STARTING_LEDGER: Ledger = { vendors, orders, approved: paid };

export const orderValue = (po: PurchaseOrder): Decimal =>
  po.lines.reduce((sum, l) => sum.plus(D(l.quantity).times(l.unitPrice)), D(0));

export const invoicedOn = (ledger: Ledger, poId: string): Decimal =>
  ledger.approved.filter((i) => i.poId === poId).reduce((sum, i) => sum.plus(i.net), D(0));
