import test from "node:test";
import assert from "node:assert/strict";
import {applyCustomerFill,customerFillFields,customerFillValue,customerFormFromGst} from "../src/lib/customerFormRules.js";
test('creditor bulk edits clear salesperson assignments and cannot reassign them',()=>{
  assert.equal(applyCustomerFill({partyType:'DEBITOR',salespersonId:'SP'},'partyType','CREDITOR').salespersonId,'');
  assert.equal(applyCustomerFill({partyType:'CREDITOR'},'salespersonId','SP').salespersonId,'');
  assert.equal(applyCustomerFill({partyType:'DEBITOR'},'salespersonId','SP').salespersonId,'SP');
});

test("applying a field fills every customer without overwriting other data or original source rows",()=>{
  const rows=[{sourceRow:2,legalName:"First",email:"first@example.test",_serverError:"old error"},{sourceRow:3,legalName:"Second",email:"second@example.test"}];
  const next=rows.map(row=>applyCustomerFill(row,"businessType","Wholesale"));
  assert.deepEqual(next.map(row=>row.businessType),["Wholesale","Wholesale"]);
  assert.deepEqual(next.map(row=>row.email),rows.map(row=>row.email));
  assert.deepEqual(next.map(row=>row.sourceRow),[2,3]);assert.equal(next[0]._serverError,undefined);
  assert.equal(rows[0].businessType,undefined);
});
test("customer name, customer grade and credit fields follow the main form dependencies",()=>{
  const grades=[{code:"A",name:"Gold",discountPct:7}];
  assert.equal(applyCustomerFill({tradeName:"Old"},"legalName","New").tradeName,"New");
  const code=customerFillValue("gradeCode","Gold",{grades});
  assert.equal(code,"A");assert.equal(applyCustomerFill({},"gradeCode",code,{grades}).gradeDiscountPct,7);
  const value=customerFillValue("creditLimit","0");
  const next=applyCustomerFill({paymentType:"CASH"},"creditLimit",value);
  assert.equal(next.creditLimit,0);assert.equal(next.paymentType,"CREDIT");
});
test("bank fill edits the first account and preserves other bank accounts and digit strings",()=>{
  const row={bankDetails:[{ifsc:"SBIN0000001",accountNumber:"00123"},{ifsc:"HDFC0000001",accountNumber:"00234"}]};
  const next=applyCustomerFill(row,"bankDetails.accountNumber","000009876543210");
  assert.equal(next.bankDetails[0].accountNumber,"000009876543210");
  assert.deepEqual(next.bankDetails[1],row.bankDetails[1]);assert.equal(row.bankDetails[0].accountNumber,"00123");
  assert.equal(applyCustomerFill({bankDetails:"{}"},"bankDetails.accountName","Account").bankDetails[0].accountName,"Account");
});
test("fill controls accept valid options, pincode, IFSC and unique salesperson and reject invalid values",()=>{
  assert.equal(customerFillValue("partyType","creditor"),"CREDITOR");
  assert.equal(customerFillValue("pincode","781 001"),"781001");
  assert.equal(customerFillValue("bankDetails.ifsc","sbin0000001"),"SBIN0000001");
  assert.equal(customerFillValue("salespersonId","Jamie",{salesUsers:[{_id:"sales-1",name:"Jamie"}]}),"sales-1");
  for(const [key,value] of [["creditLimit","NaN"],["paymentType","OTHER"],["pincode","123"],["ownerAadhaar","123"],["gstin","invalid"],["bankDetails.ifsc","invalid"],["gstStatus","Active"]]) assert.throws(()=>customerFillValue(key,value));
});
test("auto-filled and preview-only fields are not in the editable apply-all selector",()=>{
  const keys=customerFillFields.map(field=>field.key);
  for(const key of ["gstStatus","gstRange","city","ownerCity","category","dueDate","priceList","gradeDiscountPct","tradeName","geotagging"]) assert.ok(!keys.includes(key),key);
  assert.equal(keys.length,new Set(keys).size);
});
test("registry and API mappings hydrate the same fields without falsely verifying registry identities",()=>{
  const old={gstin:"18AKRPJ2121L2ZX",legalName:"Old",pan:"",registrationType:"REGULAR",creditLimit:500,email:"local@example.test",ownerMobile:"8000000000"};
  const response={source:"GLOBAL_CUSTOMER_REGISTRY",verified:false,legalName:"Registered",businessName:"Trading",pan:"AKRPJ2121L",principalAddress:"Address",principalAddressRaw:{pncd:"781001",loc:"Guwahati",dst:"Kamrup",stcd:"Assam"},ownerMobile:"9000000000",email:"office@example.test"};
  const next=customerFormFromGst(old,response,old.gstin);
  assert.equal(next.legalName,"Trading");assert.equal(next.pincode,"781001");assert.equal(next.city,"Guwahati");
  assert.equal(next.gstApiVerified,false);assert.equal(next.registrationType,"REGULAR");assert.equal(next.creditLimit,500);
  assert.equal(next.email,"local@example.test");assert.equal(next.ownerMobile,"8000000000");
  assert.equal(customerFormFromGst(old,{...response,source:"APPYFLOW"},old.gstin).gstApiVerified,true);
});

test("freshly fetched GST data replaces stale public fields while preserving local customer terms",()=>{
  const current={gstin:"18AKRPJ2121L2ZX",legalName:"Old",tradeName:"Old trade",address:"Old address",address2:"Old additional address",city:"Old city",pincode:"781001",gstRange:"Old range",creditLimit:500,email:"local@example.test"};
  const next=customerFormFromGst(current,{registrySaved:true,source:"APPYFLOW",legalName:"Latest legal",tradeName:"",principalAddress:"New address",principalAddressRaw:{},additionalAddress:"",jurisdictionCentre:""},current.gstin);
  assert.equal(next.legalName,"Latest legal");assert.equal(next.tradeName,"");
  assert.equal(next.address,"New address");assert.equal(next.address2,"");assert.equal(next.city,"");assert.equal(next.pincode,"");
  assert.equal(next.gstRange,"");assert.equal(next.creditLimit,500);assert.equal(next.email,"local@example.test");
});
