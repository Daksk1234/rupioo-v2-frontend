import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {indexPriceListProducts,searchPriceList} from "../src/lib/priceListSearch.js";

const rows=[
  {_id:"mdf",name:"Gold Cake Base 8 inch",sku:"MDF-CB-08",category:"Packaging",subCategory:"MDF",hsnCode:"4411",unit:"PCS"},
  {_id:"paper",name:"Paper Cake Base 10 inch",sku:"PAPER-CB-10",category:"Packaging",subCategory:"Paper",hsnCode:"4823",unit:"PCS"},
  {_id:"box",name:"Café pastry box",sku:"BOX.001",category:"Food service",subCategory:"Boxes",brandName:"Élite"},
];
const index=indexPriceListProducts(rows);
const ids=q=>searchPriceList(index,q).map(row=>row._id);

test("live search combines partial terms in any order across product details",()=>{
  assert.deepEqual(ids("8 mdf cake"),["mdf"]);
  assert.deepEqual(ids("CAKE pack"),["mdf","paper"]);
  assert.deepEqual(ids("441 pcs"),["mdf"]);
  assert.deepEqual(ids("mdfcb08"),["mdf"]);
  assert.deepEqual(ids("box-001"),["box"]);
  assert.deepEqual(ids("elite cafe"),["box"]);
});

test("quoted phrases and excluded terms narrow results without interpreting regular expressions",()=>{
  assert.deepEqual(ids('"cake base" -paper'),["mdf"]);
  assert.deepEqual(ids('-"cake base"'),["box"]);
  assert.deepEqual(ids('"base cake"'),[]);
  assert.deepEqual(ids("nonexistent"),[]);
  assert.deepEqual(ids("   "),["mdf","paper","box"]);
  assert.doesNotThrow(()=>ids("[(.*"));
});

test("downloads and realtime search use the same matching rules",async()=>{
  const [client,server]=await Promise.all([
    readFile(new URL("../src/lib/priceListSearch.js",import.meta.url),"utf8"),
    readFile(new URL("../../backend/src/services/priceListSearch.js",import.meta.url),"utf8"),
  ]);
  assert.equal(client.replaceAll("\r\n","\n"),server.replaceAll("\r\n","\n"));
});
