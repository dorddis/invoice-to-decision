import type Decimal from 'decimal.js';
import { longDate, longPeriod } from './dates';
import { invoicedOn, orderValue, type ApprovedInvoice, type Ledger, type PurchaseOrder, type Vendor } from './ledger';
import { D, plain, toCents, usd } from './money';
import { nameLikeness, wordsInCommon } from './names';
import { POLICY } from './policy';
import type { Field, FieldKey, Invoice, Line } from './types';

export type StageKey = 'reading' | 'vendor' | 'duplicate' | 'order' | 'amounts' | 'bank';

/** Why an invoice stops. The order is the order of importance: the first one that applies is the deciding reason. */
export const REASONS = [
  'alreadyPaid',
  'vendorUnknown',
  'vendorInactive',
  'vendorMismatch',
  'bankChanged',
  'bankUnclear',
  'missing',
  'manyInvoices',
  'doubtful',
  'sumsWrong',
  'possibleDuplicate',
  'poUnusable',
  'poMissing',
  'poNotPrinted',
  'currency',
  'overBalance',
  'lineNotOnPo',
  'priceHigher',
  'priceUnread',
] as const;
export type Reason = (typeof REASONS)[number];

export interface Compared {
  label: string;
  value: string;
}

export interface Check {
  stage: StageKey;
  rule: string;
  status: 'pass' | 'note' | 'stop' | 'notRun';
  says: string;
  compared: Compared[];
  reason?: Reason;
  /** The exact figure, account or number a person would be accepting if they overrule this. */
  figure?: string;
  /** Fields this check is about, so the page view can point at them. */
  fields: FieldKey[];
}

/** What a person found out. It settles one reason only. All rules run again with it. */
export interface Answer {
  reason: Reason;
  by: string;
  note: string;
  /** Values confirmed or typed in from the page. */
  fields?: Partial<Record<FieldKey, string>>;
  poId?: string;
  /** The check's `figure` when the person answered. If the figure changes, the answer no longer counts. */
  accepted?: string;
}

export interface PoCandidate {
  poId: string;
  title: string;
  score: number;
  evidence: { label: string; found: boolean; points: number }[];
}

export interface Case {
  invoice: Invoice;
  ledger: Ledger;
  answers: Answer[];
  vendor?: Vendor;
  po?: PurchaseOrder;
  candidates: PoCandidate[];
  net?: Decimal;
}

const need = (c: Case, key: FieldKey): Field | undefined => c.invoice.fields[key];
const answered = (c: Case, reason: Reason) => c.answers.findLast((a) => a.reason === reason);
const money = (c: Case, key: FieldKey) => (c.invoice.fields[key] ? D(c.invoice.fields[key].value) : undefined);
const near = (a: Decimal, b: Decimal) => a.minus(b).abs().lte(POLICY.rounding);
const last4 = (account: string) => `ends ${account.slice(-4)}`;

const FIELD_NAMES: Partial<Record<FieldKey, string>> = {
  invoiceNumber: 'invoice number',
  invoiceDate: 'invoice date',
  total: 'total',
};
const REQUIRED = Object.keys(FIELD_NAMES) as FieldKey[];
export const fieldName = (key: FieldKey) => FIELD_NAMES[key] ?? key;

function list(words: string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

export function withAnswers(invoice: Invoice, answers: Answer[]): Invoice {
  const fields = { ...invoice.fields };
  for (const answer of answers)
    for (const [key, value] of Object.entries(answer.fields ?? {}) as [FieldKey, string][]) {
      fields[key] = { raw: '', boxes: [], ...fields[key], value, sure: true, confirmedBy: answer.by, how: `Confirmed by ${answer.by}` };
    }
  return { ...invoice, fields };
}

// 1. Reading -----------------------------------------------------------------------------------

function checkReading(c: Case): Check[] {
  const { invoice } = c;
  const checks: Check[] = [];
  const add = (check: Omit<Check, 'stage'>) => checks.push({ stage: 'reading', ...check });

  const missing = REQUIRED.filter((k) => !invoice.fields[k]);
  add({
    rule: 'Number, date and total are present',
    status: missing.length ? 'stop' : 'pass',
    reason: missing.length ? 'missing' : undefined,
    says: missing.length ? `Missing from the invoice: ${list(missing.map(fieldName))}.` : 'All three are on the invoice.',
    compared: REQUIRED.map((k) => ({ label: fieldName(k), value: invoice.fields[k]?.value ?? 'not found' })),
    fields: missing.length ? missing : REQUIRED,
  });

  if (invoice.otherNumbers.length)
    add({
      rule: 'One invoice in the file',
      status: 'stop',
      reason: 'manyInvoices',
      says: `The pages carry different invoice numbers, so this file may hold more than one invoice.`,
      compared: [invoice.fields.invoiceNumber?.value ?? '', ...invoice.otherNumbers].map((value) => ({ label: 'number', value })),
      fields: ['invoiceNumber'],
    });

  const doubtful = REQUIRED.filter((k) => invoice.fields[k] && !invoice.fields[k].sure);
  const larger = need(c, 'total')?.confirmedBy ? [] : invoice.largerAmounts;
  if (doubtful.length || larger.length)
    add({
      rule: 'Values are read with certainty',
      status: 'stop',
      reason: 'doubtful',
      says: [
        ...doubtful.map((k) => `The ${fieldName(k)} "${invoice.fields[k]!.value}" is doubtful. ${invoice.fields[k]!.how}.`),
        ...(larger.length ? [`The page also shows ${list(larger.map(usd))}, which is more than the total.`] : []),
      ].join(' '),
      compared: [
        ...doubtful.map((k) => ({ label: fieldName(k), value: invoice.fields[k]!.value })),
        ...larger.map((value) => ({ label: 'larger amount on the page', value: usd(value) })),
      ],
      fields: larger.length && !doubtful.includes('total') ? [...doubtful, 'total'] : doubtful,
    });
  else if (!missing.length)
    add({ rule: 'Values are read with certainty', status: 'pass', says: 'Nothing was hard to read.', compared: [], fields: REQUIRED });

  checks.push(sums(c));
  return checks;
}

function sums(c: Case): Check {
  const { invoice } = c;
  const base = { stage: 'reading' as const, rule: 'The figures add up', fields: ['subtotal', 'tax', 'total'] as FieldKey[] };
  const total = money(c, 'total');
  if (!total) return { ...base, status: 'notRun', says: 'Not checked, because there is no total.', compared: [] };
  const zero = D(0);
  const tax = money(c, 'tax') ?? zero;
  const extras = (money(c, 'shipping') ?? zero).minus(money(c, 'discount') ?? zero);
  const added = invoice.taxIncluded ? extras : extras.plus(tax);
  const subtotal = money(c, 'subtotal');
  const lineSum = invoice.lines.length ? invoice.lines.reduce((s, l) => s.plus(l.amount), zero) : undefined;
  const compared: Compared[] = [];
  if (lineSum) compared.push({ label: `sum of ${invoice.lines.length} line${invoice.lines.length > 1 ? 's' : ''}`, value: usd(lineSum) });
  if (subtotal) compared.push({ label: 'subtotal', value: usd(subtotal) });
  if (!extras.isZero()) compared.push({ label: 'shipping less discount', value: usd(extras) });
  if (money(c, 'tax')) compared.push({ label: invoice.taxIncluded ? 'tax inside the total' : 'tax', value: usd(tax) });
  compared.push({ label: 'total', value: usd(total) });

  const goods = subtotal ?? total.minus(added);
  const linesFit = !lineSum || [goods, total, total.minus(tax)].some((target) => near(lineSum, target));
  const totalFits = !subtotal || near(subtotal.plus(added), total) || (invoice.taxIncluded && near(subtotal.plus(extras).plus(tax), total));
  if (!linesFit || !totalFits) {
    const [have, says] = !linesFit
      ? [lineSum!, `The lines add up to ${usd(lineSum!)}, but the invoice says ${usd(goods)}.`]
      : [subtotal!.plus(added), `Subtotal and tax come to ${usd(subtotal!.plus(added))}, but the total says ${usd(total)}.`];
    const accepted = answered(c, 'sumsWrong');
    if (accepted?.accepted === plain(have)) return { ...base, status: 'pass', says: `${says} ${accepted.by} checked this: ${accepted.note}`, compared };
    return { ...base, status: 'stop', reason: 'sumsWrong', figure: plain(have), says, compared };
  }
  if (!lineSum && !subtotal) return { ...base, status: 'note', says: 'Only one total is given, with no lines to add up. It is compared with the PO as one amount.', compared };
  return { ...base, status: 'pass', says: 'Lines, tax and total add up.', compared };
}

// 2. Vendor ------------------------------------------------------------------------------------

function checkVendor(c: Case): Check[] {
  const name = need(c, 'vendorName')?.value ?? '';
  const taxId = need(c, 'taxId')?.value;
  const byTax = c.ledger.vendors.find((v) => v.taxId === taxId);
  const ranked = c.ledger.vendors.map((v) => ({ vendor: v, likeness: nameLikeness(name, v.name) })).sort((a, b) => b.likeness - a.likeness);
  const closest = ranked[0]!;
  const base = { stage: 'vendor' as const, rule: 'Vendor is on the approved list', fields: ['vendorName', 'taxId'] as FieldKey[] };
  const compared = (v?: Vendor): Compared[] => [
    { label: 'name on invoice', value: name || 'not found' },
    { label: 'tax ID on invoice', value: taxId ?? 'not printed' },
    ...(v ? [{ label: 'on our list', value: `${v.name}, ${v.taxId}` }] : []),
  ];
  const stop = (reason: Reason, says: string, v?: Vendor): Check[] => [{ ...base, status: 'stop', reason, says, compared: compared(v) }];

  const lookalike = closest.likeness >= 0.75 ? closest.vendor : undefined;
  if (!byTax && taxId && lookalike)
    return stop('vendorMismatch', `The name looks like ${lookalike.name}, but the tax ID is not theirs.`, lookalike);
  if (!byTax && !taxId && lookalike && closest.likeness < 0.92)
    return stop('vendorMismatch', `The name is close to ${lookalike.name} but not the same, and no tax ID is printed.`, lookalike);
  const vendor = byTax ?? lookalike;
  if (!vendor) return stop('vendorUnknown', `${name || 'This company'} is not on the approved vendor list.`);
  if (vendor.status !== 'approved') return stop('vendorInactive', `${vendor.name} is on the list but marked inactive.`, vendor);
  c.vendor = vendor;
  return [{ ...base, status: 'pass', says: `${vendor.name}, matched by ${byTax ? 'tax ID' : 'name only, because no tax ID is printed'}.`, compared: compared(vendor) }];
}

// 3. Duplicates --------------------------------------------------------------------------------

const plainNumber = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(?<!\d)0+(?=\d)/g, '');
const digits = (n: string) => n.replace(/\D/g, '').replace(/^0+/, '');

function checkDuplicate(c: Case): Check[] {
  const base = { stage: 'duplicate' as const, rule: 'Not billed before', fields: ['invoiceNumber', 'total', 'period', 'workRef'] as FieldKey[] };
  const total = money(c, 'total');
  if (!c.vendor || !total) return [{ ...base, status: 'notRun', says: `Not checked, because the ${c.vendor ? 'total' : 'vendor'} is not known.`, compared: [] }];
  const vendorName = c.vendor.name;
  const earlier = c.ledger.approved.filter((i) => i.vendorId === c.vendor!.id);
  const number = need(c, 'invoiceNumber')?.value ?? '';
  const where = (i: ApprovedInvoice) => (i.runId ? `approved here in run ${i.runId}` : `paid on ${longDate(i.paidOn)}`);
  const show = (i: ApprovedInvoice): Compared[] => [
    { label: 'this invoice', value: `${number || 'no number'}, ${usd(total)}` },
    { label: 'earlier invoice', value: `${i.number}, ${usd(i.total)}, ${where(i)}` },
  ];

  const sameNumber = earlier.find(
    (i) => number && (plainNumber(i.number) === plainNumber(number) || (digits(number).length >= 4 && digits(i.number) === digits(number) && near(D(i.total), total))),
  );
  if (sameNumber && near(D(sameNumber.total), total))
    return [{ ...base, status: 'stop', reason: 'alreadyPaid', says: `Invoice ${sameNumber.number} for ${usd(sameNumber.total)} was already ${where(sameNumber)}.`, compared: show(sameNumber) }];

  const settled = answered(c, 'possibleDuplicate');
  const suspect = (i: ApprovedInvoice, says: string, more: Compared[] = []): Check[] =>
    settled?.accepted === i.number
      ? [{ ...base, status: 'pass', says: `Not a duplicate of ${i.number}. ${settled.by} checked: ${settled.note}`, compared: [...show(i), ...more] }]
      : [{ ...base, status: 'stop', reason: 'possibleDuplicate', figure: i.number, says, compared: [...show(i), ...more] }];

  if (sameNumber) return suspect(sameNumber, `Number ${sameNumber.number} was already used by ${vendorName} for a different amount.`);

  const period = need(c, 'period')?.value ?? '';
  // A reference that OCR may have misread must not prove that two bills are for different work.
  const workField = need(c, 'workRef');
  const work = workField?.sure ? workField.value : '';
  const oneDigitOff = (a: string, b: string) => c.invoice.source === 'scan' && nameLikeness(a, b) > 0.7;
  const different: ApprovedInvoice[] = [];
  for (const i of earlier.filter((e) => near(D(e.total), total))) {
    const both = (a: string, b: string) => Boolean(a && b);
    const sameWork = (both(period, i.period) && period === i.period) || (both(work, i.workRef) && digits(work) === digits(i.workRef));
    const otherWork = (both(period, i.period) && period !== i.period) || (both(work, i.workRef) && !sameWork && !oneDigitOff(work, i.workRef));
    const evidence: Compared[] = [
      ...(period || i.period ? [{ label: 'period', value: `${period ? longPeriod(period) : 'not printed'} / ${i.period ? longPeriod(i.period) : 'none'}` }] : []),
      ...(work || i.workRef ? [{ label: 'work or delivery reference', value: `${work || 'not printed'} / ${i.workRef || 'none'}` }] : []),
    ];
    if (sameWork) return suspect(i, `A new number, but the same amount and the same ${both(work, i.workRef) && digits(work) === digits(i.workRef) ? `job (${work})` : `period (${longPeriod(period)})`} as ${i.number}, ${where(i)}.`, evidence);
    if (otherWork) {
      different.push(i);
      continue;
    }
    const samePo = need(c, 'poNumber')?.value === i.poId;
    const sameDate = need(c, 'invoiceDate')?.value === i.date;
    if (samePo || sameDate) return suspect(i, `Same vendor, same amount and same ${samePo ? 'PO' : 'date'} as ${i.number}, ${where(i)}. Nothing on the page shows it is for other work.`, evidence);
  }
  const latest = different.at(-1);
  if (latest)
    return [{
      ...base,
      status: 'pass',
      says: `Same amount as ${latest.number}, but for ${period && latest.period ? `a different period (${longPeriod(period)}, not ${longPeriod(latest.period)})` : `different work (${work}, not ${latest.workRef})`}, so it is not a duplicate.`,
      compared: show(latest),
    }];
  return [{ ...base, status: 'pass', says: `No earlier ${vendorName} invoice has this number, or this amount for the same work.`, compared: [{ label: 'earlier invoices compared', value: String(earlier.length) }] }];
}

// 4. Purchase order ----------------------------------------------------------------------------

export function netOf(invoice: Invoice): Decimal | undefined {
  const { total, tax } = invoice.fields;
  return total && D(total.value).minus(tax?.value ?? 0);
}

const room = (ledger: Ledger, po: PurchaseOrder) => orderValue(po).minus(invoicedOn(ledger, po.id));
const allowance = (po: PurchaseOrder) => {
  const share = toCents(orderValue(po).times(POLICY.overPoShare));
  return share.lt(POLICY.overPoCap) ? share : D(POLICY.overPoCap);
};

const poLineFor = (line: Line, po: PurchaseOrder) =>
  po.lines
    .map((p) => ({ line: p, common: wordsInCommon(line.description, p.description) }))
    .sort((a, b) => b.common - a.common)
    .find((m) => m.common >= 0.5)?.line;

function scoreOrder(c: Case, po: PurchaseOrder, net: Decimal): PoCandidate {
  const { invoice, ledger } = c;
  const left = room(ledger, po);
  const priced = (l: Line) => po.lines.some((p) => (l.unitPrice ? D(l.unitPrice).eq(p.unitPrice) : D(l.amount).div(p.unitPrice).isInteger()));
  const evidence = [
    { label: 'The amount fits in what is left on the PO', found: net.lte(left.plus(allowance(po))), points: 15 },
    { label: 'The amount is exactly what is left on the PO', found: near(net, left), points: 25 },
    { label: 'The work described is the same', found: invoice.lines.length > 0 && invoice.lines.every((l) => poLineFor(l, po)), points: 25 },
    { label: 'The prices are the same', found: invoice.lines.length > 0 && invoice.lines.every(priced), points: 20 },
    { label: `The buyer, ${po.buyer}, is named on the invoice`, found: invoice.text.toLowerCase().includes(po.buyer.toLowerCase()), points: 15 },
  ];
  return { poId: po.id, title: po.title, evidence, score: evidence.reduce((s, e) => s + (e.found ? e.points : 0), 0) };
}

function checkOrder(c: Case): Check[] {
  const base = { stage: 'order' as const, rule: 'Matched to an open purchase order', fields: ['poNumber'] as FieldKey[] };
  const printed = need(c, 'poNumber');
  c.net = netOf(c.invoice);
  if (!c.vendor) return [{ ...base, status: 'notRun', says: 'Not checked, because the vendor is not known.', compared: [] }];
  const vendor = c.vendor;
  const settled = answered(c, 'poNotPrinted') ?? answered(c, 'poMissing') ?? answered(c, 'poUnusable');
  const wanted = settled?.poId ?? printed?.value;

  if (wanted) {
    const po = c.ledger.orders.find((o) => o.id === wanted);
    const problem = !po
      ? `${wanted} is not one of our purchase orders.`
      : po.vendorId !== vendor.id
        ? `${po.id} belongs to ${c.ledger.vendors.find((v) => v.id === po.vendorId)?.name}, not to ${vendor.name}.`
        : po.status !== 'open'
          ? `${po.id} is closed.`
          : null;
    if (problem)
      return [{ ...base, status: 'stop', reason: 'poUnusable', says: printed?.value.includes(',') ? `More than one PO is printed: ${wanted}.` : problem, compared: [{ label: 'PO on invoice', value: wanted }] }];
    c.po = po;
    return [{
      ...base,
      status: 'pass',
      says: settled ? `${po!.id} was confirmed by ${settled.by}: ${settled.note}` : `${po!.id} is printed on the invoice, and it is an open PO for this vendor.`,
      compared: [{ label: 'PO', value: `${po!.id}, ${po!.title}` }, { label: 'buyer', value: po!.buyer }],
    }];
  }

  const open = c.ledger.orders.filter((o) => o.vendorId === vendor.id && o.status === 'open');
  const net = c.net;
  c.candidates = net ? open.map((po) => scoreOrder(c, po, net)).sort((a, b) => b.score - a.score) : [];
  const [best, next] = c.candidates;
  const compared = c.candidates.map((p) => ({ label: `${p.poId}, ${p.title}`, value: `${p.score} out of 100` }));
  if (best && best.score >= POLICY.poScoreNeeded && best.score - (next?.score ?? 0) >= POLICY.poScoreLead) {
    c.po = open.find((o) => o.id === best.poId);
    return [{
      ...base,
      status: 'stop',
      reason: 'poNotPrinted',
      says: `No PO number is printed. ${best.poId} fits best, with ${best.score} out of 100${next ? `; the next best has ${next.score}` : ''}. ${c.po!.buyer} needs to confirm it.`,
      compared,
    }];
  }
  return [{ ...base, status: 'stop', reason: 'poMissing', says: `No PO number is printed, and no open PO for ${vendor.name} fits clearly enough to suggest one.`, compared }];
}

// 5. Amounts -----------------------------------------------------------------------------------

function checkAmounts(c: Case): Check[] {
  const stage = 'amounts' as const;
  const { invoice, po, net } = c;
  if (!po || !net) return [{ stage, rule: 'Fits in what is left on the PO', status: 'notRun', says: `Not checked, because the ${po ? 'total' : 'PO'} is not known.`, compared: [], fields: [] }];
  const checks: Check[] = [];
  if (invoice.currency !== 'USD')
    checks.push({ stage, rule: 'Same currency as the PO', status: 'stop', reason: 'currency', says: `The invoice is in ${invoice.currency}, but ${po.id} is in USD.`, compared: [], fields: ['total'] });

  const value = orderValue(po);
  const before = invoicedOn(c.ledger, po.id);
  const left = value.minus(before);
  const allowed = allowance(po);
  const over = net.minus(left);
  const compared: Compared[] = [
    { label: `${po.id} value`, value: usd(value) },
    { label: 'already invoiced on it', value: usd(before) },
    { label: 'left on the PO', value: usd(left) },
    { label: invoice.fields.tax ? 'this invoice before tax' : 'this invoice', value: usd(net) },
    { label: 'allowed over', value: usd(allowed) },
  ];
  const billed = invoice.fields.tax ? `${usd(net)} before tax` : `${usd(net)}, with no tax shown separately`;
  const agreed = answered(c, 'overBalance');
  const fits: Omit<Check, 'status' | 'says'> = { stage, rule: 'Fits in what is left on the PO', compared, fields: ['total'] };
  if (over.lte(0)) checks.push({ ...fits, status: 'pass', says: `${billed}${invoice.fields.tax ? '' : ','} fits in the ${usd(left)} left on ${po.id}.` });
  else if (over.lte(allowed)) checks.push({ ...fits, status: 'pass', says: `${usd(over)} over what is left, which is inside the ${usd(allowed)} allowed for the whole PO.` });
  else if (agreed?.accepted && over.lte(agreed.accepted)) checks.push({ ...fits, status: 'pass', says: `${usd(over)} over, agreed by ${agreed.by}: ${agreed.note}` });
  else checks.push({ ...fits, status: 'stop', reason: 'overBalance', figure: plain(over), says: `Only ${usd(left)} is left on ${po.id}. This invoice is ${billed}. That is ${usd(over)} too much.` });

  checks.push(...checkLines(c, po));
  return checks;
}

function checkLines(c: Case, po: PurchaseOrder): Check[] {
  const base = { stage: 'amounts' as const, fields: [] as FieldKey[] };
  const { lines } = c.invoice;
  if (po.callOff) return [{ ...base, rule: 'Lines and prices match the PO', status: 'note', says: `${po.id} sets a ceiling and does not list items, so only the amount is compared.`, compared: [] }];
  if (!lines.length) return [{ ...base, rule: 'Lines and prices match the PO', status: 'note', says: 'The invoice is not itemised, so only the amount is compared.', compared: [] }];

  const unknown: Line[] = [];
  const higher: { line: Line; agreed: string }[] = [];
  const unpriced = new Map<string, Line[]>();
  for (const line of lines) {
    const match = poLineFor(line, po) ?? po.lines.find((p) => line.unitPrice && D(p.unitPrice).eq(line.unitPrice));
    if (!match) unknown.push(line);
    else if (line.unitPrice && D(line.unitPrice).gt(D(match.unitPrice).times(D(1).plus(POLICY.priceShare)))) higher.push({ line, agreed: match.unitPrice });
    else if (!line.unitPrice) unpriced.set(match.unitPrice, [...(unpriced.get(match.unitPrice) ?? []), line]);
  }
  // A vendor may split one agreed price over several lines, or print it with tax inside.
  const taxInside = c.invoice.taxIncluded && unpriced.size === 1 ? (need(c, 'tax')?.value ?? 0) : 0;
  const wholeUnits = (agreed: string, group: Line[]) => group.reduce((sum, l) => sum.plus(l.amount), D(0)).minus(taxInside).div(agreed).isInteger();
  const unread = [...unpriced].flatMap(([agreed, group]) => (wholeUnits(agreed, group) ? [] : group.map((line) => ({ line, agreed }))));
  const checks: Check[] = [];
  const okLines = answered(c, 'lineNotOnPo');
  if (unknown.length) {
    const names = list(unknown.map((l) => `"${l.description}"`));
    const sum = plain(unknown.reduce((s, l) => s.plus(l.amount), D(0)));
    const compared = unknown.map((l) => ({ label: l.description, value: usd(l.amount) }));
    checks.push(
      okLines?.accepted === sum
        ? { ...base, rule: 'Every line is on the PO', status: 'pass', says: `${names} agreed by ${okLines.by}: ${okLines.note}`, compared }
        : { ...base, rule: 'Every line is on the PO', status: 'stop', reason: 'lineNotOnPo', figure: sum, says: `${names} ${unknown.length > 1 ? 'are' : 'is'} not on ${po.id}.`, compared },
    );
  }
  const okPrice = answered(c, 'priceHigher');
  if (higher.length) {
    const extra = higher.reduce((s, h) => s.plus(D(h.line.unitPrice!).minus(h.agreed).times(h.line.quantity ?? 1)), D(0));
    const compared = higher.map((h) => ({ label: h.line.description, value: `${usd(h.line.unitPrice!)} billed, ${usd(h.agreed)} agreed` }));
    checks.push(
      okPrice?.accepted === plain(extra)
        ? { ...base, rule: 'Unit prices as agreed', status: 'pass', says: `Higher price agreed by ${okPrice.by}: ${okPrice.note}`, compared }
        : { ...base, rule: 'Unit prices as agreed', status: 'stop', reason: 'priceHigher', figure: plain(extra), says: `${higher.length === 1 ? 'One price is' : `${higher.length} prices are`} above ${po.id}. That adds ${usd(extra)}, even though the total still fits.`, compared },
    );
  }
  const seen = answered(c, 'priceUnread');
  if (unread.length) {
    const names = list(unread.map((u) => `"${u.line.description}"`));
    const sum = plain(unread.reduce((s, u) => s.plus(u.line.amount), D(0)));
    const compared = unread.map((u) => ({ label: u.line.description, value: `${usd(u.line.amount)} billed, ${usd(u.agreed)} each agreed` }));
    checks.push(
      seen?.accepted === sum
        ? { ...base, rule: 'Unit prices as agreed', status: 'pass', says: `Price of ${names} checked by ${seen.by}: ${seen.note}`, compared }
        : { ...base, rule: 'Unit prices as agreed', status: 'stop', reason: 'priceUnread', figure: sum, says: `No unit price could be read for ${names}, and the amount is not a whole number of units at the agreed price.`, compared },
    );
  }
  if (!checks.length) checks.push({ ...base, rule: 'Lines and prices match the PO', status: 'pass', says: `${lines.length === 1 ? 'The line is' : `All ${lines.length} lines are`} on ${po.id}, at the agreed prices.`, compared: [] });
  return checks;
}

// 6. Bank --------------------------------------------------------------------------------------

function checkBank(c: Case): Check[] {
  const base = { stage: 'bank' as const, rule: 'Bank account is the one we paid last', fields: ['bankAccount', 'email'] as FieldKey[] };
  const vendor = c.vendor;
  if (!vendor) return [{ ...base, status: 'notRun', says: 'Not checked, because the vendor is not known.', compared: [] }];
  const lastPaid = c.ledger.approved.filter((i) => i.vendorId === vendor.id).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const known = lastPaid?.bankAccount ?? vendor.bankAccount;
  const source = lastPaid ? `last paid invoice, ${lastPaid.number}` : 'vendor record';
  const printed = need(c, 'bankAccount');
  if (!printed) return [{ ...base, status: 'pass', says: `No account is printed. Payment goes to the account we already use, which ${last4(known)}.`, compared: [{ label: source, value: last4(known) }] }];
  const compared: Compared[] = [{ label: 'account on this invoice', value: last4(printed.value) }, { label: source, value: last4(known) }];
  if (printed.value === known) return [{ ...base, status: 'pass', says: `Same account as the ${source}.`, compared }];

  const checked = answered(c, 'bankChanged') ?? answered(c, 'bankUnclear');
  if (checked?.accepted === printed.value) return [{ ...base, status: 'pass', says: `New account checked by ${checked.by}: ${checked.note}`, compared }];
  const email = need(c, 'email')?.value;
  const newEmail = email && email.split('@')[1] !== vendor.email.split('@')[1];
  if (newEmail) compared.push({ label: 'email on this invoice', value: email }, { label: 'email on file', value: vendor.email });
  if (!printed.sure)
    return [{ ...base, status: 'stop', reason: 'bankUnclear', figure: printed.value, says: `The bank account could not be read for certain. ${printed.how}.`, compared }];
  return [{
    ...base,
    status: 'stop',
    reason: 'bankChanged',
    figure: printed.value,
    says: `The bank account is not the one we paid last time.${newEmail ? ' The email address on the invoice is new as well.' : ''} Do not pay until ${vendor.contact} confirms it on ${vendor.phone}, the number we have on file.`,
    compared,
  }];
}

export const STAGES: { key: StageKey; run: (c: Case) => Check[] }[] = [
  { key: 'reading', run: checkReading },
  { key: 'vendor', run: checkVendor },
  { key: 'duplicate', run: checkDuplicate },
  { key: 'order', run: checkOrder },
  { key: 'amounts', run: checkAmounts },
  { key: 'bank', run: checkBank },
];

export type Outcome = 'approved' | 'hold' | 'doNotPay';

export interface Decision {
  outcome: Outcome;
  /** The one reason that decided it. Empty when everything passed. */
  reason: Reason | null;
  otherReasons: Reason[];
  headline: string;
  checks: Check[];
  vendorId: string | null;
  poId: string | null;
  net: string | null;
  candidates: PoCandidate[];
  /** The PO before this invoice, for the balance bar. */
  balance: { value: string; before: string } | null;
}

export const openCase = (invoice: Invoice, ledger: Ledger, answers: Answer[]): Case => ({
  invoice: withAnswers(invoice, answers),
  ledger,
  answers,
  candidates: [],
});

export function conclude(c: Case, checks: Check[]): Decision {
  const stops = REASONS.filter((r) => checks.some((check) => check.reason === r));
  const reason = stops[0] ?? null;
  // An approval needs every check to have run. This cannot happen today; it guards against a rule added later.
  if (reason === null && checks.some((check) => check.status === 'notRun')) throw new Error('a check did not run');
  const deciding = checks.find((check) => check.reason === reason);
  return {
    outcome: reason === null ? 'approved' : reason === 'alreadyPaid' ? 'doNotPay' : 'hold',
    reason,
    otherReasons: stops.slice(1),
    headline: reason === null ? `Every check passed. Pay ${c.vendor!.name} ${usd(need(c, 'total')!.value)}.` : deciding!.says,
    checks,
    vendorId: c.vendor?.id ?? null,
    poId: c.po?.id ?? null,
    net: c.net ? plain(c.net) : null,
    candidates: c.candidates,
    balance: c.po ? { value: plain(orderValue(c.po)), before: plain(invoicedOn(c.ledger, c.po.id)) } : null,
  };
}

export function decide(invoice: Invoice, ledger: Ledger, answers: Answer[] = []): Decision {
  const c = openCase(invoice, ledger, answers);
  return conclude(c, STAGES.flatMap((stage) => stage.run(c)));
}
