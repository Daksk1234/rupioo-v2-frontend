import { roundMoney as round2, allocateMoney } from "./invoiceMath.js";
export { buildInvoiceTaxSummary, calculateInvoiceLine } from "./invoiceMath.js";

export function computeInvoiceAdjustments(base = 0, rows = []) {
  let running = Math.max(0, Number(base) || 0);
  const discounts = (rows || []).filter((r) => String(r?.type || "").toLowerCase().includes("discount"));
  const charges = (rows || []).filter((r) => String(r?.type || "").toLowerCase().includes("charge"));
  const applied = [];
  let discountTotal = 0;
  let chargesTotal = 0;

  discounts.forEach((source) => {
    const row = { ...source };
    const value = Math.max(0, Number(row?.value || 0));
    const isPct = String(row?.method || "").toLowerCase() === "percentage";
    const requested = isPct ? round2((running * value) / 100) : round2(value);
    const amount = round2(Math.min(running, requested));
    running = round2(Math.max(0, running - amount));
    discountTotal = round2(discountTotal + amount);
    applied.push({ ...row, applied: amount });
  });

  const discountedTaxable = running;

  charges.forEach((source) => {
    const row = { ...source };
    const value = Math.max(0, Number(row?.value || 0));
    const isPct = String(row?.method || "").toLowerCase() === "percentage";
    const amount = isPct ? round2((running * value) / 100) : round2(value);
    running = round2(running + amount);
    chargesTotal = round2(chargesTotal + amount);
    applied.push({ ...row, applied: amount });
  });

  return {
    base: round2(base),
    discountTotal,
    chargesTotal,
    discountedTaxable: round2(discountedTaxable),
    taxable: round2(running),
    applied,
  };
}

// Preserve methods and values on edit, including zero amounts. Legacy invoices
// only have bill totals, so restore those as fixed adjustments.
export function restoreInvoiceAdjustments(invoice = {}, manualDiscount = invoice.billDiscount) {
  const saved = (invoice.adjustments || []).filter(row => /discount|charge/i.test(String(row?.type || "")));
  if (saved.length) return saved.map((row, index) => ({ ...row,
    id: row.id || `existing-adjustment-${index}`,
    type: /discount/i.test(row.type) ? "Discount" : "Charges",
    method: /percent/i.test(row.method) ? "Percentage" : "Amount",
    value: Number(row.value || 0),
  }));
  return [
    { id: "existing-discount", type: "Discount", title: "Bill Discount", method: "Amount", value: Number(manualDiscount || 0) },
    { id: "existing-charge", type: "Charges", title: "Other Charges", method: "Amount", value: Number(invoice.otherCharges || 0) },
  ].filter(row => row.value > 0);
}

export function calculateOldDmsLanded(rows = [], costs = {}, basicPurchaseTotalAfterAdjustments = undefined, adjustments = null) {
  const transportationCost = Math.max(0, Number(costs?.transportationCost) || 0);
  const labourCost = Math.max(0, Number(costs?.labourCost) || 0);
  const localFreight = Math.max(0, Number(costs?.localFreight) || 0);
  const miscellaneousCost = Math.max(0, Number(costs?.miscellaneousCost) || 0);

  // User-defined landed-expense logic:
  // Landed % = Total landed expenses / Basic purchase total AFTER Discount + Charges * 100
  // Product landed price = Product basic purchase price + same landed % of that price.
  const totalExpense = round2(transportationCost + labourCost + localFreight + miscellaneousCost);
  const rawBasicTotal = round2((rows || []).reduce((s, row) => s + Math.max(0, Number(row?.taxable || 0)), 0));
  const adjustedBasicTotal = round2(Math.max(0, Number(basicPurchaseTotalAfterAdjustments) || 0));
  const calculationBase = basicPurchaseTotalAfterAdjustments != null && Number.isFinite(Number(basicPurchaseTotalAfterAdjustments)) ? adjustedBasicTotal : rawBasicTotal;
  const expensePercentage = calculationBase > 0 ? (totalExpense / calculationBase) * 100 : 0;

  const weights = rows.map(row => row.taxable);
  const discounts = adjustments ? allocateMoney(adjustments.discountTotal, weights) : [];
  const charges = adjustments ? allocateMoney(adjustments.chargesTotal, weights) : [];
  const allocatedBases = adjustments
    ? rows.map((row, index) => round2(row.taxable - discounts[index] + charges[index]))
    : allocateMoney(calculationBase, weights);
  const itemRates = (rows || []).map((row,index) => {
    const netTaxable = allocatedBases[index];
    const basicPurchasePrice = Number(row.qty)>0 ? netTaxable/Number(row.qty) : 0;
    const landedLoading = basicPurchasePrice * (expensePercentage / 100);
    return {
      productId: row?.productId || "",
      basicPurchasePrice: round2(basicPurchasePrice),
      landedLoading: round2(landedLoading),
      landedRate: row.landedRateOverride != null && row.landedRateOverride !== "" ? Number(row.landedRateOverride) : round2(basicPurchasePrice + landedLoading),
    };
  });

  return {
    transportationCost,
    labourCost,
    localFreight,
    miscellaneousCost,
    totalExpense,
    rawBasicTotal,
    adjustedBasicTotal: calculationBase,
    expensePercentage: round2(expensePercentage),
    itemRates,
    // Kept for backward-compatible payload/schema fields. Landed expense GST is NOT added.
    landedTax: 0,
    maxGst: 0,
  };
}
