const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const round = (value) => Math.round(number(value) * 100) / 100;
export const TOTAL_FIELDS = [['taxableValue', 'Basic Total / Taxable Value'], ['cgst', 'CGST'], ['sgst', 'SGST'], ['igst', 'IGST'], ['roundOff', 'Round Off'], ['grandTotal', 'Grand Total']];

export function sumTotals(rows, fields = {}) {
  const totals = Object.fromEntries(TOTAL_FIELDS.map(([key]) => [key, 0]));
  for (const row of rows) {
    for (const [key] of TOTAL_FIELDS) totals[key] += number(row[fields[key] || key]);
  }
  return Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, round(value)]));
}

// Invoice taxableTotal and taxTotal already include bill discounts and charges.
// Item taxes may still describe the basic value, so use the invoice totals.
export function salesInvoiceTotals(invoices) {
  const present = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  return sumTotals(invoices.map((invoice) => {
    const items = Array.isArray(invoice.items) ? invoice.items : [];
    const basic = present(invoice.subtotal) ? number(invoice.subtotal)
      : items.reduce((sum, item) => sum + number(item.taxableAmount ?? item.taxable ?? item.basicAmount), 0);
    const taxableValue = present(invoice.taxableTotal) ? number(invoice.taxableTotal)
      : present(invoice.taxable) ? number(invoice.taxable)
      : round(Math.max(0, basic - number(invoice.billDiscount)) + number(invoice.otherCharges));
    const roundOff = number(invoice.roundOff);
    const itemTaxes = items.reduce((sum, item) => ({ cgst: sum.cgst + number(item.cgst), sgst: sum.sgst + number(item.sgst), igst: sum.igst + number(item.igst) }), { cgst: 0, sgst: 0, igst: 0 });
    const tax = present(invoice.taxTotal) ? number(invoice.taxTotal)
      : present(invoice.gstTotal) ? number(invoice.gstTotal)
      : present(invoice.grandTotal) ? round(Math.max(0, number(invoice.grandTotal) - taxableValue - roundOff))
      : round(itemTaxes.cgst + itemTaxes.sgst + itemTaxes.igst);
    const gstType = String(invoice.gstType || '').toUpperCase();
    const interState = gstType === 'IGST' || (!gstType && itemTaxes.igst > 0 && !(itemTaxes.cgst || itemTaxes.sgst));
    const cgst = interState ? 0 : round(tax / 2);
    return { taxableValue, cgst, sgst: interState ? 0 : round(tax - cgst), igst: interState ? tax : 0, roundOff, grandTotal: invoice.grandTotal };
  }));
}

export function gstReportTotals(report, data, ioMode = 'ALL') {
  if (report === 'GSTR1') return sumTotals(['B2B', 'B2CL', 'B2CS'].flatMap(key => data?.sections?.[key] || []));
  if (report === 'GSTR2B') return sumTotals(data?.rows || [], { cgst: 'cgstAmount', sgst: 'sgstAmount', igst: 'igstAmount', grandTotal: 'invoiceValue' });
  if (report === 'HSN') {
    const totals = sumTotals([...(data?.regular || []), ...(data?.unregister || [])], { taxableValue: 'taxableAmount', cgst: 'cgstAmt', sgst: 'sgstAmt', igst: 'igstAmt' });
    totals.roundOff = number(data?.totals?.all?.roundOff);
    totals.grandTotal = round(totals.grandTotal + totals.roundOff);
    return totals;
  }
  if (report === 'GSTR3B') return sumTotals([data?.sourceTotals?.sales || {}, data?.sourceTotals?.purchases || {}], { taxableValue: 'taxable', grandTotal: 'grand' });
  if (report === 'INPUTOUTPUT') return sumTotals((data?.rows || []).filter(row => ioMode === 'ALL' || row.type === ioMode).map(row => ({
    ...row, cgst: number(row.cgstInput) + number(row.cgstOutput), sgst: number(row.sgstInput) + number(row.sgstOutput), igst: number(row.igstInput) + number(row.igstOutput), grandTotal: row.invoiceValue,
  })));
  return sumTotals([data?.filterTotals || {}]);
}
