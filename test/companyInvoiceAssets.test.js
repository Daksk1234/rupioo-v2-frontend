import test from "node:test";
import assert from "node:assert/strict";
import {profileEditPayload,withInvoiceAsset} from "../src/lib/companyInvoiceAssets.js";

test("ordinary profile edits exclude invoice assets and delayed upload replies cannot clear the other preview",()=>{
  assert.deepEqual(profileEditPayload({companyName:"Company",logoFileId:"OLD",signatureFileId:""}),{companyName:"Company"});
  const current={logoFileId:"NEW-LOGO",signatureFileId:"NEW-SIGN",companyName:"Company"};
  const reply={logoFileId:"NEWER-LOGO",signatureFileId:"STALE-SIGN"};
  const merged=withInvoiceAsset(current,"logoFileId",reply);
  assert.equal(merged.logoFileId,"NEWER-LOGO");assert.equal(merged.signatureFileId,"NEW-SIGN");assert.equal(merged.companyName,"Company");
});
