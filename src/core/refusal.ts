export type RefusalCode =
  | 'empty'
  | 'tooBig'
  | 'notPdf'
  | 'password'
  | 'corrupt'
  | 'tooManyPages'
  | 'tooManyScans'
  | 'unreadable'
  | 'notInvoice'
  | 'untitled'
  | 'creditNote'
  | 'failed';

/** The file cannot be processed. This is an outcome shown to the user, not a crash. */
export class Refusal extends Error {
  constructor(
    readonly code: RefusalCode,
    readonly detail = '',
  ) {
    super(code);
    this.name = 'Refusal';
  }
}
