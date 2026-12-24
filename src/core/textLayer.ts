import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { Word } from './types';

/** PDF text rendering mode that draws nothing. */
const INVISIBLE = 3;
const PICTURES: number[] = [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject];

export interface TextLayer {
  words: Word[];
  /** The page paints a picture, which may hold text the words do not cover. */
  hasPicture: boolean;
}

/**
 * Words from the PDF's own text layer. Returns no words when the page uses invisible text, because then
 * the text may not be what a person sees. That page is read as a picture instead.
 */
export async function readTextLayer(page: PDFPageProxy, pageNumber: number): Promise<TextLayer> {
  const ops = await page.getOperatorList();
  const hidden = ops.fnArray.some((fn, i) => fn === OPS.setTextRenderingMode && ops.argsArray[i]?.[0] === INVISIBLE);
  const hasPicture = ops.fnArray.some((fn) => PICTURES.includes(fn));
  if (hidden) return { words: [], hasPicture };

  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const pieces: Word[] = [];
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const [a, b, , , e, f] = item.transform as number[];
    // Text drawn at an angle (watermarks, side notes) would break the row grouping.
    if (Math.abs(b!) > Math.abs(a!) * 0.1) continue;
    const [x, baseline] = viewport.convertToViewportPoint(e!, f!) as [number, number];
    const h = item.height || Math.abs(a!);
    const perChar = item.width / item.str.length;
    for (const match of item.str.matchAll(/\S+/g)) {
      pieces.push({
        text: match[0],
        conf: 100,
        page: pageNumber,
        x: x + match.index * perChar,
        y: baseline - h * 0.8,
        w: match[0].length * perChar,
        h,
      });
    }
  }
  return { words: joinFragments(pieces), hasPicture };
}

/** Some PDFs draw one word as several pieces. Pieces that touch on the same row are one word. */
function joinFragments(pieces: Word[]): Word[] {
  const sorted = [...pieces].sort((p, q) => (Math.abs(p.y - q.y) < 2 ? p.x - q.x : p.y - q.y));
  const words: Word[] = [];
  for (const piece of sorted) {
    const last = words.at(-1);
    const gap = last ? piece.x - (last.x + last.w) : Infinity;
    if (last && Math.abs(last.y - piece.y) < 2 && gap > -1 && gap < piece.h * 0.08) {
      last.text += piece.text;
      last.w = piece.x + piece.w - last.x;
    } else words.push({ ...piece });
  }
  return words;
}
