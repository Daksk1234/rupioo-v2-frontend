import {calculateDynamicPrice} from "./dynamicPriceEngine.js";
import {calculateProtectedPrice,calculatePricingPreview,highestActiveGrade,PROTECTED_PRICING_STYLE} from "./protectedPriceSetup.js";

const reserveFields=[
  ["cashPct","Cash Discount"],
  ["quantitySlabs","Quantity Discount"],
  ["monthlyTargetPct","Monthly Target Discount"],
  ["yearlyTargetPct","Yearly Target Discount"],
  ["otherPct","Other Allowance"],
];
const family=rule=>rule.basis==="CASH"?"cashPct":rule.basis==="QUANTITY"?"quantitySlabs":rule.basis==="YEARLY_TARGET"||rule.target?.source==="YEARLY"?"yearlyTargetPct":rule.basis==="TARGET"?"monthlyTargetPct":"otherPct";
const round=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;

// One stable left-to-right order across the table, including mixed old/new setups.
// A single master for a family shares its column with that family's allowance.
export function priceListDiscountColumns(rules=[],{hasLegacy=true,hasProtected=false}={}) {
  const active=rules.filter(rule=>rule.status!=="INACTIVE").sort((a,b)=>
    (a.mode==="FIXED"?0:1)-(b.mode==="FIXED"?0:1) ||
    (a.mode==="FIXED"?0:Number(a.defaultPct||0)-Number(b.defaultPct||0)) || String(a.code).localeCompare(String(b.code)));
  const columns=hasLegacy?active.map(rule=>({key:`discount_${rule.code}`,label:rule.name||rule.code,rule})):[];
  if(hasProtected)for(const [reserveKey,label] of reserveFields){
    const matches=reserveKey==="otherPct"?[]:active.filter(rule=>family(rule)===reserveKey);
    const existing=matches.length===1?columns.find(column=>column.rule===matches[0]):null;
    if(existing)existing.reserveKey=reserveKey;
    else columns.push({key:`allowance_${reserveKey}`,label:matches.length===1?matches[0].name||label:label,reserveKey});
  }
  if(hasProtected){
    const order=column=>{const index=reserveFields.findIndex(([key])=>key===column.reserveKey);return index<0?999:index;};
    columns.sort((a,b)=>order(a)-order(b));
  }
  return columns;
}

export function priceListFlow(draft,grades=[],rules=[],columns=priceListDiscountColumns(rules,{hasLegacy:draft.pricingStyle!==PROTECTED_PRICING_STYLE,hasProtected:draft.pricingStyle===PROTECTED_PRICING_STYLE})) {
  const highest=highestActiveGrade(grades),gradePct=Number(highest?.discountPct)||0;
  const protectedSetup=draft.pricingStyle===PROTECTED_PRICING_STYLE;
  const reserves=draft.discountReserves||{};
  const calculate=draft.previewOnly?calculatePricingPreview:calculateProtectedPrice;
  const price=protectedSetup
    ? calculate({mode:draft.mode||"SALE_TO_MRP",salePrice:draft.minimumSalePrice,mrp:draft.mrp,landedCost:draft.landedCost,gstRate:draft.gstRate,reserves,gradePct,minimumProfitPct:draft.minimumProfitPct||3,gradeFloor:gradePct})
    : calculateDynamicPrice({mode:draft.mode,salePrice:draft.minimumSalePrice,mrp:draft.mrp,gstRate:draft.gstRate,gradePct,rules,overrides:draft.discountOverrides,pricingStyle:"LEGACY"});
  // Use the same forward stages as the saved setup. Paise rounding is a final
  // MRP step, never folded back into the basic or any discount allowance.
  let current=protectedSetup?(price.mode==="MRP_TO_SALE"?price.basicExact:price.salePrice):price.mrp/(1+Number(draft.gstRate)/100)*price.discountFactor;
  const steps={};
  const codeFor={cashPct:"CASH",quantitySlabs:"QUANTITY",monthlyTargetPct:"MONTHLY",yearlyTargetPct:"YEARLY",otherPct:"OTHER"};
  for(const column of columns){
    let percent=0,enabled=true,scope="PRICING",slabs=[];
    if(protectedSetup){
      if(!column.reserveKey)continue;
      if(column.reserveKey==="quantitySlabs"){
        slabs=reserves.quantitySlabs||[];
        percent=Math.max(0,...slabs.map(slab=>Number(slab.discountPct)||0));
      }else percent=Number(reserves[column.reserveKey])||0;
    }else{
      if(!column.rule)continue;
      const rule=column.rule,override=draft.discountOverrides?.[rule.code]||{};
      if(rule.basis){
        scope="BILLING";slabs=rule.slabs||[];
        percent=Math.max(Number(rule.defaultPct)||0,...slabs.map(slab=>Number(slab.discountPct)||0));
      }else{
        percent=Number(rule.mode==="FIXED"?rule.defaultPct:override.percent??rule.defaultPct)||0;
        enabled=rule.mode==="FIXED"||override.enabled!==false;
      }
    }
    if(scope==="PRICING"&&enabled){
      if(protectedSetup)current=price.buildSteps.find(step=>step.code===codeFor[column.reserveKey])?.afterExact??current;
      else current/=1-percent/100;
    }
    steps[column.key]={percent,enabled,scope,slabs,after:round(current),afterExact:current};
  }
  current=protectedSetup?price.buildExGstExact:current/(1-gradePct/100);
  const gst=Number(draft.gstRate)||0;
  return {price,steps,grade:{code:highest?.code||"",percent:gradePct,after:round(current),afterExact:current,loadingExact:protectedSetup?price.gradeLoadingExact:undefined},gst:{percent:gst,after:price.mrp,amountExact:protectedSetup?price.buildGstExact:price.mrp*gst/(100+gst)},mrpRounding:price.mrpRounding||0};
}
