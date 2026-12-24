import { useState, type FormEvent } from 'react';
import { STARTING_LEDGER } from '../core/ledger';
import { D, usd } from '../core/money';
import { answerForm, nextStep, REFUSALS } from '../core/next';
import type { Answer, Decision as Result } from '../core/rules';
import type { RunRecord } from '../core/store';
import type { FieldKey, Invoice } from '../core/types';
import { fieldLabel } from './Fields';
import { outcomeOf } from './words';

interface Props {
  run: RunRecord;
  /** The invoice with a person's confirmed values in it. */
  invoice: Invoice | null;
  onAnswer: (answer: Answer) => Promise<void>;
}

export function DecisionPanel({ run, invoice, onAnswer }: Props) {
  const { label, tone } = outcomeOf(run);
  if (run.refusal || !run.decision || !invoice) {
    const { code, detail } = run.refusal ?? { code: 'failed' as const, detail: '' };
    const { says, needs } = REFUSALS[code];
    return (
      <section className="decision" data-tone={tone} aria-labelledby="outcome">
        <h1 id="outcome">{label}</h1>
        <p className="headline">
          {says}
          {code === 'notInvoice' && detail && ` The heading says "${detail}".`}
        </p>
        <Step who="AP clerk" needs={needs} />
      </section>
    );
  }
  const { decision } = run;
  const step = nextStep(decision, invoice, STARTING_LEDGER);
  const others = decision.otherReasons.map((r) => decision.checks.find((c) => c.reason === r)!);
  return (
    <section className="decision" data-tone={tone} aria-labelledby="outcome">
      <h1 id="outcome">{label}</h1>
      <p className="headline">{decision.headline}</p>
      {decision.balance && decision.net && ['approved', 'overBalance'].includes(decision.reason ?? 'approved') && <BalanceBar decision={decision} taxShown={Boolean(invoice.fields.tax)} />}
      {decision.reason === 'poNotPrinted' && <Evidence decision={decision} />}
      <Step who={step.who} needs={step.needs} />
      {decision.outcome === 'hold' && others.length > 0 && (
        <div className="others">
          <h2>Also to settle</h2>
          <ul>
            {others.map((c) => (
              <li key={c.rule}>{c.says}</li>
            ))}
          </ul>
        </div>
      )}
      {decision.outcome === 'hold' && <AnswerPanel key={`${run.id}-${run.answers.length}`} run={run} decision={decision} invoice={invoice} onAnswer={onAnswer} />}
      {step.draft && <DraftMessage key={step.draft.body} draft={step.draft} />}
    </section>
  );
}

const Step = ({ who, needs }: { who: string; needs: string }) => (
  <dl className="step">
    <div>
      <dt>Who acts next</dt>
      <dd>{who}</dd>
    </div>
    <div>
      <dt>What is needed</dt>
      <dd>{needs}</dd>
    </div>
  </dl>
);

function BalanceBar({ decision, taxShown }: { decision: Result; taxShown: boolean }) {
  const value = D(decision.balance!.value);
  const before = D(decision.balance!.before);
  const net = D(decision.net!);
  const after = before.plus(net);
  const over = after.minus(value);
  const widest = after.gt(value) ? after : value;
  const share = (amount: typeof value) => `${amount.div(widest).times(100).toFixed(2)}%`;
  const fits = over.lte(0) ? net : net.minus(over);
  return (
    <figure className="balance">
      <div className="bar" aria-hidden="true">
        <i className="before" style={{ width: share(before) }} />
        <i className="now" style={{ width: share(fits) }} />
        {over.gt(0) && <i className="over" style={{ width: share(over) }} />}
      </div>
      <figcaption>
        <span className="k-before">{usd(before)} invoiced earlier</span>
        <span className="k-now">{usd(net)} this invoice{taxShown && ', before tax'}</span>
        {over.gt(0) && <span className="k-over">{usd(over)} of it over the PO</span>}
        <span>
          {decision.poId} is worth {usd(value)}
        </span>
      </figcaption>
    </figure>
  );
}

function Evidence({ decision }: { decision: Result }) {
  const [best, ...rest] = decision.candidates;
  return (
    <div className="evidence">
      <h2>
        Why {best!.poId} fits: {best!.score} out of 100
      </h2>
      <ul>
        {best!.evidence.map((e) => (
          <li key={e.label} data-found={e.found}>
            {e.label}
            <span>
              {e.found ? '+' : '0 of '}
              {e.points}
            </span>
          </li>
        ))}
      </ul>
      {rest.length > 0 && <p className="hint">Other open POs for this vendor: {rest.map((c) => `${c.poId} (${c.score})`).join(', ')}.</p>}
    </div>
  );
}

function AnswerPanel({ run, decision, invoice, onAnswer }: { run: RunRecord; decision: Result; invoice: Invoice; onAnswer: Props['onAnswer'] }) {
  const form = answerForm(decision, invoice, STARTING_LEDGER);
  const [error, setError] = useState('');
  if (!form) return null;
  const check = decision.checks.find((c) => c.reason === decision.reason)!;
  const orders = STARTING_LEDGER.orders.filter((o) => o.vendorId === decision.vendorId && o.status === 'open');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const fields: Partial<Record<FieldKey, string>> = {};
    for (const key of form!.fields) {
      const value = key === 'total' ? text(key).replace(/[$,\s]/g, '') : text(key);
      if (key === 'total' && !/^\d+(\.\d{2})?$/.test(value)) return setError('Type the total as a number, for example 1450.00.');
      fields[key] = value;
    }
    setError('');
    await onAnswer({
      reason: decision.reason!,
      by: text('by'),
      note: text('note'),
      ...(form!.fields.length > 0 && { fields }),
      ...(form!.choosePo && { poId: text('po') }),
      ...(check.figure && { accepted: check.figure }),
    });
  }

  return (
    <form className="answer" onSubmit={submit}>
      <h2>{form.question}</h2>
      {form.fields.map((key) => (
        <label key={key}>
          {fieldLabel(key)}
          <input name={key} type={key === 'invoiceDate' ? 'date' : 'text'} defaultValue={invoice.fields[key]?.value ?? ''} required autoComplete="off" />
        </label>
      ))}
      {form.choosePo && (
        <label>
          Purchase order
          <select name="po" defaultValue={decision.poId ?? ''} required>
            <option value="" disabled>
              Choose a PO
            </option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.id}, {o.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="pair">
        <label>
          Your name
          <input name="by" required autoComplete="off" />
        </label>
        <label>
          How you know
          <input name="note" required placeholder={form.notePlaceholder} autoComplete="off" />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <button type="submit">{form.button}</button>
      <p className="hint">Every rule runs again with your answer. It settles this point only and is kept with run {run.id}.</p>
    </form>
  );
}

function DraftMessage({ draft }: { draft: { to: string; subject: string; body: string } }) {
  const [copied, setCopied] = useState(false);
  return (
    <details className="draft">
      <summary>Draft message, ready to copy. Nothing is sent.</summary>
      <p>
        To: {draft.to}
        <br />
        Subject: {draft.subject}
      </p>
      <pre>{draft.body}</pre>
      <button
        type="button"
        className="quiet"
        onClick={() => void navigator.clipboard.writeText(`To: ${draft.to}\nSubject: ${draft.subject}\n\n${draft.body}`).then(() => setCopied(true))}
      >
        {copied ? 'Copied' : 'Copy message'}
      </button>
    </details>
  );
}
