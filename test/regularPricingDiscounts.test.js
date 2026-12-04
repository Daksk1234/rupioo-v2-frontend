import test from 'node:test';
import assert from 'node:assert/strict';
import {regularDiscounts,regularDiscountsChanged,validateRegularDiscounts,saveRegularDiscounts} from '../src/lib/regularPricingDiscounts.js';
import {calculateProtectedPrice} from '../src/lib/protectedPriceSetup.js';

const regular={cashPct:3,monthlyTargetPct:2,yearlyTargetPct:3,otherPct:0,quantitySlabs:[{min:0,max:null,discountPct:3}]};

test('regular discount editing is independent of grade, GST and the product price',async()=>{
  const draft={...regular,cashPct:'4',gradePct:100,gstRate:200,salePrice:0};
  const checked=validateRegularDiscounts(draft);
  assert.equal(checked.error,'');assert.deepEqual(checked.gaps,[]);
  assert.equal(checked.reserves.cashPct,4);
  assert.equal(checked.reserves.gradePct,undefined);assert.equal(checked.reserves.gstRate,undefined);
  let saved;
  const result=await saveRegularDiscounts({draft,profile:{version:3},financialYear:'2026-27'},async(path,options)=>{
    assert.equal(path,'/catalog/old-dms-price-list/common-discounts');
    saved=JSON.parse(options.body);assert.equal(options.method,'PUT');return {version:4,reserves:saved.reserves};
  });
  assert.equal(result.version,4);assert.equal(saved.expectedVersion,3);
  assert.deepEqual(saved.reserves,{...regular,cashPct:4});
});

test('every regular percentage and quantity slab can change while grade and GST remain unchanged',()=>{
  const before=calculateProtectedPrice({salePrice:4.03,landedCost:3.78,gstRate:18,reserves:{...regular,gradePct:15}});
  for(const key of ['cashPct','monthlyTargetPct','yearlyTargetPct','otherPct','quantitySlabs']){
    const changed={...regular,[key]:key==='quantitySlabs'?[{min:0,max:null,discountPct:5}]:5};
    assert.equal(regularDiscountsChanged(changed,regular),true,key);
    const price=calculateProtectedPrice({salePrice:4.03,landedCost:3.78,gstRate:18,reserves:{...changed,gradePct:15}});
    assert.ok(price.mrp>before.mrp,key);assert.equal(price.gstRate,18);assert.equal(price.gradeDiscountPct,15);assert.equal(price.reserves.gradePct,undefined);
  }
  assert.equal(regularDiscountsChanged({...regular,cashPct:'3',gradePct:99,gstRate:0},{...regular,gradePct:15,gstRate:18}),false);
});

test('invalid percentages and overlapping slabs are rejected without issuing a save',async()=>{
  let writes=0;
  for(const draft of [{...regular,cashPct:100},{...regular,quantitySlabs:[{min:0,max:10,discountPct:1},{min:10,max:null,discountPct:2}]}]){
    await assert.rejects(saveRegularDiscounts({draft},async()=>{writes++;}));
  }
  assert.equal(writes,0);
  assert.equal(Object.hasOwn(regularDiscounts({gradePct:15,gstRate:18}),'gradePct'),false);
});

test('blank Other means zero and normal discount masters do not force an Other allowance',async()=>{
  const rules=[{code:'NORMAL',mode:'FIXED',defaultPct:8.74}];
  const checked=validateRegularDiscounts({...regular,otherPct:''},rules);
  assert.equal(checked.error,'');assert.deepEqual(checked.gaps,[]);assert.equal(checked.reserves.otherPct,0);
  const result=await saveRegularDiscounts({draft:{...regular,otherPct:''},rules},async(path,options)=>JSON.parse(options.body));
  assert.equal(result.reserves.otherPct,0);
});
