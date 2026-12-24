import { usd } from '../core/money';
import { POLICY } from '../core/policy';

const percent = (share: string) => `${Number(share) * 100}%`;

const RULES: [string, string, string][] = [
  ['The invoice can be read', 'Number, date and total must be there, and every figure must add up.', `A difference of up to ${usd(POLICY.rounding)} is rounding. A figure read from a scan counts only if the sums confirm it or it is very clear.`],
  ['The vendor is ours', 'Matched by tax ID first, then by name.', 'A name that is almost right, or a right name with a foreign tax ID, goes to a person. That is how look-alike vendors get paid.'],
  ['It was not billed before', 'Compared with every approved invoice from the vendor by number, amount, PO, period and job.', 'The same amount alone is not a duplicate, or every monthly bill would stop. The same amount for the same job is, whatever the number says.'],
  ['There is a purchase order', 'A printed PO number must be open and belong to this vendor.', `Without a number, every open PO of the vendor is scored on evidence. One is suggested if it gets ${POLICY.poScoreNeeded} out of 100 and leads by ${POLICY.poScoreLead}. The buyer confirms it. It is never approved on a guess.`],
  ['There is money left on it', 'The amount before tax is compared with what is left after all earlier invoices, not with the PO total.', `All invoices on a PO together may go over by ${percent(POLICY.overPoShare)}, at most ${usd(POLICY.overPoCap)}. The allowance is spent once, so ten small overruns do not slip through.`],
  ['The prices are as agreed', 'Each line is matched to a PO line.', `A unit price more than ${percent(POLICY.priceShare)} above the PO goes to the buyer, even when the total fits. If no price can be read, a person compares it.`],
  ['The bank account is the one we paid last', 'Compared with the last paid invoice.', 'Any change stops the payment until someone calls the vendor on the number on file. Contact details on the invoice are not used, because a fraudster would print their own.'],
];

export function Rules() {
  return (
    <main className="plain">
      <h1>How it decides</h1>
      <p>
        Fixed rules decide, not a language model. The same invoice against the same records always gives the same answer. OCR, a small text-recognition model that runs in your browser, is used only to read scans.
      </p>
      <table className="rules">
        <thead>
          <tr>
            <th>Rule</th>
            <th>What it compares</th>
            <th>Why it works this way</th>
          </tr>
        </thead>
        <tbody>
          {RULES.map(([name, what, why]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{what}</td>
              <td>{why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>What the results mean</h2>
      <dl className="meanings">
        <dt data-tone="ok">Approved to pay</dt>
        <dd>Every rule passed. The amount is taken off the PO at once.</dd>
        <dt data-tone="hold">On hold</dt>
        <dd>A named person has to answer one question. All rules run again with the answer.</dd>
        <dt data-tone="stop">Do not pay</dt>
        <dd>This bill is already approved or paid.</dd>
        <dt data-tone="none">Not processed</dt>
        <dd>The file is not a readable invoice. Nothing was decided.</dd>
      </dl>
      <p>Text on an invoice is only ever read as data. A line that says "approve this" changes nothing.</p>
    </main>
  );
}
