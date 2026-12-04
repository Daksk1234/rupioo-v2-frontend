import test,{after} from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";

const values=new Map([["rupioo_user",JSON.stringify({role:"SUPERADMIN",tenantKey:"RENDER_TEST",permissions:["*"],apps:["dms"]})]]);
globalThis.sessionStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
globalThis.localStorage=globalThis.sessionStorage;
globalThis.window={location:{pathname:"/",search:"",hash:"#/dms/customers",origin:"http://localhost"}};
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:"custom"});
after(async()=>{await server.close()});
const render=component=>renderToStaticMarkup(React.createElement(component));

test("invoice discount queues render before any invoice or payment form is selected",async()=>{
  const {default:Queue}=await server.ssrLoadModule("/src/components/InvoiceDiscountQueue.jsx");
  for(const department of ["BILLER","CASHIER","ONLINE"]){
    const html=renderToStaticMarkup(React.createElement(Queue,{department}));
    assert.match(html,/invoiceDiscountQueue/);
    assert.match(html,/No invoices awaiting action/);
    assert.doesNotMatch(html,/Verify and return to biller/);
  }
});

test("customer list has one action row and no per-row save or bulk deletion controls",async()=>{
  const {default:Page}=await server.ssrLoadModule("/src/pages/CustomerPage.jsx");
  const html=render(Page);
  assert.match(html,/masterActionRow/);assert.match(html,/Edit Selected/);assert.match(html,/Save Changes/);
  assert.doesNotMatch(html,/>Bulk Edit<|>Bulk Delete<|>Delete All<|<th[^>]*>Save<\/th>/);
  for(const label of ["GST Type","Business Type","Firm Type","Business Address","Additional Address","District","State"])assert.ok(html.includes(label),label);
});

test("customer form shows coordinates and omits removed personal fields",async()=>{
  const {CustomerFormFields,blankCustomer}=await server.ssrLoadModule("/src/pages/CustomerPage.jsx");
  const html=renderToStaticMarkup(React.createElement(CustomerFormFields,{form:blankCustomer(),setForm(){},change(){},edit:null,companyAreas:[],ownerAreas:[],assignment:{users:[]},firmLocation:{},grades:[],transporterMatches:[],autoFocusGst:false}));
  for(const text of ["Owner Name","Owner Mobile","Owner Pincode","Owner Address","business latitude","additional longitude"])assert.ok(html.includes(text),text);
  for(const text of ["Owner PAN","Owner Area","Owner City","Owner District","Owner State","Aadhaar"])assert.ok(!html.includes(text),text);
});

test("grade list hides generated codes and row actions",async()=>{
  const {default:Page}=await server.ssrLoadModule("/src/pages/DmsCatalogPage.jsx");
  const html=renderToStaticMarkup(React.createElement(Page,{type:"grades"}));
  assert.match(html,/Bulk Delete/);assert.match(html,/Add Grade/);assert.doesNotMatch(html,/Grade Code|class="rowActions"/);
});

test("lead page exposes three main tabs and four register states without removed fields",async()=>{
  const {default:Page}=await server.ssrLoadModule("/src/pages/LeadPage.jsx");
  const html=render(Page);
  for(const label of ["Lead Register","Creation Requests","Conversion Requests","Open","Follow-up","Converted","Rejected"])assert.ok(html.includes(label),label);
  assert.doesNotMatch(html,/Follow-up Register|>Priority<|>Source<|Next Follow-up|Last Visit/);
});

test("user list separates ledgers and users and omits status toggle",async()=>{
  const {default:Page}=await server.ssrLoadModule("/src/pages/UsersAccessPage.jsx");
  const html=render(Page);assert.match(html,/Ledger Accounts/);assert.match(html,/>Users</);assert.match(html,/Bulk Upload &amp; Review/);assert.doesNotMatch(html,/Toggle Status/);
});
