import test from 'node:test';
import assert from 'node:assert/strict';
import { gstReportTotals, salesInvoiceTotals } from '../src/lib/gstReportTotals.js';

test('GSTR 1 totals rate rows across all B2 sections and excludes notes', () => {
  const totals = gstReportTotals('GSTR1', { sections: {
    B2B: [{ taxableValue: 100, cgst: 9, sgst: 9, roundOff: -0.1, grandTotal: 174 }, { taxableValue: 50, cgst: 3, sgst: 3, grandTotal: 0 }],
    B2CL: [{ taxableValue: 1000, igst: 180, roundOff: 0.1, grandTotal: 1180 }],
    B2CS: [{ taxableValue: 100, cgst: 9, sgst: 9, grandTotal: 118 }],
    CDNR: [{ taxableValue: 99999, grandTotal: 99999 }],
  } });
  assert.deepEqual(totals, { taxableValue: 1250, cgst: 21, sgst: 21, igst: 180, roundOff: 0, grandTotal: 1472 });
});

test('Sales invoice totals use invoice taxable and tax values after discounts', () => {
  const totals = salesInvoiceTotals([
    { subtotal: 200, taxableTotal: 180, items: [{ cgst: 16.2, sgst: 16.2 }], taxTotal: 32.4, grandTotal: 212, roundOff: -0.4 },
    { taxableTotal: 100, taxTotal: 18, gstType: 'IGST', grandTotal: 118 },
    { subtotal: 100, taxableTotal: 100, gstTotal: 12, grandTotal: 112 },
  ]);
  assert.deepEqual(totals, { taxableValue: 380, cgst: 22.2, sgst: 22.2, igst: 18, roundOff: -0.4, grandTotal: 442 });
});

test('GSTR 2B uses purchase tax amounts and actual invoice round-off', () => {
  assert.deepEqual(gstReportTotals('GSTR2B', { rows: [{ taxableValue: 100, cgstAmount: 9, sgstAmount: 9, invoiceValue: 118, roundOff: -0.01 }] }),
    { taxableValue: 100, cgst: 9, sgst: 9, igst: 0, roundOff: -0.01, grandTotal: 118 });
});

test('HSN totals combine registered and unregistered and add round-off once', () => {
  const totals = gstReportTotals('HSN', {
    regular: [{ taxableAmount: 100, cgstAmt: 9, sgstAmt: 9, grandTotal: 118 }],
    unregister: [{ taxableAmount: 50, igstAmt: 9, grandTotal: 59 }],
    totals: { all: { roundOff: -0.2 } },
  });
  assert.deepEqual(totals, { taxableValue: 150, cgst: 9, sgst: 9, igst: 9, roundOff: -0.2, grandTotal: 176.8 });
});

test('3B totals use source supplies without counting the table total twice', () => {
  assert.equal(gstReportTotals('GSTR3B', { sourceTotals: { sales: { taxable: 100, grand: 118 }, purchases: { taxable: 50, grand: 59 } }, natureOfSupplies: [{ taxableValue: 150 }] }).grandTotal, 177);
});

test('Input/Output totals follow the selected mode', () => {
  const data = { rows: [
    { type: 'INPUT', taxableValue: 100, cgstInput: 9, sgstInput: 9, invoiceValue: 118, roundOff: -0.1 },
    { type: 'OUTPUT', taxableValue: 200, igstOutput: 36, invoiceValue: 236, roundOff: 0.1 },
  ] };
  assert.equal(gstReportTotals('INPUTOUTPUT', data).grandTotal, 354);
  assert.deepEqual(gstReportTotals('INPUTOUTPUT', data, 'INPUT'), { taxableValue: 100, cgst: 9, sgst: 9, igst: 0, roundOff: -0.1, grandTotal: 118 });
  assert.equal(gstReportTotals('INPUTOUTPUT', data, 'OUTPUT').igst, 36);
});

test('empty reports show six zero totals', () => {
  for (const report of ['GSTR1', 'GSTR2B', 'GSTR3B', 'HSN', 'INPUTOUTPUT', 'TAX']) {
    assert.deepEqual(Object.values(gstReportTotals(report, {})), [0, 0, 0, 0, 0, 0]);
  }
});

test('basic item taxes do not override discounted invoice tax totals', () => {
  assert.deepEqual(salesInvoiceTotals([{subtotal:1000,taxableTotal:900,taxTotal:162,gstType:'IGST',items:[{taxable:1000,igst:180}],roundOff:0.2,grandTotal:1062.2}]),
    {taxableValue:900,cgst:0,sgst:0,igst:162,roundOff:0.2,grandTotal:1062.2});
});

test('tax fallback excludes round-off and splits odd tax cents without adding a cent', () => {
  assert.deepEqual(salesInvoiceTotals([{taxableTotal:100,taxTotal:null,roundOff:0.49,grandTotal:118.5}]),
    {taxableValue:100,cgst:9.01,sgst:9,igst:0,roundOff:0.49,grandTotal:118.5});
});

test('missing taxable total falls back to discounted basic plus charges, including a real zero', () => {
  assert.equal(salesInvoiceTotals([{subtotal:1000,billDiscount:100,otherCharges:50,taxTotal:171}]).taxableValue,950);
  assert.equal(salesInvoiceTotals([{subtotal:1000,taxableTotal:0,taxTotal:0}]).taxableValue,0);
});
