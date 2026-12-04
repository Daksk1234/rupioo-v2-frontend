import test from "node:test";
import assert from "node:assert/strict";
import {priceListDiscountColumns,priceListFlow} from "../src/lib/priceListFlow.js";
import {calculateDynamicPrice} from "../../backend/src/services/dynamicPriceEngine.js";
import {PROTECTED_PRICING_STYLE} from "../src/lib/protectedPriceSetup.js";

const grades=[{code:"LOW",discountPct:5},{code:"HIGH",discountPct:15},{code:"OFF",discountPct:60,status:"INACTIVE"}];
const rules=[{code:"CASH",name:"Cash",basis:"CASH",mode:"VARIABLE",slabs:[{min:0,max:null,discountPct:3}]},{code:"TRADE",name:"Trade",mode:"FIXED",defaultPct:2}];
const draft={pricingStyle:"ADDITIVE_V2",mode:"SALE_TO_MRP",targetGradeCode:"LOW",minimumSalePrice:103,landedCost:100,gstRate:18,discountOverrides:{}};

test("legacy flow always uses the highest active grade and excludes invoice-only slabs from MRP",()=>{
  const flow=priceListFlow(draft,grades,rules);
  assert.equal(flow.grade.code,"HIGH");assert.equal(flow.grade.percent,15);
  assert.equal(flow.steps.discount_TRADE.percent,2);
  assert.equal(flow.steps.discount_TRADE.after,105.10);
  assert.equal(flow.steps.discount_CASH.scope,"BILLING");
  const server=calculateDynamicPrice({salePrice:103,gstRate:18,gradePct:15,rules,pricingStyle:"LEGACY"});
  assert.equal(flow.price.mrp,server.mrp);
  assert.equal(flow.grade.after,123.65);
  assert.equal(flow.gst.after,145.91);
  assert.ok(Math.abs(flow.grade.afterExact*1.18-flow.price.mrp)<1e-10);
  assert.ok(Math.abs(flow.gst.amountExact-flow.price.mrp*18/118)<1e-10);
});

test("protected flow merges master columns, shows percentages and reverses discounts up to MRP",()=>{
  const reserves={cashPct:3,monthlyTargetPct:2,yearlyTargetPct:1,gradePct:25,otherPct:2,quantitySlabs:[{min:1,max:9,discountPct:2},{min:10,max:null,discountPct:5}]};
  const config={...draft,pricingStyle:PROTECTED_PRICING_STYLE,discountReserves:reserves};
  const columns=priceListDiscountColumns(rules,{hasLegacy:true,hasProtected:true});
  assert.equal(columns.filter(column=>column.reserveKey==="cashPct").length,1);
  assert.equal(columns.find(column=>column.reserveKey==="cashPct").key,"discount_CASH");
  const flow=priceListFlow(config,grades,rules,columns);
  assert.equal(flow.grade.percent,15);
  assert.equal(flow.price.reserves.gradePct,undefined);
  assert.equal(flow.price.gradeDiscountPct,15);
  assert.equal(flow.steps.discount_CASH.percent,3);
  assert.equal(flow.steps.allowance_quantitySlabs.percent,5);
  assert.ok(flow.price.finalBasic>=103);
  assert.ok(Math.abs(flow.grade.after*1.18-flow.price.mrp)<0.02);
  assert.equal(reserves.gradePct,25);
});

test("disabled discounts keep the running amount and MRP-to-sale flows retain precision",()=>{
  const config={...draft,discountOverrides:{V:{enabled:false,percent:8}}};
  const extras=[{code:"V",name:"Optional",mode:"VARIABLE",defaultPct:8}];
  const disabled=priceListFlow(config,grades,extras);
  assert.equal(disabled.steps.discount_V.after,103);
  assert.equal(disabled.steps.discount_V.enabled,false);
  const reverse=priceListFlow({...draft,mode:"MRP_TO_SALE",mrp:150},grades,rules);
  assert.equal(reverse.price.mrp,150);
  assert.equal(reverse.gst.after,150);
  assert.ok(Math.abs(reverse.grade.after*1.18-150)<0.01);
});

test("protected MRP-to-basic flow returns the 8-inch product's original basic",()=>{
  const config={...draft,pricingStyle:PROTECTED_PRICING_STYLE,mode:"MRP_TO_SALE",mrp:6.26,landedCost:3.78,minimumSalePrice:999,discountReserves:{cashPct:3,monthlyTargetPct:2,yearlyTargetPct:3,otherPct:0,quantitySlabs:[{min:0,max:null,discountPct:3}]}};
  const flow=priceListFlow(config,grades,[]);
  assert.equal(flow.price.salePrice,4.14);assert.equal(flow.price.reverseBasic,4.14);
  assert.equal(flow.price.mrp,6.26);assert.equal(flow.gst.after,6.26);
});

test("Price List columns match each saved forward stage, with Other followed by one separate grade",()=>{
  const config={...draft,pricingStyle:PROTECTED_PRICING_STYLE,minimumSalePrice:104.25,
    discountReserves:{cashPct:3,quantitySlabs:[{min:0,max:null,discountPct:5}],monthlyTargetPct:2,yearlyTargetPct:1,otherPct:4,gradePct:90}};
  const columns=priceListDiscountColumns(rules,{hasLegacy:true,hasProtected:true});
  assert.deepEqual(columns.filter(column=>column.reserveKey).map(column=>column.reserveKey),['cashPct','quantitySlabs','monthlyTargetPct','yearlyTargetPct','otherPct']);
  const flow=priceListFlow(config,grades,rules,columns);
  const regular=flow.price.buildSteps.filter(step=>step.scope==='REGULAR');
  for(const [i,column] of columns.filter(column=>column.reserveKey).entries()){
    assert.ok(Math.abs(flow.steps[column.key].afterExact-regular[i].afterExact)<1e-10,column.key);
  }
  assert.equal(flow.grade.percent,15);assert.equal(flow.price.reserves.otherPct,4);
  assert.ok(Math.abs(flow.grade.afterExact-flow.price.buildExGstExact)<1e-10);
  assert.ok(Math.abs(flow.grade.loadingExact-flow.price.buildSteps.at(-1).amountExact)<1e-10);
  assert.ok(Math.abs(flow.grade.afterExact*1.18+flow.mrpRounding-flow.price.mrp)<1e-10);
});

test("typing Basic in the Price List previews MRP and discount columns even before cost is available",()=>{
  const config={...draft,pricingStyle:PROTECTED_PRICING_STYLE,previewOnly:true,minimumSalePrice:4.14,landedCost:0,gstRate:18,discountReserves:{cashPct:3,quantitySlabs:[{min:0,max:null,discountPct:3}],monthlyTargetPct:3,yearlyTargetPct:2,otherPct:0}};
  const flow=priceListFlow(config,grades,[]);
  assert.ok(flow.price.mrp>4.14);assert.equal(flow.price.canSave,true);
  assert.equal(flow.steps.allowance_cashPct.percent,3);
  assert.equal(flow.steps.allowance_quantitySlabs.percent,3);
  assert.equal(flow.steps.allowance_otherPct.percent,0);
  assert.equal(flow.grade.percent,15);assert.ok(flow.gst.amountExact>0);
  assert.ok(priceListFlow({...config,minimumSalePrice:5},grades,[]).price.mrp>flow.price.mrp);
  assert.equal(flow.price.landedCost,4.14/1.03);
  assert.equal(priceListFlow({...config,previewOnly:false},grades,[]).price.mrp,flow.price.mrp);
});
