import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePricingPreview,pricingSetupMode,PRICING_CALCULATION_METHOD} from '../src/lib/protectedPriceSetup.js';
import {pricingExplanation} from '../src/lib/pricingExplanation.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);
const config={salePrice:100,landedCost:0,gstRate:18,gradePct:15,reserves:{yearlyTargetPct:2,otherPct:0}};

test('yearly, grade and GST cards show successive balances, with tax and rounding separate',()=>{
  const price=calculatePricingPreview(config),view=pricingExplanation(price);
  assert.deepEqual(view.rows.map(row=>row.code),['YEARLY','GRADE','GST']);
  close(view.rows[0].afterExact,102);
  close(view.rows[1].amountExact,15.30);close(view.rows[1].afterExact,117.30);
  close(view.taxable,117.30);close(view.tax,21.114);
  close(view.rawFinal,138.414);assert.equal(view.final,138.41);
  close(view.rounding,-.004);
  const stages=Object.fromEntries(view.summary.map(stage=>[stage.key,stage.value]));
  close(stages.regular,102);close(stages.other,102);close(stages.grade,117.30);close(stages.gst,138.414);
});

test('MRP breakdown uses inclusive tax, divides by grade and yearly, and matches every summary card',()=>{
  const price=calculatePricingPreview({...config,mode:'MRP_TO_SALE',mrp:138.41});
  const view=pricingExplanation(price,true);
  assert.deepEqual(view.rows.map(row=>row.code),['GST','GRADE','YEARLY']);
  close(view.taxable,138.41/1.18);close(view.tax,138.41*18/118);
  close(view.rows[1].afterExact,138.41/1.18/1.15);
  close(view.rawFinal,138.41/1.18/1.15/1.02);assert.equal(view.final,100);
  const stages=Object.fromEntries(view.summary.map(stage=>[stage.key,stage.value]));
  close(stages.grade,view.rows[1].afterExact);close(stages.other,stages.grade);close(stages.regular,view.rawFinal);
  close(view.taxable+view.tax,view.start);close(view.rawFinal+view.rounding,100);
  const rebuilt=pricingExplanation(price,false);
  close(rebuilt.rawFinal,price.mrp);close(rebuilt.rounding,0);
});

test('all five regular fields add their percentages, independently of the one grade step',()=>{
  const price=calculatePricingPreview({...config,salePrice:104.25,reserves:{cashPct:10,quantitySlabs:[{min:0,max:null,discountPct:5}],monthlyTargetPct:2,yearlyTargetPct:1,otherPct:4},gradePct:20});
  close(price.unroundedMrp,104.25*1.10*1.05*1.02*1.01*1.04*1.20*1.18);
  const view=pricingExplanation(price,true);
  close(view.rawFinal,price.mrp/1.18/1.20/1.04/1.01/1.02/1.05/1.10);
  assert.equal(price.buildSteps.filter(row=>row.code==='GRADE').length,1);
  for(const stage of view.summary.filter(row=>row.before!=null))close(stage.value,stage.before/(1+stage.percent/100));
});

test('old reverse setups open from their saved basic; current reverse setups retain their direction',()=>{
  assert.equal(pricingSetupMode({mode:'MRP_TO_SALE'}),'SALE_TO_MRP');
  assert.equal(pricingSetupMode({mode:'MRP_TO_SALE',calculationMethod:PRICING_CALCULATION_METHOD}),'MRP_TO_SALE');
  assert.equal(pricingSetupMode(null),'SALE_TO_MRP');
});
