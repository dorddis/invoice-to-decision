// Writes fixtures/unseen-second: twelve more invoices, made after the fixes that followed the first unseen set.
// Several are built to trip those fixes: an old balance inside the total, a credit, a price rise, a copy of a paid invoice.
import { mkdirSync, writeFileSync } from 'node:fs';
import { scanPdf, textPdf, withBrowser } from './render.mjs';

const out = 'fixtures/unseen-second';
const page = (css, body) => `<style>body{margin:0;padding:52px;font:14px Arial,sans-serif;color:#111}table{border-collapse:collapse;width:100%}td,th{padding:5px 6px;text-align:left;vertical-align:top}.r{text-align:right}h1,h2,p{margin:0 0 6px}.two{display:flex;justify-content:space-between;gap:30px}${css}</style>${body}`;
const HARROW = 'Harrow Lane Foods, Inc.<br>410 Mill Street<br>Dayton, OH 45402';

const text = {
  // The totals stand above the items.
  'quillon-forklift.pdf': page(
    'h1{font:bold 17px Verdana}.sum{background:#eef1f4;padding:12px;margin:18px 0}.sum td{padding:3px 14px 3px 0}th{border-bottom:1px solid #111;font-size:12px}',
    `<h1>Quillon Industrial Supply</h1><p>3300 Foundry Pike, Cincinnati, OH 45214. Tax ID 00-4058812</p>
    <div class="sum"><table style="width:auto"><tr><td>Invoice<td>QIS-30760<tr><td>Issued<td>Dec 21, 2026<tr><td>Purchase order<td>PO-20442<tr><td>Net<td class=r>$1,247.00<tr><td>Sales tax<td class=r>$90.41<tr><td><b>Amount due</b><td class=r><b>$1,337.41</b></table></div>
    <p>${HARROW}</p><table style="margin-top:20px"><tr><th>Item<th class=r>Qty<th class=r>Unit price<th class=r>Line total
    <tr><td>Load wheel, 6 x 4 in<td class=r>8<td class=r>54.00<td class=r>432.00<tr><td>Drive tire, 16 x 6 in<td class=r>4<td class=r>168.00<td class=r>672.00<tr><td>Fork heel wear plate<td class=r>2<td class=r>71.50<td class=r>143.00</table>
    <p style="margin-top:30px">Pay into account number 0000671150, routing number 000000104.</p>`,
  ),
  // An unpaid older bill is added into the amount the page asks for.
  'ostrander-old-balance.pdf': page(
    'h1{font:bold 22px Georgia}.r{width:110px}',
    `<h1>Ostrander Pest Control</h1><p>5 Orchard Lane, Columbus, OH 43215<br>Tax ID 00-9471206</p><p style="margin:24px 0">Invoice number OPC-2318<br>Invoice date 12/22/2026<br>PO number PO-20405</p><p>Bill to: Harrow Lane Foods, Inc.</p>
    <table style="margin-top:20px"><tr><th>Description<th class=r>Amount<tr><td>Quarterly pest control visit<td class=r>640.00<tr><td>Sales tax<td class=r>46.40<tr><td>New charges<td class=r>686.40<tr><td>Previous balance<td class=r>686.40<tr><td><b>Total due</b><td class=r><b>$1,372.80</b></table>
    <p style="margin-top:30px">Account 0000319085, routing 000000109</p>`,
  ),
  'marlowe-labels.pdf': page(
    'body{font-family:Georgia}h1{font-weight:normal;letter-spacing:3px}th{font-size:11px;text-transform:uppercase;border-top:3px double #333;border-bottom:1px solid #333}',
    `<div class="two"><div><h1>MARLOWE</h1><p>Print House</p></div><div class="r"><p>No. MPH-4490</p><p>19 Dec 2026</p><p>PO: PO-20402</p></div></div><p style="margin:26px 0">Harrow Lane Foods, Inc.</p>
    <table><tr><th>Description<th class=r>Quantity<th class=r>Rate<th class=r>Amount<tr><td>Shelf label roll, 4 x 6 in<td class=r>100<td class=r>15.50<td class=r>1,550.00</table>
    <table style="width:280px;margin:22px 0 0 auto"><tr><td>Subtotal<td class=r>1,550.00<tr><td>Sales tax 7.25%<td class=r>112.38<tr><td>Total USD<td class=r>1,662.38</table>
    <p style="margin-top:40px">Federal ID 00-5127349. Bank transfer: account 0000903318, routing 000000105.</p>`,
  ),
  'tessaly-credit.pdf': page(
    'h1{font:bold 20px "Times New Roman"}',
    `<div class="two"><div><h1>Tessaly Freight Lines</h1><p>EIN 00-3391780</p></div><div><h1>CREDIT MEMO</h1><p>Number TFC-0041<br>Date 12/21/2026<br>PO-20425</p></div></div><p style="margin:30px 0">Harrow Lane Foods, Inc.</p>
    <table><tr><th>Description<th class=r>Amount<tr><td>Load BOL 77347 refused at dock<td class=r>-485.00<tr><td><b>Total credit</b><td class=r><b>-$485.00</b></table>`,
  ),
  'brightwell-packing-slip.pdf': page(
    'h1{font:bold 24px Arial}td,th{border:1px solid #999}',
    `<h1>PACKING SLIP</h1><p>Brightwell Packaging Co., 88 Carton Way, Dayton, OH 45414</p><p>Slip PS-51301. Ship date 12/21/2026. PO-20417</p><p style="margin:20px 0">Ship to: Harrow Lane Foods, Inc.</p>
    <table><tr><th>Item<th>Ordered<th>Shipped<tr><td>Corrugated box 12 x 12 x 8<td>2000<td>2000<tr><td>Stretch wrap, 18 in<td>40<td>40</table>`,
  ),
  // Label and value sit in separate table cells far apart, and the lines have no header.
  'havisham-january-rental.pdf': page(
    'body{font:13px Tahoma,Arial}h2{color:#5a2a3c}.meta td:first-child{width:230px;color:#555}',
    `<h2>Havisham Uniform &amp; Linen</h2><p>27 Weaver Court, Dayton, OH 45404</p><table class="meta" style="margin:24px 0;width:520px"><tr><td>Invoice number<td>HUL-12044<tr><td>Date of issue<td>01/04/2027<tr><td>Period covered<td>12/29/2026 - 02/01/2027<tr><td>Your PO number<td>PO-20399<tr><td>Our tax number<td>00-8315577</table><p>Customer: Harrow Lane Foods, Inc.</p>
    <table style="margin-top:20px;border-top:1px solid #111"><tr><td>Weekly uniform rental, 45 staff<td class=r>5 weeks<td class=r>$198.00<td class=r>$990.00</table>
    <table style="width:260px;margin-top:20px"><tr><td>Net total<td class=r>$990.00<tr><td>Tax<td class=r>$71.78<tr><td><b>Balance due</b><td class=r><b>$1,061.78</b></table><p style="margin-top:36px">ACH to account 0000762493, ABA 000000108</p>`,
  ),
  'odette-canada.pdf': page(
    'h1{font:bold 20px Georgia;text-align:center}',
    `<h1>Odette Refrigeration</h1><p style="text-align:center">Tax ID 00-6640915</p><p style="margin:24px 0">Invoice: OR-7802<br>Date: December 21, 2026<br>Customer PO: PO-20436<br>Work order: WO-5561</p><p>Harrow Lane Foods, Inc.</p>
    <table style="margin-top:20px"><tr><th>Description<th class=r>Qty<th class=r>Price<th class=r>Amount<tr><td>Walk-in door gasket, fitted<td class=r>2<td class=r>470.00<td class=r>940.00</table><p class=r style="margin-top:20px"><b>Total CAD 940.00</b></p><p>All amounts in Canadian dollars.</p><p>Account 0000138864, routing 000000106</p>`,
  ),
  'kestrel-licence.pdf': page(
    'h1{color:#27408b}th{background:#27408b;color:white}',
    `<div class="two"><h1>Kestrel Data Systems</h1><h1>Invoice</h1></div><table style="width:320px;margin:14px 0"><tr><td>Invoice ID<td>KDS-2207<tr><td>Invoice date<td>12/20/2026<tr><td>Tax ID<td>00-1052934</table><p>Harrow Lane Foods, Inc.</p>
    <table style="margin-top:20px"><tr><th>Description<th class=r>Units<th class=r>Price<th class=r>Amount<tr><td>Inventory software licence, 1 year<td class=r>1<td class=r>2,400.00<td class=r>2,400.00</table><p class=r style="margin-top:14px"><b>Amount due $2,400.00</b></p><p>Deposit account 0000846671, routing 000000110</p>`,
  ),
  // Same vendor, same goods, one digit moved in the total.
  'brightwell-wrong-sum.pdf': page(
    'h1{font:bold 20px Arial;color:#1f4e6b}th{border-bottom:2px solid #1f4e6b}',
    `<div class="two"><div><h1>Brightwell Packaging Co.</h1><p>Tax ID 00-1840221</p></div><div class="r"><b>INVOICE</b><br>BP-88271<br>12/21/2026<br>PO-20417</div></div><p style="margin:24px 0">${HARROW}</p>
    <table><tr><th>Description<th class=r>Qty<th class=r>Unit price<th class=r>Amount<tr><td>Kraft paper tape, 3 in roll<td class=r>60<td class=r>3.15<td class=r>189.00<tr><td>Stretch wrap, 18 in<td class=r>20<td class=r>18.90<td class=r>378.00</table>
    <table style="width:240px;margin:20px 0 0 auto"><tr><td>Subtotal<td class=r>567.00<tr><td>Sales tax<td class=r>41.11<tr><td><b>Total</b><td class=r><b>680.11</b></table><p>Bank account 0000417722, routing 000000101</p>`,
  ),
};

const scans = {
  'carrow-january-scan.pdf': [
    { angle: 1.7, noise: 50, blur: 0.8, quality: 0.65, shade: 236, seed: 311 },
    page('body{font:15px Georgia;padding:70px}h1{font-size:25px}', `<h1>Carrow &amp; Finch Cleaning Services</h1><p>27 Alder Court, Dayton, OH 45419<br>Tax ID 00-2716054</p><p style="margin:26px 0">Invoice number: CF-2027-01<br>Invoice date: January 31, 2027<br>Purchase order: PO-20388<br>Service period: January 2027</p><p>Harrow Lane Foods, Inc.</p>
    <table style="margin-top:22px;border-top:1px solid #111"><tr><td>Monthly plant cleaning<td class=r>$1,450.00<tr><td>Sales tax<td class=r>$105.13<tr><td><b>Total due</b><td class=r><b>$1,555.13</b></table><p style="margin-top:40px">Bank account 0000885310, routing 000000102</p>`),
  ],
  'pemberton-copy-scan.pdf': [
    { angle: -2.1, noise: 40, blur: 0.8, quality: 0.7, shade: 240, seed: 77 },
    page('body{font:15px Arial;padding:64px}', `<h1>Pemberton Lab Services</h1><p>9 Beaker Row, Cincinnati, OH 45203. Tax ID 00-7203368</p><p style="margin:24px 0">Invoice no. PLS-6602<br>Invoice date 12/01/2026<br>PO number PO-20421<br>Report LAB-3391</p><p>Harrow Lane Foods, Inc.</p>
    <table style="margin-top:20px"><tr><th>Description<th class=r>Qty<th class=r>Price<th class=r>Amount<tr><td>Shelf life test panel<td class=r>3<td class=r>312.00<td class=r>936.00</table><p class=r><b>Total due $936.00</b></p><p>Account 0000554027, routing 000000107</p>`),
  ],
  'tessaly-new-bank-scan.pdf': [
    { angle: 0.8, noise: 48, blur: 0.9, quality: 0.66, shade: 230, seed: 45 },
    page('body{font:15px "Courier New";padding:60px}h1{font-size:22px}', `<h1>TESSALY FREIGHT LINES</h1><p>EIN 00-3391780</p><p style="margin:22px 0">Invoice no: TFL-1230<br>Invoice date: 12/22/2026<br>PO number: PO-20446</p><p>Bill to: Harrow Lane Foods, Inc.</p>
    <table style="margin-top:20px"><tr><th>Description<th class=r>Qty<th class=r>Rate<th class=r>Amount<tr><td>Truckload, Dayton to Toledo<td class=r>3<td class=r>612.00<td class=r>1,836.00</table><p class=r>Total due $1,836.00</p><p>NEW BANK DETAILS. Account 0000554120, routing 000000133</p>`),
  ],
};

const T = (source, expect, lines, fields) => ({ expect, truth: { source, lines, fields } });
const answers = {
  'quillon-forklift.pdf': T('text', 'approved', 3, { taxId: '00-4058812', invoiceNumber: 'QIS-30760', invoiceDate: '2026-12-21', poNumber: 'PO-20442', subtotal: '1247.00', tax: '90.41', total: '1337.41', bankAccount: '0000671150' }),
  'ostrander-old-balance.pdf': T('text', 'sumsWrong', 1, { taxId: '00-9471206', invoiceNumber: 'OPC-2318', invoiceDate: '2026-12-22', poNumber: 'PO-20405', tax: '46.40', total: '1372.80', bankAccount: '0000319085' }),
  'marlowe-labels.pdf': T('text', 'priceHigher', 1, { taxId: '00-5127349', invoiceNumber: 'MPH-4490', invoiceDate: '2026-12-19', poNumber: 'PO-20402', subtotal: '1550.00', tax: '112.38', total: '1662.38', bankAccount: '0000903318' }),
  'tessaly-credit.pdf': T('text', 'refused', 0, {}),
  'brightwell-packing-slip.pdf': T('text', 'refused', 0, {}),
  'havisham-january-rental.pdf': T('text', 'approved', 1, { taxId: '00-8315577', invoiceNumber: 'HUL-12044', invoiceDate: '2027-01-04', poNumber: 'PO-20399', subtotal: '990.00', tax: '71.78', total: '1061.78', bankAccount: '0000762493' }),
  'odette-canada.pdf': T('text', 'currency', 1, { taxId: '00-6640915', invoiceNumber: 'OR-7802', invoiceDate: '2026-12-21', poNumber: 'PO-20436', tax: null, total: '940.00', bankAccount: '0000138864', workRef: 'WO-5561' }),
  'kestrel-licence.pdf': T('text', 'vendorInactive', 1, { taxId: '00-1052934', invoiceNumber: 'KDS-2207', invoiceDate: '2026-12-20', poNumber: null, tax: null, total: '2400.00', bankAccount: '0000846671' }),
  'brightwell-wrong-sum.pdf': T('text', 'sumsWrong', 2, { taxId: '00-1840221', invoiceNumber: 'BP-88271', invoiceDate: '2026-12-21', poNumber: 'PO-20417', subtotal: '567.00', tax: '41.11', total: '680.11', bankAccount: '0000417722' }),
  'carrow-january-scan.pdf': T('scan', 'approved', 1, { taxId: '00-2716054', invoiceNumber: 'CF-2027-01', invoiceDate: '2027-01-31', poNumber: 'PO-20388', tax: '105.13', total: '1555.13', bankAccount: '0000885310', period: '2027-01' }),
  'pemberton-copy-scan.pdf': T('scan', 'alreadyPaid', 1, { taxId: '00-7203368', invoiceNumber: 'PLS-6602', invoiceDate: '2026-12-01', poNumber: 'PO-20421', tax: null, total: '936.00', bankAccount: '0000554027' }),
  'tessaly-new-bank-scan.pdf': T('scan', 'bankChanged', 1, { taxId: '00-3391780', invoiceNumber: 'TFL-1230', invoiceDate: '2026-12-22', poNumber: 'PO-20446', tax: null, total: '1836.00', bankAccount: '0000554120' }),
};

mkdirSync(out, { recursive: true });
await withBrowser(async (browser) => {
  for (const [file, html] of Object.entries(text)) writeFileSync(`${out}/${file}`, await textPdf(browser, html));
  for (const [file, [settings, html]] of Object.entries(scans)) writeFileSync(`${out}/${file}`, await scanPdf(browser, html, settings));
});
writeFileSync(`${out}/expected.json`, `${JSON.stringify(Object.entries(answers).map(([file, a]) => ({ file, ...a })), null, 1)}\n`);
console.log(`${Object.keys(answers).length} invoices written to ${out}`);
