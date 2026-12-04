import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {MemoryRouter} from "react-router-dom";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";

test("purchase edit renders editable invoice, GSTIN, warehouse, HSN, units and landed fields",async t=>{
  const storage=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage");
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{getItem:key=>key==="rupioo_user"?JSON.stringify({role:"SUPERADMIN",companyProfile:{gstin:"18ABCDE1234F1Z5"}}):""}});
  t.after(()=>{if(storage)Object.defineProperty(globalThis,"sessionStorage",storage);else delete globalThis.sessionStorage;});
  const server=await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true,hmr:false},appType:"custom"});
  t.after(()=>server.close());
  const {default:Page}=await server.ssrLoadModule("/src/pages/PurchaseInvoicePage.jsx");
  const markup=renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:["/dms/purchase-invoices?edit=INVOICE&financialYear=2026-27"]},React.createElement(Page)));
  assert.ok(markup.includes("Update Purchase Invoice"));
  assert.ok(!markup.includes("readOnly="));assert.ok(!markup.includes("readonly="));
  for(const field of ["invoice","gstin","warehouse","hsn","grossUnit","unit","landed","landedPercent","landedTotal"]) {
    const label=markup.match(new RegExp(`<label[^>]*data-invoice-field="${field}"[^>]*>([\\s\\S]*?)</label>`));
    assert.ok(label,field);assert.match(label[1],/<(?:input|select)\b/);
  }
  assert.ok(markup.includes("Local purchase"));assert.ok(markup.includes("CGST + SGST"));
});
