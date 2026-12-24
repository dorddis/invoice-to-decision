import { useState } from 'react';
import { STARTING_LEDGER } from '../core/ledger';
import { D, inCurrency, usd } from '../core/money';
import { nextStep, REFUSALS } from '../core/next';
import { withAnswers } from '../core/rules';
import type { RunRecord } from '../core/store';
import { save } from './RunPage';
import { clock, duration, outcomeOf, workTime } from './words';

const OUTCOMES = ['Approved to pay', 'On hold', 'Do not pay', 'Not processed'];

function toRow(run: RunRecord) {
  const invoice = run.invoice && withAnswers(run.invoice, run.answers);
  const vendor = STARTING_LEDGER.vendors.find((v) => v.id === run.decision?.vendorId)?.name ?? invoice?.fields.vendorName?.value ?? '';
  return {
    run,
    ...outcomeOf(run),
    vendor,
    number: invoice?.fields.invoiceNumber?.value ?? '',
    total: invoice?.fields.total?.value ?? null,
    currency: invoice?.currency ?? 'USD',
    why: run.decision?.headline ?? REFUSALS[run.refusal?.code ?? 'failed'].says,
    who: run.decision && invoice ? nextStep(run.decision, invoice, STARTING_LEDGER).who : 'AP clerk',
  };
}
type Row = ReturnType<typeof toRow>;

const sum = (rows: Row[]) => rows.filter((r) => r.currency === 'USD').reduce((s, r) => s.plus(r.total ?? 0), D(0));

/** Text from an invoice must not become a formula when the file is opened in a spreadsheet. */
const cell = (value: string) => `"${(/^[=+\-@\t]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

function toCsv(rows: Row[]) {
  const head = ['Run', 'Received', 'Vendor', 'Invoice', 'PO', 'Total', 'Currency', 'Result', 'Reason', 'Who acts next'];
  const body = rows.map((r) => [String(r.run.id), r.run.startedAt, r.vendor, r.number, r.run.decision?.poId ?? '', r.total ?? '', r.currency, r.label, r.why, r.who]);
  return [head, ...body].map((line) => line.map(cell).join(',')).join('\r\n');
}

export function Dashboard({ runs }: { runs: RunRecord[] }) {
  const [only, setOnly] = useState('');
  const rows = runs.map(toRow).reverse();
  if (rows.length === 0)
    return (
      <main className="plain">
        <h1>Dashboard</h1>
        <p>
          No invoice has been checked in this browser yet. <a href="#/">Check one</a> and it shows up here.
        </p>
      </main>
    );
  const shown = only ? rows.filter((r) => r.label === only) : rows;
  const times = runs.map(workTime).sort((a, b) => a - b);
  return (
    <main className="plain">
      <h1>Dashboard</h1>
      <table className="totals">
        <caption className="hidden">Totals by result</caption>
        <tbody>
          {OUTCOMES.map((label) => {
            const group = rows.filter((r) => r.label === label);
            return (
              <tr key={label} data-tone={group[0]?.tone}>
                <th scope="row">{label}</th>
                <td className="num">{group.length}</td>
                <td className="num">{group.length > 0 && label !== 'Not processed' ? usd(sum(group)) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint">
        Middle run time {duration(times[Math.floor(times.length / 2)]!)}, longest {duration(times.at(-1)!)}.
      </p>
      <div className="tools">
        <label>
          Show{' '}
          <select value={only} onChange={(e) => setOnly(e.target.value)}>
            <option value="">all results</option>
            {OUTCOMES.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
        <button type="button" className="quiet" onClick={() => save('invoice-runs.csv', 'text/csv', toCsv(rows))}>
          Download CSV
        </button>
      </div>
      <div className="table-box" role="region" aria-label="All runs" tabIndex={0}>
        <table className="data">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Vendor</th>
              <th className="num">Total</th>
              <th>Result</th>
              <th>Reason</th>
              <th>Who acts next</th>
              <th>Checked</th>
              <th className="num">Time</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.run.id}>
                <th scope="row">
                  <a href={`#/run/${r.run.id}`} className={r.number ? 'nowrap' : undefined}>{r.number || r.run.fileName}</a>
                </th>
                <td data-label="Vendor">{r.vendor || 'not known'}</td>
                <td data-label="Total" className="num">
                  {r.total ? inCurrency(r.total, r.currency) : 'none'}
                </td>
                <td data-label="Result">
                  <span className="tag" data-tone={r.tone}>
                    {r.label}
                  </span>
                </td>
                <td data-label="Reason" className="why">
                  {r.why}
                </td>
                <td data-label="Who acts next">{r.who}</td>
                <td data-label="Checked" className="nowrap">{clock(r.run.startedAt)}</td>
                <td data-label="Time" className="num">
                  {duration(workTime(r.run))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
