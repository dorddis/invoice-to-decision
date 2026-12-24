/** Position on a page in PDF points, origin top left, after the page has been straightened. */
export interface Box {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One word with its place on the page. The text layer and OCR both produce this. */
export interface Word extends Box {
  text: string;
  /** 0 to 100. Words from a text layer are always 100. */
  conf: number;
}

export interface Page {
  page: number;
  width: number;
  height: number;
  source: 'text' | 'scan';
  /** Degrees the page image was turned to make it straight. */
  angle: number;
  words: Word[];
}

export type FieldKey =
  | 'vendorName'
  | 'taxId'
  | 'invoiceNumber'
  | 'invoiceDate'
  | 'dueDate'
  | 'poNumber'
  | 'period'
  | 'workRef'
  | 'subtotal'
  | 'discount'
  | 'shipping'
  | 'tax'
  | 'total'
  | 'bankAccount'
  | 'email';

export interface Field {
  value: string;
  /** Text exactly as it stands on the page. */
  raw: string;
  boxes: Box[];
  sure: boolean;
  /** Why this value was chosen, or why it is doubtful. */
  how: string;
  /** A person typed or confirmed this value. */
  confirmedBy?: string;
}

export interface Line {
  description: string;
  quantity: string | null;
  unitPrice: string | null;
  amount: string;
  boxes: Box[];
}

export interface Invoice {
  fields: Partial<Record<FieldKey, Field>>;
  lines: Line[];
  currency: string;
  /** Tax is inside the line prices, not added after them. */
  taxIncluded: boolean;
  source: 'text' | 'scan';
  pageCount: number;
  /** Amounts on the page larger than the total. They mean the total may be the wrong number. */
  largerAmounts: string[];
  /** Different invoice numbers found on different pages. */
  otherNumbers: string[];
  /** Everything read from the file, row by row. */
  text: string;
}
