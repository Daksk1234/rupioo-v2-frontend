import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTargetCatalog,groupTargetCatalog,patchCatalogTarget,selectedTargetProducts,targetStudioTotals} from '../src/lib/companyTargetStudio.js';
const catalog=[{_id:'P1',name:'Plate',category:'Paper',subCategory:'Dinner',qtyInBag:100,salePrice:4.03,basicUnit:'PCS'},{_id:'P2',name:'Cup',category:'Paper',subCategory:'Cups',qtyInBag:50,salePrice:2},{_id:'P3',name:'Plastic cup',category:'Plastic',subCategory:'Cups',qtyInBag:10,salePrice:3}];
test('complete catalogue loading includes products beyond the first 500 with no duplicate or truncated pages',async()=>{
  const calls=[],products=Array.from({length:1201},(_,i)=>({_id:`P${i}`}));
  const result=await loadTargetCatalog(async path=>{calls.push(path);const page=Number(new URL(path,'http://local').searchParams.get('page'));return {items:products.slice((page-1)*500,page*500),meta:{total:1201,pages:3}};});
  assert.equal(result.length,1201);assert.equal(result.at(-1)._id,'P1200');assert.equal(calls.length,3);
  await assert.rejects(loadTargetCatalog(async()=>({items:[{_id:'P1'}],meta:{pages:1,total:2}})),/list changed/);
});
test('catalogue grouping keeps identical subcategory names in separate categories and preserves saved prices',()=>{
  const groups=groupTargetCatalog(catalog,[{productId:'P1',primaryQty:1000,secondaryQty:10,basicPrice:4.5}]);
  assert.equal(groups.length,3);const plate=groups.flatMap(group=>group.products).find(row=>row._id==='P1');assert.equal(plate.target.basicPrice,4.5);assert.equal(plate.target.primaryQty,1000);
  const missing=groupTargetCatalog(catalog,[{productId:'OLD',productName:'Inactive',primaryQty:1,basicPrice:5}]);assert.ok(missing.some(group=>group.category==='Unavailable products'));
});
test('entering secondary quantity selects only that product and excludes untouched catalogue rows from publication',()=>{
  let rows=patchCatalogTarget([],catalog[0],'secondaryQty','12');rows=patchCatalogTarget(rows,catalog[1],'basicPrice','2.25');
  assert.equal(rows[0].primaryQty,1200);assert.equal(selectedTargetProducts(rows).length,1);
  rows=patchCatalogTarget(rows,catalog[0],'primaryQty','0');assert.equal(selectedTargetProducts(rows).length,0);
  assert.equal(selectedTargetProducts([{productId:'P1',primaryQty:-1}]).length,1,'Invalid negative entries must reach server validation rather than disappear');
});
test('subcategory and financial-year totals reconcile across a March/April boundary to the last paise',()=>{
  const rows=[{productId:'P1',category:'Paper',subCategory:'Dinner',primaryQty:1000,basicPrice:4.03},{productId:'P2',category:'Paper',subCategory:'Cups',primaryQty:500,basicPrice:2}];
  const totals=targetStudioTotals(rows,'2026-11-01','2027-04-30');
  assert.deepEqual(totals.years,['2026-27','2027-28']);assert.equal(totals.total,5030);assert.equal(totals.byYear['2026-27'],4191.68);assert.equal(totals.byYear['2027-28'],838.32);
  assert.equal(totals.groups.find(group=>group.subCategory==='Dinner').total,4030);assert.equal(totals.groups.find(group=>group.subCategory==='Cups').total,1000);
  assert.equal(targetStudioTotals(rows,'2026-11-01','2027-03-31').total,5030);
});
test('published-preview monthly amounts are authoritative for year summaries',()=>{
  const row={productId:'P1',category:'Paper',subCategory:'Dinner',primaryQty:100,basicPrice:4};
  const totals=targetStudioTotals([row],'2027-03-01','2027-04-30',[{month:'2027-03',productTargets:[{productId:'P1',targetAmount:100}]},{month:'2027-04',productTargets:[{productId:'P1',targetAmount:300}]}]);
  assert.equal(totals.byYear['2026-27'],100);assert.equal(totals.byYear['2027-28'],300);assert.equal(totals.total,400);
});
