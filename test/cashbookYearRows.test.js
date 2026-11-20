import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCashbookYearRows,cashbookRowsForMonth} from '../src/lib/cashbookYearRows.js';

test('full-year editing loads every page, including entries outside the visible month and first 200 rows',async()=>{
 const records=Array.from({length:425},(_,index)=>({transactionId:`R-${index}`,date:index<210?'2026-04-01':'2027-03-31'}));
 const calls=[];
 const rows=await loadCashbookYearRows(async page=>{
  calls.push(page);return {items:records.slice((page-1)*200,page*200),meta:{pages:3}};
 });
 assert.deepEqual(calls,[1,2,3]);assert.equal(rows.length,425);
 assert.equal(cashbookRowsForMonth(rows,'2026-27','April').length,210);
 assert.equal(cashbookRowsForMonth(rows,'2026-27','March').length,215);
 assert.equal(cashbookRowsForMonth(rows,'2027-28','April').length,0);
});

test('a failed page prevents a partial financial year from opening for editing',async()=>{
 await assert.rejects(loadCashbookYearRows(async page=>{
  if(page===2)throw new Error('Snapshot expired');
  return {items:[{date:'2026-04-01'}],meta:{pages:2}};
 }),/Snapshot expired/);
});

test('month views retain references to the full-year source rows across month navigation',()=>{
 const april={transactionId:'R-1',date:'2026-04-01'},march={transactionId:'R-2',date:'2027-03-31'};
 const rows=[april,march];
 assert.equal(cashbookRowsForMonth(rows,'2026-27','April')[0],april);
 assert.equal(cashbookRowsForMonth(rows,'2026-27','March')[0],march);
 assert.equal(cashbookRowsForMonth(rows,'2026-27','April')[0],april);
 assert.deepEqual(cashbookRowsForMonth(rows,'2026-27','May'),[]);
});
