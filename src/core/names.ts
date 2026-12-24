const COMPANY_WORDS = /\b(inc|llc|ltd|co|corp|company|the|and|incorporated|limited)\b/g;

export const plainName = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(COMPANY_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = row;
  }
  return previous[b.length]!;
}

/** 1 means the same name, 0 means nothing in common. Company endings are ignored. */
export function nameLikeness(a: string, b: string): number {
  const [x, y] = [plainName(a), plainName(b)];
  if (!x || !y) return 0;
  return 1 - distance(x, y) / Math.max(x.length, y.length);
}

const tokens = (text: string) => new Set(plainName(text).split(' ').filter((t) => t.length > 1));

/** Share of the words in the shorter text that also stand in the longer one. */
export function wordsInCommon(a: string, b: string): number {
  const [x, y] = [tokens(a), tokens(b)];
  const [small, large] = x.size < y.size ? [x, y] : [y, x];
  if (small.size === 0) return 0;
  const stem = (t: string) => t.replace(/s$/, '');
  const largeStems = new Set([...large].map(stem));
  return [...small].filter((t) => largeStems.has(stem(t))).length / small.size;
}
