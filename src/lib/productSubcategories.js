const clean=value=>String(value||'').trim().replace(/\s+/g,' ');
const compare=(a,b)=>a.localeCompare(b,'en-IN',{numeric:true,sensitivity:'base'});

export function groupProductsBySubcategory(rows){
  const groups=new Map();
  for(const row of rows){
    const category=clean(row.category),subcategory=clean(row.subCategory);
    const key=JSON.stringify([category.toLowerCase(),subcategory.toLowerCase()]);
    if(!groups.has(key))groups.set(key,{key,category,name:subcategory||'Unassigned subcategory',unassigned:!subcategory,rows:[]});
    groups.get(key).rows.push(row);
  }
  return [...groups.values()].sort((a,b)=>Number(a.unassigned)-Number(b.unassigned)||compare(a.name,b.name)||compare(a.category,b.category))
    .map(group=>({...group,rows:[...group.rows].sort((a,b)=>compare(a.name||'',b.name||''))}));
}

// Fetch all matches before grouping so a subcategory is never split by the
// API's flat pagination. Requests run in bounded batches, with stale loads ignored.
export async function loadProductListRows(fetchPage,isCurrent=()=>true){
  const first=await fetchPage(1);
  if(!isCurrent())return null;
  const items=[...(first.items||[])],pages=Math.max(1,Number(first.meta?.pages)||1);
  for(let start=2;start<=pages;start+=3){
    const results=await Promise.all(Array.from({length:Math.min(3,pages-start+1)},(_,index)=>fetchPage(start+index)));
    if(!isCurrent())return null;
    for(const result of results)items.push(...(result.items||[]));
  }
  return [...new Map(items.map(item=>[String(item._id),item])).values()];
}
