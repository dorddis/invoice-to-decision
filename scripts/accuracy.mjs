// Uploads every invoice of a test set to the built app and scores what it read and decided.
// Usage: node scripts/accuracy.mjs <folder with PDFs and expected.json> [result file]
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const [folder, resultFile] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(`${folder}/expected.json`, 'utf8'));

const server = await preview({ preview: { port: 4329, strictPort: true, host: '127.0.0.1' } });
const url = 'http://127.0.0.1:4329/';
const browser = await chromium.launch();
const page = await (await browser.newContext({ acceptDownloads: true })).newPage();

async function run(file) {
  await page.goto(`${url}#/`);
  await page.getByLabel(/Pause after/).setChecked(false);
  await page.setInputFiles('input[type=file]', `${folder}/${file}`);
  await page.waitForURL(/#\/run\//, { timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the record' }).click()]);
  const record = JSON.parse(readFileSync(await download.path(), 'utf8'));
  // Every invoice is judged against the same starting records.
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('button', { name: 'Remove all runs' }).click();
  await page.waitForURL(/#\/$/);
  return record;
}

const results = [];
for (const { file, expect, truth } of cases) {
  const record = await run(file);
  const got = record.refusal ? 'refused' : (record.decision.reason ?? 'approved');
  const fields = [];
  if (expect !== 'refused')
    for (const [name, want] of Object.entries(truth.fields)) {
      const field = record.invoice?.fields[name];
      const right = (field?.value ?? null) === want;
      fields.push({ name, want, got: field?.value ?? null, right, silent: !right && field?.sure === true });
    }
  results.push({
    file,
    source: truth.source,
    expect,
    got,
    otherReasons: record.decision?.otherReasons ?? [],
    outcomeRight: (expect === 'approved') === (got === 'approved') && (expect === 'refused') === (got === 'refused'),
    wrongApproval: got === 'approved' && expect !== 'approved',
    lines: { want: truth.lines, got: record.invoice?.lines.length ?? null },
    seconds: Number((record.stages.reduce((s, x) => s + x.ms, 0) / 1000).toFixed(3)),
    fields,
  });
}
await browser.close();
await server.close();

const all = results.flatMap((r) => r.fields);
const count = (list, test) => `${list.filter(test).length} of ${list.length}`;
const times = (source) => {
  const list = results.filter((r) => r.source === source).map((r) => r.seconds).sort((a, b) => a - b);
  return list.length ? { runs: list.length, median: list[Math.floor(list.length / 2)], worst: list.at(-1) } : null;
};
const summary = {
  fieldsRight: count(all, (f) => f.right),
  wrongWithoutWarning: count(all, (f) => f.silent),
  decisionRight: count(results, (r) => r.outcomeRight),
  reasonRight: count(results, (r) => r.got === r.expect),
  wrongApprovals: results.filter((r) => r.wrongApproval).length,
  secondsText: times('text'),
  secondsScan: times('scan'),
};
for (const r of results) {
  console.log(`${r.got === r.expect ? 'ok   ' : r.outcomeRight ? 'near ' : 'WRONG'} ${r.file}: expected ${r.expect}, got ${r.got}${r.otherReasons.length ? ` (also ${r.otherReasons.join(', ')})` : ''}, lines ${r.lines.got}/${r.lines.want}, ${r.seconds} s`);
  for (const f of r.fields.filter((x) => !x.right)) console.log(`        ${f.name}: page says ${f.want}, read ${f.got}${f.silent ? ' WITHOUT WARNING' : ''}`);
}
console.log(JSON.stringify(summary, null, 2));
if (resultFile) writeFileSync(resultFile, `${JSON.stringify({ summary, results }, null, 1)}\n`);
