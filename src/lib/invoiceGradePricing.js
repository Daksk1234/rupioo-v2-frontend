import {PRICING_CALCULATION_METHOD} from './protectedPriceSetup.js';

// Grade is included once in the initial Basic rate, before quantity and GST.
export function productInvoiceBasicRate(product = {}, gradeDiscountPct = 0) {
  const pct = Math.min(100, Math.max(0, Number(gradeDiscountPct) || 0));
  const mrp = Math.max(0, Number(product.mrp) || 0);
  const base = mrp > 0 ? mrp / (1 + Number(product.gstRate || 0) / 100) : Number(product.salePrice || 0);
  const basic = mrp > 0 && product.priceListSettings?.calculationMethod === PRICING_CALCULATION_METHOD
    ? base / (1 + pct / 100) : base * (1 - pct / 100);
  return Number(basic.toFixed(2));
}
