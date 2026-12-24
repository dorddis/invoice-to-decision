const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';

function iso(year: number, month: number, day: number): string | null {
  if (year < 100) year += 2000;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || year < 2000 || year > 2099) return null;
  return date.toISOString().slice(0, 10);
}

const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

export interface FoundDate {
  value: string;
  raw: string;
}

/** First date in the text. 03/04/2026 is read the US way, month first, because the buyer is in Ohio. */
export function parseDate(text: string): FoundDate | null {
  const patterns: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, (m) => iso(+m[1]!, +m[2]!, +m[3]!)],
    [
      /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/,
      (m) => (+m[1]! > 12 ? iso(+m[3]!, +m[2]!, +m[1]!) : iso(+m[3]!, +m[1]!, +m[2]!)),
    ],
    [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[-\\s]+${MONTH}[-,\\s]+(\\d{4}|\\d{2})\\b`, 'i'), (m) => iso(+m[3]!, monthNumber(m[2]!), +m[1]!)],
    [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i'), (m) => iso(+m[3]!, monthNumber(m[1]!), +m[2]!)],
  ];
  for (const [pattern, build] of patterns) {
    const match = pattern.exec(text);
    const value = match && build(match);
    if (value) return { value, raw: match[0] };
  }
  return null;
}

/** "December 2026" becomes 2026-12. "10/01/2026 to 11/30/2026" becomes both ISO dates. */
export function parsePeriod(text: string): FoundDate | null {
  const range = /(\S.*?\d{4})\s*(?:to|through|until|-|–)\s*(\S.*?\d{4})/i.exec(text);
  if (range) {
    const [from, to] = [parseDate(range[1]!), parseDate(range[2]!)];
    if (from && to) {
      const wholeMonth = from.value.slice(0, 7) === to.value.slice(0, 7) && from.value.endsWith('-01') && +to.value.slice(8) >= 28;
      return { value: wholeMonth ? from.value.slice(0, 7) : `${from.value} to ${to.value}`, raw: range[0] };
    }
  }
  const month = new RegExp(`\\b${MONTH}\\s+(\\d{4})\\b`, 'i').exec(text);
  return month && { value: `${month[2]}-${String(monthNumber(month[1]!)).padStart(2, '0')}`, raw: month[0] };
}

export function longDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const name = new Date(Date.UTC(y!, m! - 1, d ?? 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return d ? `${d} ${name} ${y}` : `${name} ${y}`;
}

/** "2026-12" or "2026-10-01 to 2026-11-30", as parsePeriod writes them. */
export const longPeriod = (period: string) => period.split(' to ').map(longDate).join(' to ');

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
