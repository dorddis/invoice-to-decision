// Writes public/samples/*.pdf and the expected answers used by the accuracy check.
import { mkdirSync, writeFileSync } from 'node:fs';
import { scanPdf, textPdf, withBrowser } from './render.mjs';
import { samples } from './samples.mjs';

mkdirSync('public/samples', { recursive: true });
await withBrowser(async (browser) => {
  for (const s of samples) {
    const pdf = s.scan ? await scanPdf(browser, s.html, s.scan) : await textPdf(browser, s.html);
    writeFileSync(`public/samples/${s.file}`, pdf);
    console.log(s.file, pdf.length);
  }
});
const answers = samples.map(({ file, expect, reason, truth, scan }) => ({ file, expect, reason, truth: { ...truth, source: scan ? 'scan' : 'text' } }));
writeFileSync('fixtures/samples.expected.json', JSON.stringify(answers, null, 2) + '\n');
