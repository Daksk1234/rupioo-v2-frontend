import {regularPriceReserves,reserveCoverageGaps} from "./protectedPriceSetup.js";

// Only these fields belong to the editable regular discount structure.
export function regularDiscounts(value={}) {
  return {cashPct:value.cashPct??0,monthlyTargetPct:value.monthlyTargetPct??0,
    yearlyTargetPct:value.yearlyTargetPct??0,otherPct:value.otherPct??0,
    quantitySlabs:(value.quantitySlabs||[]).map(row=>({...row}))};
}

export function validateRegularDiscounts(value,rules=[]) {
  try{
    const normalized=regularPriceReserves(regularDiscounts(value));
    return {reserves:regularDiscounts(normalized),gaps:reserveCoverageGaps(normalized,rules,[]),error:""};
  }catch(error){return {reserves:null,gaps:[],error:error.message};}
}

export function regularDiscountsChanged(draft,saved) {
  const signature=value=>{
    const valid=validateRegularDiscounts(value);
    return JSON.stringify(valid.reserves||regularDiscounts(value));
  };
  return signature(draft)!==signature(saved);
}

export async function saveRegularDiscounts({draft,profile,financialYear,rules=[]},request) {
  const checked=validateRegularDiscounts(draft,rules);
  if(checked.error||checked.gaps.length)throw new Error(checked.error||checked.gaps.join(". "));
  return request("/catalog/old-dms-price-list/common-discounts",{method:"PUT",
    body:JSON.stringify({reserves:checked.reserves,expectedVersion:profile?.version||0,financialYear})});
}
