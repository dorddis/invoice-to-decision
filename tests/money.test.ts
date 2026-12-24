import { describe, expect, it } from 'vitest';
import { parseDate, parsePeriod } from '../src/core/dates';
import { D, parseAmount, usd } from '../src/core/money';

describe('amounts', () => {
  it.each([
    ['$1,450.00', '1450', true],
    ['1.450,00', '1450', true],
    ['2.910.00', '2910', true],
    ['(25.00)', '-25', true],
    ['-$25.00', '-25', true],
    ['485', '485', false],
    ['0.074', '0.074', false],
    ['$14', '14', true],
    ['1,450.00.', '1450', true],
  ])('%s', (raw, value, isMoney) => {
    const got = parseAmount(raw)!;
    expect([got.value.toString(), got.isMoney]).toEqual([value, isMoney]);
  });
  it.each(['PO-20417', '12/14/2026', 'x', '1,4', '1.2.3', ''])('"%s" is not an amount', (raw) => expect(parseAmount(raw)).toBeNull());
  it('adds without float drift', () => expect(usd(D('0.10').plus('0.20'))).toBe('$0.30'));
});

describe('dates', () => {
  it.each([
    ['12/14/2026', '2026-12-14'],
    ['14/12/2026', '2026-12-14'],
    ['2026-12-14', '2026-12-14'],
    ['17 Dec 2026', '2026-12-17'],
    ['17-Dec-26', '2026-12-17'],
    ['December 23, 2026', '2026-12-23'],
    ['Sept. 3rd, 2026', '2026-09-03'],
  ])('%s', (raw, value) => expect(parseDate(raw)?.value).toBe(value));
  it('rejects a day that does not exist', () => expect(parseDate('02/30/2026')).toBeNull());
  it.each([
    ['December 2026', '2026-12'],
    ['12/01/2026 - 12/31/2026', '2026-12'],
    ['Oct 1, 2026 to Nov 30, 2026', '2026-10-01 to 2026-11-30'],
  ])('period %s', (raw, value) => expect(parsePeriod(raw)?.value).toBe(value));
});
