import { longDate, longPeriod } from '../core/dates';
import { inCurrency, usd } from '../core/money';
import type { FieldKey, Invoice } from '../core/types';

const LABELS: Record<FieldKey, string> = {
  vendorName: 'Vendor',
  taxId: 'Tax ID',
  invoiceNumber: 'Invoice number',
  invoiceDate: 'Invoice date',
  dueDate: 'Due date',
  poNumber: 'PO number',
  period: 'Period',
  workRef: 'Job or delivery',
  subtotal: 'Subtotal',
  discount: 'Discount',
  shipping: 'Shipping',
  tax: 'Tax',
  total: 'Total',
  bankAccount: 'Bank account',
  email: 'Email',
};
const ALWAYS: FieldKey[] = ['vendorName', 'taxId', 'invoiceNumber', 'invoiceDate', 'poNumber', 'total', 'bankAccount'];
const MONEY: FieldKey[] = ['subtotal', 'discount', 'shipping', 'tax', 'total'];

export const fieldLabel = (key: FieldKey) => LABELS[key];

function display(key: FieldKey, value: string, currency: string) {
  if (MONEY.includes(key)) return inCurrency(value, currency);
  if (key === 'invoiceDate' || key === 'dueDate') return longDate(value);
  if (key === 'period') return longPeriod(value);
  return value;
}

interface Props {
  invoice: Invoice;
  marked: FieldKey[];
  onPick: (key: FieldKey) => void;
}

export function Fields({ invoice, marked, onPick }: Props) {
  const keys = (Object.keys(LABELS) as FieldKey[]).filter((k) => invoice.fields[k] || ALWAYS.includes(k));
  return (
    <section className="block">
      <h2>What was read</h2>
      <p className="hint">Select a value to see where it stands on the page.</p>
      <ul className="fields">
        {keys.map((key) => {
          const field = invoice.fields[key];
          if (!field)
            return (
              <li key={key} className="field missing">
                <span>{LABELS[key]}</span>
                <span>not on the page</span>
              </li>
            );
          return (
            <li key={key}>
              <button type="button" className="field" aria-pressed={marked.includes(key)} onClick={() => onPick(key)}>
                <span>{LABELS[key]}</span>
                <span>
                  <b>{display(key, field.value, invoice.currency)}</b>
                  {!field.sure && <em className="doubt">doubtful</em>}
                  <small>{field.how}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {invoice.lines.length > 0 && (
        <details>
          <summary>
            {invoice.lines.length} item line{invoice.lines.length > 1 ? 's' : ''}
          </summary>
          <table className="lines">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Quantity</th>
                <th className="num">Price</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l, i) => (
                <tr key={i}>
                  <td>{l.description}</td>
                  <td className="num">{l.quantity ?? ''}</td>
                  <td className="num">{l.unitPrice ?? ''}</td>
                  <td className="num">{usd(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
