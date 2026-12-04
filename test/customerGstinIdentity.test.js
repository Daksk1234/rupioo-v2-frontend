import test from "node:test";
import assert from "node:assert/strict";
import {customerGstin,customerGstRecord,assertGstinMatch} from "../src/lib/customerGstin.js";
import {customerFormFromGst} from "../src/lib/customerFormRules.js";

const parti="18AKRPJ2121L1ZY", packaging="18AKRPJ2121L2ZX";
const global={gstins:[{value:packaging,status:"VERIFIED"},{value:parti,status:"UNVERIFIED"}]};

test("customer edit, list and invoices select PARTI GSTIN rather than the first shared-PAN registration",()=>{
  for(const row of [{gstin:parti},{displayIdentifier:parti},{displayIdentifier:"OLD-CODE",migration:{sourceData:{"GST No.":parti}}}]) {
    const customer={...row,global};
    assert.equal(customerGstin(customer),parti);
    assert.deepEqual(customerGstRecord(customer),{value:parti,status:"UNVERIFIED"});
  }
  assert.equal(customerGstin({global}),"");
  assert.equal(customerGstin({global:{gstins:[{value:parti}]}}),parti);
});

test("fetch cannot replace the selected GSTIN with HD Packaging's GSTIN",()=>{
  const current={gstin:parti,legalName:"PARTI ENTERPRISE",creditLimit:500};
  assert.throws(()=>customerFormFromGst(current,{gstin:packaging,tradeName:"HD PACKAGING",registrySaved:true},parti),/instead of/);
  assert.equal(current.gstin,parti);assert.equal(current.legalName,"PARTI ENTERPRISE");
  assert.equal(assertGstinMatch(parti,parti.toLowerCase()),parti);
  const fetched=customerFormFromGst(current,{gstin:parti,tradeName:"PARTI ENTERPRISE",registrySaved:true},parti);
  assert.equal(fetched.gstin,parti);assert.equal(fetched.legalName,"PARTI ENTERPRISE");
});
