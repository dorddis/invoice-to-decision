# Process map

One invoice PDF goes in. One decision comes out, with the reason, the numbers behind it, and who acts next.

| # | Stage | What goes in | What it decides | If it cannot continue |
|---|---|---|---|---|
| 1 | Open the file | The uploaded file | Is it a PDF that opens? How many pages? | Not processed. Ask the sender for a new copy. |
| 2 | Read the pages | Each page | Is there real text, or only a picture? Pictures are read with OCR. | Not processed if nothing can be read. |
| 3 | Find the details | Words and their places on the page | Is this an invoice at all? Number, date, PO, lines, tax, total, bank account. | Not processed if it is a statement, quote, order or credit note. |
| 4 | Check the reading | The details | Is anything missing or doubtful? Do the lines, tax and total add up? | On hold. A person confirms the value on the page. |
| 5 | Check the vendor | Vendor name, tax ID | Is this vendor on the approved list? | On hold for vendor onboarding. |
| 6 | Look for duplicates | Invoices already approved or paid | Has this bill been approved before, under this number or another? | Do not pay, or on hold while the vendor explains. |
| 7 | Match the purchase order | Open POs | Which PO is this for? Printed on the invoice, or worked out from evidence? | On hold. A person confirms the PO. |
| 8 | Compare the amounts | PO value, earlier invoices on it | Is there enough left on the PO? Are unit prices as agreed? | On hold for the buyer who owns the PO. |
| 9 | Check the bank details | Account on the invoice, account last paid | Has the account changed? | On hold. Call the vendor on the number on file. |
| 10 | Decide and record | All results above | One outcome and one deciding reason. The PO balance is checked again as the result is saved. | |

## Outcomes and who acts next

| Outcome | Meaning | Who acts next |
|---|---|---|
| Approved to pay | Every check passed | Nobody. It joins the next payment run. |
| On hold | One or more checks need a person | The person named on the result: AP clerk, buyer or vendor |
| Do not pay | This bill is already approved or paid | AP clerk tells the vendor |
| Not processed | The file is not a readable invoice | AP clerk asks the sender for the right file |

All checks run even after one fails, so the person gets every problem at once and the vendor gets one message.
When a person answers, the answer is recorded with their name and every rule runs again. An answer never skips the other rules.
