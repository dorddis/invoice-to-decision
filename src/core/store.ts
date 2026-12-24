import { STARTING_LEDGER, type ApprovedInvoice, type Ledger } from './ledger';
import type { RefusalCode } from './refusal';
import { decide, withAnswers, type Answer, type Decision } from './rules';
import type { Invoice } from './types';

export interface StageRecord {
  title: string;
  /** Time spent working on the stage, measured. */
  ms: number;
  says: string;
  state: 'done' | 'stop';
}

export interface RunRecord {
  id: number;
  fileName: string;
  fileSize: number;
  startedAt: string;
  stages: StageRecord[];
  /** Degrees each page was turned to make it straight, by page. */
  angles: number[];
  invoice: Invoice | null;
  decision: Decision | null;
  refusal: { code: RefusalCode; detail: string } | null;
  answers: Answer[];
}

export type NewRun = Omit<RunRecord, 'id'>;

const NAME = 'invoice-to-decision';

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

let connection: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  connection ??= (() => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('runs', { keyPath: 'id' });
      request.result.createObjectStore('files');
    };
    return done(request);
  })();
  return connection;
}

/** The starting data plus every invoice approved in this workspace. The PO balance is always added up from this. */
export function ledgerFrom(runs: RunRecord[]): Ledger {
  const approved = runs.flatMap((run): ApprovedInvoice[] => {
    if (run.decision?.outcome !== 'approved' || !run.invoice) return [];
    const { fields, lines } = withAnswers(run.invoice, run.answers);
    const vendor = STARTING_LEDGER.vendors.find((v) => v.id === run.decision!.vendorId)!;
    return [
      {
        vendorId: vendor.id,
        number: fields.invoiceNumber!.value,
        date: fields.invoiceDate!.value,
        poId: run.decision.poId!,
        net: run.decision.net!,
        tax: fields.tax?.value ?? '0.00',
        total: fields.total!.value,
        bankAccount: fields.bankAccount?.value ?? vendor.bankAccount,
        description: lines[0]?.description ?? '',
        period: fields.period?.value ?? '',
        workRef: fields.workRef?.value ?? '',
        paidOn: '',
        runId: run.id,
      },
    ];
  });
  return { ...STARTING_LEDGER, approved: [...STARTING_LEDGER.approved, ...approved] };
}

export async function allRuns(): Promise<RunRecord[]> {
  const db = await open();
  return done(db.transaction('runs').objectStore('runs').getAll());
}

export async function fileOf(runId: number): Promise<Uint8Array | undefined> {
  const db = await open();
  return done(db.transaction('files').objectStore('files').get(runId));
}

/**
 * Saves a run. The decision is made here, inside one read-write transaction, from the runs as they are now.
 * The browser runs such transactions one after another, also across tabs, so two invoices cannot both spend the
 * last of a PO.
 */
export async function saveRun(run: Omit<NewRun, 'decision'>, bytes: Uint8Array): Promise<RunRecord> {
  const start = performance.now();
  const db = await open();
  const tx = db.transaction(['runs', 'files'], 'readwrite');
  const runs: RunRecord[] = await done(tx.objectStore('runs').getAll());
  const id = (runs.at(-1)?.id ?? 0) + 1;
  const decision = run.invoice && decide(run.invoice, ledgerFrom(runs), run.answers);
  const last: StageRecord[] = decision
    ? [{ title: 'Decide and record', ms: performance.now() - start, says: decision.headline, state: decision.reason ? 'stop' : 'done' }]
    : [];
  const record: RunRecord = { ...run, id, decision, stages: [...run.stages, ...last] };
  tx.objectStore('files').put(bytes, id);
  await done(tx.objectStore('runs').put(record));
  return record;
}

/** Adds a person's answer and decides again with every rule. */
export async function saveAnswer(runId: number, answer: Answer): Promise<RunRecord> {
  const db = await open();
  const store = db.transaction('runs', 'readwrite').objectStore('runs');
  const runs: RunRecord[] = await done(store.getAll());
  const run = runs.find((r) => r.id === runId);
  if (!run?.invoice || run.decision?.outcome !== 'hold') throw new Error('This run is not waiting for an answer.');
  const answers = [...run.answers, answer];
  const others = runs.filter((r) => r.id !== runId);
  const record: RunRecord = { ...run, answers, decision: decide(run.invoice, ledgerFrom(others), answers) };
  await done(store.put(record));
  return record;
}

export async function resetWorkspace(): Promise<void> {
  const db = await open();
  const tx = db.transaction(['runs', 'files'], 'readwrite');
  tx.objectStore('files').clear();
  await done(tx.objectStore('runs').clear());
}
