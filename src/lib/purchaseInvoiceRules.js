const round2 = value => Number(Number(value || 0).toFixed(2));
const clean = value => String(value || "").trim().toUpperCase();
const stateCode = value => clean(value).match(/^\d{2}(?:[A-Z]|$)/)?.[0].slice(0,2) || "";

export function purchaseTaxTreatment({companyGstin,companyState,supplierGstin,supplierState,purchaseType = "GST"} = {}) {
  const companyStateCode=stateCode(companyGstin)||stateCode(companyState),supplierStateCode=stateCode(supplierGstin)||stateCode(supplierState);
  const local=companyStateCode&&supplierStateCode ? companyStateCode===supplierStateCode : companyState&&supplierState ? clean(companyState)===clean(supplierState) : true;
  const gstType=clean(purchaseType)==="NON_GST" ? "NONE" : clean(purchaseType)==="IMPORT"||!local ? "IGST" : "CGST_SGST";
  return {gstType,regionType:local?"LOCAL":"OUTSIDE",companyStateCode,supplierStateCode};
}

export function purchaseCostsForTotal(current,total) {
  const keys=["transportationCost","labourCost","localFreight","miscellaneousCost"];
  const target=round2(Math.max(0,Number(total)||0)),base=keys.reduce((sum,key)=>sum+Math.max(0,Number(current[key])||0),0);
  let allocated=0;
  const result={...current};
  keys.forEach((key,index)=>{
    result[key]=index===keys.length-1 ? round2(target-allocated) : base ? Math.min(round2(target-allocated),round2(target*Math.max(0,Number(current[key])||0)/base)) : 0;
    allocated=round2(allocated+result[key]);
  });
  return result;
}

export function purchaseTaxSplit(invoice,companyGstin = "") {
  if ([invoice.cgstTotal,invoice.sgstTotal,invoice.igstTotal].some(value=>value!=null)) return {cgst:Number(invoice.cgstTotal||0),sgst:Number(invoice.sgstTotal||0),igst:Number(invoice.igstTotal||0)};
  const treatment=invoice.gstType || purchaseTaxTreatment({companyGstin:invoice.companyGstinSnapshot||companyGstin,supplierGstin:invoice.supplierGstinSnapshot,purchaseType:invoice.purchaseType}).gstType;
  const tax=Number(invoice.taxTotal||0),cgst=treatment==="CGST_SGST"?round2(tax/2):0;
  return {cgst,sgst:treatment==="CGST_SGST"?round2(tax-cgst):0,igst:treatment==="IGST"?tax:0};
}
