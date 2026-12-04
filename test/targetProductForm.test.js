import test from 'node:test';
import assert from 'node:assert/strict';
import {targetProductRow,updateTargetProduct,targetPeriodEnd} from '../src/lib/targetProductForm.js';
test('secondary targets convert to primary units and basic price calculates the invoice-basis total',()=>{
  const row=targetProductRow({_id:'P1',name:'Plate',qtyInBag:100,salePrice:4.03,basicUnit:'PCS',packingUnitName:'BAG'});
  const secondary=updateTargetProduct(row,'secondaryQty','5');
  assert.equal(secondary.primaryQty,500);assert.equal(secondary.targetAmount,2015);
  const primary=updateTargetProduct(secondary,'primaryQty','125');
  assert.equal(primary.secondaryQty,1.25);assert.equal(primary.targetAmount,503.75);
  assert.equal(updateTargetProduct(primary,'basicPrice','4.10').targetAmount,512.5);
  const blank=updateTargetProduct(primary,'primaryQty','');assert.equal(blank.secondaryQty,'');assert.equal(blank.targetAmount,0);
});
test('replacing a product uses its own packing conversion and basic sale price',()=>{
  const row=targetProductRow({_id:'P2',name:'Cup',qtyInBag:50,salePrice:2,basicUnit:'PCS'}, {primaryQty:500});
  assert.equal(row.secondaryQty,10);assert.equal(row.targetAmount,1000);
});
test('yearly entry ends in March while monthly entry respects leap years',()=>{
  assert.equal(targetPeriodEnd('2026-04-01','YEARLY'),'2027-03-31');
  assert.equal(targetPeriodEnd('2026-11-01','YEARLY'),'2027-03-31');
  assert.equal(targetPeriodEnd('2027-01-01','YEARLY'),'2027-03-31');
  assert.equal(targetPeriodEnd('2028-02-01','MONTHLY'),'2028-02-29');
  assert.equal(targetPeriodEnd('2026-11-01','MONTHLY'),'2026-11-30');
});
