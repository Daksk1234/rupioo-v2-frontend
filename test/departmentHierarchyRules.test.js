import test from "node:test";
import assert from "node:assert/strict";
import {hierarchyError, moveRoleToRank} from "../src/pages/departmentHierarchyRules.js";
const role = code => ({_id:code,code,name:code});

test("rank dropdown moves a role to its selected rank and keeps other ranks contiguous", () => {
  const rows = [role("HEAD"),role("MANAGER"),role("STAFF")];
  assert.deepEqual(moveRoleToRank(rows,"STAFF",1).map(r=>r.code),["STAFF","HEAD","MANAGER"]);
  assert.deepEqual(rows.map(r=>r.code),["HEAD","MANAGER","STAFF"]);
});
test("salesperson and customer move together while sales manager stays above them", () => {
  const rows = [role("SALES_MANAGER"),role("STAFF"),role("SALES_PERSON"),role("CUSTOMER"),role("OTHER")];
  const next=moveRoleToRank(rows,"SALES_PERSON",2);
  assert.deepEqual(next.map(r=>r.code),["SALES_MANAGER","SALES_PERSON","CUSTOMER","STAFF","OTHER"]);
  assert.equal(hierarchyError(next),"");
  assert.match(hierarchyError(moveRoleToRank(rows,"SALES_PERSON",1)),/SALES_MANAGER/);
  assert.match(hierarchyError(moveRoleToRank(rows,"CUSTOMER",2)),/immediately below/);
});
test("rank validation rejects missing required roles and empty hierarchies", () => {
  const all=[role("SALES_MANAGER"),role("SALES_PERSON"),role("CUSTOMER")];
  assert.match(hierarchyError([],all),/at least one/);
  assert.match(hierarchyError([all[2]],all),/requires SALES_PERSON/);
  assert.match(hierarchyError([all[0],all[1]],all),/Include CUSTOMER/);
  assert.match(hierarchyError([all[1],all[2]],all),/Include SALES_MANAGER/);
});
