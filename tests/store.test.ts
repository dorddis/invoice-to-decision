import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { invoicedOn } from '../src/core/ledger';
import { allRuns, fileOf, ledgerFrom, resetWorkspace, saveAnswer, saveRun } from '../src/core/store';
import type { Invoice } from '../src/core/types';
import { oneAmount, QUILLON } from './build';

const bytes = new Uint8Array([1, 2, 3]);
const save = (invoice: Invoice) =>
  saveRun({ fileName: 'x.pdf', fileSize: 3, startedAt: '', stages: [], angles: [], invoice, refusal: null, answers: [] }, bytes);
const spent = async () => invoicedOn(ledgerFrom(await allRuns()), 'PO-20396').toFixed(2);

beforeEach(resetWorkspace);

it('ten invoices at once cannot spend the same PO balance twice', async () => {
  // $1,900 is left. Each invoice alone fits, two together do not.
  const runs = await Promise.all(Array.from({ length: 10 }, (_, i) => save(oneAmount({ ...QUILLON, invoiceNumber: `QIS-${9000 + i}`, workRef: `DN-${9000 + i}` }, '1200.00'))));
  expect(runs.filter((r) => r.decision!.outcome === 'approved')).toHaveLength(1);
  expect(runs.filter((r) => r.decision!.reason === 'overBalance')).toHaveLength(9);
  expect(new Set(runs.map((r) => r.id)).size).toBe(10);
  expect(await spent()).toBe('11300.00');
});

it('the same invoice again is stopped and spends nothing', async () => {
  const same = oneAmount(QUILLON, '500.00');
  expect((await save(same)).decision!.outcome).toBe('approved');
  expect((await save(same)).decision!.reason).toBe('alreadyPaid');
  expect(await spent()).toBe('10600.00');
});

it('two copies on hold cannot both be approved by an answer', async () => {
  const over = oneAmount(QUILLON, '2380.00');
  const [a, b] = [await save(over), await save(over)];
  const answer = { reason: 'overBalance' as const, by: 'Asha', note: 'PO raised', accepted: '480.00' };
  const [first, second] = await Promise.all([saveAnswer(a.id, answer), saveAnswer(b.id, answer)]);
  expect(first.decision!.outcome).toBe('approved');
  expect(second.decision!.outcome).toBe('doNotPay');
});

it('an approved run takes no more answers', async () => {
  const run = await save(oneAmount(QUILLON, '500.00'));
  await expect(saveAnswer(run.id, { reason: 'overBalance', by: 'x', note: 'y' })).rejects.toThrow();
});

it('reset brings back the starting state', async () => {
  const run = await save(oneAmount(QUILLON, '500.00'));
  expect(await fileOf(run.id)).toEqual(bytes);
  await resetWorkspace();
  expect(await allRuns()).toEqual([]);
  expect(await fileOf(run.id)).toBeUndefined();
  expect((await save(oneAmount(QUILLON, '500.00'))).id).toBe(1);
  expect(await spent()).toBe('10600.00');
});
