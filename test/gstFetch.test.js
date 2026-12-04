import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";

test("GST button validates the GSTIN and authenticated/public fetches use the saving endpoint",async t=>{
  const server=await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true},appType:"custom"});
  t.after(()=>server.close());
  const {default:GstFetchButton}=await server.ssrLoadModule("/src/components/GstFetchButton.jsx");
  const {fetchGstCompany,gstCompanyFields}=await server.ssrLoadModule("/src/lib/companyLookup.js");
  const gstin="18AKRPJ2121L2ZX",noop=()=>{};
  for(const value of ["","invalid","123456789012345"]) {
    const markup=renderToStaticMarkup(React.createElement(GstFetchButton,{gstin:value,onFetch:noop}));
    assert.match(markup,/<button[^>]*disabled=""/);
    assert.ok(markup.includes("Fetch GST Details"));
  }
  const valid=renderToStaticMarkup(React.createElement(GstFetchButton,{gstin,onFetch:noop}));
  assert.ok(!valid.includes("disabled="));assert.ok(valid.includes('type="button"'));
  const busy=renderToStaticMarkup(React.createElement(GstFetchButton,{gstin,onFetch:noop,busy:true}));
  assert.ok(busy.includes("Fetching..."));assert.ok(busy.includes('disabled=""'));
  const storageDescriptor=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage");
  Object.defineProperty(globalThis,"sessionStorage",{value:{getItem:key=>key==="rupioo_token"?"test-token":""},configurable:true});
  t.after(()=>{if(storageDescriptor)Object.defineProperty(globalThis,"sessionStorage",storageDescriptor);else delete globalThis.sessionStorage;});
  const calls=[];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    calls.push({url,options});
    return new Response(JSON.stringify({success:true,data:{gstin,legalName:"Fresh",registrySaved:true}}),{headers:{"Content-Type":"application/json"}});
  });
  for(const publicRegistration of [false,true]) {
    const result=await fetchGstCompany(gstin.toLowerCase(),{publicRegistration});
    const {url,options}=calls.at(-1);
    assert.ok(url.endsWith(`${publicRegistration?"/registration":"/reference"}/gst/fetch`));
    assert.equal(options.method,"POST");assert.deepEqual(JSON.parse(options.body),{gstin});
    assert.equal(options.headers.Authorization,publicRegistration?undefined:"Bearer test-token");
    assert.equal(result.registrySaved,true);
  }
  await assert.rejects(fetchGstCompany("bad"),/15-character/);
  assert.equal(calls.length,2);
  const mapped=gstCompanyFields({registrySaved:true,legalName:"Latest",tradeName:"",principalAddressRaw:{}},{tradeName:"Stale",city:"Old city",email:"local@example.test"});
  assert.equal(mapped.companyName,"Latest");assert.equal(mapped.tradeName,"");assert.equal(mapped.city,"");assert.equal(mapped.email,"local@example.test");
  t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({success:true,data:{gstin:"18AKRPJ2121L2ZX",tradeName:"HD PACKAGING"}}),{headers:{"Content-Type":"application/json"}}));
  await assert.rejects(fetchGstCompany("18AKRPJ2121L1ZY"),/instead of/);
});
