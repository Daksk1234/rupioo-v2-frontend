// Keep the complete FY in one edit session, including rows beyond the current
// month's page. A failed/expired page rejects the load instead of editing a
// silently truncated year.
export async function loadCashbookYearRows(fetchPage){
 const rows=[];let pages=1;
 for(let page=1;page<=pages;page++){
  const result=await fetchPage(page);
  rows.push(...(result.items||[]));
  pages=Math.max(1,Number(result.meta?.pages)||1);
 }
 return rows.reverse();
}

export function cashbookRowsForMonth(rows,financialYear,month){
 const months=['April','May','June','July','August','September','October','November','December','January','February','March'];
 const index=months.indexOf(month);
 if(index<0)return [];
 const year=Number(financialYear.slice(0,4))+(index>=9?1:0);
 const prefix=`${year}-${String((index+3)%12+1).padStart(2,'0')}`;
 return rows.filter(row=>String(row.date).slice(0,7)===prefix);
}
