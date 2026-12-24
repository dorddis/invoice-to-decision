import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readTextLayer } from '../src/core/textLayer';
import type { Page } from '../src/core/types';

/** Reads a text PDF the same way the app does, without a browser. Scans are checked in the browser run. */
export async function textPages(path: string): Promise<Page[]> {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0 }).promise;
  const pages: Page[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const { width, height } = page.getViewport({ scale: 1 });
    pages.push({ page: n, width, height, source: 'text', angle: 0, words: (await readTextLayer(page, n)).words });
  }
  return pages;
}
