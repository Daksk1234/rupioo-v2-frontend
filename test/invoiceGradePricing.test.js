import test from 'node:test';
import assert from 'node:assert/strict';
import {productInvoiceBasicRate} from '../src/lib/invoiceGradePricing.js';
import {PRICING_CALCULATION_METHOD} from '../src/lib/protectedPriceSetup.js';
import {calculateInvoiceLine} from '../src/lib/invoiceMath.js';

test('initial grade changes the basic price before quantity and GST',()=>{
  const product={mrp:118,gstRate:18,salePrice:100};
  assert.equal(productInvoiceBasicRate(product,15),85);
  assert.equal(productInvoiceBasicRate(product,10),90);
  assert.equal(productInvoiceBasicRate(product,0),100);
  const line=calculateInvoiceLine({qty:2,rate:productInvoiceBasicRate(product,15),gstRate:18});
  assert.equal(line.taxable,170);assert.equal(line.tax,30.6);
  assert.equal(productInvoiceBasicRate({salePrice:100},15),85);
});

test('initial grade preserves the saved price-list calculation method and final rounding',()=>{
  const product={mrp:135.70,gstRate:18,priceListSettings:{calculationMethod:PRICING_CALCULATION_METHOD}};
  assert.equal(productInvoiceBasicRate(product,15),100);
  assert.equal(productInvoiceBasicRate(product,0),115);
  assert.equal(productInvoiceBasicRate({mrp:1.1,gstRate:5},0),1.05);
});
