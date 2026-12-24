// Uses the built app the way a first-time visitor would, then feeds it broken files.
// Usage: npm run build && node scripts/check-app.mjs [folder for screenshots]
import { mkdirSync, readFileSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { chromium } from 'playwright';
import { preview } from 'vite';

const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const sample = (name) => `public/samples/${name}.pdf`;
const url = 'http://127.0.0.1:4330/';
const server = await preview({ preview: { port: 4330, strictPort: true, host: '127.0.0.1' } });
const browser = await chromium.launch();
const visitor = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await visitor.newPage();
const errors = [];
const outside = [];
page.on('pageerror', (e) => errors.push(e.message));
// The OCR engine reports its guess of the scan resolution as an error.
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Estimating resolution') && errors.push(m.text()));
visitor.on('request', (r) => !new RegExp(`^(${url}|data:|blob:)`).test(r.url()) && outside.push(r.url()));

let failed = 0;
const check = (name, passed, seen = '') => {
  if (!passed) failed++;
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${passed ? '' : `: ${seen}`}`);
};
const outcome = (tab = page) => tab.locator('.decision h1').innerText();
const reason = () => page.locator('.headline').innerText();
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const open = async (route, tab = page) => {
  await tab.goto(`${url}#/${route}`);
  await tab.waitForTimeout(100);
};
async function upload(file, tab = page) {
  await open('', tab);
  await tab.getByLabel(/Pause after/).setChecked(false);
  await tab.setInputFiles('input[type=file]', file);
  await tab.waitForURL(/#\/run\//, { timeout: 120_000 });
  await tab.waitForSelector('.decision');
}
async function reset() {
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('button', { name: 'Remove all runs' }).click();
  await page.waitForURL(/#\/$/);
}
const isEmpty = (tab) => tab.getByText('No invoice has been checked').waitFor({ timeout: 3000 }).then(() => true, () => false);

// Upload, follow the stages, answer the question.
await page.goto(url);
await page.setInputFiles('input[type=file]', sample('tessaly-TFL-1204-scan'));
const done = [];
for (let i = 0; i < 9; i++) {
  await page.getByRole('button', { name: 'Next stage' }).waitFor();
  done.push(await page.locator('.stages li[data-state=done], .stages li[data-state=stop]').count());
  if (i === 3) await shot('run-in-progress');
  await page.getByRole('button', { name: 'Next stage' }).click();
}
await page.waitForSelector('.decision');
check('stages finish one by one', done.join() === '1,2,3,4,5,6,7,8,9', done.join());
check('scan with no PO number waits for a person', (await outcome()) === 'On hold' && (await reason()).includes('PO-20425'), await reason());
await page.getByLabel('Your name').fill('Asha');
await page.getByLabel('How you know').fill('Luis confirmed it by phone');
await page.getByRole('button', { name: 'Confirm this PO' }).click();
await page.getByText('Every check passed').waitFor();
check('the answer runs the rules again and approves', (await outcome()) === 'Approved to pay');

await upload(sample('tessaly-TFL-1204-scan'));
check('the same file again is not paid', (await outcome()) === 'Do not pay', await outcome());
await page.locator('details.draft summary').click();
check('a draft message is ready', (await page.locator('.draft pre').innerText()).length > 80);

// History.
await open('dashboard');
await page.reload();
await page.waitForSelector('.data');
check('history survives a refresh', (await page.locator('.data tbody tr').count()) === 2);
await page.locator('.data tbody a').last().click();
await page.waitForSelector('.page canvas');
await page.locator('button.field', { hasText: 'Bank account' }).click();
check('a value in a past run points at its place on the page', (await page.locator('.mark[data-marked=true]').count()) === 1);

// Two tabs send the same bill at once.
const second = await visitor.newPage();
await Promise.all([page, second].map((tab) => upload(sample('brightwell-BP-88231'), tab)));
const both = (await Promise.all([page, second].map(outcome))).sort().join(' / ');
check('two tabs at once give one approval', both === 'Approved to pay / Do not pay', both);
await open('records');
const order = () => page.locator('tr', { hasText: 'PO-20417' }).first().innerText();
check('the PO is spent once', /\$2,414\.00\s+\$2,414\.00\s+\$0\.00/.test(await order()), await order());

await reset();
await open('dashboard');
check('reset empties the history', await isEmpty(page));
await open('records');
check('reset gives the PO back', /\$0\.00\s+\$2,414\.00/.test(await order()), await order());

await upload(sample('brightwell-BP-88231'));
const stranger = await (await browser.newContext()).newPage();
await stranger.goto(`${url}#/dashboard`);
check('another visitor sees none of it', await isEmpty(stranger));

await reset();
const answers = new Set();
for (let i = 0; i < 10; i++) {
  await upload(sample('quillon-QIS-30702'));
  answers.add(`${await outcome()} ${await reason()}`);
}
check('ten runs of one invoice give one answer', answers.size === 1, [...answers].join(' | '));

// Broken and odd files.
const pdf = (options, write) =>
  new Promise((resolve) => {
    const doc = new PDFDocument(options);
    const parts = [];
    doc.on('data', (d) => parts.push(d));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    write(doc);
    doc.end();
  });
const good = readFileSync(sample('brightwell-BP-88231'));
const drills = [
  ['0 bytes', Buffer.alloc(0), /empty/],
  ['damaged PDF', good.subarray(0, good.length * 0.4).map((byte, i) => (i > 300 && i % 7 === 0 ? byte ^ 255 : byte)), /damaged/],
  ['text file named .pdf', Buffer.from('hello, this is a text file'), /not a PDF/],
  ['password', await pdf({ userPassword: 'secret', pdfVersion: '1.7' }, (d) => d.text('Invoice BP-1')), /password/],
  ['40 pages', await pdf({}, (d) => Array.from({ length: 39 }, () => d.text('page').addPage())), /more than 30 pages/],
  ['blank page', await pdf({}, () => {}), /No readable text/],
  ['lunch menu', await pdf({}, (d) => d.fontSize(20).text('Lunch menu').fontSize(12).text('Tomato soup 4.50').text('Grilled fish 12.00').text('Lemon cake 5.00')), /invoice/],
];
for (const [name, buffer, expected] of drills) {
  await upload({ name: 'drill.pdf', mimeType: 'application/pdf', buffer });
  check(`${name} is refused with the reason`, (await outcome()) === 'Not processed' && expected.test(await reason()), await reason());
}
const twenty = await pdf({}, (d) => {
  d.text('Brightwell Packaging Co.  Tax ID 00-1840221').text('Invoice number: BP-88299').text('Invoice date: 12/20/2026').text('PO number: PO-20444').moveDown();
  for (let i = 1; i < 20; i++) d.text(`Delivery log, sheet ${i}`).addPage();
  d.text('Total due: $690.00');
});
await upload({ name: 'twenty.pdf', mimeType: 'application/pdf', buffer: twenty });
check('20 pages are read to the last one', (await outcome()) === 'Approved to pay', await reason());

// Screens at phone, tablet and desktop width.
await reset();
await upload(sample('odette-OR-7768'));
for (const width of [320, 390, 768, 1440]) {
  await page.setViewportSize({ width, height: 860 });
  for (const route of ['', 'dashboard', 'records', 'rules', 'run/1']) {
    await open(route);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`no sideways scroll at ${width} px on "${route || 'start'}"`, extra <= 0, `${extra} px too wide`);
  }
}
check('no request leaves the site', outside.length === 0, outside.slice(0, 2).join());
check('no errors in the console', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
await server.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
