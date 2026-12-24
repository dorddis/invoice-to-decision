/** The numbers an AP lead would want to change. Every rule reads them from here. */
export const POLICY = {
  /** How far all invoices on one PO together may go over it: this share of the PO, but never more than the cap. */
  overPoShare: '0.02',
  overPoCap: '100.00',
  /** How far a unit price may be above the PO price. */
  priceShare: '0.01',
  /** Lines, tax and total may differ by this much through rounding. */
  rounding: '0.02',
  /** A PO worked out from evidence is only suggested when it scores this much, */
  poScoreNeeded: 60,
  /** and beats the next best PO by this much. */
  poScoreLead: 25,
} as const;
