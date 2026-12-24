# Invoice to decision

Upload a vendor invoice as a PDF. The app reads it, checks it against your purchase orders and past invoices, and gives one answer: pay it, hold it, or do not pay it. It shows the reason, the numbers behind it, and who has to act next.

**Open it: https://dorddis.github.io/invoice-to-decision/**

It is a working demo for a made-up company, Harrow Lane Foods. All vendors, people and bank details are invented.

## The problem

Someone in accounts payable (AP) opens each invoice, types in the details, looks for the purchase order, compares the amounts, checks whether it was paid before and decides. Most invoices are fine. The costly ones look fine too: the last bill on a purchase order that is already used up, the same job billed twice, a changed bank account.

This app does the checking for every invoice and stops only where a person has to decide. It asks that person one clear question.

## What happens to an invoice

1. **Open the file.** A damaged, locked or empty file is refused with the reason.
2. **Read the pages.** Real text is read directly. A scan is straightened and read with OCR (text recognition).
3. **Find the details.** Number, date, purchase order (PO), lines, tax, total, bank account. Each value keeps its place on the page, so you can see where it came from.
4. **Check the reading.** Nothing missing, nothing doubtful, and the figures add up.
5. **Check the vendor.** On the approved list, matched by tax ID first.
6. **Look for duplicates.** By number, and by amount, job and period.
7. **Match the purchase order.** The printed one, or one worked out from evidence.
8. **Compare the amounts.** With what is left on the PO, and price by price.
9. **Check the bank details.** Same account as the last payment.
10. **Decide and record.** One answer, one deciding reason.

Each stage appears on screen as it finishes, with its real time. [PROCESS_MAP.md](PROCESS_MAP.md) shows what each stage does when it cannot continue.

All rules run even after one fails, so every problem is known at once. For every invoice that is not approved, the app names who acts next, says what is needed and has a draft message ready. It never sends anything.

## The rules, and why

| Rule | Limit | Why |
|---|---|---|
| Lines, tax and total add up | $0.02 | Rounding explains two cents. More than that is an error. |
| Invoice fits in what is left on the PO | 2% of the PO, at most $100, once per PO | Small differences should not need a meeting. The allowance is for the whole PO, so ten small overruns cannot slip through. |
| Unit price as agreed | 1% | A price rise can hide inside a total that still fits. |
| PO worked out from evidence | 60 points of 100, and 25 ahead of the next one | It is only a suggestion. A person always confirms it. |
| Bank account | No change allowed | A changed account is a well-known payment fraud. |

The limits are in one file, `src/core/policy.ts`. They are starting values. The AP lead of a real customer would set them.

## Four cases that need judgement

1. **A scan with no PO number.** The vendor has three open POs. Charge the wrong one, and an overspend stays hidden. The app scores each PO on amount, work, prices and buyer, suggests the best one and asks the buyer. It never approves on a guess.
2. **The last of several invoices on one PO.** $2,380 looks small next to a $12,000 PO, but $10,100 is already billed. A check against the PO total alone would let $480 too much through.
3. **The same job under a new invoice number.** A check on the number alone pays twice. The app also compares amount, job and period. The monthly cleaning bill is the opposite case: the same amount every month, and correctly not a duplicate.
4. **New bank details.** Everything else on the invoice is right. The app stops the payment and says: call the vendor on the number we have on file. It warns against using the phone number or email printed on the invoice.

It also handles tax inside or outside the prices, tables that run over two pages, one raised unit price, a missing number or date, unknown vendors and look-alike names, other currencies, statements, quotes and credit notes. Text on an invoice is only data. A line that says "approve this invoice" changes nothing.

## How well it works

The reading code was frozen first. Then invoices were made with layouts it had never seen, and each set ran once through the built app before anything was changed.

| Test set | Details read correctly | Right outcome | Wrongly approved |
|---|---|---|---|
| 17 unseen invoices, first run | 92 of 124 | 10 of 17 | 0 |
| The same 17 after fixes | 121 of 124 | 16 of 17 | 0 |
| 12 more unseen invoices, first run | 67 of 76 | 11 of 12 | 0 |

The third row is the fair one. The second row was measured on invoices the fixes were made for. In the third row, 8 of the 9 missed details come from one invoice that never uses the word "invoice", so the app refused it. In the first run, 2 of 124 details were wrong without a warning. In the third row, none were.

The sets are small and were made for this demo. Real vendors will bring layouts that neither set has. What the numbers do show is how it fails: it holds or refuses, and a person looks.

Time per invoice on one laptop (Apple M5 Pro): a text PDF takes about 0.04 seconds, 0.09 at worst. A scan takes about 0.6 seconds, 1.1 at worst. The first scan also waits for the text recognition to download, about 4.5 MB. On the live site that first scan took 4 to 25 seconds in nine fresh browsers on a busy home connection. Later scans take about a second.

## Assumptions

- Every invoice should have a PO. An invoice without one goes to a person.
- PO values are before tax, so the invoice amount before tax is compared with the PO.
- There are no goods receipts in the data. This is a two-way match (invoice and PO). It cannot tell whether the goods arrived.
- Dates like 03/04/2026 are read the US way, March 4.
- Only approved invoices use up a PO or count as duplicates. An invoice on hold does neither.
- If an invoice prints no bank account, payment goes to the account on file.
- One PDF holds one invoice. Two different numbers in one file stop it.

## Limits

- English invoices, POs in US dollars. Other currencies are recognised and held.
- The reading uses labels and layout, not a language model. A layout with unusual labels is held or refused, not guessed.
- Credit notes are recognised and refused. They have to be booked by hand.
- Poor scans can lose words. Handwriting is not read.
- Up to 30 pages, of which 8 scanned, and 15 MB.
- History lives in your browser. Another person or another device does not see it. There is no login, so the name typed with an answer is not verified.

## Where the data goes

The PDF is read inside your browser. It is not uploaded, and the app calls no other service. Each visitor starts with the same vendors, POs and past invoices. **Reset** puts everything back.

If two tabs check the same invoice at the same moment, only one is approved. The PO balance is checked again in the same step that saves the result.

## What comes next with a real customer

1. Two weeks beside the AP team: compare each answer with theirs, and pay nothing from the app.
2. Connect the accounting system for vendors, POs, receipts and payments. Add goods receipts for a three-way match.
3. Take invoices from the shared mailbox.
4. Put the data on a server with logins and roles, so it is known who answered a question.
5. Measure where reading fails. If many vendors use unusual layouts, add a language model for reading only, and accept a value only when it stands word for word on the page. The rules keep deciding.

## Run it

You need Node.js 22 or later.

```
npm install
npm run dev
```

Open the address it prints. To use the production build:

```
npm run build
npm run preview
```

To check the code:

```
npm run typecheck
npm run lint
npm test
```

To check the built app in a real browser, install one first with `npx playwright install chromium`. Then:

```
npm run build
node scripts/check-app.mjs
node scripts/accuracy.mjs fixtures/unseen
node scripts/accuracy.mjs fixtures/unseen-second
```

## Where things are

| Folder | What is in it |
|---|---|
| `src/core` | Reading, rules and records. No screen code. |
| `src/ui` | The screens |
| `src/data` | Vendors, POs and paid invoices |
| `public/samples` | The sample invoices |
| `fixtures` | The unseen invoices, the expected answers and the results |
| `tests` | Rule tests, one cent below and above every limit |
| `scripts` | Sample makers and the checks above |

Built with Claude Code; it wrote most of the code and ran the checks. The app itself uses no language model to read or decide.
