import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import vendors from '../src/data/vendors.json';
import { extractInvoice } from '../src/core/extract';
import type { FieldKey } from '../src/core/types';
import { textPages } from './pdf';

interface Expected {
  file: string;
  expect: string;
  truth: Record<string, string | number | null>;
}
const samples: Expected[] = JSON.parse(readFileSync('fixtures/samples.expected.json', 'utf8'));
const known = { vendorNames: vendors.map((v) => v.name) };

describe('reads every text sample', () => {
  for (const sample of samples.filter((s) => s.truth.source === 'text' && s.expect !== 'refused')) {
    it(sample.file, async () => {
      const invoice = extractInvoice(await textPages(`public/samples/${sample.file}`), known);
      const { vendorId, source, lines, ...fields } = sample.truth;
      const got = Object.fromEntries(Object.keys(fields).map((k) => [k, invoice.fields[k as FieldKey]?.value ?? null]));
      expect(got).toEqual(fields);
      if (vendorId) expect(invoice.fields.vendorName?.value).toBeTruthy();
      if (lines) expect(invoice.lines).toHaveLength(lines as number);
      expect(source).toBe('text');
      expect(invoice.largerAmounts).toEqual([]);
    });
  }
});
