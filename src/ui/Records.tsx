import { longDate, longPeriod } from '../core/dates';
import { invoicedOn, orderValue } from '../core/ledger';
import { usd } from '../core/money';
import { ledgerFrom, type RunRecord } from '../core/store';

export function Records({ runs }: { runs: RunRecord[] }) {
  const ledger = ledgerFrom(runs);
  const vendorName = (id: string) => ledger.vendors.find((v) => v.id === id)!.name;
  return (
    <main className="plain">
      <h1>Vendors and POs</h1>
      <p>
        This is what each invoice is checked against. It stands in for your purchasing system. The buyer is Harrow Lane Foods, a made-up company, and so are all vendors, tax IDs, phone numbers and accounts.
      </p>
      <h2>Purchase orders</h2>
      <div className="table-box" role="region" aria-label="Purchase orders" tabIndex={0}>
        <table className="data">
          <thead>
            <tr>
              <th>PO</th>
              <th>Vendor</th>
              <th>For</th>
              <th>Buyer</th>
              <th className="num">Value</th>
              <th className="num">Invoiced</th>
              <th className="num">Left</th>
            </tr>
          </thead>
          <tbody>
            {ledger.orders.map((po) => {
              const value = orderValue(po);
              const used = invoicedOn(ledger, po.id);
              return (
                <tr key={po.id}>
                  <th scope="row">{po.id}</th>
                  <td data-label="Vendor">{vendorName(po.vendorId)}</td>
                  <td data-label="For">{po.title}</td>
                  <td data-label="Buyer">{po.buyer}</td>
                  <td data-label="Value" className="num">
                    {usd(value)}
                  </td>
                  <td data-label="Invoiced" className="num">
                    {usd(used)}
                  </td>
                  <td data-label="Left" className="num">
                    {po.status === 'open' ? usd(value.minus(used)) : 'closed'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2>Invoices already approved or paid</h2>
      <p className="hint">The paid ones came with the demo. The approved ones are your runs.</p>
      <div className="table-box" role="region" aria-label="Approved invoices" tabIndex={0}>
        <table className="data">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Vendor</th>
              <th>Date</th>
              <th>PO</th>
              <th>Period or job</th>
              <th className="num">Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {[...ledger.approved].reverse().map((i) => (
              <tr key={`${i.vendorId}${i.number}`}>
                <th scope="row">{i.number}</th>
                <td data-label="Vendor">{vendorName(i.vendorId)}</td>
                <td data-label="Date">{longDate(i.date)}</td>
                <td data-label="PO">{i.poId}</td>
                <td data-label="Period or job">{i.period ? longPeriod(i.period) : i.workRef || 'none'}</td>
                <td data-label="Total" className="num">
                  {usd(i.total)}
                </td>
                <td data-label="Status">{i.runId ? <a href={`#/run/${i.runId}`}>approved in run {i.runId}</a> : `paid ${longDate(i.paidOn)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Vendors</h2>
      <div className="table-box" role="region" aria-label="Vendors" tabIndex={0}>
        <table className="data">
          <thead>
            <tr>
              <th>Vendor</th>
              <th>Tax ID</th>
              <th>Status</th>
              <th>Account on file</th>
              <th>Contact on file</th>
            </tr>
          </thead>
          <tbody>
            {ledger.vendors.map((v) => (
              <tr key={v.id}>
                <th scope="row">{v.name}</th>
                <td data-label="Tax ID">{v.taxId}</td>
                <td data-label="Status">{v.status}</td>
                <td data-label="Account on file">ends {v.bankAccount.slice(-4)}</td>
                <td data-label="Contact on file">
                  {v.contact}, {v.phone}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
