import {useEffect} from "react";
import {api} from "./api.js";
export default function useInvoiceHsnRates({rows,date,setRows,recalc,onError}) {
  const codes=[...new Set(rows.map(row=>row.hsnCode).filter(Boolean))].sort().join(",");
  useEffect(()=>{
    if(!codes||!date)return;
    let active=true;
    api(`/reference/hsn-rates?codes=${encodeURIComponent(codes)}&date=${encodeURIComponent(date)}`).then(result=>{
      if(!active)return;
      const rates=new Map((result.items||[]).filter(row=>row.rateHistory?.length).map(row=>[row.code,Number(row.gstRate)]));
      if(!rates.size)return;
      setRows(current=>current.map(row=>rates.has(row.hsnCode)&&Number(row.gstRate)!==rates.get(row.hsnCode)?recalc({...row,gstRate:rates.get(row.hsnCode)}):row));
    }).catch(error=>{if(active)onError?.(error.message);});
    return()=>{active=false;};
  },[codes,date]);
}
