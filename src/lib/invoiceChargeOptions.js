export const INVOICE_CHARGE_OPTIONS = [
  ['cd', 'CD'],
  ['quantityDiscount', 'QNTY DISCOUNT'],
  ['monthlyDiscount', 'MONTHLY DISCOUNT'],
  ['other', 'OTHER'],
];

export function invoiceChargeOptions(value = {}) {
  return Object.fromEntries(INVOICE_CHARGE_OPTIONS.map(([key]) => [key, value?.[key] === true]));
}
