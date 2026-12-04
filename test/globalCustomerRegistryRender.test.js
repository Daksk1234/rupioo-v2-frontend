import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";

test("global registry route renders nested API identities, contacts and health", async () => {
  const server=await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true},appType:"custom"});
  try {
    const {allPages}=await server.ssrLoadModule("/src/config/modules.js");
    assert.equal(allPages.find(page => page.path === "/master/customers").kind,"global-customers");
    const {GlobalCustomerRegistryTable}=await server.ssrLoadModule("/src/pages/GlobalCustomerRegistryPage.jsx");
    const rows=[{_id:"customer",hiddenId:"GC-1",legalName:"Registered Shop",tradeName:"Trade Shop",customerType:"BUSINESS",gstins:[{value:"18AKRPJ2121L2ZX",status:"VERIFIED"}],pan:"AKRPJ2121L",aadhaarMasked:"********1234",mobiles:[{value:"9000000000"},{value:"old-mobile",active:false}],emails:[{value:"shop@example.test",active:true}],registeredAddress:"Guwahati",globalHealth:{grade:"B",score:84,confidence:"HIGH"},linkedTenants:[{tenantKey:"A"},{tenantKey:"A"},{tenantKey:"B"}]}];
    const markup=renderToStaticMarkup(React.createElement(GlobalCustomerRegistryTable,{rows}));
    for (const value of ["GC-1","Registered Shop","Trade Shop","18AKRPJ2121L2ZX","VERIFIED","AKRPJ2121L","********1234","9000000000","shop@example.test","Guwahati","84/100","HIGH"]) assert.ok(markup.includes(value),value);
    assert.ok(!markup.includes("old-mobile"));
    assert.match(markup,/data-label="Linked Companies"[^>]*>2<\/td>/);
    const empty=renderToStaticMarkup(React.createElement(GlobalCustomerRegistryTable));
    assert.ok(empty.includes("No global customers found."));
  } finally {await server.close();}
});
