import React,{useMemo,useState} from "react";

// A full native select is deliberate: datalist implementations cap visible
// suggestions and hide accounts when the directory is large. Search does not
// mutate the chosen party; options keep their complete disambiguating labels.
export default function FinancialPartyPicker({value="",onChange,options=[],placeholder="Search party / ledger",allowManual=false,ariaLabel="Party"}){
 const [query,setQuery]=useState("");
 const list=useMemo(()=>[...new Map(options.map(o=>[o.value,o])).values()], [options]);
 const selected=list.find(o=>o.value===value);
 const q=query.trim().toUpperCase();
 const filtered=list.filter(o=>o.value===value||!q||`${o.value} ${o.group||""}`.toUpperCase().includes(q));
 const groups=["SYSTEM CASH","LEDGER ACCOUNTS","CUSTOMERS / SUPPLIERS","INDIVIDUAL USERS","BANK ACCOUNTS","TRANSPORTERS","OTHER"];
 return <div style={{display:"grid",gap:4,minWidth:0}}>
  <input aria-label={`${ariaLabel} search`} value={query} onChange={e=>setQuery(e.target.value)} placeholder={placeholder}/>
  <select aria-label={ariaLabel} value={selected?.value||""} onChange={e=>{onChange(e.target.value);setQuery("");}} style={{width:"100%",minWidth:0}}>
   <option value="">{value&&!selected?`CURRENT: ${value}`:`SELECT PARTY (${filtered.length})`}</option>
   {groups.map(group=>{const rows=filtered.filter(o=>(o.group||"OTHER")===group);return rows.length?<optgroup key={group} label={group}>{rows.map(o=><option key={o.value} value={o.value}>{o.value.toUpperCase()}</option>)}</optgroup>:null;})}
  </select>
  {allowManual&&q&&!list.some(o=>o.value.toUpperCase()===q)&&<button type="button" className="btn ghost" onClick={()=>{onChange(query.trim());setQuery("");}}>USE TYPED NAME</button>}
 </div>;
}
export const financialPartyGroup=p=>p.type==="CASH_ACCOUNT"?"SYSTEM CASH":p.ledgerAccount?"LEDGER ACCOUNTS":p.type==="CUSTOMER"?"CUSTOMERS / SUPPLIERS":p.type==="USER"?"INDIVIDUAL USERS":p.type==="BANK_ACCOUNT"?"BANK ACCOUNTS":p.type==="TRANSPORTER"?"TRANSPORTERS":"OTHER";
