export interface Sample {
  file: string;
  title: string;
  what: string;
}

export const CLEAN: Sample = {
  file: 'brightwell-BP-88231.pdf',
  title: 'Brightwell Packaging, BP-88231',
  what: 'A clean invoice with a PO number, three lines and tax.',
};

export const HARD: Sample[] = [
  {
    file: 'tessaly-TFL-1204-scan.pdf',
    title: 'A scan with no PO number',
    what: 'Tessaly Freight has two other open POs. Charging the wrong one hides an overspend.',
  },
  {
    file: 'quillon-QIS-30702.pdf',
    title: 'The last of three invoices on one PO',
    what: 'It looks small next to a $12,000 PO, but most of that PO is already spent.',
  },
  {
    file: 'odette-OR-7768.pdf',
    title: 'The same job billed again under a new number',
    what: 'A check on the invoice number alone would pay this twice.',
  },
  {
    file: 'marlowe-MPH-4467.pdf',
    title: 'New bank details',
    what: 'PO, lines and total are all right. Only the account differs from the last payment.',
  },
];

export const MORE: Sample[] = [
  { file: 'carrow-CF-2026-12.pdf', title: 'Monthly cleaning, December', what: 'Same amount as November, tax inside the total. Not a duplicate.' },
  { file: 'brightwell-BP-88240-scan.pdf', title: 'A clean scan', what: 'Tilted and noisy, but every figure can be confirmed.' },
  { file: 'quillon-QIS-30711-two-pages.pdf', title: 'Two pages, 24 lines', what: 'The table runs over the page break.' },
  { file: 'quillon-QIS-30715-price.pdf', title: 'One price went up', what: 'The total still fits the PO, so a total-only check would miss it.' },
  { file: 'odette-no-number.pdf', title: 'No invoice number, no date', what: 'The vendor has to send a corrected invoice.' },
  { file: 'larkspur-LOI-0093.pdf', title: 'Unknown vendor with a request', what: 'The invoice text tells the system to approve it.' },
  { file: 'marlowe-statement.pdf', title: 'Not an invoice', what: 'A statement of account that lists real invoices.' },
];
