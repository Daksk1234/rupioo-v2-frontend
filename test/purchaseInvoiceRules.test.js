import test from "node:test";
import assert from "node:assert/strict";
import {purchaseTaxTreatment,purchaseCostsForTotal,purchaseTaxSplit} from "../src/lib/purchaseInvoiceRules.js";
import {buildInvoiceTaxSummary,calculateOldDmsLanded} from "../src/lib/invoiceAdjustments.js";

test("local purchase preview applies CGST/SGST and interstate preview applies IGST",()=>{
  const local=purchaseTaxTreatment({companyGstin:"18ABCDE1234F1Z5",supplierGstin:"18AKRPJ2121L1ZY"});
  const rows=[{productId:"P",hsnCode:"4411",gstRate:18,taxable:1000,qty:10,rate:100}];
  const tax=buildInvoiceTaxSummary(rows,100,50,local.gstType);
  assert.equal(local.regionType,"LOCAL");assert.equal(tax.cgstTotal,85.5);assert.equal(tax.sgstTotal,85.5);assert.equal(tax.igstTotal,0);
  const inter=purchaseTaxTreatment({companyGstin:"18ABCDE1234F1Z5",supplierGstin:"27AKRPJ2121L1ZA"});
  assert.equal(inter.regionType,"OUTSIDE");assert.equal(buildInvoiceTaxSummary(rows,0,0,inter.gstType).igstTotal,180);
  assert.deepEqual(purchaseTaxSplit({cgstTotal:85.5,sgstTotal:85.5,igstTotal:0,taxTotal:171}),{cgst:85.5,sgst:85.5,igst:0});
});

test("editing landed total or percentage changes actual costs and manual landed rates survive recalculation",()=>{
  const current={transportationCost:100,labourCost:50,localFreight:25,miscellaneousCost:25};
  const costs=purchaseCostsForTotal(current,400);
  assert.deepEqual(costs,{transportationCost:200,labourCost:100,localFreight:50,miscellaneousCost:50});
  const rows=[{productId:"P",taxable:1000,qty:10,rate:100}];
  let landed=calculateOldDmsLanded(rows,purchaseCostsForTotal(current,95),950);
  assert.equal(landed.expensePercentage,10);assert.equal(landed.itemRates[0].landedRate,104.5);
  landed=calculateOldDmsLanded([{...rows[0],landedRateOverride:155.25}],costs,950);
  assert.equal(landed.itemRates[0].landedRate,155.25);
  const free=calculateOldDmsLanded(rows,{},0);
  assert.equal(free.itemRates[0].landedRate,0,"A fully discounted line must not restore its original cost");
});
