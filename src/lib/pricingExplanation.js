// Both the summary cards and detailed ledger use one direction and one source
// of exact amounts. Final-price rounding is a separate, visible operation.
export function pricingExplanation(price,reverse=false) {
  const start=reverse?price.mrp:price.mode==='MRP_TO_SALE'?price.basicExact:price.salePrice;
  const taxable=reverse?price.mrpExGstExact:price.buildExGstExact;
  const tax=reverse?price.gstAmountExact:price.buildGstExact;
  const rawFinal=reverse?price.basicExact:price.buildExGstExact+price.buildGstExact;
  const final=reverse?price.reverseBasic:price.mrp;
  const gst={code:'GST',scope:'GST',name:reverse?'Remove GST':'Add GST',percent:price.gstRate,beforeExact:reverse?price.mrp:taxable,afterExact:reverse?taxable:rawFinal,amountExact:tax};
  const rows=reverse?[gst,...price.discountSteps]:[...price.buildSteps,gst];
  const grade=price.discountSteps.find(row=>row.code==='GRADE');
  const afterGrade=grade?.afterExact??taxable;
  const other=price.discountSteps.find(row=>row.code==='OTHER');
  const afterOther=other?.afterExact??afterGrade;
  const summary=reverse?[
    {key:'start',title:'MRP',value:start,detail:'GST included'},
    {key:'gst',title:`Remove GST ${price.gstRate}%`,value:taxable,before:start,percent:price.gstRate},
    {key:'grade',title:`Grade discount ${price.gradeDiscountPct}%`,value:afterGrade,before:taxable,percent:price.gradeDiscountPct},
    {key:'other',title:`Other allowance ${price.regularReserves.otherPct}%`,value:afterOther,before:afterGrade,percent:price.regularReserves.otherPct},
    {key:'regular',title:'Regular discounts',value:price.basicExact,detail:'Divide by each added percentage'},
    {key:'final',title:'Final basic',value:final,rounded:true,detail:'Rounded to paise'},
  ]:[
    {key:'start',title:'Basic sale price',value:start,detail:'Your entered basic'},
    {key:'regular',title:'Through yearly discount',value:price.beforeOtherExact,detail:'Cash, quantity, monthly, yearly'},
    {key:'other',title:`Other allowance ${price.regularReserves.otherPct}%`,value:price.afterRegularExact,before:price.beforeOtherExact,percent:price.regularReserves.otherPct},
    {key:'grade',title:`Grade discount ${price.gradeDiscountPct}%`,value:taxable,before:price.afterRegularExact,percent:price.gradeDiscountPct},
    {key:'gst',title:`GST ${price.gstRate}%`,value:rawFinal,before:taxable,percent:price.gstRate},
    {key:'final',title:'Final MRP',value:final,rounded:true,detail:'Rounded to paise'},
  ];
  return {reverse,start,taxable,tax,rawFinal,final,rows,summary,rounding:final-rawFinal};
}
