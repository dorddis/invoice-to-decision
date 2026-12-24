import Decimal from 'decimal.js';

/** Amounts travel as strings ("1450.00") and are only ever added or compared as Decimal, never as floats. */
export const D = (value: Decimal.Value) => new Decimal(value);

export const toCents = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export const plain = (value: Decimal) => toCents(value).toFixed(2);

export function usd(value: Decimal.Value): string {
  const d = toCents(D(value));
  const text = d.abs().toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${d.isNegative() && !d.isZero() ? '-' : ''}$${text}`;
}

export const inCurrency = (value: Decimal.Value, currency: string) => (currency === 'USD' ? usd(value) : `${currency} ${usd(value).replace('$', '')}`);

const US = /^\d{1,3}(,\d{3})+(\.\d{1,4})?$|^\d+(\.\d{1,4})?$/;
const EURO = /^\d{1,3}(\.\d{3})+,\d{2}$|^\d+,\d{2}$/;

export interface Amount {
  value: Decimal;
  /** Written with decimals or a currency sign, so it is money and not a plain count. */
  isMoney: boolean;
}

/** Reads "$1,450.00", "1.450,00", "(25.00)" or "485". Returns null for anything that is not one number. */
export function parseAmount(raw: string): Amount | null {
  let text = raw.trim().replace(/[;:|]+$/, '').replace(/(?<=\d)[.,]$/, '');
  const negative = /^\(.*\)$|^-|-$|^[$€£₹]-/.test(text);
  text = text.replace(/^\(|\)$|^-|-$/g, '');
  const symbol = /^(US|CA|A)?[$€£₹]|^S(?=\d)/.exec(text);
  text = text.slice(symbol?.[0].length ?? 0).replace(/^-/, '');
  // OCR sometimes reads a comma as a point: 2.910.00
  if (/^\d{1,3}[.,]\d{3}[.,]\d{2}$/.test(text)) text = text.replace(/[.,]/g, '').replace(/(\d{2})$/, '.$1');
  else if (EURO.test(text)) text = text.replace(/\./g, '').replace(',', '.');
  else if (US.test(text)) text = text.replace(/,/g, '');
  else return null;
  const value = D(text);
  return { value: negative ? value.negated() : value, isMoney: Boolean(symbol) || /[.]\d{2}$/.test(text) };
}
