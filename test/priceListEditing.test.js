import test from 'node:test';
import assert from 'node:assert/strict';
import {basicPriceSetupPayload} from '../src/lib/priceListEditing.js';
import {productLandedPrice,calculateProtectedPrice} from '../src/lib/protectedPriceSetup.js';

test('basic column edits use the protected setup with authoritative cost, GST and common policy revision',()=>{
  const row={_id:'P',name:'8 inch',landedPrice:3.78,gstRate:18,priceListSettings:{name:'Existing setup',mode:'MRP_TO_SALE',discountReserves:{cashPct:99}}};
  const payload=basicPriceSetupPayload({row,salePrice:'4.03',common:{version:5,reserves:{cashPct:3}},financialYear:'2026-27'});
  assert.deepEqual(payload,{name:'Existing setup',mode:'SALE_TO_MRP',salePrice:4.03,expectedCommonVersion:5,financialYear:'2026-27',expectedLandedCost:3.78,expectedGstRate:18});
  assert.equal(basicPriceSetupPayload({row:{...row,priceListSettings:undefined},salePrice:'4.03'}).name,'8 inch pricing');
});

test('displayed estimated landed prices never become real cost or cause a stale-cost save rejection',()=>{
  const row={name:'Before purchase',productLandedPrice:0,landedCost:0,landedPrice:4.02,priceListSettings:{landedCostSnapshot:4.14/1.03,landedCostSource:'BASIC_ESTIMATE'}};
  assert.equal(productLandedPrice(row),0);
  assert.equal(basicPriceSetupPayload({row,salePrice:4.14}).expectedLandedCost,0);
  const price=calculateProtectedPrice({salePrice:4.14,landedCost:productLandedPrice(row),gstRate:18});
  assert.equal(price.landedCost,4.14/1.03);assert.equal(price.canSave,true);
  assert.equal(productLandedPrice({landedCost:3.78,landedPrice:4.02}),3.78);
});
