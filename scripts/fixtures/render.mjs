// Turns HTML into a text PDF, or into a PDF that holds only a picture of the page, like a scanner makes.
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

export async function withBrowser(work) {
  const browser = await chromium.launch();
  try {
    return await work(browser);
  } finally {
    await browser.close();
  }
}

export async function textPdf(browser, html, { landscape = false } = {}) {
  const page = await browser.newPage();
  await page.setContent(html);
  const pdf = await page.pdf({ format: 'Letter', landscape, printBackground: true, preferCSSPageSize: false });
  await page.close();
  return pdf;
}

// A seeded generator keeps the noise the same on every build.
function pageNoise({ angle, noise, blur, quality, shade, seed }) {
  const img = document.querySelector('img');
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `rgb(${shade},${shade},${shade - 4})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.filter = `blur(${blur}px)`;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(img, -canvas.width / 2, -canvas.height / 2);
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - 0.5) * noise;
    const speck = random() < 0.0004 ? -150 : 0;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += grain + speck;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function scanPdf(browser, html, options = {}) {
  const settings = { angle: 1.4, noise: 46, blur: 0.7, quality: 0.72, shade: 244, seed: 7, scale: 2, ...options };
  const context = await browser.newContext({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: settings.scale });
  const page = await context.newPage();
  await page.setContent(html);
  const shot = await page.screenshot({ type: 'png' });
  await page.setContent(`<img src="data:image/png;base64,${shot.toString('base64')}">`);
  await page.waitForFunction(() => document.querySelector('img').complete);
  const jpeg = await page.evaluate(pageNoise, settings);
  await context.close();
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(jpeg);
  pdf.addPage([612, 792]).drawImage(image, { x: 0, y: 0, width: 612, height: 792 });
  return pdf.save();
}
