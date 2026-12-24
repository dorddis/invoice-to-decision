// Writes fixtures/unseen: invoices made after the reading code was frozen, with layouts it was never tuned on.
// Text invoices are drawn with pdfkit, scans are photographed HTML. Nothing here is shared with samples.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { scanPdf, withBrowser } from './render.mjs';

const out = 'fixtures/unseen';
const navy = '#1c2f4a';

function draw(options, paint) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 48, info: { CreationDate: new Date('2026-12-20') }, ...options });
    const parts = [];
    doc.on('data', (d) => parts.push(d));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    const put = (text, x, y, { size = 10, font = 'Helvetica', color = 'black', ...rest } = {}) => doc.font(font).fontSize(size).fillColor(color).text(text, x, y, { lineBreak: false, ...rest });
    const right = (text, edge, y, { width = 160, ...style } = {}) => put(text, edge - width, y, { width, align: 'right', lineBreak: true, ...style });
    const rule = (x1, x2, y, width = 0.7) => doc.moveTo(x1, y).lineTo(x2, y).lineWidth(width).stroke();
    paint({ doc, put, right, rule });
    doc.end();
  });
}

const text = {
  'havisham-jackets.pdf': draw({}, ({ doc, put, right, rule }) => {
    doc.rect(0, 0, 612, 74).fill('#5a2a3c');
    put('Havisham Uniform & Linen', 48, 26, { size: 21, font: 'Times-Bold', color: 'white' });
    put('27 Weaver Court, Dayton, OH 45404', 48, 90);
    put('ar@havishamlinen.example', 48, 104);
    put('FEIN 00-8315577', 48, 118);
    doc.rect(330, 88, 234, 74).stroke();
    [['Invoice #', 'HUL-11932'], ['Billing date', 'Dec 9, 2026'], ['Order ref', 'PO-20428'], ['Net due', 'Jan 8, 2027']].forEach(([k, v], i) => {
      put(k, 340, 96 + i * 16, { font: 'Helvetica-Oblique', color: '#555' });
      put(v, 450, 96 + i * 16);
    });
    put('Ship to and bill to', 48, 176, { font: 'Helvetica-Bold' });
    put('Harrow Lane Foods, Inc., 410 Mill Street, Dayton, OH 45402', 48, 190);
    rule(48, 564, 222, 1.4);
    put('QTY', 48, 230, { font: 'Helvetica-Bold', size: 9 });
    put('ARTICLE', 100, 230, { font: 'Helvetica-Bold', size: 9 });
    right('EACH', 470, 230, { font: 'Helvetica-Bold', size: 9 });
    right('EXTENDED', 564, 230, { font: 'Helvetica-Bold', size: 9 });
    rule(48, 564, 244);
    put('30', 48, 252);
    put('Insulated jacket, embroidered', 100, 252);
    put('Navy, sizes S to XXL, logo on left chest', 100, 265, { size: 8.5, color: '#555' });
    right('62.40', 470, 252);
    right('1,872.00', 564, 252);
    put('1', 48, 288);
    put('Embroidery set-up', 100, 288);
    right('85.00', 470, 288);
    right('85.00', 564, 288);
    rule(330, 564, 320);
    [['Merchandise', '1,957.00'], ['Sales tax, Montgomery County 7.25%', '141.88']].forEach(([k, v], i) => {
      put(k, 330, 330 + i * 16);
      right(v, 564, 330 + i * 16);
    });
    doc.rect(330, 366, 234, 22).fill('#5a2a3c');
    put('PLEASE PAY', 338, 372, { font: 'Helvetica-Bold', color: 'white' });
    right('$2,098.88', 556, 372, { font: 'Helvetica-Bold', color: 'white' });
    put('ACH: routing 000000108, account 0000762493', 48, 420);
  }),

  'ostrander-letter.pdf': draw({}, ({ doc, put }) => {
    put('Ostrander Pest Control', 48, 60, { size: 16, font: 'Times-Bold' });
    put('5 Orchard Lane, Columbus, OH 43215, (614) 555-0160', 48, 82, { font: 'Times-Roman' });
    put('December 10, 2026', 48, 124, { font: 'Times-Roman', size: 12 });
    put('Harrow Lane Foods, Inc.', 48, 156, { font: 'Times-Roman', size: 12 });
    put('410 Mill Street, Dayton, OH 45402', 48, 171, { font: 'Times-Roman', size: 12 });
    put('Invoice OPC-2304', 48, 206, { font: 'Times-Bold', size: 12 });
    doc.font('Times-Roman').fontSize(12).fillColor('black').text(
      'Dear Mr. Adeyemi,\n\nThank you for having us on December 8, 2026 (visit VISIT-1208). The fee for the quarterly pest control visit is $640.00, and Ohio sales tax on it comes to $46.40. The amount due is $686.40. The visit falls under your purchase order PO-20405.\n\nPlease pay within 15 days to account 0000319085 at First Example Bank, routing 000000109.\n\nOur tax ID is 00-9471206.\n\nKind regards,\nBill Ostrander',
      48, 232, { width: 480, lineGap: 3 },
    );
  }),

  'pemberton-water.pdf': draw({ layout: 'landscape' }, ({ put, right, rule }) => {
    put('PEMBERTON', 48, 44, { size: 20, font: 'Helvetica-Bold', color: '#0b6e5f' });
    put('Lab Services', 48, 66, { size: 12, color: '#0b6e5f' });
    put('INVOICE', 640, 44, { size: 20, font: 'Helvetica' });
    put('Document number', 420, 92, { size: 8, color: '#666' });
    put('PLS-6641', 420, 103);
    put('Document date', 530, 92, { size: 8, color: '#666' });
    put('16-Dec-2026', 530, 103);
    put('Client order', 640, 92, { size: 8, color: '#666' });
    put('PO-20437', 640, 103);
    put('Harrow Lane Foods, Inc.', 48, 103);
    put('Attn: Hannah Brandt', 48, 117);
    rule(48, 744, 150);
    ['Report', 'Analysis', 'Matrix'].forEach((t, i) => put(t, [48, 150, 380][i], 157, { font: 'Helvetica-Bold', size: 9 }));
    right('Samples', 560, 157, { font: 'Helvetica-Bold', size: 9 });
    right('Fee', 640, 157, { font: 'Helvetica-Bold', size: 9 });
    right('Extended', 744, 157, { font: 'Helvetica-Bold', size: 9 });
    rule(48, 744, 172);
    put('LAB-3471', 48, 182);
    put('Water sample analysis', 150, 182);
    put('Potable water', 380, 182);
    right('12', 560, 182);
    right('65.00', 640, 182);
    right('780.00', 744, 182);
    rule(48, 744, 204);
    put('Tax exempt, food safety testing', 48, 216, { size: 9 });
    right('Invoice total  USD 780.00', 744, 216, { font: 'Helvetica-Bold', width: 300 });
    put('Pemberton Lab Services, 9 Beaker Row, Cincinnati, OH 45203. Taxpayer ID 00-7203368. Terms 30 days.', 48, 540, { size: 8 });
  }),

  'brightwell-pallet-covers.pdf': draw({}, ({ put }) => {
    const c = { font: 'Courier', size: 10 };
    const rows = [
      'BRIGHTWELL PACKAGING CO.              ** INVOICE **',
      '88 CARTON WAY  DAYTON OH 45414',
      'FED ID 00-1840221',
      '',
      'INVOICE NO . . . . . . : BP-88252',
      'DATE . . . . . . . . . : 12/17/26',
      'CUST P.O.  . . . . . . : 20444',
      'PACKING LIST . . . . . : PS-51290',
      'TERMS  . . . . . . . . : NET 30',
      '',
      'SOLD TO: HARROW LANE FOODS INC  410 MILL STREET  DAYTON OH',
      '',
      'ITEM                          ORD   SHP   PRICE     EXT AMT',
      '-----------------------------------------------------------',
      'PALLET COVER, CLEAR, 48X40    500   500   1.380      690.00',
      '-----------------------------------------------------------',
      '                              GOODS TOTAL            690.00',
      '                              TAX 7.250%              50.03',
      '                              AMOUNT DUE             740.03',
      '',
      'REMIT: FIRST EXAMPLE BANK  000000101 / 0000417722',
    ];
    rows.forEach((row, i) => put(row, 48, 60 + i * 15, c));
  }),

  'marlowe-recipe-cards.pdf': draw({}, ({ doc, put, right, rule }) => {
    put('Marlowe Print House', 48, 50, { size: 24, font: 'Times-Italic' });
    put('14 Letterpress Lane, Dayton, OH 45403', 48, 80, { size: 9 });
    right('Invoice MPH-4481', 564, 50, { size: 13, font: 'Helvetica-Bold' });
    right('18 December 2026', 564, 68);
    right('Your order PO-20445', 564, 82);
    right('Job JOB-2263', 564, 96);
    put('For Harrow Lane Foods, Inc.', 48, 130);
    rule(48, 564, 160);
    put('10,000 x Recipe card, A6, two sides, 350 gsm silk', 48, 172, { size: 11 });
    put('at $74.00 per 1,000', 48, 187, { size: 9, color: '#555' });
    right('$740.00', 564, 172, { size: 11 });
    rule(48, 564, 210);
    right('Before tax  $740.00', 564, 220);
    right('Tax at 7.25%  $53.65', 564, 235);
    right('To pay  $793.65', 564, 254, { size: 13, font: 'Helvetica-Bold' });
    doc.rect(48, 640, 516, 50).fill('#f0ece4');
    put('Bank transfer to First Example Bank', 58, 648, { size: 9 });
    put('Account 0000903318', 58, 661, { size: 9 });
    put('ABA 000000105', 200, 661, { size: 9 });
    put('EIN 00-5127349', 330, 661, { size: 9 });
  }),

  'quillon-conveyor.pdf': draw({}, ({ doc, put, right, rule }) => {
    put('QUILLON', 48, 46, { size: 26, font: 'Helvetica-Bold', color: navy });
    put('INDUSTRIAL SUPPLY', 48, 74, { size: 10, color: navy });
    put('Tax number: 00-4058812', 400, 50, { size: 9 });
    put('ar@quillonsupply.example', 400, 62, { size: 9 });
    put('INVOICE', 48, 110, { size: 15, font: 'Helvetica-Bold' });
    put('QIS-30744', 120, 110, { size: 15 });
    put('Issued 12/19/2026 against PO-20396. Delivery note DN-6402.', 48, 132);
    put('Customer: Harrow Lane Foods, Inc., 410 Mill Street, Dayton, OH 45402', 48, 148);
    rule(48, 564, 176);
    ['Part', 'Description'].forEach((t, i) => put(t, [48, 120][i], 182, { font: 'Helvetica-Bold' }));
    right('Qty', 400, 182, { font: 'Helvetica-Bold' });
    right('Unit', 480, 182, { font: 'Helvetica-Bold' });
    right('Amount', 564, 182, { font: 'Helvetica-Bold' });
    [['CR-24', 'Conveyor roller, 24 in', '25', '64.50', '1,612.50'], ['BL-09', 'Belt lacing kit', '4', '97.00', '388.00']].forEach((r, i) => {
      put(r[0], 48, 202 + i * 17);
      put(r[1], 120, 202 + i * 17);
      right(r[2], 400, 202 + i * 17);
      right(r[3], 480, 202 + i * 17);
      right(r[4], 564, 202 + i * 17);
    });
    doc.rect(48, 600, 516, 44).stroke();
    ['Net amount', 'Sales tax', 'Shipping', 'Total due'].forEach((t, i) => put(t, 60 + i * 130, 607, { size: 8.5, color: '#555' }));
    ['2,000.50', '145.04', '0.00', '$2,145.54'].forEach((t, i) => put(t, 60 + i * 130, 622, { size: 12, font: i === 3 ? 'Helvetica-Bold' : 'Helvetica' }));
    put('Payment: account no. 0000671150, routing no. 000000104', 48, 660);
  }),

  'havisham-december-rental.pdf': draw({}, ({ doc, put, right, rule }) => {
    put('Havisham Uniform & Linen', 48, 48, { size: 17, font: 'Times-Bold' });
    put('27 Weaver Court, Dayton, OH 45404   Tax ID 00-8315577', 48, 70, { size: 9 });
    put('RENTAL INVOICE HUL-11987', 48, 100, { size: 13, font: 'Helvetica-Bold' });
    put('Invoice date: 12/28/2026', 48, 122);
    put('Service period: 12/01/2026 - 12/28/2026', 48, 137);
    put('Purchase order: PO-20399', 48, 152);
    doc.rect(350, 98, 214, 70).fillAndStroke('#eef1f4', '#8899aa');
    put('Account activity', 360, 105, { size: 9, font: 'Helvetica-Bold' });
    put('Previous balance', 360, 120, { size: 9 });
    right('$1,911.20', 554, 120, { size: 9 });
    put('Payment received 12/18', 360, 133, { size: 9 });
    right('-$1,911.20', 554, 133, { size: 9 });
    put('Harrow Lane Foods, Inc., 410 Mill Street, Dayton, OH 45402', 48, 190);
    rule(48, 564, 215);
    put('Service', 48, 221, { font: 'Helvetica-Bold' });
    right('Weeks', 400, 221, { font: 'Helvetica-Bold' });
    right('Weekly rate', 480, 221, { font: 'Helvetica-Bold' });
    right('Charge', 564, 221, { font: 'Helvetica-Bold' });
    put('Weekly uniform rental, 45 staff', 48, 240);
    right('4', 400, 240);
    right('$198.00', 480, 240);
    right('$792.00', 564, 240);
    put('Current charges', 400, 280);
    right('$792.00', 564, 280);
    put('Sales tax', 400, 295);
    right('$57.42', 564, 295);
    put('Amount due', 400, 314, { font: 'Helvetica-Bold' });
    right('$849.42', 564, 314, { font: 'Helvetica-Bold' });
    put('Direct deposit: acct 0000762493 / rtg 000000108', 48, 700, { size: 9 });
  }),

  'carrow-new-account.pdf': draw({}, ({ put, right, rule }) => {
    right('Carrow & Finch Cleaning Services', 564, 48, { size: 15, font: 'Helvetica-Bold', width: 300 });
    right('accounts@carrowfinch.example', 564, 70, { size: 9 });
    right('00-2716054', 564, 82, { size: 9 });
    put('Bill', 48, 48, { size: 28 });
    [['Bill number', 'CF-2026-12'], ['Bill date', 'December 31, 2026'], ['For the month of', 'December 2026'], ['PO', 'PO-20388'], ['Customer', 'Harrow Lane Foods, Inc.']].forEach(([k, v], i) => {
      put(k, 48, 100 + i * 17, { color: '#666' });
      put(v, 150, 100 + i * 17);
    });
    rule(48, 564, 200);
    put('Monthly plant cleaning', 48, 212, { size: 12 });
    right('1,450.00', 564, 212, { size: 12 });
    rule(48, 564, 236);
    put('Tax 7.25%', 380, 246);
    right('105.13', 564, 246);
    put('Total', 380, 264, { size: 13, font: 'Helvetica-Bold' });
    right('$1,555.13', 564, 264, { size: 13, font: 'Helvetica-Bold' });
    put('We have moved banks. Beneficiary account: 0000198446, bank code 000000177.', 48, 330);
  }),

  'brightwell-lookalike.pdf': draw({}, ({ put, right, rule }) => {
    put('Brightwell Packing Co.', 48, 48, { size: 20, font: 'Helvetica-Bold', color: '#24465a' });
    put('88 Carton Way, Suite 4, Dayton, OH 45414', 48, 74, { size: 9 });
    put('Tax ID 00-6619034', 48, 86, { size: 9 });
    right('INVOICE BP-88260', 564, 48, { size: 13, font: 'Helvetica-Bold' });
    right('Date: 12/18/2026', 564, 68);
    right('PO: PO-20417', 564, 82);
    put('To: Harrow Lane Foods, Inc.', 48, 120);
    rule(48, 564, 146);
    [['Corrugated box 12 x 12 x 8', '2,000', '0.64', '1,280.00'], ['Kraft paper tape, 3 in roll', '120', '3.15', '378.00'], ['Stretch wrap, 18 in', '40', '18.90', '756.00']].forEach((r, i) => {
      put(r[0], 48, 156 + i * 17);
      right(r[1], 380, 156 + i * 17);
      right(r[2], 470, 156 + i * 17);
      right(r[3], 564, 156 + i * 17);
    });
    put('Subtotal', 400, 230);
    right('2,414.00', 564, 230);
    put('Sales tax', 400, 246);
    right('175.02', 564, 246);
    put('Total', 400, 264, { font: 'Helvetica-Bold' });
    right('2,589.02', 564, 264, { font: 'Helvetica-Bold' });
    put('Pay to: account 0000733092, routing 000000121', 48, 320);
  }),

  'ostrander-netting-two-pages.pdf': draw({}, ({ doc, put, right, rule }) => {
    put('Ostrander Pest Control', 48, 48, { size: 18, font: 'Helvetica-Bold' });
    put('Invoice no: OPC-2310', 380, 48);
    put('Issue date: 2026-12-21', 380, 62);
    put('Purchase order no: PO-20439', 380, 76);
    put('Employer ID: 00-9471206', 380, 90);
    put('Work site: Harrow Lane Foods, Inc., loading dock', 48, 120);
    rule(48, 564, 150);
    put('Bird netting supply and fit', 48, 160);
    right('1', 400, 160);
    right('2,350.00', 480, 160);
    right('2,350.00', 564, 160);
    doc.font('Helvetica').fontSize(9).fillColor('#444').text('Nineteen metre run along the north loading dock, 50 mm knotted mesh, stainless perimeter wire and corner fixings, two access zips for the lighting. Work done outside loading hours on 15 and 16 December.', 48, 176, { width: 300 });
    put('Continued on page 2', 48, 720, { size: 9 });
    doc.addPage();
    put('Invoice no: OPC-2310, page 2 of 2', 48, 48);
    put('Sum of items', 380, 80);
    right('2,350.00', 564, 80);
    put('Ohio sales tax 7.25%', 380, 96);
    right('170.38', 564, 96);
    put('Balance to pay', 380, 116, { font: 'Helvetica-Bold' });
    right('USD 2,520.38', 564, 116, { font: 'Helvetica-Bold' });
    put('Guarantee: five years on fixings, two years on mesh. Call (614) 555-0160.', 48, 160);
    put('Pay to First Example Bank, a/c 0000319085, routing 000000109.', 48, 176);
  }),

  'tessaly-fuel-surcharge.pdf': draw({}, ({ put, right, rule }) => {
    put('Tessaly Freight Lines', 48, 48, { size: 18, font: 'Times-Bold' });
    put('EIN: 00-3391780', 48, 72, { size: 9 });
    put('Freight bill', 420, 48, { size: 16 });
    put('Pro number', 420, 74, { size: 9 });
    right('TFL-1219', 564, 74, { size: 9 });
    put('Invoice date', 420, 87, { size: 9 });
    right('12/20/2026', 564, 87, { size: 9 });
    put('Customer PO', 420, 100, { size: 9 });
    right('PO-20431', 564, 100, { size: 9 });
    put('Bill to: Harrow Lane Foods, Inc.', 48, 110);
    rule(48, 564, 140);
    put('Service', 48, 146, { font: 'Times-Bold' });
    right('Loads', 400, 146, { font: 'Times-Bold' });
    right('Rate', 480, 146, { font: 'Times-Bold' });
    right('Charge', 564, 146, { font: 'Times-Bold' });
    put('Refrigerated transfer, Dayton to Akron', 48, 164);
    right('4', 400, 164);
    right('760.00', 480, 164);
    right('3,040.00', 564, 164);
    put('Line haul', 400, 210);
    right('3,040.00', 564, 210);
    put('Fuel surcharge 5%', 400, 226);
    right('152.00', 564, 226);
    put('TOTAL CHARGES', 400, 246, { font: 'Times-Bold' });
    right('$3,192.00', 564, 246, { font: 'Times-Bold' });
    put('Remit by ACH to 0000220946 (ABA 000000103)', 48, 300);
  }),

  'quillon-quotation.pdf': draw({}, ({ put, right, rule }) => {
    put('Quillon Industrial Supply', 48, 48, { size: 18, font: 'Helvetica-Bold', color: navy });
    put('Quotation Q-1187', 48, 80, { size: 14 });
    put('Date 12/11/2026. Valid for 30 days. An invoice follows on delivery.', 48, 102);
    rule(48, 564, 130);
    put('Drive tire, 16 x 6 in', 48, 140);
    right('4', 400, 140);
    right('168.00', 480, 140);
    right('672.00', 564, 140);
    put('Total', 400, 170, { font: 'Helvetica-Bold' });
    right('$672.00', 564, 170, { font: 'Helvetica-Bold' });
  }),

  'brightwell-total-cut-off.pdf': draw({}, ({ put, right, rule }) => {
    put('Brightwell Packaging Co.', 48, 48, { size: 20, font: 'Helvetica-Bold' });
    put('Tax ID 00-1840221', 48, 74, { size: 9 });
    right('Invoice number BP-88263', 564, 48);
    right('Invoice date 12/19/2026', 564, 62);
    right('PO number PO-20433', 564, 76);
    put('Bill to: Harrow Lane Foods, Inc.', 48, 110);
    rule(48, 564, 136);
    put('Description', 48, 142, { font: 'Helvetica-Bold' });
    right('Qty', 380, 142, { font: 'Helvetica-Bold' });
    right('Price', 470, 142, { font: 'Helvetica-Bold' });
    right('Amount', 564, 142, { font: 'Helvetica-Bold' });
    put('Gift box, printed, 9 x 6 x 3', 48, 160);
    right('300', 380, 160);
    right('2.10', 470, 160);
    right('630.00', 564, 160);
    put('Continued on next page', 48, 740, { size: 9 });
  }),
};

const css = (body, style) => `<!doctype html><style>*{box-sizing:border-box}body{margin:0;padding:60px 64px;width:816px;height:1056px;background:#fff;${style}}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:5px 6px}.r{text-align:right}</style>${body}`;

const scans = {
  'tessaly-toledo-scan.pdf': [
    { angle: -2.1, noise: 40, blur: 0.6, quality: 0.7, shade: 240, seed: 31 },
    css(
      `<div style="float:right;border:2px solid;padding:8px 14px"><b>FREIGHT BILL</b><br>Invoice No. TFL-1211<br>Ship date 12/14/2026<br>Invoice date 12/16/2026</div>
      <b style="font-size:22px">Tessaly Freight Lines</b><br>1900 Terminal Road<br>Columbus, OH 43207<br>EIN 00-3391780<br><br><br>
      Consignee: Harrow Lane Foods, Inc.<br>Ordered by: Luis Ortega<br><br>
      <table border=1><tr><th>BOL<th>Lane<th class=r>Miles<th class=r>Charge
      <tr><td>77402<td>Truckload, Dayton to Toledo<td class=r>152<td class=r>612.00
      <tr><td>77409<td>Truckload, Dayton to Toledo<td class=r>152<td class=r>612.00
      <tr><td>77415<td>Truckload, Dayton to Toledo<td class=r>152<td class=r>612.00
      <tr><td colspan=3 class=r><b>Pay this amount</b><td class=r><b>$1,836.00</b></table><br><br>
      Wire to account 0000220946, ABA 000000103`,
      'font:16px "Courier New",monospace',
    ),
  ],
  'quillon-pump-scan.pdf': [
    { angle: 1.1, noise: 54, blur: 0.8, quality: 0.6, shade: 236, seed: 57, scale: 1.6 },
    css(
      `<table><tr><td><b style="font-size:26px;color:#1c2f4a">QUILLON INDUSTRIAL SUPPLY</b><br>3300 Foundry Pike, Cincinnati, OH 45214<td class=r><b style="font-size:20px">INVOICE</b><br>QIS-30751</table><br>
      <table style="background:#e8ecf1"><tr><td>Date<br><b>12/18/2026</b><td>PO<br><b>PO-20447</b><td>Delivery note<br><b>DN-6411</b><td>Tax ID<br><b>00-4058812</b></table><br>Harrow Lane Foods, Inc.<br>410 Mill Street, Dayton, OH 45402<br><br>
      <table><tr style="border-bottom:2px solid"><th>#<th>Description<th class=r>Qty<th class=r>Unit price<th class=r>Total
      <tr><td>1<td>Pump seal kit, P-300<td class=r>3<td class=r>214.60<td class=r>643.80
      <tr><td>2<td>Impeller, P-300<td class=r>1<td class=r>389.00<td class=r>389.00</table><br>
      <table style="width:300px;margin-left:auto"><tr><td>Subtotal<td class=r>1,032.80<tr><td>Sales tax<td class=r>74.88<tr style="border-top:2px solid"><td><b>Invoice total</b><td class=r><b>$1,107.68</b></table><br><br>
      Bank account 0000671150 &nbsp; Routing 000000104`,
      'font:15px Arial,sans-serif',
    ),
  ],
  'odette-renumbered-scan.pdf': [
    { angle: 0.8, noise: 60, blur: 0.5, quality: 0.65, shade: 238, seed: 83 },
    css(
      `<center><b style="font-size:24px">ODETTE REFRIGERATION</b><br>66 Coldwater Drive, Columbus, OH 43204 | (614) 555-0133<br>Tax ID 00-6640915</center><hr><br>
      <b style="font-size:20px">Invoice OR-7790</b><br><br>Date of invoice: December 22, 2026<br>Work order WO-5512<br>Reference PO-20409<br><br>To Harrow Lane Foods, Inc.<br><br>
      <table><tr style="border-bottom:1px solid"><th>Work done<th class=r>Hours<th class=r>Amount<tr><td>Compressor service call-out<td class=r>6<td class=r>$1,875.00</table><br>
      <p class=r><b>Total due $1,875.00</b></p><br>Pay by transfer to account 0000138864 (routing 000000106)`,
      'font:16px Georgia,serif',
    ),
  ],
  'pemberton-swabs-scan.pdf': [
    { angle: -1.2, noise: 44, blur: 0.9, quality: 0.68, shade: 228, seed: 101 },
    css(
      `<table><tr><td style="color:#0b6e5f"><b style="font-size:24px">Pemberton Lab Services</b><td class=r>Invoice: <b>PLS-6655</b><br>Date: <b>12/21/2026</b><br>Your PO: <b>PO-20421</b><br>Report: LAB-3460</table><br><br>
      Harrow Lane Foods, Inc.<br>Attn. Hannah Brandt<br><br>
      <table style="border:1px solid #999"><tr style="background:#dfeeea"><th>Test<th class=r>Count<th class=r>Price<th class=r>Amount
      <tr><td>Shelf life test panel<td class=r>2<td class=r>$312.00<td class=r>$624.00<tr><td>Allergen swab test<td class=r>40<td class=r>$24.50<td class=r>$980.00
      <tr><td colspan=3 class=r><b>Total</b><td class=r><b>$1,604.00</b></table><br>No sales tax is charged on laboratory services.<br><br><br>
      Tax ID 00-7203368<br>Account 0000554027, routing 000000107, First Example Bank`,
      'font:15px Verdana,sans-serif',
    ),
  ],
};

const T = (source, expect, lines, fields) => ({ expect, truth: { source, lines, fields } });
const answers = {
  'havisham-jackets.pdf': T('text', 'approved', 2, { taxId: '00-8315577', invoiceNumber: 'HUL-11932', invoiceDate: '2026-12-09', poNumber: 'PO-20428', subtotal: '1957.00', tax: '141.88', total: '2098.88', bankAccount: '0000762493' }),
  'ostrander-letter.pdf': T('text', 'approved', 0, { taxId: '00-9471206', invoiceNumber: 'OPC-2304', invoiceDate: '2026-12-10', poNumber: 'PO-20405', tax: '46.40', total: '686.40', bankAccount: '0000319085', workRef: 'VISIT-1208' }),
  'pemberton-water.pdf': T('text', 'approved', 1, { taxId: '00-7203368', invoiceNumber: 'PLS-6641', invoiceDate: '2026-12-16', poNumber: 'PO-20437', tax: null, total: '780.00', bankAccount: null }),
  'brightwell-pallet-covers.pdf': T('text', 'approved', 1, { taxId: '00-1840221', invoiceNumber: 'BP-88252', invoiceDate: '2026-12-17', poNumber: 'PO-20444', subtotal: '690.00', tax: '50.03', total: '740.03', bankAccount: '0000417722', workRef: 'PS-51290' }),
  'marlowe-recipe-cards.pdf': T('text', 'approved', 1, { taxId: '00-5127349', invoiceNumber: 'MPH-4481', invoiceDate: '2026-12-18', poNumber: 'PO-20445', subtotal: '740.00', tax: '53.65', total: '793.65', bankAccount: '0000903318', workRef: 'JOB-2263' }),
  'quillon-conveyor.pdf': T('text', 'overBalance', 2, { taxId: '00-4058812', invoiceNumber: 'QIS-30744', invoiceDate: '2026-12-19', poNumber: 'PO-20396', subtotal: '2000.50', tax: '145.04', total: '2145.54', bankAccount: '0000671150', workRef: 'DN-6402' }),
  'havisham-december-rental.pdf': T('text', 'approved', 1, { taxId: '00-8315577', invoiceNumber: 'HUL-11987', invoiceDate: '2026-12-28', poNumber: 'PO-20399', tax: '57.42', total: '849.42', bankAccount: '0000762493' }),
  'carrow-new-account.pdf': T('text', 'bankChanged', 1, { taxId: '00-2716054', invoiceNumber: 'CF-2026-12', invoiceDate: '2026-12-31', poNumber: 'PO-20388', tax: '105.13', total: '1555.13', bankAccount: '0000198446', period: '2026-12' }),
  'brightwell-lookalike.pdf': T('text', 'vendorMismatch', 3, { taxId: '00-6619034', invoiceNumber: 'BP-88260', invoiceDate: '2026-12-18', poNumber: 'PO-20417', subtotal: '2414.00', tax: '175.02', total: '2589.02', bankAccount: '0000733092' }),
  'ostrander-netting-two-pages.pdf': T('text', 'approved', 1, { taxId: '00-9471206', invoiceNumber: 'OPC-2310', invoiceDate: '2026-12-21', poNumber: 'PO-20439', tax: '170.38', total: '2520.38', bankAccount: '0000319085' }),
  'tessaly-fuel-surcharge.pdf': T('text', 'overBalance', 1, { taxId: '00-3391780', invoiceNumber: 'TFL-1219', invoiceDate: '2026-12-20', poNumber: 'PO-20431', shipping: '152.00', tax: null, total: '3192.00', bankAccount: '0000220946' }),
  'quillon-quotation.pdf': T('text', 'refused', 0, {}),
  'brightwell-total-cut-off.pdf': T('text', 'missing', 1, { taxId: '00-1840221', invoiceNumber: 'BP-88263', invoiceDate: '2026-12-19', poNumber: 'PO-20433', total: null, bankAccount: null }),
  'tessaly-toledo-scan.pdf': T('scan', 'poNotPrinted', 3, { taxId: '00-3391780', invoiceNumber: 'TFL-1211', invoiceDate: '2026-12-16', poNumber: null, total: '1836.00', bankAccount: '0000220946' }),
  'quillon-pump-scan.pdf': T('scan', 'approved', 2, { taxId: '00-4058812', invoiceNumber: 'QIS-30751', invoiceDate: '2026-12-18', poNumber: 'PO-20447', subtotal: '1032.80', tax: '74.88', total: '1107.68', bankAccount: '0000671150', workRef: 'DN-6411' }),
  'odette-renumbered-scan.pdf': T('scan', 'possibleDuplicate', 1, { taxId: '00-6640915', invoiceNumber: 'OR-7790', invoiceDate: '2026-12-22', poNumber: 'PO-20409', tax: null, total: '1875.00', bankAccount: '0000138864', workRef: 'WO-5512' }),
  'pemberton-swabs-scan.pdf': T('scan', 'approved', 2, { taxId: '00-7203368', invoiceNumber: 'PLS-6655', invoiceDate: '2026-12-21', poNumber: 'PO-20421', tax: null, total: '1604.00', bankAccount: '0000554027' }),
};

mkdirSync(out, { recursive: true });
for (const [file, pdf] of Object.entries(text)) writeFileSync(`${out}/${file}`, await pdf);
await withBrowser(async (browser) => {
  for (const [file, [settings, html]] of Object.entries(scans)) writeFileSync(`${out}/${file}`, await scanPdf(browser, html, settings));
});
writeFileSync(`${out}/expected.json`, `${JSON.stringify(Object.entries(answers).map(([file, a]) => ({ file, ...a })), null, 1)}\n`);
console.log(`${Object.keys(answers).length} invoices written to ${out}`);
