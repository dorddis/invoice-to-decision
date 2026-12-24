import type Decimal from 'decimal.js';
import buyer from '../data/buyer.json';
import { parseDate, parsePeriod } from './dates';
import { boxAround, findLabels, segmentBelow, toRows, type LabelHit, type Row, type Segment } from './layout';
import { extractLines, type LineTable } from './lines';
import { D, parseAmount, plain, usd } from './money';
import { nameLikeness } from './names';
import { Refusal } from './refusal';
import type { Field, Invoice, Page, Word } from './types';

/** OCR words below this score are not trusted on their own. */
const OCR_SURE = 75;
/** Line, tax and total figures may differ by this much through rounding. */
export const ROUNDING = '0.02';

export interface KnownNames {
  vendorNames: string[];
}

interface Candidate {
  value: string;
  words: Word[];
  strength: number;
  how: string;
}

const lowest = (words: Word[]) => Math.min(...words.map((w) => w.conf));

function toField(c: Candidate, sure = true): Field {
  const conf = lowest(c.words);
  const clear = conf >= OCR_SURE;
  return {
    value: c.value,
    raw: c.words.map((w) => w.text).join(' '),
    boxes: [boxAround(c.words)],
    sure: sure && clear,
    how: clear ? c.how : `${c.how}. The scan is hard to read here (${Math.round(conf)} out of 100)`,
  };
}

type Reader = (words: Word[]) => { value: string; count: number } | null;

const readNumber: Reader = (words) => {
  const clean = (t: string) => t.replace(/^[#:.('"]+|[.,;:)]+$/g, '');
  const first = clean(words[0]?.text ?? '');
  if (!first || words[0]!.text.endsWith(':')) return null;
  if (parseDate(words.slice(0, 3).map((w) => w.text).join(' '))) return null;
  if (/^[$€£]/.test(first) || /^\d+\.\d{2}$/.test(first)) return null;
  if (/\d/.test(first) && first.length >= 2) return { value: first, count: 1 };
  const second = clean(words[1]?.text ?? '');
  if (/^[A-Z]{1,5}-?$/.test(first) && /^\d[\w-]*$/.test(second)) return { value: `${first} ${second}`, count: 2 };
  return null;
};

const readDate: Reader = (words) => {
  for (let count = 1; count <= 4; count++) {
    const found = parseDate(words.slice(0, count).map((w) => w.text).join(' '));
    if (found) return { value: found.value, count: Math.min(count, words.length) };
  }
  return null;
};

const readAccount: Reader = (words) => {
  let digits = '';
  let count = 0;
  for (const word of words) {
    const text = word.text.replace(/[.,;:]+$/, '');
    if (!/^[A-Z]{0,4}[\d-]+$/.test(text) || (count > 0 && digits.length >= 10)) break;
    digits += text.replace(/-/g, '');
    count++;
  }
  return digits.length >= 6 ? { value: digits, count } : null;
};

/** Value to the right of a label, or under it when nothing stands to the right. */
function valueFor(rows: Row[], hit: LabelHit, read: Reader): Word[] | null {
  const trimmed = hit.rest.filter((w) => /[\p{L}\p{N}]/u.test(w.text));
  const inline = trimmed.length > 0 ? read(trimmed) : null;
  if (inline) return trimmed.slice(0, inline.count);
  if (trimmed.length > 0) return null;
  const next = hit.row.segments[hit.segmentIndex + 1];
  const right = next && read(next.words);
  if (right) return next.words.slice(0, right.count);
  const below = segmentBelow(rows, hit);
  const under = below && read(below.words);
  return under ? below.words.slice(0, under.count) : null;
}

function labelled(rows: Row[], patterns: [RegExp, number][], read: Reader, name: string): Candidate[] {
  return patterns.flatMap(([pattern, strength]) =>
    findLabels(rows, pattern).flatMap((hit) => {
      const words = valueFor(rows, hit, read);
      if (!words) return [];
      const label = hit.label.map((w) => w.text).join(' ').replace(/[:#.\s]+$/, '');
      return [{ value: read(words)!.value, words, strength, how: `Next to "${label || name}"` }];
    }),
  );
}

const strongest = (list: Candidate[]) => list.reduce<Candidate | null>((best, c) => (!best || c.strength > best.strength ? c : best), null);

const NUMBER_LABELS: [RegExp, number][] = [
  [/(?<![-\w])(tax )?(invoice|inv|bill|document)\.? ?(number|no\b\.?|num\b\.?|nbr\b\.?|#|id\b|ref\b\.?|reference)( ?#)?/i, 3],
  [/(?<![-\w])invoice\b(?! (date|total|amount|to|period))/i, 2],
  [/(?<![-\w])pro (number|no\b\.?|#)/i, 2],
  [/^(no\.|number:|no:|#|ref(erence)?:)/i, 1],
];

const DATE_LABELS: [RegExp, number][] = [
  [/(?<![-\w])(invoice|inv\.?|bill|billing|issue|document) date|date of (issue|invoice)|date issued|(?<![-\w])(issued|dated)( on)?\b/i, 3],
  [/^date\b/i, 2],
];
const DUE_LABELS: [RegExp, number][] = [[/(?<![-\w])(payment )?due( date| by| on)?\b|pay (by|before)\b|payable by/i, 1]];
const PERIOD_LABEL = /(service|billing|rental|contract)? ?period|services? (for|from)|for the month of|month of/i;
const WORK_LABELS: [RegExp, number][] = [
  [/(?<![-\w])(work order|delivery (note|ticket)|packing (slip|list)|job|bol|bill of lading|ticket|visit|service report|waybill)( (number|no\.?|ref\.?|#))?/i, 1],
];

function findInvoiceNumber(rows: Row[]): { field?: Field; others: string[] } {
  const candidates = labelled(rows, NUMBER_LABELS, readNumber, 'Invoice').filter((c) => c.strength > 1 || c.words[0]!.page === 1);
  const best = strongest(candidates);
  if (!best) return { others: [] };
  const others = candidates.filter((c) => c.strength === 3 && c.words[0]!.page !== best.words[0]!.page && c.value !== best.value);
  return { field: toField(best), others: [...new Set(others.map((c) => c.value))] };
}

function findInvoiceDate(rows: Row[]): Field | undefined {
  const best = strongest(labelled(rows, DATE_LABELS, readDate, 'Date'));
  if (best) return toField(best);
  // A letter-style invoice has a date standing alone near the top.
  const alone = rows
    .filter((r) => r.page === 1)
    .slice(0, 14)
    .flatMap((r) => r.segments)
    .filter((s) => parseDate(s.text)?.raw.length === s.text.replace(/[.,]$/, '').length);
  if (alone.length !== 1) return undefined;
  return toField({ value: parseDate(alone[0]!.text)!.value, words: alone[0]!.words, strength: 1, how: 'The only date standing alone at the top' });
}

const PO_FORMAT = /(?<![A-Z0-9])P[O0][-\s#:]{0,2}(\d{5})(?!\d)/gi;
const PO_LABELS: [RegExp, number][] = [
  [/(?<![-\w])(purchase order|customer (po|order|ref)|cust(omer)?\.? (po|ref)|your (order|ref(erence)?|po)|order (no\b\.?|number|ref(erence)?)|p\.? ?o\.?)(?![-\w])( ?(number|no\b\.?|ref\.?|#))?/i, 1],
];

function findPo(rows: Row[]): Field | undefined {
  const found = new Map<string, Candidate>();
  for (const row of rows)
    for (const segment of row.segments)
      for (const match of segment.text.matchAll(PO_FORMAT)) {
        const start = segment.text.slice(0, match.index).split(' ').length - 1;
        const words = segment.words.slice(start, start + match[0].trim().split(' ').length);
        const value = `PO-${match[1]}`;
        if (!found.has(value)) found.set(value, { value, words, strength: 2, how: 'Printed on the invoice' });
      }
  if (found.size === 0) {
    for (const c of labelled(rows, PO_LABELS, readNumber, 'PO')) {
      const digits = /^\D{0,3}(\d{5})$/.exec(c.value);
      found.set(c.value, digits ? { ...c, value: `PO-${digits[1]}` } : c);
    }
  }
  const all = [...found.values()];
  if (all.length === 0) return undefined;
  if (all.length === 1) return toField(all[0]!);
  return { ...toField(all[0]!, false), value: all.map((c) => c.value).join(', '), boxes: all.map((c) => boxAround(c.words)), how: 'More than one PO number is printed' };
}

function findPeriod(rows: Row[], tableRows: Row[]): Field | undefined {
  const fromText = (words: Word[], how: string) => {
    const text = words.map((w) => w.text).join(' ');
    const period = parsePeriod(text);
    return period ? toField({ value: period.value, words, strength: 1, how }) : undefined;
  };
  for (const hit of findLabels(rows, PERIOD_LABEL)) {
    if (!hit.label.some((w) => /\w/.test(w.text))) continue;
    const next = hit.row.segments[hit.segmentIndex + 1];
    const below = segmentBelow(rows, hit);
    for (const words of [hit.rest, next?.words, below?.words]) {
      const field = words?.length ? fromText(words, 'Next to the period label') : undefined;
      if (field) return field;
    }
  }
  const mention = tableRows.flatMap((r) => r.segments).find((s) => !parseDate(s.text) && parsePeriod(s.text));
  return mention && fromText(mention.words, 'Month named in the item lines');
}

function findTaxId(rows: Row[]): Field | undefined {
  for (const row of rows)
    for (const word of row.words) {
      const match = /(?<!\d)(\d{2}-\d{7})(?!\d)/.exec(word.text);
      if (match && match[1] !== buyer.taxId) return toField({ value: match[1]!, words: [word], strength: 1, how: 'Tax ID format' });
    }
  return undefined;
}

const longNumber = (word: Word) => /^\W?(\d{8,17})\W*$/.exec(word.text)?.[1] ?? '';

function findBank(rows: Row[]): Field | undefined {
  const pattern = /(?<![-\w])(iban|(bank )?(account|acct|a\/c)( ?(number|no\b\.?|num\b\.?|#))?)(?![-\w])(?! name)/i;
  const nearBank = rows.map((_, i) => rows.slice(Math.max(0, i - 4), i + 5).some((r) => /routing|\baba\b|\bbank|iban|swift|wire|\bach\b|remit|transfer|deposit|\bpay\b/i.test(r.text)));
  const found = new Map<string, Candidate>();
  for (const hit of findLabels(rows, pattern)) {
    const before = hit.row.text.slice(0, hit.row.text.toLowerCase().indexOf(hit.label[0]!.text.toLowerCase()));
    if (!nearBank[hit.rowIndex] || /(customer|client|your|statement of)\s*$/i.test(before)) continue;
    const words = valueFor(rows, hit, readAccount);
    const value = words && readAccount(words)?.value;
    if (value && !found.has(value)) found.set(value, { value, words, strength: 1, how: `Next to "${hit.label.map((w) => w.text).join(' ')}"` });
  }
  if (found.size === 0) {
    // A long number beside payment words with a label we do not know. It is shown as doubtful, so it can only stop a payment.
    for (const row of rows.filter((_, i) => nearBank[i]))
      for (const [i, word] of row.words.entries()) {
        const value = longNumber(word);
        const before = row.words.slice(Math.max(0, i - 2), i).map((w) => w.text).join(' ');
        // A US routing number has nine digits. Beside another long number it is not the account.
        const routing = value.length === 9 && row.words.some((w) => w !== word && longNumber(w));
        if (value && !routing && !/routing|\b(aba|rtg)\b|phone|tel|fax/i.test(before))
          return toField({ value, words: [word], strength: 1, how: 'A long number beside the payment details, without a label we know' }, false);
      }
  }
  const all = [...found.values()];
  if (all.length === 0) return undefined;
  if (all.length === 1) return toField(all[0]!);
  return { ...toField(all[0]!, false), value: all.map((c) => c.value).join(', '), boxes: all.map((c) => boxAround(c.words)), how: 'More than one bank account is printed' };
}

function findEmail(rows: Row[]): Field | undefined {
  for (const word of rows.flatMap((r) => r.words)) {
    const match = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(word.text);
    if (match && !match[0].endsWith(buyer.emailDomain))
      return toField({ value: match[0].toLowerCase(), words: [word], strength: 1, how: 'Email address on the page' });
  }
  return undefined;
}

const isBuyer = (text: string) => nameLikeness(text, buyer.name) > 0.75;

function findVendorName(rows: Row[], known: KnownNames): Field | undefined {
  const pageOne = rows.filter((r) => r.page === 1);
  const segments = pageOne.flatMap((r) => r.segments).filter((s) => /[a-z]{3}/i.test(s.text) && !isBuyer(s.text));
  let best: { segment: Segment; likeness: number } | null = null;
  for (const segment of segments)
    for (const name of known.vendorNames) {
      const text = segment.text.replace(/^(remit to|pay(able)? to|account name|from|vendor|supplier|seller):?\s*/i, '');
      const likeness = nameLikeness(text, name);
      if (likeness > 0.8 && likeness > (best?.likeness ?? 0)) best = { segment, likeness };
    }
  if (best) return toField({ value: best.segment.text.replace(/^[^:]{0,14}:\s*/, ''), words: best.segment.words, strength: 1, how: 'Company name on the page' });
  const heading = segments
    .filter((s) => boxAround(s.words).y < 330 && !/invoice|\bdate\b|bill to|@|\d{4}/i.test(s.text))
    .sort((a, b) => Math.max(...b.words.map((w) => w.h)) - Math.max(...a.words.map((w) => w.h)))[0];
  return heading && toField({ value: heading.text, words: heading.words, strength: 1, how: 'Largest heading at the top of the page' });
}

// Money ------------------------------------------------------------------------------------------

interface MoneyHit {
  amount: Decimal;
  words: Word[];
  strength: number;
  label: string;
}

const TOTAL_STRONG =
  /(?<![-\w])(total (amount )?(due|payable|usd|to pay|owed)|(amount|balance) (now )?(due|payable|owing)|grand total|invoice total|total (invoice|amount)( (amount|value))?|please pay|pay this amount|now due|(?<=^|balance |amount )to pay)(?! date)/i;
const TOTAL_WEAK = /^total\b(?! (includes|including|quantity|qty|hours|units|weight|net|before|excl|tax|discount))/i;
const SUBTOTAL = /(?<![-\w])(sub[- ]?total|net (amount|total|value)|total (net|before tax|excl\S*)|amount before tax|taxable amount|goods total|merchandise|before tax|current charges|line haul|sum of (items|lines))\b/i;
const DISCOUNT = /(?<![-\w])(discount|rebate|less\b)/i;
const SHIPPING = /(?<![-\w])(shipping|delivery|freight|handling|postage|carriage|fuel surcharge|surcharge)\b/i;
const TAX = /(?<![-\w]|before |excluding |excl\.? )(tax|vat|gst|hst)\b(?! (id|no\b|number|reg|invoice|ref|due on|exempt))/i;
const TAX_INSIDE = /\bincl(udes|uding|uded|usive|\.)?\b.*(tax|vat|gst)\b|\b(tax|vat|gst)\b[^$]*\bincl/i;

function moneyRight(row: Row, after: Word): { amount: Decimal; words: Word[] } | null {
  const words = row.words.filter((w) => w.x >= after.x + after.w * 0.5);
  for (const [i, word] of words.entries()) {
    if (word.text.endsWith('%') || words[i + 1]?.text.startsWith('%')) continue;
    if (/^[$€£]$/.test(word.text) && words[i + 1]) {
      const next = parseAmount(words[i + 1]!.text);
      if (next) return { amount: next.value, words: [word, words[i + 1]!] };
    }
    const amount = parseAmount(word.text);
    if (amount?.isMoney) return { amount: amount.value, words: [word] };
  }
  return null;
}

function moneyFor(rows: Row[], skip: Set<Row>, pattern: RegExp, strength: number): MoneyHit[] {
  return findLabels(rows, pattern).flatMap((hit) => {
    if (skip.has(hit.row)) return [];
    const label = hit.label.map((w) => w.text).join(' ').replace(/[:\s]+$/, '');
    const right = moneyRight(hit.row, hit.label.at(-1)!);
    if (right) return [{ ...right, strength, label }];
    if (hit.rest.some((w) => /\w/.test(w.text))) return [];
    const below = segmentBelow(rows, hit);
    const first = below && moneyRight({ ...hit.row, words: below.words }, { ...below.words[0]!, w: 0 });
    return first ? [{ ...first, strength, label }] : [];
  });
}

const asField = (hit: MoneyHit, sure: boolean, how = `Next to "${hit.label}"`): Field => toField({ value: plain(hit.amount), words: hit.words, strength: 1, how }, sure);

interface Totals {
  subtotal?: Field;
  discount?: Field;
  shipping?: Field;
  tax?: Field;
  total?: Field;
  taxIncluded: boolean;
  /** The line amounts lead to the total or subtotal on the page. */
  linesAddUp: boolean;
}

function sumHits(hits: MoneyHit[]): MoneyHit | undefined {
  const [first, ...more] = hits.filter((h, i) => hits.findIndex((o) => o.words[0] === h.words[0]) === i);
  if (!first) return undefined;
  return more.reduce((sum, h) => ({ ...sum, amount: sum.amount.plus(h.amount), words: [...sum.words, ...h.words], label: `${sum.label} + ${h.label}` }), first);
}

function findTotals(rows: Row[], table: LineTable): Totals {
  const skip = new Set(table.rows);
  const body = rows.filter((r) => !skip.has(r));
  const inside = body.filter((r) => TAX_INSIDE.test(r.text) && !SUBTOTAL.test(r.text));
  const taxInside = moneyFor(inside, skip, TAX, 1)[0];
  const outside = body.filter((r) => !inside.includes(r));
  const taxHits = moneyFor(outside, skip, TAX, 1).filter((h) => !/total/i.test(h.label));
  const taxRows = new Set(outside.filter((r) => SUBTOTAL.test(r.text)));
  const tax = taxInside ?? sumHits(taxHits.filter((h) => ![...taxRows].some((r) => r.words.includes(h.words[0]!) && !/^\W*(sales )?tax/i.test(r.text))));
  const subtotal = moneyFor(body, skip, SUBTOTAL, 1)[0];
  const shipping = moneyFor(outside, skip, SHIPPING, 1)[0];
  const discount = moneyFor(outside, skip, DISCOUNT, 1)[0];
  const totals = [...moneyFor(body, skip, TOTAL_STRONG, 2), ...moneyFor(body, skip, TOTAL_WEAK, 1)].filter((h) => h.words[0] !== subtotal?.words[0]);

  const zero = D(0);
  const base = subtotal?.amount ?? table.sum;
  const expected = base?.minus(discount?.amount.abs() ?? zero).plus(shipping?.amount ?? zero).plus(taxInside ? zero : (tax?.amount ?? zero));
  const closes = (h: MoneyHit) => expected !== undefined && h.amount.minus(expected).abs().lte(ROUNDING);
  const strongestFirst = [...totals].sort((a, b) => b.strength - a.strength || b.words[0]!.page - a.words[0]!.page || b.words[0]!.y - a.words[0]!.y);
  const total = strongestFirst.find(closes) ?? strongestFirst[0];
  const rivals = total ? totals.filter((h) => h.strength >= total.strength && !h.amount.eq(total.amount)) : [];
  const proven = total !== undefined && closes(total);

  return {
    subtotal: subtotal && asField(subtotal, true),
    discount: discount && asField({ ...discount, amount: discount.amount.abs() }, true),
    shipping: shipping && asField(shipping, true),
    tax: tax && asField(tax, true),
    total:
      total &&
      (proven
        ? { ...asField(total, true), sure: true, how: `Next to "${total.label}". The lines and tax add up to it` }
        : asField(total, rivals.length === 0, rivals.length > 0 ? `The page shows more than one total: ${[total, ...rivals].map((h) => usd(h.amount)).join(' and ')}` : undefined)),
    taxIncluded: Boolean(taxInside) || inside.length > 0,
    linesAddUp: table.sum !== null && ((proven && !subtotal) || [subtotal, total].some((h) => h && table.sum!.minus(h.amount).abs().lte(ROUNDING))),
  };
}

// What kind of document is this? -------------------------------------------------------------------

const OTHER_DOCUMENT =
  /^\W*((account )?statement( of account)?|purchase order|quotation|quote|estimate|pro ?-?forma( invoice)?|packing (slip|list)|delivery (note|ticket)|order (confirmation|acknowledge?ment)|(payment |sales |official )?receipt|remittance advice|(final |payment |friendly )?reminder|past due notice|credit (note|memo)(randum)?)\b/i;

const INVOICE_TITLE = /^\W*(\w+ )?invoice( [#\w-]*\d[\w-]*)?\W*$/i;

function checkDocumentType(rows: Row[]) {
  const pageOne = rows.filter((r) => r.page === 1);
  const heights = pageOne.flatMap((r) => r.words.map((w) => w.h)).sort((a, b) => a - b);
  const usual = heights[Math.floor(heights.length / 2)] ?? 10;
  const headings = pageOne.flatMap((row, i) =>
    row.segments.filter((s) => {
      const large = Math.max(...s.words.map((w) => w.h)) >= usual * 1.3;
      const capitalsAlone = i < 8 && row.segments.length <= 2 && s.words.length <= 4 && s.text === s.text.toUpperCase();
      return large || capitalsAlone;
    }),
  );
  // The first title decides. "Delivery note" further down an invoice is only a label.
  const first = headings.find((s) => OTHER_DOCUMENT.test(s.text) || INVOICE_TITLE.test(s.text));
  const title = first && OTHER_DOCUMENT.exec(first.text)?.[1];
  if (title) throw new Refusal(/credit/i.test(title) ? 'creditNote' : 'notInvoice', title.toLowerCase());
  if (!rows.some((r) => /invoice|\binv\b|\bbill\b/i.test(r.text))) throw new Refusal('notInvoice');
}

const CURRENCIES: [RegExp, string][] = [
  [/€|\bEUR\b/, 'EUR'],
  [/£|\bGBP\b/, 'GBP'],
  [/₹|\bINR\b/, 'INR'],
  [/\bCAD\b|C\$|CA\$/, 'CAD'],
  [/\bAUD\b|A\$/, 'AUD'],
];

/** Rows about earlier bills. They may show larger amounts than this invoice. */
const EARLIER_MONEY = /\b(previous|prior|last|opening) (balance|invoice|bill)|payments? received|credit limit/i;

export function extractInvoice(pages: Page[], known: KnownNames): Invoice {
  const rows = pages.flatMap(toRows);
  checkDocumentType(rows);
  let table = extractLines(rows);
  let found = findTotals(rows, table);
  if (table.guessed && !found.linesAddUp) {
    table = { lines: [], rows: [], sum: null, guessed: true };
    found = findTotals(rows, table);
  }
  const { taxIncluded, linesAddUp, ...totals } = found;
  if (totals.total && D(totals.total.value).lte(0)) throw new Refusal('creditNote', 'credit note');
  const number = findInvoiceNumber(rows);
  const best = (labels: [RegExp, number][], read: Reader, name: string) => {
    const found = strongest(labelled(rows, labels, read, name));
    return found ? toField(found) : undefined;
  };

  const total = totals.total && D(totals.total.value);
  const explained = [totals.subtotal, totals.total].map((f) => f?.value);
  const larger = total
    ? rows.filter((r) => !(linesAddUp && EARLIER_MONEY.test(r.text))).flatMap((r) => r.words).flatMap((w) => {
        const amount = parseAmount(w.text);
        return amount?.isMoney && amount.value.gt(total) && !explained.includes(plain(amount.value)) ? [plain(amount.value)] : [];
      })
    : [];

  const text = rows.map((r) => r.text).join('\n');
  return {
    fields: {
      vendorName: findVendorName(rows, known),
      taxId: findTaxId(rows),
      invoiceNumber: number.field,
      invoiceDate: findInvoiceDate(rows),
      dueDate: best(DUE_LABELS, readDate, 'Due'),
      poNumber: findPo(rows),
      period: findPeriod(rows, table.rows),
      workRef: best(WORK_LABELS, readNumber, 'Work order'),
      ...totals,
      bankAccount: findBank(rows),
      email: findEmail(rows),
    },
    lines: table.lines,
    currency: CURRENCIES.find(([pattern]) => pattern.test(text))?.[1] ?? buyer.currency,
    taxIncluded,
    source: pages.some((p) => p.source === 'scan') ? 'scan' : 'text',
    pageCount: pages.length,
    largerAmounts: [...new Set(larger)],
    otherNumbers: number.others,
    text,
  };
}
