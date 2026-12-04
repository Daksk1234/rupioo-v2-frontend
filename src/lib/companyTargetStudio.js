import {targetProductRow,updateTargetProduct} from './targetProductForm.js';
import {financialYearFromDate} from './financialYear.js';
const round=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;
export const selectedTargetProducts=rows=>rows.filter(row=>row.primaryQty!==''&&row.primaryQty!=null&&Number(row.primaryQty)!==0);
export const targetRowValue=row=>Number.isFinite(Number(row.primaryQty)*Number(row.basicPrice))?round(Number(row.primaryQty)*Number(row.basicPrice)):0;
export async function loadTargetCatalog(request,onProgress=()=>{}){
  const first=await request('/targets/plans/catalog?page=1&limit=500'),pages=Number(first.meta?.pages||1),items=[...(first.items||[])];
  if(!Number.isInteger(pages)||pages<0||pages>1000)throw new Error('The product catalogue could not be loaded completely');
  onProgress(items.length);
  for(let page=2;page<=pages;page+=4){
    const batch=await Promise.all(Array.from({length:Math.min(4,pages-page+1)},(_,i)=>request(`/targets/plans/catalog?page=${page+i}&limit=500`)));
    for(const result of batch)items.push(...(result.items||[]));onProgress(items.length);
  }
  const unique=[...new Map(items.map(product=>[String(product._id),product])).values()];
  if(first.meta?.total!=null&&unique.length!==Number(first.meta.total))throw new Error('The product list changed while loading. Reload the catalogue to include every product.');
  return unique;
}
export function groupTargetCatalog(catalog,rows=[]){
  const saved=new Map(rows.map(row=>[String(row.productId),row])),known=new Set(catalog.map(product=>String(product._id))),groups=new Map();
  const products=[...catalog,...rows.filter(row=>!known.has(String(row.productId))).map(row=>({...row,_id:row.productId,name:row.productName,unavailable:true,category:'Unavailable products',subCategory:'Remove before publishing'}))];
  for(const product of products){
    const category=String(product.category||'Uncategorised'),subCategory=String(product.subCategory||'General'),key=JSON.stringify([category,subCategory]);
    if(!groups.has(key))groups.set(key,{key,category,subCategory,products:[]});
    const prior=saved.get(String(product._id)),row={...targetProductRow(product),...prior,category,subCategory};
    groups.get(key).products.push({...product,target:row});
  }
  return [...groups.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.subCategory.localeCompare(b.subCategory));
}
export function patchCatalogTarget(rows,product,key,value){
  const id=String(product._id),existing=rows.find(row=>String(row.productId)===id),next=updateTargetProduct(existing||targetProductRow(product),key,value);
  return existing?rows.map(row=>String(row.productId)===id?next:row):[...rows,next];
}
function monthsBetween(from,to){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||to<from||Number.isNaN(Date.parse(from))||Number.isNaN(Date.parse(to)))return [];
  const months=[],date=new Date(`${from.slice(0,7)}-01T00:00:00Z`);
  while(date.toISOString().slice(0,7)<=to.slice(0,7)){months.push(date.toISOString().slice(0,7));if(months.length>60)return [];date.setUTCMonth(date.getUTCMonth()+1);}return months;
}
export function targetStudioTotals(rows,from,to,monthly){
  const selected=selectedTargetProducts(rows),months=monthsBetween(from,to),years=[...new Set(months.map(month=>financialYearFromDate(`${month}-01`)))],groups=new Map();
  for(const row of selected){
    const key=JSON.stringify([row.category||'Uncategorised',row.subCategory||'General']);
    if(!groups.has(key))groups.set(key,{key,category:row.category||'Uncategorised',subCategory:row.subCategory||'General',byYear:Object.fromEntries(years.map(year=>[year,0])),total:0,count:0});
    const group=groups.get(key);group.count++;
    const cents=Math.round(targetRowValue(row)*100),base=months.length?Math.floor(cents/months.length):0,remainder=cents-base*months.length;
    for(let i=0;i<months.length;i++){
      const month=months[i],year=financialYearFromDate(`${month}-01`),amount=monthly?(monthly.find(item=>item.month===month)?.productTargets||[]).filter(item=>String(item.productId)===String(row.productId)).reduce((sum,item)=>sum+Number(item.targetAmount||0),0):(base+(i<remainder?1:0))/100;
      group.byYear[year]=round(group.byYear[year]+amount);group.total=round(group.total+amount);
    }
  }
  const items=[...groups.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.subCategory.localeCompare(b.subCategory)),byYear=Object.fromEntries(years.map(year=>[year,round(items.reduce((sum,group)=>sum+group.byYear[year],0))]));
  return {groups:items,years,byYear,total:round(items.reduce((sum,group)=>sum+group.total,0)),count:selected.length,months:months.length};
}
