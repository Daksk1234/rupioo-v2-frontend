const round=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;
export function targetProductRow(product,previous={}){
  const secondarySize=Number(product.qtyInBag)||1,primaryQty=previous.primaryQty??'',basicPrice=Number(product.salePrice)||0;
  return {productId:String(product._id),productName:product.name,category:product.category,subCategory:product.subCategory,color:product.color,primaryQty,secondaryQty:primaryQty===''?'':Number(primaryQty)/secondarySize,basicPrice,secondarySize,primaryUnitName:product.basicUnit||'PCS',secondaryUnitName:product.packingUnitName||product.packingUnit||'',targetAmount:round(Number(primaryQty)*basicPrice)};
}
export function updateTargetProduct(row,key,value){
  const next={...row,[key]:value},size=Number(row.secondarySize)||1;
  if(key==='secondaryQty')next.primaryQty=value===''?'':round(Number(value)*size);
  if(key==='primaryQty')next.secondaryQty=value===''?'':Number(value)/size;
  next.targetAmount=round(Number(next.primaryQty||0)*Number(next.basicPrice||0));
  return next;
}
export function targetPeriodEnd(startsOn,period){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(startsOn))return '';
  const [year,month]=startsOn.split('-').map(Number);
  if(period==='YEARLY')return `${year+(month>=4?1:0)}-03-31`;
  if(period==='MONTHLY')return new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
  return '';
}

export function customerTargetProductPreview(row){
  const size=Number(row.secondarySize),primary=Number(row.primaryQty||0),unit=String(row.secondaryUnitName||'').trim().toUpperCase(),primaryUnit=String(row.primaryUnitName||'').trim().toUpperCase();
  if(!(size>0&&(size!==1||Boolean(unit&&unit!==primaryUnit)))||primary<0)return row;
  if(primary===0)return {...row,secondaryQty:0,primaryQty:0,targetAmount:0};
  const exact=primary/size,nearest=Math.round(exact);
  const secondaryQty=nearest>0&&Math.abs(exact-nearest)<=Number.EPSILON*Math.max(1,exact)*8?nearest:Math.ceil(exact);
  const primaryQty=round(secondaryQty*size);
  return {...row,secondaryQty,primaryQty,targetAmount:round(primaryQty*Number(row.basicPrice||0))};
}
