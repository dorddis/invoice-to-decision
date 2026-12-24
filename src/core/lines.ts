import type Decimal from 'decimal.js';
import { boxAround, type Row } from './layout';
import { D, parseAmount, plain, toCents } from './money';
import type { Line, Word } from './types';

const COLUMNS = {
  text: /^(description|item|items|service|details|product|work|particulars|goods|activity|article|analysis|test|lane|part)$/i,
  quantity: /^(qty\.?|quantity|units|hours|hrs|pcs|count|ord|shp|weeks|days|loads|visits|samples)$/i,
  price: /^(price|rate|each|cost|fee|unit)$/i,
  amount: /^(amount|amt|total|extended|ext\.?|value|charges?)$/i,
};
const END_OF_TABLE =
  /^(sub[- ]?total|total|net (amount|total|value)|(\w+ )?(sales )?tax|vat|gst|hst|discount|shipping|freight charge|delivery charge|handling|grand total|(amount|balance) (now )?(due|payable|owing)|invoice total|please pay|pay this|now due|goods total|taxable amount|merchandise|(fuel )?surcharge|line haul|current charges|sum of|before tax|(balance |amount )?to pay)\b/i;
const CARRIED = /carried forward|brought forward|page total|continued|carry over/i;

export interface LineTable {
  lines: Line[];
  /** Rows used by the table, header included. Totals must not be looked for here. */
  rows: Row[];
  sum: Decimal | null;
  /** There was no table header, so these lines only count if they add up to a figure on the page. */
  guessed: boolean;
}

interface Cell {
  word: Word;
  value: Decimal;
  isMoney: boolean;
}

const numbersIn = (row: Row): Cell[] =>
  row.words.flatMap((word) => {
    const parsed = word.text.endsWith('%') ? null : parseAmount(word.text);
    return parsed ? [{ word, value: parsed.value, isMoney: parsed.isMoney }] : [];
  });

function headerOf(row: Row): Word | null {
  const kinds = Object.entries(COLUMNS).filter(([, pattern]) => row.words.some((w) => pattern.test(w.text)));
  const amount = row.words.filter((w) => COLUMNS.amount.test(w.text)).at(-1);
  const hasFigures = numbersIn(row).some((c) => c.isMoney);
  return kinds.length >= 2 && amount && !hasFigures ? amount : null;
}

/** A totals label with its figure, or several totals labels side by side with the figures under them. */
function endsTable(row: Row): boolean {
  const labels = row.segments.filter((s) => END_OF_TABLE.test(s.text)).length;
  return labels > 1 || (labels === 1 && numbersIn(row).some((c) => c.isMoney));
}

function toLine(row: Row, amountColumn: Word | null): Line | null {
  const cells = numbersIn(row);
  const money = cells.filter((c) => c.isMoney);
  const overlaps = (w: Word) => amountColumn !== null && w.x < amountColumn.x + amountColumn.w + 12 && w.x + w.w > amountColumn.x - 12;
  const amount = money.findLast((c) => overlaps(c.word)) ?? money.at(-1);
  if (!amount) return null;
  const others = cells.filter((c) => c !== amount);
  let quantity: Cell | undefined;
  let price: Cell | undefined;
  for (const q of others)
    for (const p of others) {
      if (q === p || q.isMoney || !toCents(q.value.times(p.value)).eq(toCents(amount.value))) continue;
      // Prefer the pair where the second number is written as a price.
      if (!price || (p.isMoney && !price.isMoney)) [quantity, price] = [q, p];
    }
  const used = new Set([amount.word, quantity?.word, price?.word]);
  const description = row.words.filter((w) => !used.has(w) && !/^[$€£|]$/.test(w.text)).map((w) => w.text).join(' ');
  if (!/[a-z]{2}/i.test(description)) return null;
  return {
    description,
    quantity: quantity?.value.toString() ?? null,
    unitPrice: price?.value.toString() ?? null,
    amount: plain(amount.value),
    boxes: [boxAround(row.words)],
  };
}

const sumOf = (lines: Line[]) => (lines.length ? lines.reduce((sum, l) => sum.plus(l.amount), D(0)) : null);

/** Reads the item table: from each header row down to the first totals row, on every page. */
export function extractLines(rows: Row[]): LineTable {
  const lines: Line[] = [];
  const used: Row[] = [];
  let column: Word | null = null;
  let sawHeader = false;
  for (const row of rows) {
    const header = headerOf(row);
    if (header) {
      column = header;
      sawHeader = true;
      used.push(row);
      continue;
    }
    if (!column) continue;
    if (CARRIED.test(row.text)) {
      used.push(row);
      continue;
    }
    if (endsTable(row)) {
      column = null;
      continue;
    }
    const line = toLine(row, column);
    used.push(row);
    if (line) lines.push(line);
  }
  if (sawHeader) return { lines, rows: used, sum: sumOf(lines), guessed: false };
  return bundled(rows);
}

/** No table header: a letter-style invoice. Rows with words and one amount above the totals are its lines. */
function bundled(rows: Row[]): LineTable {
  const end = rows.findIndex(endsTable);
  const taken: Row[] = [];
  const lines: Line[] = [];
  for (const row of rows.slice(0, end === -1 ? rows.length : end)) {
    const line = numbersIn(row).filter((c) => c.isMoney).length > 0 ? toLine(row, null) : null;
    if (!line) continue;
    lines.push(line);
    taken.push(row);
  }
  return { lines, rows: taken, sum: sumOf(lines), guessed: true };
}
