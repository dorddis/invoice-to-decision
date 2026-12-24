import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { extractInvoice } from '../src/core/extract';
import { STARTING_LEDGER } from '../src/core/ledger';
import { Refusal } from '../src/core/refusal';
import { decide } from '../src/core/rules';
import { textPages } from './pdf';

const samples: { file: string; expect: string; reason: string; truth: { source: string } }[] = JSON.parse(
  readFileSync('fixtures/samples.expected.json', 'utf8'),
);

for (const sample of samples.filter((s) => s.truth.source === 'text')) {
  it(`${sample.file} ends as ${sample.expect} (${sample.reason})`, async () => {
    const pages = await textPages(`public/samples/${sample.file}`);
    const known = { vendorNames: STARTING_LEDGER.vendors.map((v) => v.name) };
    if (sample.expect === 'refused') {
      expect(() => extractInvoice(pages, known)).toThrow(new Refusal('notInvoice', 'statement of account'));
      return;
    }
    const decision = decide(extractInvoice(pages, known), STARTING_LEDGER);
    expect({ outcome: decision.outcome, reason: decision.reason ?? 'allClear', other: decision.otherReasons, says: decision.headline }).toMatchObject({
      outcome: sample.expect,
      reason: sample.reason,
      other: [],
    });
  });
}
