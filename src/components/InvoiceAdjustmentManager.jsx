import React,{useEffect,useState} from "react";
import {api,getUser} from "../lib/api.js";
const blank={title:"",type:"Discount",method:"Percentage",value:0,appliesTo:"BOTH",status:"ACTIVE"};
export default function InvoiceAdjustmentManager(){
  const [rows,setRows]=useState([]),[form,setForm]=useState(null),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
  const canManage=["MASTER","SUPERADMIN"].includes(String(getUser()?.role).toUpperCase());
  const load=()=>api("/catalog/invoice-adjustments").then(r=>setRows(r.items||[])).catch(e=>setMsg(e.message));
  useEffect(()=>{load();},[]);
  const save=async()=>{setBusy(true);try{await api(form._id?`/catalog/invoice-adjustments/${form._id}`:"/catalog/invoice-adjustments",{method:form._id?"PUT":"POST",body:JSON.stringify(form)});setForm(null);setMsg("Invoice adjustment saved");await load();}catch(e){setMsg(e.message);}finally{setBusy(false);}};
  const importLegacy=async()=>{
    setBusy(true);
    try{
      const legacy=JSON.parse(localStorage.getItem("rupio_sales_invoice_adjustment_masters_v1")||"[]");
      if(!Array.isArray(legacy)||!legacy.length)throw new Error("No previous browser definitions found");
      let imported=0;
      for(const row of legacy){
        if(rows.some(item=>item.title===row.title&&item.type===row.type&&item.method===row.method&&Number(item.value)===Number(row.value)))continue;
        await api("/catalog/invoice-adjustments",{method:"POST",body:JSON.stringify({...row,appliesTo:"BOTH",status:row.active===false?"INACTIVE":"ACTIVE"})});imported++;
      }
      await load();setMsg(`${imported} previous browser definition(s) imported into this company.`);
    }catch(e){setMsg(e.message);}finally{setBusy(false);}
  };
  const remove=async row=>{if(!confirm(`Delete ${row.title} from the available invoice adjustments?`))return;try{await api(`/catalog/invoice-adjustments/${row._id}`,{method:"DELETE"});await load();setMsg("Adjustment deleted from the library");}catch(e){setMsg(e.message);}};
  return <section className="panel gradeAdjustmentLibrary"><div className="masterActionRow"><strong>Invoice discounts &amp; charges</strong>{canManage&&<><button className="btn primary" onClick={()=>setForm({...blank})}>Create discount</button><button className="btn ghost" onClick={()=>setForm({...blank,type:"Charges",method:"Amount"})}>Create charge</button></>}</div>
    {canManage&&<button className="btn ghost small" disabled={busy} onClick={importLegacy}>Import previous browser definitions</button>}
    {msg&&<div className="resultBanner" role="status">{msg}</div>}
    <div className="tableWrap"><table><thead><tr><th>Name</th><th>Type</th><th>Method</th><th>Value</th><th>Invoices</th><th>Status</th>{canManage&&<th>Actions</th>}</tr></thead><tbody>{rows.map(row=><tr key={row._id}><td>{row.title}</td><td>{row.type}</td><td>{row.method}</td><td>{row.value}{row.method==="Percentage"?"%":""}</td><td>{row.appliesTo}</td><td>{row.status}</td>{canManage&&<td><button className="btn ghost small" onClick={()=>setForm({...row})}>Edit</button><button className="btn danger small" disabled={row.status==="INACTIVE"} onClick={()=>remove(row)}>Delete</button></td>}</tr>)}</tbody></table>{!rows.length&&<div className="emptyState">Create discounts and charges here to make them available on invoices.</div>}</div>
    {form&&<div className="modalOverlay"><section className="panel modalPanel"><h3>{form._id?"Edit":"Create"} {form.type}</h3><div className="formGrid">
      <label data-invoice-field="adjustmentName">Name<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label data-invoice-field="adjustmentMethod">Method<select value={form.method} onChange={e=>setForm({...form,method:e.target.value})}><option>Percentage</option><option>Amount</option></select></label>
      <label data-invoice-field="adjustmentValue">Value<input type="number" min="0" step="0.01" value={form.value} onChange={e=>setForm({...form,value:e.target.value})}/></label>
      <label data-invoice-field="appliesTo">Available on<select value={form.appliesTo} onChange={e=>setForm({...form,appliesTo:e.target.value})}><option value="BOTH">Sales and purchase</option><option value="SALES">Sales</option><option value="PURCHASE">Purchase</option></select></label>
      <label>Status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option>ACTIVE</option><option>INACTIVE</option></select></label>
    </div><div className="formActions"><button className="btn ghost" onClick={()=>setForm(null)} disabled={busy}>Cancel</button><button className="btn primary" disabled={busy||!form.title.trim()} onClick={save}>{busy?"Saving…":"Save adjustment"}</button></div></section></div>}
  </section>;
}
