import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {priceListMargin,priceListMarginTone,priceListProductType} from '../src/lib/priceListPresentation.js';

test('margin uses Basic and real or estimated landed cost; exact colour boundaries agree with the requested bands',()=>{
  for(const [basic,expected,tone] of [[104.99,4.99,'red'],[105,5,'neutral'],[114.99,14.99,'neutral'],[115,15,'green'],[120,20,'green']]){
    const margin=priceListMargin({salePrice:basic,landedCost:100,mrp:999,gstRate:18});
    assert.ok(Math.abs(margin-expected)<1e-10);assert.equal(priceListMarginTone(margin),tone);
  }
  const estimate=priceListMargin({salePrice:4.14,landedCost:4.14/1.03});
  assert.equal(priceListMarginTone(estimate),'red');
  assert.equal(priceListMargin({salePrice:0,landedCost:100}),null);
  assert.equal(priceListMarginTone(null),'unknown');assert.equal(priceListMarginTone(NaN),'unknown');
});

test('scheme classification keeps standard and legacy non-scheme values separate from scheme products',()=>{
  for(const pricingScheme of [undefined,'STANDARD','NON_SCHEME','Non scheme','NONE',''])assert.equal(priceListProductType({pricingScheme}),'NON_SCHEME');
  for(const pricingScheme of ['SCHEME','scheme','Summer Offer'])assert.equal(priceListProductType({pricingScheme}),'SCHEME');
});

test('export and visible margin bands use the same helper',async()=>{
  const server=await readFile(new URL('../../backend/src/services/priceListPresentation.js',import.meta.url),'utf8');
  const client=await readFile(new URL('../src/lib/priceListPresentation.js',import.meta.url),'utf8');
  assert.equal(server.replaceAll('\r\n','\n'),client.replaceAll('\r\n','\n'));
});
