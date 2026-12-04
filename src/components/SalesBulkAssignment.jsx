import React,{useEffect,useMemo,useState} from "react";
import {Download} from "lucide-react";
import {api,apiBlob} from "../lib/api.js";
import DataTable from "./DataTable.jsx";
import "../customer-assignment.css";

const itemsOf=value=>Array.isArray(value)?value:value?.items||[];
const addressOf=row=>(row.addresses||[]).find(a=>String(a.type).toUpperCase()==="BILLING")||row.addresses?.[0]||{};
const covers=(person,pincode)=>(person.pincodes||[]).some(pin=>String(pin).trim()===String(pincode??"").trim());
const partyTypeOf=row=>String(row.partyType||"DEBITOR").trim().toUpperCase();
const partyTone=type=>type==="CREDITOR"?"creditor":["DEBITOR","DEBTOR","1"].includes(type)?"debtor":"";
const partyLabel=type=>partyTone(type)==="debtor"?"Debtor":type==="CREDITOR"?"Creditor":type;
export default function SalesBulkAssignment({resource="customers",onAssigned}) {
  const [rows,setRows]=useState([]),[people,setPeople]=useState([]),[selected,setSelected]=useState([]),[q,setQ]=useState(""),[location,setLocation]=useState(""),[person,setPerson]=useState(""),[all,setAll]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [downloading,setDownloading]=useState(false);
  const load=async()=>{
    setBusy(true);
    try {
      const url=resource==="leads"?"/leads":"/customers";
      const suffix=resource==="customers"&&!all?"&unassigned=true":"";
      const [first,users]=await Promise.all([api(`${url}?limit=200&page=1${suffix}`),api("/access/sales-pincode-users")]);
      const collected=[...itemsOf(first)];
      // Fetch in bounded parallel batches rather than one request per row/page.
      for(let page=2;page<=Number(first.meta?.pages||1);page+=6){
        const batch=await Promise.all(Array.from({length:Math.min(6,first.meta.pages-page+1)},(_,i)=>api(`${url}?limit=200&page=${page+i}${suffix}`)));
        collected.push(...batch.flatMap(itemsOf));
      }
      setRows(collected.filter(r=>resource!=="leads"||!["CUSTOMER","REJECTED","CANCELLED","DELETED"].includes(r.stage)));
      setPeople(itemsOf(users).filter(p=>p.roleCode==="SALES_PERSON"&&p.status==="ACTIVE"));setSelected([]);
    }catch(e){setMessage(e.message)}finally{setBusy(false)}
  };
  useEffect(()=>{load()},[resource,all]);
  const normalized=useMemo(()=>rows.map(r=>({id:String(resource==="leads"?r._id:r.globalCustomerId),name:r.companyName||r.localName||r.global?.tradeName||r.global?.legalName||"Customer",partyType:partyTypeOf(r),pincode:resource==="leads"?r.pincode:addressOf(r).pincode,location:resource==="leads"?[r.city,r.state].filter(Boolean).join(", "):[addressOf(r).area,addressOf(r).city,addressOf(r).district,addressOf(r).state].filter(Boolean).join(", "),assigned:resource==="leads"?r.assignedUser?.name:r.salespersonDetails?.name})),[rows,resource]);
  const visible=normalized.filter(r=>(!q||[r.name,r.pincode,r.location].join(" ").toLowerCase().includes(q.toLowerCase()))&&(!location||r.location===location));
  const targetRows=normalized.filter(r=>selected.includes(r.id));
  const eligible=p=>targetRows.every(r=>covers(p,r.pincode));
  const downloadList=async()=>{
    setDownloading(true);setMessage("");
    try{
      const file=await apiBlob("/customers/assignment-list.xlsx",{method:"POST",body:JSON.stringify({ids:visible.map(row=>row.id),includeAssigned:all})});
      const url=URL.createObjectURL(file.blob);
      const link=document.createElement("a");
      link.href=url;
      link.download=`${all?"customer-assignment-list":"unassigned-customers"}-${new Date().toISOString().slice(0,10)}.xlsx`;
      document.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),0);
    }catch(e){setMessage(e.message)}finally{setDownloading(false)}
  };
  const assign=async(salespersonId,ids,assignPincodes=false)=>{
    setBusy(true);setMessage("");
    try{const result=await api("/access/sales-bulk-assign",{method:"POST",body:JSON.stringify({resource,salespersonId,ids,assignPincodes})});setMessage(`${result.updated||0} assigned; ${result.invalid||0} could not be assigned.${result.errors?.length?" "+result.errors.map(e=>`${e.pincode}: ${e.error}`).join("; "):""}`);await load();onAssigned?.()}catch(e){setMessage(e.message)}finally{setBusy(false)}
  };
  const autoAssign=async()=>{
    const ids=selected.length?selected:visible.map(row=>row.id);
    if(!ids.length)return;
    setBusy(true);setMessage("");
    const totals={updated:0,noCoverage:0,invalidPincodes:0,skipped:0};
    let error="";
    try{
      for(let index=0;index<ids.length;index+=2000){
        const result=await api("/access/sales-auto-assign",{method:"POST",body:JSON.stringify({ids:ids.slice(index,index+2000)})});
        Object.keys(totals).forEach(key=>totals[key]+=Number(result[key]||0));
      }
    }catch(e){error=` Auto-assignment stopped: ${e.message}`}
    setMessage(`${totals.updated} assigned; ${totals.noCoverage} without pincode coverage; ${totals.invalidPincodes} with invalid pincodes; ${totals.skipped} already assigned or excluded.${error}`);
    await load();onAssigned?.();setBusy(false);
  };
  return <section className="panel">
    <div className="masterActionRow">
      <input aria-label="Search assignments" placeholder="Search name or pincode" value={q} onChange={e=>setQ(e.target.value)}/>
      <select aria-label="Location" value={location} onChange={e=>setLocation(e.target.value)}><option value="">All locations</option>{[...new Set(normalized.map(r=>r.location).filter(Boolean))].sort().map(value=><option key={value}>{value}</option>)}</select>
      {resource==="customers"&&<label><input type="checkbox" disabled={busy} checked={all} onChange={e=>setAll(e.target.checked)}/>Include assigned customers</label>}
      <button className="btn ghost" disabled={busy} onClick={load}>Refresh</button>
      {resource==="customers"&&<button type="button" className="btn ghost" disabled={busy||downloading||!visible.length} onClick={downloadList} title="Download all customers matching the current search and location filters"><Download size={15}/>{downloading?"Downloading...":"Download Excel"}</button>}
      {resource==="customers"&&<button className="btn primary" disabled={busy||!visible.length} onClick={autoAssign}>Auto Assign by Pincode</button>}
      <span>{selected.length} selected</span>
      <select aria-label="Salesperson for selected rows" disabled={busy} value={person} onChange={e=>setPerson(e.target.value)}><option value="">Select salesperson</option>{people.map(p=><option key={p._id} value={p._id} disabled={!eligible(p)}>{p.name}{!eligible(p)?" (pincode not allotted)":""}</option>)}</select>
      <button className="btn primary" disabled={busy||!selected.length||!people.some(p=>String(p._id)===person&&eligible(p))} onClick={()=>assign(person,selected)}>Assign Selected</button>
      <details><summary>Assign pincode + selected records</summary><div className="masterActionRow"><select aria-label="Salesperson for new pincode assignment" disabled={busy} value={person} onChange={e=>setPerson(e.target.value)}><option value="">Select salesperson</option>{people.map(p=><option key={p._id} value={p._id}>{p.name}</option>)}</select><button className="btn primary" disabled={busy||!selected.length||!person} onClick={()=>assign(person,selected,true)}>Assign Pincodes + Selected</button></div></details>
    </div>
    {message&&<div className="resultBanner" role="status">{message}</div>}
    {!busy&&!people.length&&<div className="resultBanner" role="status">No active Sales Persons found. Check Sales Person roles and pincode allotments.</div>}
    {resource==="customers"&&<p className="customerAssignmentLegend"><span className="customerAssignmentType debtor">Debtors: green</span><span className="customerAssignmentType creditor">Creditors: red</span><span>Create Target requires all active debtors to have a salesperson. Creditors can remain unassigned.</span></p>}
    <DataTable className={resource==="customers"?"customerAssignmentTable":""} rowClassName={r=>resource==="customers"&&partyTone(r.partyType)?`customerAssignmentRow--${partyTone(r.partyType)}`:""} rows={visible} rowId={r=>r.id} selectable selectedIds={selected} onToggle={id=>setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id])} onToggleAll={(checked,ids)=>setSelected(s=>checked?[...new Set([...s,...ids])]:s.filter(id=>!ids.includes(id)))} columns={[
      {key:"name",label:resource==="leads"?"Lead":"Customer",className:"customerAssignmentName"},
      ...(resource==="customers"?[{key:"partyType",label:"Party Type",render:r=><span className={`customerAssignmentType ${partyTone(r.partyType)}`}>{partyLabel(r.partyType)}</span>}]:[]),
      {key:"pincode",label:"Pincode"},{key:"location",label:"Location"},{key:"assigned",label:"Current Salesperson"},
      {key:"assign",label:"Assign Salesperson",render:r=><select disabled={busy} aria-label={`Assign ${r.name}`} value="" onChange={e=>e.target.value&&assign(e.target.value,[r.id])}><option value="">{people.some(p=>covers(p,r.pincode))?"Select salesperson":"No pincode allotment"}</option>{people.map(p=><option key={p._id} value={p._id} disabled={!covers(p,r.pincode)}>{p.name}{!covers(p,r.pincode)?" (pincode not allotted)":""}</option>)}</select>}
    ]}/>
    <small>{visible.length} records. Select all after filtering by location to assign a whole area at once.</small>
    {resource==="customers"&&<p><small>Auto Assign uses selected customers, or all filtered customers when none are selected. It keeps existing assignments and uses active Sales Persons with matching pincode allotments. Shared pincodes go to the person with the fewest customers.</small></p>}
  </section>;
}
