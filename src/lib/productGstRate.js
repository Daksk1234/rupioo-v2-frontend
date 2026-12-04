export function productGstRateOnDate(product, date) {
  if(!product?.gstRateHistory?.length)return Number(product?.gstRate||0);
  const history=[...product.gstRateHistory].filter(row=>row.effectiveFrom<=String(date).slice(0,10)).sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom));
  return Number(history.at(-1)?.gstRate??product.gstBaseRate??product.gstRate??0);
}
