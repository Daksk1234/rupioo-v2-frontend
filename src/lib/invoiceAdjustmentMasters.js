import {api} from "./api.js";
export async function fetchInvoiceAdjustmentMasters(side) {
  const result = await api("/catalog/invoice-adjustments");
  return (result.items || []).filter(row=>row.status==="ACTIVE"&&(!side||row.appliesTo==="BOTH"||row.appliesTo===side)).map(row=>({...row,id:String(row._id),active:row.status==="ACTIVE"}));
}
