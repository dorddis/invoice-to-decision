import type { PDFDocumentProxy } from 'pdfjs-dist';
import { extractInvoice } from './extract';
import { inCurrency } from './money';
import { openPdf, readPages } from './read';
import { Refusal } from './refusal';
import { openCase, STAGES, type Check, type StageKey } from './rules';
import { allRuns, ledgerFrom, saveRun, type RunRecord, type StageRecord } from './store';
import type { Invoice, Page } from './types';

export const STAGE_TITLES = [
  'Open the file',
  'Read the pages',
  'Find the details',
  'Check the reading',
  'Check the vendor',
  'Look for duplicates',
  'Match the purchase order',
  'Compare the amounts',
  'Check the bank details',
  'Decide and record',
] as const;

export const RULE_TITLES: Record<StageKey, (typeof STAGE_TITLES)[number]> = {
  reading: 'Check the reading',
  vendor: 'Check the vendor',
  duplicate: 'Look for duplicates',
  order: 'Match the purchase order',
  amounts: 'Compare the amounts',
  bank: 'Check the bank details',
};

export interface Progress {
  finished: StageRecord[];
  /** Title of the stage at work, or null while waiting for the viewer in step mode. */
  current: string | null;
  detail: string;
  pdf: PDFDocumentProxy | null;
  angles: number[];
  invoice: Invoice | null;
}

export interface RunOptions {
  onProgress: (progress: Progress) => void;
  /** Called after each stage. In step mode it waits for a click. That wait is not counted as work. */
  afterStage: () => Promise<void>;
}

/** The checks of one stage in one line: the first stop, else the last thing it found. */
const summary = (checks: Check[]) => (checks.find((c) => c.status === 'stop') ?? checks.findLast((c) => c.status === 'pass') ?? checks.at(-1)!).says;

export async function processInvoice(file: { name: string; bytes: Uint8Array }, options: RunOptions): Promise<RunRecord> {
  const progress: Progress = { finished: [], current: null, detail: '', pdf: null, angles: [], invoice: null };
  const tell = (change: Partial<Progress>) => options.onProgress({ ...Object.assign(progress, change), finished: [...progress.finished] });

  async function stage<T>(title: string, work: () => T | Promise<T>, says: (result: T) => { says: string; state?: 'stop' }): Promise<T> {
    tell({ current: title, detail: '' });
    // Lets the browser paint the stage before the work blocks it.
    await new Promise((resolve) => setTimeout(resolve));
    const start = performance.now();
    const finish = (record: { says: string; state?: 'stop' }) =>
      progress.finished.push({ title, ms: performance.now() - start, state: 'done', ...record });
    let result: T;
    try {
      result = await work();
    } catch (error) {
      finish({ says: 'Stopped here.', state: 'stop' });
      throw error;
    }
    finish(says(result));
    tell({ current: null });
    await options.afterStage();
    return result;
  }

  const base = { fileName: file.name, fileSize: file.bytes.length, startedAt: new Date().toISOString(), answers: [] };
  try {
    const pdf = await stage('Open the file', () => openPdf(file.bytes), (p) => ({ says: `A PDF with ${p.numPages} page${p.numPages > 1 ? 's' : ''}.` }));
    tell({ pdf });
    const pages = await stage('Read the pages', () => readPages(pdf, (detail) => tell({ detail })), describePages);
    tell({ angles: pages.map((p) => p.angle) });
    const ledger = ledgerFrom(await allRuns());
    const invoice = await stage(
      'Find the details',
      () => extractInvoice(pages, { vendorNames: ledger.vendors.map((v) => v.name) }),
      (i) => ({ says: describeInvoice(i) }),
    );
    tell({ invoice });
    const open = openCase(invoice, ledger, []);
    for (const { key, run } of STAGES) {
      await stage(RULE_TITLES[key], () => run(open), (checks) => ({ says: summary(checks), ...(checks.some((c) => c.status === 'stop') && { state: 'stop' as const }) }));
    }
    tell({ current: 'Decide and record' });
    return await saveRun({ ...base, angles: progress.angles, invoice, refusal: null, stages: progress.finished }, file.bytes);
  } catch (error) {
    if (!(error instanceof Refusal)) console.error(error);
    const refusal = error instanceof Refusal ? { code: error.code, detail: error.detail } : { code: 'failed' as const, detail: '' };
    return saveRun({ ...base, angles: progress.angles, invoice: null, refusal, stages: progress.finished }, file.bytes);
  }
}

function describePages(pages: Page[]) {
  const scans = pages.filter((p) => p.source === 'scan');
  const words = pages.reduce((n, p) => n + p.words.length, 0);
  if (scans.length === 0) return { says: `${words} words of real text.` };
  const turned = scans.filter((p) => p.angle !== 0).map((p) => `${Math.abs(p.angle)} degrees`);
  return { says: `${words} words. ${scans.length === pages.length ? 'Scanned' : `${scans.length} scanned page(s)`}, read with OCR${turned.length ? ` after straightening by ${turned.join(', ')}` : ''}.` };
}

function describeInvoice({ fields, lines, currency }: Invoice) {
  const { vendorName, invoiceNumber, total } = fields;
  return `${vendorName?.value ?? 'Unknown vendor'}, ${invoiceNumber?.value ?? 'no number'}, ${total ? inCurrency(total.value, currency) : 'no total'}, ${lines.length} line${lines.length === 1 ? '' : 's'}.`;
}
