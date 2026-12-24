import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { findSkew, rotated } from './deskew';
import { readTextLayer } from './textLayer';
import { Refusal } from './refusal';
import type { Page, Word } from './types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const ENGINES = `${import.meta.env.BASE_URL}engines`;
/** Pixels per PDF point for OCR. 3 is 216 dpi. */
const OCR_SCALE = 3;
/** A page that shows a picture and has fewer words than this in its text layer is a scan. */
const MIN_TEXT_WORDS = 8;
export const MAX_BYTES = 15 * 1024 * 1024;
export const MAX_PAGES = 30;
export const MAX_SCANNED_PAGES = 8;

export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  if (bytes.length === 0) throw new Refusal('empty');
  if (bytes.length > MAX_BYTES) throw new Refusal('tooBig');
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) throw new Refusal('notPdf');
  try {
    // pdf.js takes ownership of the buffer, so it gets a copy.
    const pdf = await pdfjs.getDocument({
      data: bytes.slice(),
      cMapUrl: `${ENGINES}/pdf/cmaps/`,
      standardFontDataUrl: `${ENGINES}/pdf/standard_fonts/`,
      wasmUrl: `${ENGINES}/pdf/wasm/`,
    }).promise;
    if (pdf.numPages > MAX_PAGES) throw new Refusal('tooManyPages');
    return pdf;
  } catch (error) {
    if (error instanceof Refusal) throw error;
    throw new Refusal((error as Error).name === 'PasswordException' ? 'password' : 'corrupt');
  }
}

let ocr: Promise<Worker> | null = null;
let ocrReady = false;

function ocrWorker(): Promise<Worker> {
  ocr ??= createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${ENGINES}/ocr/worker.min.js`,
    corePath: `${ENGINES}/ocr`,
    langPath: `${ENGINES}/ocr`,
  }).then(async (worker) => {
    // The library default expects one block of text. On scans with boxed tables it loses whole rows.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    ocrReady = true;
    return worker;
  });
  ocr.catch(() => {
    ocr = null;
  });
  return ocr;
}

/** Loads the OCR engine while the user is still choosing a file, so the first scan does not wait for it. */
export const warmUp = () => void ocrWorker().catch(() => undefined);

export async function renderPage(page: PDFPageProxy, scale: number, angle: number): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return angle ? rotated(canvas, angle) : canvas;
}

async function readScan(page: PDFPageProxy, pageNumber: number): Promise<Page> {
  const flat = await renderPage(page, OCR_SCALE, 0);
  const angle = findSkew(flat);
  const canvas = angle ? rotated(flat, angle) : flat;
  const worker = await ocrWorker();
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
  const words: Word[] = [];
  for (const block of data.blocks ?? [])
    for (const paragraph of block.paragraphs)
      for (const line of paragraph.lines)
        for (const word of line.words) {
          const { x0, y0, x1, y1 } = word.bbox;
          words.push({
            text: word.text,
            conf: word.confidence,
            page: pageNumber,
            x: x0 / OCR_SCALE,
            y: y0 / OCR_SCALE,
            w: (x1 - x0) / OCR_SCALE,
            h: (y1 - y0) / OCR_SCALE,
          });
        }
  return {
    page: pageNumber,
    width: canvas.width / OCR_SCALE,
    height: canvas.height / OCR_SCALE,
    source: 'scan',
    angle,
    words,
  };
}

export async function readPages(pdf: PDFDocumentProxy, onPage: (text: string) => void): Promise<Page[]> {
  const pages: Page[] = [];
  let scanned = 0;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const { width, height } = page.getViewport({ scale: 1 });
    const { words, hasPicture } = await readTextLayer(page, n);
    if (words.length >= MIN_TEXT_WORDS || (words.length > 0 && !hasPicture)) {
      onPage(`Page ${n} of ${pdf.numPages}: real text, ${words.length} words`);
      pages.push({ page: n, width, height, source: 'text', angle: 0, words });
      continue;
    }
    if (++scanned > MAX_SCANNED_PAGES) throw new Refusal('tooManyScans');
    if (!ocrReady) {
      onPage('This is a scan. Downloading the text recognition, about 5 MB. This happens once.');
      await ocrWorker();
    }
    onPage(`Page ${n} of ${pdf.numPages}: a picture, reading it with OCR`);
    pages.push(await readScan(page, n));
  }
  if (pages.reduce((sum, p) => sum + p.words.length, 0) < MIN_TEXT_WORDS) throw new Refusal('unreadable');
  return pages;
}
