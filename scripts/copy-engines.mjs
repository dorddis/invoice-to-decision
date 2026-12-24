// Copies the PDF and OCR engine files into public/engines so the site serves them itself.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const out = 'public/engines';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/ocr`, { recursive: true });

for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `${out}/pdf/${dir}`, { recursive: true });
}
cpSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/ocr/worker.min.js`);
for (const build of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  cpSync(`node_modules/tesseract.js-core/tesseract-core-${build}.wasm.js`, `${out}/ocr/tesseract-core-${build}.wasm.js`);
}
cpSync(
  'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  `${out}/ocr/eng.traineddata.gz`,
);
console.log('engines copied to', out);
