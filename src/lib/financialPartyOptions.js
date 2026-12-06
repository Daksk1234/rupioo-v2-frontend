import {api} from "./api.js";
export async function fetchFinancialPartyOptions(){
 const data=await api("/transactions/voucher-party-options?includeSystemCash=1",{cache:"no-store"});
 const items=Array.isArray(data)?data:(data?.items||[]);
 // Older servers may omit the dedicated option. The bank posting workflow
 // uses the fixed CASH:COMPANY contra identifier, never a generic cash payee.
 const cash=items.find(p=>p.type==="CASH_ACCOUNT");
 return [cash||{type:"CASH_ACCOUNT",id:"CASH:COMPANY",name:"CASH",identifier:"CASH",systemManaged:true},...items.filter(p=>p.type!=="CASH_ACCOUNT")];
}
