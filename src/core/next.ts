import buyer from '../data/buyer.json';
import { longDate } from './dates';
import type { Ledger } from './ledger';
import { usd } from './money';
import type { RefusalCode } from './refusal';
import { fieldName, type Check, type Decision, type Reason } from './rules';
import type { FieldKey, Invoice } from './types';

export type Audience = 'vendor' | 'buyer' | 'purchasing';

export interface Draft {
  to: string;
  subject: string;
  body: string;
}

export interface NextStep {
  /** Who has to act. */
  who: string;
  /** What exactly is needed. */
  needs: string;
  draft: Draft | null;
}

/** What a person can answer on the result page. Reasons without an entry need work outside this tool. */
export interface AnswerForm {
  question: string;
  notePlaceholder: string;
  button: string;
  fields: FieldKey[];
  choosePo: boolean;
}

interface Guide {
  audience: Audience;
  who: string;
  needs: string;
  ask: string;
  answer?: Partial<AnswerForm> & Pick<AnswerForm, 'question' | 'button'>;
}

interface Facts {
  check: Check;
  invoice: Invoice;
  vendorName: string;
  contact: string;
  phone: string;
  poBuyer: string;
  poId: string;
}

const value = (f: Facts, key: FieldKey) => f.invoice.fields[key]?.value;
const compared = (f: Facts, index: number) => f.check.compared[index]?.value ?? '';

const GUIDES: Record<Reason, (f: Facts) => Guide> = {
  alreadyPaid: (f) => ({
    audience: 'vendor',
    who: 'AP clerk',
    needs: 'Nothing to pay. Tell the vendor this invoice is already in our books.',
    ask: `We already have this invoice (${compared(f, 1)}). We will not pay it again. If you believe it is still open, please send us your statement of account.`,
  }),
  vendorUnknown: (f) => ({
    audience: 'purchasing',
    who: 'Purchasing',
    needs: `Decide whether ${f.vendorName} should be a vendor. If yes, set them up first: signed W-9, bank letter and a contact we can call.`,
    ask: `${f.vendorName} sent us an invoice for ${usd(value(f, 'total') ?? 0)}, but they are not on the approved vendor list. Did someone order from them? If so, please start vendor set-up. We will not pay before that is done.`,
  }),
  vendorInactive: (f) => ({
    audience: 'purchasing',
    who: 'Purchasing',
    needs: `Say whether ${f.vendorName} should be active again.`,
    ask: `${f.vendorName} is marked inactive but sent us an invoice for ${usd(value(f, 'total') ?? 0)}. Should they be active again, and who ordered this?`,
  }),
  vendorMismatch: (f) => ({
    audience: 'purchasing',
    who: 'AP lead',
    needs: 'Find out who really sent this. Call the vendor on the number in our vendor list, not the one on the invoice.',
    ask: `We received an invoice under a name that looks like one of our vendors, but the details do not match our record. ${f.check.says} Please check with your contact there before anything is paid.`,
  }),
  bankChanged: (f) => ({
    audience: 'vendor',
    who: 'AP lead',
    needs: `Call ${f.contact} on ${f.phone}, the number we have on file, and ask whether the account really changed. Do not use a phone number or email from this invoice.`,
    ask: `Your invoice shows a bank account that is different from the one we paid last time. We will call ${f.contact} on the number we have on file to confirm it. Please do not send bank details by email. Payment is on hold until we have spoken.`,
    answer: { question: 'Did the vendor confirm the new account on a call to the number on file?', button: 'Yes, account confirmed', notePlaceholder: `For example: called ${f.contact} today` },
  }),
  bankUnclear: (f) => ({
    audience: 'vendor',
    who: 'AP clerk',
    needs: 'Compare the account number on the page with our record. If it differs, call the vendor on the number on file.',
    ask: 'We could not read the bank account on your invoice. Please send a clear copy. We will call you on the number we have on file if anything has changed.',
    answer: { question: `Is ${value(f, 'bankAccount') ?? 'this account'} right, and did the vendor confirm it?`, button: 'Yes, account confirmed' },
  }),
  missing: (f) => {
    const keys = f.check.fields.filter((k) => !f.invoice.fields[k]);
    const names = keys.map(fieldName).join(' and ');
    return {
      audience: 'vendor',
      who: f.vendorName,
      needs: `A corrected invoice that shows the ${names}.`,
      ask: `Your invoice does not show the ${names}. Please send a corrected invoice.`,
      answer: { question: `Is the ${names} on the page after all? Type what you see.`, button: 'Use these values', fields: keys },
    };
  },
  manyInvoices: () => ({
    audience: 'vendor',
    who: 'AP clerk',
    needs: 'Split the file and process one invoice at a time.',
    ask: 'Your file seems to hold more than one invoice. Please send each invoice as its own PDF.',
  }),
  doubtful: (f) => ({
    audience: 'vendor',
    who: 'AP clerk',
    needs: 'Look at the marked value on the page and confirm or correct it.',
    ask: 'Part of your invoice is hard to read. Please send a clear copy, if possible the original PDF and not a scan.',
    answer: { question: 'What does the page say?', button: 'Confirm', fields: f.check.fields },
  }),
  sumsWrong: (f) => ({
    audience: 'vendor',
    who: f.vendorName,
    needs: 'A corrected invoice where the figures add up.',
    ask: `The figures on your invoice do not add up. ${f.check.says} Please send a corrected invoice.`,
    answer: { question: 'Did you check the sum yourself, and is the total still right?', button: 'The total is right' },
  }),
  possibleDuplicate: (f) => ({
    audience: 'vendor',
    who: f.vendorName,
    needs: `An answer to one question: is this new work, or the same bill as ${f.check.figure} under a new number?`,
    ask: `This invoice looks like ${f.check.figure}, which we have already handled. ${f.check.says} Is it a replacement, or is it for other work? If it is other work, please tell us the date and the job number. If it is a replacement, please cancel it.`,
    answer: { question: 'Did the vendor show that this is for other work?', button: 'Yes, it is other work', notePlaceholder: 'For example: second visit on 14 Dec, job WO-5601' },
  }),
  poUnusable: (f) => ({
    audience: 'vendor',
    who: f.vendorName,
    needs: 'The right PO number.',
    ask: `We cannot use the PO on your invoice. ${f.check.says} Which PO is this invoice for?`,
    answer: { question: 'Which PO is it for?', button: 'Use this PO', choosePo: true },
  }),
  poMissing: (f) => ({
    audience: 'vendor',
    who: f.vendorName,
    needs: 'The PO number, or the name of the person who ordered.',
    ask: 'Your invoice does not show a PO number. Please tell us the PO number, or who at Harrow Lane Foods placed the order.',
    answer: { question: 'Which PO is it for?', button: 'Use this PO', choosePo: true },
  }),
  poNotPrinted: (f) => ({
    audience: 'buyer',
    who: `${f.poBuyer}, who raised ${f.poId}`,
    needs: `A yes or no: is this invoice for ${f.poId}?`,
    ask: `${f.vendorName} sent an invoice for ${usd(value(f, 'total') ?? 0)} without a PO number. It looks like it belongs to your ${f.poId}. Is that right, and did you get what is billed?`,
    answer: { question: 'Which PO is it for?', button: 'Confirm this PO', choosePo: true },
  }),
  currency: (f) => ({
    audience: 'vendor',
    who: f.vendorName,
    needs: 'An invoice in the currency of the PO.',
    ask: `${f.check.says} Please send the invoice in USD.`,
  }),
  overBalance: (f) => ({
    audience: 'buyer',
    who: `${f.poBuyer}, who raised ${f.poId}`,
    needs: `Decide on the extra ${usd(f.check.figure ?? 0)}: raise the PO, or tell the vendor to credit it.`,
    ask: `${f.vendorName} billed more than is left on your ${f.poId}. ${f.check.says} Did you agree to the extra? If yes, please raise the PO. If no, we will ask the vendor for a credit note.`,
    answer: { question: `Did ${f.poBuyer} agree to the extra ${usd(f.check.figure ?? 0)}?`, button: 'Yes, the extra is agreed' },
  }),
  lineNotOnPo: (f) => ({
    audience: 'buyer',
    who: `${f.poBuyer}, who raised ${f.poId}`,
    needs: 'Say whether the extra item was ordered.',
    ask: `${f.vendorName} billed something that is not on your ${f.poId}. ${f.check.says} Did you order it?`,
    answer: { question: `Did ${f.poBuyer} order it?`, button: 'Yes, it was ordered' },
  }),
  priceHigher: (f) => ({
    audience: 'buyer',
    who: `${f.poBuyer}, who raised ${f.poId}`,
    needs: `Say whether the higher price was agreed. It adds ${usd(f.check.figure ?? 0)}.`,
    ask: `${f.vendorName} billed a higher price than your ${f.poId}. ${f.check.compared.map((c) => `${c.label}: ${c.value}`).join('. ')}. Did you agree to this?`,
    answer: { question: `Did ${f.poBuyer} agree to the higher price?`, button: 'Yes, the price is agreed' },
  }),
  priceUnread: (f) => ({
    audience: 'vendor',
    who: 'AP clerk',
    needs: `Read the price on the page and compare it with ${f.poId}. If it is not printed, ask the vendor.`,
    ask: `We could not find a unit price on your invoice. ${f.check.compared.map((c) => `${c.label}: ${c.value}`).join('. ')}. Please send the quantity and the price per unit.`,
    answer: { question: `Is the price the one agreed on ${f.poId}?`, button: 'Yes, the price is right' },
  }),
};

const address = (name: string) => `${name.toLowerCase().replace(/\s+/g, '.')}@${buyer.emailDomain}`;

function guideFor(reason: Reason, decision: Decision, invoice: Invoice, ledger: Ledger): Guide {
  const vendor = ledger.vendors.find((v) => v.id === decision.vendorId);
  const po = ledger.orders.find((o) => o.id === decision.poId);
  return GUIDES[reason]({
    check: decision.checks.find((c) => c.reason === reason)!,
    invoice,
    vendorName: vendor?.name ?? invoice.fields.vendorName?.value ?? 'the vendor',
    contact: vendor?.contact ?? 'the vendor',
    phone: vendor?.phone ?? 'the number on file',
    poBuyer: po?.buyer ?? 'the buyer',
    poId: po?.id ?? 'the PO',
  });
}

export function nextStep(decision: Decision, invoice: Invoice, ledger: Ledger): NextStep {
  const vendor = ledger.vendors.find((v) => v.id === decision.vendorId);
  const po = ledger.orders.find((o) => o.id === decision.poId);
  if (decision.reason === null) return { who: 'Nobody', needs: 'It joins the next payment run.', draft: null };

  const guides = [decision.reason, ...decision.otherReasons].map((r) => guideFor(r, decision, invoice, ledger));
  const main = guides[0]!;
  // One message per person: everything we need from the same reader goes in together.
  const asks = guides.filter((g) => g.audience === main.audience).map((g) => g.ask);
  const number = invoice.fields.invoiceNumber?.value;
  const date = invoice.fields.invoiceDate?.value;
  const recipient =
    main.audience === 'vendor'
      ? { name: vendor?.contact ?? 'there', to: vendor?.email ?? '' }
      : main.audience === 'buyer' && po
        ? { name: po.buyer.split(' ')[0]!, to: address(po.buyer) }
        : { name: 'all', to: `purchasing@${buyer.emailDomain}` };
  const body = [
    `Hello ${recipient.name},`,
    asks.length === 1 ? asks[0]! : asks.map((ask, i) => `${i + 1}. ${ask}`).join('\n\n'),
    `Invoice: ${number ?? 'no number'}${date ? `, ${longDate(date)}` : ''}${invoice.fields.total ? `, ${usd(invoice.fields.total.value)}` : ''}`,
    `Thank you,\nAccounts Payable\n${buyer.name}`,
  ].join('\n\n');
  return {
    who: main.who,
    needs: main.needs,
    draft: { to: recipient.to, subject: `Invoice ${number ?? 'without a number'}: ${main.audience === 'vendor' ? 'we need your help' : 'please check'}`, body },
  };
}

export function answerForm(decision: Decision, invoice: Invoice, ledger: Ledger): AnswerForm | null {
  if (decision.reason === null) return null;
  const { answer } = guideFor(decision.reason, decision, invoice, ledger);
  return answer ? { notePlaceholder: 'Who confirmed it, and how', fields: [], choosePo: false, ...answer } : null;
}

export const REFUSALS: Record<RefusalCode, { says: string; needs: string }> = {
  empty: { says: 'The file is empty. It has 0 bytes.', needs: 'Ask the sender to send it again. The upload or the email broke it.' },
  tooBig: { says: 'The file is larger than 15 MB.', needs: 'Ask for a smaller PDF, with only the invoice in it.' },
  notPdf: { says: 'This file is not a PDF.', needs: 'Ask the sender for the invoice as a PDF.' },
  password: { says: 'The PDF is locked with a password.', needs: 'Ask the sender for a copy without a password.' },
  corrupt: { says: 'The PDF is damaged and does not open.', needs: 'Ask the sender to export and send it again.' },
  tooManyPages: { says: 'The PDF has more than 30 pages.', needs: 'Send only the invoice pages. Attachments are not needed.' },
  tooManyScans: { says: 'The PDF has more than 8 scanned pages.', needs: 'Send only the invoice pages. Nothing was decided from a part of the file.' },
  unreadable: { says: 'No readable text was found on the page.', needs: 'Ask for a clear copy, if possible the original PDF and not a photo.' },
  notInvoice: { says: 'This is not an invoice.', needs: 'File it where it belongs. If the vendor meant to bill us, ask for the invoice itself.' },
  untitled: { says: 'Nowhere does the file say that it is an invoice.', needs: 'If the vendor meant to bill us, ask for a document marked "Invoice". Quotes and order forms can look like a bill.' },
  creditNote: { says: 'This is a credit note, not a bill.', needs: 'Book it against the vendor by hand. This process only handles invoices to pay.' },
  failed: { says: 'Something went wrong in this tool, so nothing was decided.', needs: 'Try the file again. If it fails twice, handle this invoice by hand.' },
};
