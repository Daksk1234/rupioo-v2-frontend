import React,{useEffect,useRef,useState} from "react";
import {Plus,RefreshCw,Search,Trash2,X} from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import BulkTools from "../components/BulkTools.jsx";
import DataTable from "../components/DataTable.jsx";
import EditMasterLink from "../components/EditMasterLink.jsx";
import SalesBulkAssignment from "../components/SalesBulkAssignment.jsx";
import {api,getUser} from "../lib/api.js";
import {goToAppRoute} from "../lib/appLocation.js";

const blank=()=>({companyName:"",address:"",mobile:"",pincode:"",contactPerson:"",whatsapp:"",email:"",city:"",state:"",productInterest:""});
const bulkFields=[{key:"companyName",label:"Party Name",example:"ABC Traders"},{key:"address",label:"Address"},{key:"mobile",label:"Mobile No.",example:"9876543210"},{key:"pincode",label:"Pincode",example:"781001"},{key:"city",label:"City"},{key:"state",label:"State"},{key:"contactPerson",label:"Contact Person"},{key:"whatsapp",label:"WhatsApp"},{key:"email",label:"Email"},{key:"productInterest",label:"Product Interest"}];
const reasons=["Not interested","Price not suitable","Business closed","Duplicate lead","Unable to contact","Other"];
const digits=v=>String(v||"").replace(/\D/g,"");
const date=v=>v?new Date(v).toLocaleString("en-IN"):"—";
const bucket=r=>r.stage==="CUSTOMER"?"converted":["REJECTED","CANCELLED"].includes(r.stage)?"rejected":r.stage==="FOLLOW_UP"?"followup":"open";
const pending=r=>["DRAFT","PENDING_VERIFICATION","HOLD","SENT_BACK"].includes(r.conversion?.status)||["CONVERSION_IN_PROGRESS","PENDING_VERIFICATION"].includes(r.stage);

export default function LeadPage(){
  const [view,setView]=useState("register"),[tab,setTab]=useState("open"),[rows,setRows]=useState([]),[q,setQ]=useState(""),[pin,setPin]=useState(""),[page,setPage]=useState(1),[meta,setMeta]=useState({pages:1,total:0}),[selected,setSelected]=useState([]);
  const [message,setMessage]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[form,setForm]=useState(null),[editing,setEditing]=useState(null),[detail,setDetail]=useState(null),[action,setAction]=useState(""),[note,setNote]=useState(""),[reason,setReason]=useState(""),[assignOpen,setAssignOpen]=useState(false),[creation,setCreation]=useState([]),[conversion,setConversion]=useState([]);
  const working=useRef(false),admin=["MASTER","SUPERADMIN"].includes(getUser()?.role);
  const load=async(next=page,nextTab=tab)=>{setBusy(true);try{const d=await api(`/leads?limit=50&page=${next}&bucket=${nextTab}&q=${encodeURIComponent(q)}&pincode=${encodeURIComponent(pin)}`);setRows(d.items||[]);setMeta(d.meta||{pages:1,total:0});setPage(next);setSelected([])}catch(e){setError(e.message)}finally{setBusy(false)}};
  const loadRequests=async()=>{try{const [c,v]=await Promise.all([api("/leads/creation-requests?limit=200&status=PENDING"),api("/customers/approvals?limit=200")]);setCreation(c.items||[]);setConversion(v.items||[])}catch(e){setError(e.message)}};
  useEffect(()=>{load(1,tab)},[tab]);
  useEffect(()=>{if(view!=="register")loadRequests()},[view]);
  const run=async(work)=>{if(working.current)return;working.current=true;setBusy(true);setError("");setMessage("");try{await work()}catch(e){setError(e.message)}finally{working.current=false;setBusy(false)}};
  const openDetail=async r=>{try{setDetail(await api(`/leads/${r._id}`));setAction("");setNote("");setReason("")}catch(e){setError(e.message)}};
  const openEdit=r=>{setEditing(r||null);setForm({...blank(),...(r||{}),productInterest:Array.isArray(r?.productInterest)?r.productInterest.join(", "):r?.productInterest||""})};
  const save=()=>run(async()=>{
    if(!form.companyName.trim()||!form.address.trim()||digits(form.mobile).length!==10||digits(form.pincode).length!==6)throw new Error("Party name, address, ten-digit mobile and six-digit pincode are required.");
    await api(editing?`/leads/${editing._id}`:"/leads",{method:editing?"PUT":"POST",body:JSON.stringify(Object.fromEntries(Object.keys(blank()).map(k=>[k,form[k]])))});
    setForm(null);setMessage(editing?"Lead updated":"Lead created");if(detail)await openDetail(detail.lead);await load(1);
  });
  const follow=()=>run(async()=>{
    if(!note.trim())throw new Error("Enter follow-up remarks.");
    await api(`/leads/${detail.lead._id}/follow-up`,{method:"POST",body:JSON.stringify({type:"FOLLOW_UP",note:note.trim(),requestId:crypto.randomUUID()})});
    setAction("");setNote("");await openDetail(detail.lead);await load(1);setMessage("Follow-up saved");
  });
  const reject=()=>run(async()=>{
    if(!reason)throw new Error("Select a rejection reason.");
    await api(`/leads/${detail.lead._id}/reject`,{method:"POST",body:JSON.stringify({reason,note})});setAction("");await openDetail(detail.lead);await load(1);setMessage("Lead rejected");
  });
  const convert=()=>run(async()=>{const d=await api(`/leads/${detail.lead._id}/start-conversion`,{method:"POST",body:"{}"});goToAppRoute(d.customerUrl||`/dms/customers?leadId=${encodeURIComponent(detail.lead.leadId)}`)});
  const remove=r=>run(async()=>{if(!window.confirm(`Delete ${r.companyName}?`))return;await api(`/leads/${r._id}`,{method:"DELETE"});setDetail(null);await load(1);setMessage("Lead deleted");});
  const review=(type,id,decision)=>run(async()=>{await api(type==="creation"?`/leads/creation-requests/${id}/review`:`/customers/${encodeURIComponent(id)}/approval`,{method:"POST",body:JSON.stringify({action:decision})});setMessage(`Request ${decision.toLowerCase()}d`);await loadRequests();await load(1)});
  const timeline=(detail?.lead?.activities||[]).filter(a=>a&&typeof a==="object"&&["FOLLOW_UP","CALL","WHATSAPP","OTHER"].includes(a.type));
  const timelineUnique=timeline.filter((a,i)=>timeline.findIndex(b=>b.type===a.type&&String(b.at)===String(a.at)&&b.note===a.note)===i).slice().reverse();
  const closed=detail&&bucket(detail.lead)==="converted",rejected=detail&&bucket(detail.lead)==="rejected";
  return <>
    <PageHeader title="Sales Leads" description="Manage leads, follow-ups and customer conversion." actions={false}/>
    <div className="leadRegisterTabs">{[["register","Lead Register"],["creation","Creation Requests"],["conversion","Conversion Requests"]].map(([key,label])=><button key={key} className={view===key?"active":""} onClick={()=>setView(key)}>{label}</button>)}</div>
    {message&&<div className="resultBanner good" role="status">{message}</div>}{error&&<div className="resultBanner bad" role="alert">{error}</div>}
    {view==="register"&&<section className="panel">
      <div className="masterActionRow"><div className="searchBox"><Search size={16}/><input value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==="Enter"&&load(1)} placeholder="Search party, mobile, address..."/></div><input value={pin} maxLength={6} onChange={e=>setPin(digits(e.target.value).slice(0,6))} placeholder="Pincode" aria-label="Pincode filter"/><button className="btn ghost" onClick={()=>load(1)}><Search size={15}/>Search</button><button className="btn ghost" onClick={()=>load(page)} disabled={busy}><RefreshCw size={15}/>Refresh</button><button className="btn primary" onClick={()=>openEdit(null)}><Plus size={15}/>Add Lead</button>{admin&&<button className="btn ghost" onClick={()=>setAssignOpen(true)}>Bulk Assign Leads</button>}</div>
      <div className="leadRegisterTabs">{[["open","Open"],["followup","Follow-up"],["converted","Converted"],["rejected","Rejected"]].map(([key,label])=><button key={key} className={tab===key?"active":""} onClick={()=>setTab(key)}>{label}</button>)}</div>
      <BulkTools endpoint="/leads" fields={bulkFields} selectedIds={selected} onClear={()=>setSelected([])} onDone={()=>load(1)} allowEdit={false} templateName="leads-template.csv"/>
      <DataTable rows={rows} selectable selectedIds={selected} onToggle={id=>setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id])} onToggleAll={(checked,ids)=>setSelected(s=>checked?[...new Set([...s,...ids])]:s.filter(x=>!ids.includes(x)))} columns={[
        {key:"companyName",label:"Party Name",render:r=><EditMasterLink onClick={()=>openDetail(r)}>{r.companyName}</EditMasterLink>},{key:"mobile",label:"Mobile"},{key:"address",label:"Address"},{key:"pincode",label:"Pincode"},{key:"city",label:"City"},{key:"assigned",label:"Salesperson",render:r=>r.assignedUser?.name||"Unassigned"},{key:"stage",label:"Status",render:r=>pending(r)?"Pending conversion":{open:"Open",followup:"Follow-up",converted:"Converted",rejected:"Rejected"}[bucket(r)]},{key:"lastFollowUp",label:"Last Follow-up",render:r=>date((r.activities||[]).filter(a=>["FOLLOW_UP","CALL","WHATSAPP","OTHER"].includes(a?.type)).at(-1)?.at)},{key:"lastActivityAt",label:"Last Updated",render:r=>date(r.lastActivityAt)}
      ]}/>
      <div className="paginationBar"><span>{meta.total} leads · Page {page} of {Math.max(1,meta.pages)}</span><div><button className="btn ghost" disabled={busy||page<=1} onClick={()=>load(page-1)}>Previous</button><button className="btn ghost" disabled={busy||page>=meta.pages} onClick={()=>load(page+1)}>Next</button></div></div>
    </section>}
    {view==="creation"&&<section className="panel"><button className="btn ghost" onClick={loadRequests}>Refresh</button><DataTable rows={creation} columns={[{key:"companyName",label:"Party"},{key:"pincode",label:"Pincode"},{key:"requestedByName",label:"Requested By"},{key:"status",label:"Status"},{key:"actions",label:"Review",render:r=>admin?<div className="rowActions"><button disabled={busy} onClick={()=>review("creation",r._id,"APPROVE")}>Approve</button><button disabled={busy} onClick={()=>review("creation",r._id,"REJECT")}>Reject</button></div>:"Pending review"}]}/></section>}
    {view==="conversion"&&<section className="panel"><button className="btn ghost" onClick={loadRequests}>Refresh</button><DataTable rows={conversion} rowId={r=>r.globalCustomerId} columns={[{key:"localName",label:"Customer"},{key:"status",label:"Status"},{key:"actions",label:"Review",render:r=>admin?<div className="rowActions"><button disabled={busy} onClick={()=>review("conversion",r.globalCustomerId,"APPROVE")}>Approve</button><button disabled={busy} onClick={()=>review("conversion",r.globalCustomerId,"REJECT")}>Reject</button></div>:"Pending review"}]}/></section>}
    {form&&<div className="modalOverlay"><section className="panel modalPanel extraWideModal"><div className="formTitle"><h3>{editing?"Edit Lead":"Create Lead"}</h3><button className="iconBtn" onClick={()=>setForm(null)}><X/></button></div><div className="formGrid">{bulkFields.map(f=><label key={f.key}>{f.label}{["companyName","address","mobile","pincode"].includes(f.key)?" *":""}<input value={form[f.key]??""} onChange={e=>setForm(x=>({...x,[f.key]:e.target.value}))}/></label>)}</div><div className="formActions"><button className="btn ghost" onClick={()=>setForm(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>Save Lead</button></div></section></div>}
    {detail&&!form&&<div className="modalOverlay"><section className="panel modalPanel extraWideModal"><div className="formTitle"><div><h3>{detail.lead.companyName}</h3><span>{pending(detail.lead)?"Pending conversion":bucket(detail.lead)} · {detail.lead.mobile} · {detail.lead.pincode}</span></div><button className="iconBtn" onClick={()=>setDetail(null)}><X/></button></div><p>{detail.lead.address}</p>
      <div className="masterActionRow"><button className="btn ghost" onClick={()=>openEdit(detail.lead)}>Edit</button><button className="btn danger" disabled={busy} onClick={()=>remove(detail.lead)}><Trash2 size={15}/>Delete</button>{!closed&&<button className="btn ghost" onClick={()=>{setAction("follow");setNote("")}}>Add Follow-up</button>}{!closed&&!rejected&&<><button className="btn danger" onClick={()=>{setAction("reject");setReason("");setNote("")}}>Rejected</button><button className="btn primary" disabled={busy||detail.lead.stage==="PENDING_VERIFICATION"} onClick={convert}>{pending(detail.lead)?"Resume Conversion":"Convert to Customer"}</button></>}</div>
      {action==="follow"&&<div className="panel"><p>Follow-up date: {new Date().toLocaleDateString("en-IN")}</p><label>Remarks<textarea value={note} onChange={e=>setNote(e.target.value)}/></label><button className="btn primary" disabled={busy} onClick={follow}>Save Follow-up</button></div>}
      {action==="reject"&&<div className="panel"><label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="">Select reason</option>{reasons.map(r=><option key={r}>{r}</option>)}</select></label><label>Additional note<textarea value={note} onChange={e=>setNote(e.target.value)}/></label><button className="btn danger" disabled={busy} onClick={reject}>Reject Lead</button></div>}
      <h3>Follow-up Timeline</h3>{timelineUnique.length?timelineUnique.map((a,i)=><div className="panel" key={a.requestId||`${a.at}-${i}`}><strong>{date(a.at)}</strong><p>{a.note||a.outcome}</p></div>):<p>No follow-ups yet.</p>}
      {rejected&&<p>Rejection reason: {detail.lead.activities?.filter(a=>a.type==="REJECTED").at(-1)?.outcome||detail.lead.cancellation?.reason||"—"}</p>}
    </section></div>}
    {assignOpen&&<div className="modalOverlay"><section className="panel modalPanel extraWideModal"><div className="formTitle"><h3>Assign Leads by Location</h3><button className="iconBtn" onClick={()=>setAssignOpen(false)}><X/></button></div><SalesBulkAssignment resource="leads" onAssigned={()=>load(1)}/></section></div>}
  </>;
}
