import type { Box, Page, Word } from './types';

/** Words that belong together: same row, no wide gap between them. */
export interface Segment {
  words: Word[];
  text: string;
}

export interface Row {
  page: number;
  y: number;
  h: number;
  segments: Segment[];
  words: Word[];
  text: string;
}

const textOf = (words: Word[]) => words.map((w) => w.text).join(' ');

export function toRows(page: Page): Row[] {
  const groups: { top: number; bottom: number; words: Word[] }[] = [];
  const words = page.words.filter((w) => /[\p{L}\p{N}$€£₹#%]/u.test(w.text)).sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  for (const word of words) {
    const group = groups.findLast((g) => {
      const shared = Math.min(g.bottom, word.y + word.h) - Math.max(g.top, word.y);
      return shared > 0.5 * Math.min(word.h, g.bottom - g.top);
    });
    if (group) group.words.push(word);
    else groups.push({ top: word.y, bottom: word.y + word.h, words: [word] });
  }
  return groups
    .sort((a, b) => a.top - b.top)
    .map((group) => {
      const sorted = group.words.sort((a, b) => a.x - b.x);
      const segments: Word[][] = [];
      for (const word of sorted) {
        const last = segments.at(-1)?.at(-1);
        if (last && word.x - (last.x + last.w) <= Math.max(last.h, word.h)) segments.at(-1)!.push(word);
        else segments.push([word]);
      }
      return {
        page: page.page,
        y: group.top,
        h: group.bottom - group.top,
        words: sorted,
        text: textOf(sorted),
        segments: segments.map((s) => ({ words: s, text: textOf(s) })),
      };
    });
}

export function boxAround(words: Word[]): Box {
  const x = Math.min(...words.map((w) => w.x));
  const y = Math.min(...words.map((w) => w.y));
  return {
    page: words[0]!.page,
    x,
    y,
    w: Math.max(...words.map((w) => w.x + w.w)) - x,
    h: Math.max(...words.map((w) => w.y + w.h)) - y,
  };
}

export interface LabelHit {
  row: Row;
  rowIndex: number;
  segmentIndex: number;
  /** The words of the label itself. */
  label: Word[];
  /** Words after the label in the same segment. */
  rest: Word[];
  /** The label starts its segment. */
  atStart: boolean;
}

/** Finds a label anywhere in the rows. The pattern must match whole words. */
export function findLabels(rows: Row[], pattern: RegExp): LabelHit[] {
  const hits: LabelHit[] = [];
  rows.forEach((row, rowIndex) =>
    row.segments.forEach((segment, segmentIndex) => {
      const match = pattern.exec(segment.text);
      if (!match || !match[0]) return;
      const from = segment.text.slice(0, match.index).split(' ').length - 1;
      const count = match[0].trim().split(' ').length;
      const glued = segment.text.slice(match.index + match[0].length).split(' ')[0] ?? '';
      const rest = segment.words.slice(from + count);
      // "#OR-7768" or "No.1043": the value is stuck to the label.
      if (/[\p{L}\p{N}]/u.test(glued)) rest.unshift({ ...segment.words[from + count - 1]!, text: glued.replace(/^[#:.\s-]+/, '') });
      hits.push({
        row,
        rowIndex,
        segmentIndex,
        label: segment.words.slice(from, from + count),
        rest,
        atStart: from === 0,
      });
    }),
  );
  return hits;
}

/** The segment under a label: next rows down, overlapping it sideways. */
export function segmentBelow(rows: Row[], hit: LabelHit): Segment | null {
  const box = boxAround(hit.label);
  for (const row of rows.slice(hit.rowIndex + 1)) {
    if (row.page !== hit.row.page || row.y - (box.y + box.h) > box.h * 3) return null;
    const under = row.segments.find((s) => {
      const b = boxAround(s.words);
      return b.x < box.x + box.w + 2 && b.x + b.w > box.x - 2;
    });
    if (under) return under;
  }
  return null;
}
