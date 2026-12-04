import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {MemoryRouter,Routes,Route} from "react-router-dom";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";
import {productGstRateOnDate} from "../src/lib/productGstRate.js";
import {productEditorAccess} from "../src/lib/productNavigation.js";

test("invoice, product and grade forms expose saved dimensions and central adjustment management",async t=>{
  const storage=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage"),local=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const values=new Map([["rupioo_user",JSON.stringify({role:"SUPERADMIN",sub:"USER",tenantKey:"COMPANY",companyProfile:{gstin:"18ABCDE1234F1Z5"}})]]);
  const browserStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:browserStorage});
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:browserStorage});
  t.after(()=>{if(storage)Object.defineProperty(globalThis,"sessionStorage",storage);else delete globalThis.sessionStorage;if(local)Object.defineProperty(globalThis,"localStorage",local);else delete globalThis.localStorage;});
  const server=await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true,hmr:false},appType:"custom"});
  t.after(()=>server.close());
  const render=async(path,url,route=url)=>{
    const {default:Page}=await server.ssrLoadModule(path);
    return renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:[url]},React.createElement(Routes,null,React.createElement(Route,{path:route.split("?")[0],element:React.createElement(Page)}))));
  };
  for(const [path,url] of [["/src/pages/SalesInvoicePage.jsx","/dms/sales-invoices?create=1"],["/src/pages/PurchaseInvoicePage.jsx","/dms/purchase-invoices?create=1"]]){
    const html=await render(path,url);
    assert.match(html,/Arrange boxes \/ sizes/);
    if(path.includes('SalesInvoice')){
      assert.doesNotMatch(html,/Disc %|Discount Total|Cash discount|Optional quantity|discount-payments/);
      assert.doesNotMatch(html,/data-invoice-field="(?:discount|customerGradeDiscount)"/);
      assert.match(html,/Initial grade discount %/);
      assert.match(html,/<input readOnly="" value="0"\/>/);
      assert.match(html,/Buyer \/ Party/);
      assert.match(html,/>Charges</);
      assert.match(html,/aria-label="Charges choices"/);
      for(const label of ['CD','QNTY DISCOUNT','MONTHLY DISCOUNT','OTHER'])assert.ok(html.includes(`<span>${label}</span>`));
      const chargeChoices=html.slice(html.indexOf('class="invoiceChargeOptions"'),html.indexOf('class="oldDmsAdjustmentInline'));
      assert.equal((chargeChoices.match(/type="checkbox"/g)||[]).length,4);
      assert.doesNotMatch(chargeChoices,/checked=""/);
    }
    assert.doesNotMatch(html,/returned and pending invoices|Old DMS entry flow|Create Discount|Create Charges|oldDmsAdjustmentMasterModal/);
    assert.ok(html.indexOf("oldDmsInvoiceComposer")<html.indexOf("Arrange boxes / sizes"));
  }
  const product=await render("/src/pages/ProductPage.jsx","/dms/products/create");
  assert.match(product,/Create product/);assert.match(product,/Back to products/);
  assert.doesNotMatch(product,/modalOverlay|Product Bulk Upload|Auto logic:|Default warehouse used/);
  const firstFields=[...product.matchAll(/<label[^>]*data-invoice-field="([^"]+)"/g)].slice(0,4).map(match=>match[1]);
  assert.deepEqual(firstFields,["category","subCategory","warehouseId","name"]);
  assert.match(product,/<select required=""[^>]*>/);
  const edit=await render("/src/pages/ProductPage.jsx","/dms/products/PRODUCT/edit","/dms/products/:productId/edit");
  assert.match(edit,/Edit product/);assert.doesNotMatch(edit,/modalOverlay/);
  const {sanitizeLayout,layoutUserKey}=await server.ssrLoadModule("/src/components/FormLayout.jsx");
  const groups=[{unit:"px",min:80,max:1200,fields:[["name","Name"]]}];
  assert.deepEqual(sanitizeLayout({name:300,nameHeight:60,unknown:100},groups),{name:300,nameHeight:60});
  assert.notEqual(layoutUserKey("product",{tenantKey:"C",sub:"A"}),layoutUserKey("product",{tenantKey:"C",sub:"B"}));
  values.set(layoutUserKey("product",{tenantKey:"COMPANY",sub:"USER"}),JSON.stringify({name:320,nameHeight:60}));
  const savedProduct=await render("/src/pages/ProductPage.jsx","/dms/products/create");
  assert.match(savedProduct,/--si-name:320px/);assert.match(savedProduct,/--si-nameHeight:60px/);
  assert.match(savedProduct,/min-height:var\(--si-nameHeight\)!important/);
  assert.equal(productEditorAccess({pageAccess:{"/dms/products":{view:true,create:true}}},"/dms/products/create"),true);
  assert.equal(productEditorAccess({pageAccess:{"/dms/products":{view:true,create:false}}},"/dms/products/create"),false);
  assert.equal(productEditorAccess({pageAccess:{"/dms/products":{view:true,edit:false}}},"/dms/products/PRODUCT/edit"),false);
});

test("product defaults respect the HSN schedule for backdated and zero-rated invoices",()=>{
  const product={gstRate:5,gstBaseRate:18,gstRateHistory:[{effectiveFrom:"2026-12-01",gstRate:5},{effectiveFrom:"2027-01-01",gstRate:0}]};
  assert.equal(productGstRateOnDate(product,"2026-11-30"),18);
  assert.equal(productGstRateOnDate(product,"2026-12-01"),5);
  assert.equal(productGstRateOnDate(product,"2027-01-01"),0);
});
