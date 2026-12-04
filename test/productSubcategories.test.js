import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {loadProductListRows,groupProductsBySubcategory} from '../src/lib/productSubcategories.js';

test('subcategory groups contain products from every API page, deduplicate IDs and keep categories distinct',async()=>{
  const pages={1:[{_id:'1',name:'Box 10',category:'Paper',subCategory:'Boxes'}],2:[{_id:'2',name:'Box 2',category:'Paper',subCategory:' boxes '}],3:[{_id:'3',name:'Board',category:'Wood',subCategory:'Boxes'}],4:[{_id:'1',name:'Box 10',category:'Paper',subCategory:'Boxes'},{_id:'4',name:'Legacy',category:'Paper'}]};
  const requests=[];
  const rows=await loadProductListRows(async page=>{requests.push(page);return {items:pages[page],meta:{pages:4}};});
  assert.deepEqual(requests,[1,2,3,4]);assert.equal(rows.length,4);
  const groups=groupProductsBySubcategory(rows);
  assert.equal(groups.length,3);assert.deepEqual(groups.find(group=>group.category==='Paper'&&!group.unassigned).rows.map(row=>row._id),['2','1']);
  assert.equal(groups.at(-1).name,'Unassigned subcategory');
});

test('stale and failed loads cannot publish partial subcategories',async()=>{
  let current=true,calls=0;
  const result=await loadProductListRows(async page=>{calls++;if(page===2)current=false;return {items:[{_id:String(page)}],meta:{pages:8}};},()=>current);
  assert.equal(result,null);assert.equal(calls,4);
  await assert.rejects(loadProductListRows(async page=>{if(page===2)throw new Error('Page failed');return {items:[{_id:'1'}],meta:{pages:2}};}),/Page failed/);
});

test('product sections expand for searches and retain bulk selections and product actions',async t=>{
  const server=await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true,hmr:false},appType:'custom'});t.after(()=>server.close());
  const {default:Groups,ProductSubcategoryControls:Controls}=await server.ssrLoadModule('/src/components/ProductSubcategoryGroups.jsx');
  const rows=[{_id:'1',name:'Box 1',category:'Paper',subCategory:'Boxes'},{_id:'2',name:'Sheet',category:'Paper',subCategory:'Sheets'}];
  const columns=[{key:'name',label:'Product',render:row=>React.createElement('button',{type:'button'},`Edit ${row.name}`)}];
  const props={rows,columns,selectedIds:['1'],expanded:{},onExpandedChange(){},onToggle(){},onToggleAll(){}};
  const closed=renderToStaticMarkup(React.createElement(Groups,props));
  assert.equal((closed.match(/aria-expanded="false"/g)||[]).length,2);assert.match(closed,/1 selected/);assert.doesNotMatch(closed,/Edit Box 1/);
  const searched=renderToStaticMarkup(React.createElement(Groups,{...props,query:'Box'}));
  assert.equal((searched.match(/aria-expanded="true"/g)||[]).length,2);assert.match(searched,/Edit Box 1/);assert.match(searched,/Edit Sheet/);
  assert.match(searched,/<input[^>]*aria-label="Select row"[^>]*checked=""/);assert.equal((searched.match(/aria-label="Select all rows"/g)||[]).length,2);
  const controls=renderToStaticMarkup(React.createElement(Controls,props));assert.match(controls,/>Expand all</);assert.match(controls,/disabled=""[^>]*>Collapse all/);
  const empty=renderToStaticMarkup(React.createElement(Groups,{...props,rows:[]}));assert.match(empty,/No products found/);
  const loading=renderToStaticMarkup(React.createElement(Groups,{...props,rows:[],busy:true}));assert.match(loading,/Loading products/);assert.doesNotMatch(loading,/No products found/);
});
