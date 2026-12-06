import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Download, FileText, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { api, apiBlob, getUser } from "../lib/api.js";
import { currentFinancialYear, financialYearFromDate, financialYearOptions, localToday } from "../lib/financialYear.js";
import PageHeader from "../components/PageHeader.jsx";
import { useSearchParams } from "react-router-dom";
import LedgerPage from "./LedgerPage.jsx";
import ChallanReceiptPage from "./ChallanReceiptPage.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import "./challan.css";

const months=["April","May","June","July","August","September","October","November","December","January","February","March"];
const round2=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const roundGross=n=>Math.round(Number(n)*1000000)/1000000;
const pack=p=>Number(p?.qtyInBag)>0?Number(p.qtyInBag):1;
const money=n=>`₹${Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const day=v=>String(v||"").slice(0,10);
const blank=()=>({productId:"",qty:"1",grossQty:"1",basicRate:"0"});
const amount=r=>round2(Number(r.qty||0)*round2(r.basicRate||0));
const newId=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
const post=(path,body)=>api(path,{method:"POST",body:JSON.stringify(body)});
const fyIndex=d=>(Number(day(d).slice(5,7))+8)%12;
const monthOf=d=>months[fyIndex(d)];
async function fetchYear(fy){
  const get=page=>api(`/challans?financialYear=${encodeURIComponent(fy)}&page=${page}&limit=100`,{cache:"no-store"});
  const first=await get(1),rows=[...(first.items||[])];
  for(let page=2;page<=Number(first.meta?.pages||1);page++)rows.push(...((await get(page)).items||[]));
  return rows;
}
export default function ChallanPage({closeChallan}){
  const [params,setParams]=useSearchParams();
  const ledger=params.get("challanLedger")==="1";
  const receipts=params.get("challanReceipts")==="1";
  const setReceipts=value=>setParams({invoiceType:"CHALLAN",...(value?{challanReceipts:"1"}:{})});
  const setLedger=value=>setParams({invoiceType:"CHALLAN",...(value?{challanLedger:"1"}:{})});
  const [masters,setMasters]=useState({customers:[],products:[],warehouses:[]});
  const [ready,setReady]=useState(false),[rows,setRows]=useState([]),[listBusy,setListBusy]=useState(false),[version,setVersion]=useState(0);
  const [fy,setFy]=useState(currentFinancialYear()),[search,setSearch]=useState(""),[period,setPeriod]=useState("MONTHLY"),[month,setMonth]=useState(monthOf(localToday())),[quarter,setQuarter]=useState("Q1"),[half,setHalf]=useState("H1"),[monthOpen,setMonthOpen]=useState({});
  const [creating,setCreating]=useState(false),[view,setView]=useState(null),[editing,setEditing]=useState(null),[action,setAction]=useState(null),[date,setDate]=useState(localToday()),[nextNo,setNextNo]=useState(""),[party,setParty]=useState(""),[items,setItems]=useState([blank()]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const request=useRef(newId()),submitting=useRef(false);
  const user=getUser(),access=user?.pageAccess?.["/dms/sales-invoices"]||{},years=financialYearOptions(user,{count:10,extra:[currentFinancialYear()]});
  const yearsKey=years.join(","),dateFy=financialYearFromDate(date);
  const products=useMemo(()=>new Map(masters.products.map(p=>[String(p._id),p])),[masters.products]);
  const warehouses=useMemo(()=>new Set(masters.warehouses.map(w=>String(w._id))),[masters.warehouses]);
  useEffect(()=>{let live=true;api("/challans/masters",{cache:"no-store"}).then(m=>{if(live){setMasters(m);setReady(true);}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[]);
  useEffect(()=>{if(creating||view||ledger||receipts)return;let live=true;setListBusy(true);setRows([]);const selected=fy==="ALL"?yearsKey.split(",").filter(Boolean):[fy];Promise.all(selected.map(fetchYear)).then(result=>{if(live)setRows(result.flat());}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setListBusy(false);});return()=>{live=false;};},[fy,yearsKey,creating,view,version,ledger,receipts]);
  useEffect(()=>{if(!creating||editing||!dateFy)return;let live=true;setNextNo("");api(`/challans/next-number?financialYear=${encodeURIComponent(dateFy)}`,{cache:"no-store"}).then(x=>{if(live)setNextNo(x.challanNo);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[creating,dateFy,editing]);
  const filtered=useMemo(()=>rows.filter(r=>{
    const idx=fyIndex(r.date),needle=search.trim().toLowerCase();
    if(period==="MONTHLY"&&months[idx]!==month)return false;
    if(period==="QUARTERLY"&&`Q${Math.floor(idx/3)+1}`!==quarter)return false;
    if(period==="HALF_YEARLY"&&`H${Math.floor(idx/6)+1}`!==half)return false;
    return !needle||[r.challanNo,r.customerNameSnapshot,r.status,day(r.date),...(r.items||[]).map(i=>i.nameSnapshot)].some(v=>String(v||"").toLowerCase().includes(needle));
  }).sort((a,b)=>day(b.date).localeCompare(day(a.date))||Number(b.serial||0)-Number(a.serial||0)),[rows,search,period,month,quarter,half]);
  const groups=useMemo(()=>{const m=new Map();for(const r of filtered){const key=day(r.date).slice(0,7);if(!m.has(key))m.set(key,{key,label:`${monthOf(r.date)} ${key.slice(0,4)}`,rows:[]});m.get(key).rows.push(r);}return [...m.values()];},[filtered]);
  const listTotal=filtered.reduce((s,r)=>s+(r.status==="CANCELLED"?0:Number(r.basicTotal||0)),0);
  const change=(i,values)=>setItems(old=>old.map((r,j)=>i===j?{...r,...values}:r));
  const selectProduct=(i,id)=>{const p=products.get(id);change(i,{productId:id,qty:"1",grossQty:String(roundGross(1/pack(p))),basicRate:String(round2(p?.salePrice||0))});};
  const changeNet=(i,value)=>change(i,{qty:value,grossQty:value===""?"":String(roundGross(Number(value)/pack(products.get(items[i].productId))))});
  const changeGross=(i,value)=>change(i,{grossQty:value,qty:value===""?"":String(round2(Number(value)*pack(products.get(items[i].productId))))});
  const openCreate=()=>{setEditing(null);setError("");setNotice("");setDate(localToday());setParty("");setItems([blank()]);setNextNo("");request.current=newId();setCreating(true);};
  const openEdit=row=>{setEditing(row);setView(null);setAction(null);setError("");setNotice("");setDate(day(row.date));setParty(row.customerGlobalId);setNextNo(row.challanNo);setItems((row.items||[]).map(r=>({...r,productId:String(r.productId),qty:String(r.qty),grossQty:String(r.grossQty??roundGross(Number(r.qty)/pack(products.get(String(r.productId))))),basicRate:String(r.basicRate)})));setCreating(true);};
  const save=async e=>{e.preventDefault();if(view||!creating||submitting.current)return;setError("");setNotice("");if(!party||!dateFy||!nextNo||(editing&&dateFy!==editing.financialYear)||items.some(r=>!r.productId||!warehouses.has(String(products.get(r.productId)?.warehouseId||""))||!(Number(r.qty)>0)||!Number.isFinite(Number(r.basicRate))||Number(r.basicRate)<0)){setError("SELECT A PARTY, VALID PRODUCTS WITH ACTIVE WAREHOUSES, AND POSITIVE NET QUANTITIES.");return;}if(new Set(items.map(r=>r.productId)).size!==items.length){setError("COMBINE DUPLICATE PRODUCTS INTO ONE ROW.");return;}if(!window.confirm("Confirm this is a non-sale stock movement, not a substitute for a required tax invoice. Stock will be deducted on save."))return;submitting.current=true;setBusy(true);try{const payload={requestId:request.current,date,customerGlobalId:party,nonSaleConfirmed:true,items:items.map(r=>({productId:r.productId,qty:Number(r.qty),basicRate:Number(r.basicRate||0)}))};const saved=editing?await api(`/challans/${editing._id}?financialYear=${encodeURIComponent(editing.financialYear)}`,{method:"PUT",body:JSON.stringify({...payload,updatedAt:editing.updatedAt})}):await post("/challans",payload);setFy(saved.financialYear||dateFy);setMonth(monthOf(date));setPeriod("MONTHLY");setMonthOpen({[date.slice(0,7)]:true});setSearch("");setCreating(false);setEditing(null);setVersion(v=>v+1);setNotice(`${saved.challanNo} ${editing?"UPDATED":"CREATED"}. STOCK OUTWARD UPDATED.`);}catch(e){setError(e.message);}finally{submitting.current=false;setBusy(false);}};
  const cancel=async row=>{if(submitting.current)return;const reason=window.prompt("Cancel only an erroneous challan where the movement did not occur. Enter reason:");if(!reason?.trim()||!window.confirm(`Cancel ${row.challanNo} and restore stock?`))return;submitting.current=true;setBusy(true);setError("");setNotice("");try{await post(`/challans/${row._id}/cancel?financialYear=${encodeURIComponent(row.financialYear)}`,{reason});setAction(null);setView(null);setVersion(v=>v+1);setNotice(`${row.challanNo} CANCELLED. STOCK RESTORED.`);}catch(e){setError(e.message);}finally{submitting.current=false;setBusy(false);}};
  const pdf=async(row,download)=>{setError("");const popup=download?null:window.open("","_blank");try{const {blob}=await apiBlob(`/challans/${row._id}/pdf?financialYear=${encodeURIComponent(row.financialYear)}&download=${download?1:0}`);const href=URL.createObjectURL(blob);if(download){const a=document.createElement("a");a.href=href;a.download=`${row.customerNameSnapshot||"PARTY"}-${row.challanNo}`.replace(/[\\/:*?"<>|\r\n]/g,"-")+".pdf";a.click();}else if(popup){popup.opener=null;popup.location.href=href;}else{window.open(href,"_blank","noopener,noreferrer");}setTimeout(()=>URL.revokeObjectURL(href),60000);}catch(e){popup?.close();setError(e.message);}};
  const exportCsv=()=>{const lines=[["SL NO","STATUS","CHALLAN NO","DATE","PARTY NAME","GRAND TOTAL"],...filtered.map((r,i)=>[i+1,r.status,r.challanNo,day(r.date),r.customerNameSnapshot,Number(r.basicTotal||0)]),["","","","","TOTAL (POSTED)",round2(listTotal)]];const csv=lines.map(row=>row.map(v=>{let text=String(v??"");if(typeof v==="string"&&/^[=+\-@\t\r]/.test(text))text="'"+text;return `"${text.replace(/"/g,'""')}"`;}).join(",")).join("\r\n");const href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=href;a.download=`Challans_${fy}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);};
  const banner=<>{error&&<div className="resultBanner bad" role="alert">{error}</div>}{notice&&<div className="resultBanner good" role="status">{notice}</div>}</>;
  const shownItems=view?(view.items||[]):items;
  if(receipts)return <ChallanReceiptPage onBack={()=>setReceipts(false)} onLedger={()=>setLedger(true)} onClose={()=>closeChallan()}/>;
  if(ledger)return <LedgerPage challan onBack={()=>setLedger(false)} onClose={()=>closeChallan()} />;
  if(creating||view)return <section className="panel oldDmsInvoiceComposer salesInvoiceFullWidth challanComposer">
    {banner}<form onSubmit={save}>
      <div className="oldDmsCreateHead"><div><b>{view?`CHALLAN ${view.challanNo}`:editing?`EDIT CHALLAN ${editing.challanNo}`:"CREATE CHALLAN"}</b><small>FY {view?view.financialYear:dateFy}</small></div><div><button type="button" className="oldDmsCloseBtn" disabled={busy} onClick={()=>{setCreating(false);setView(null);setEditing(null);setError("");}} title="BACK TO CHALLAN LIST"><X size={17}/></button></div></div>
      <div className="oldDmsTopLine">
        <label data-invoice-field="date"><span>DATE *</span><input type="date" required readOnly={!!view} value={view?day(view.date):date} onChange={e=>setDate(e.target.value)}/></label>
        <label data-invoice-field="buyer" className="od-wide"><span>PARTY NAME *</span>{view?<input readOnly value={view.customerNameSnapshot||""}/>:<select required value={party} onChange={e=>setParty(e.target.value)}><option value="">SELECT PARTY</option>{masters.customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}</label>
        <label data-invoice-field="invoice" className="od-wide"><span>CHALLAN NO.</span><input readOnly value={view?view.challanNo:nextNo} placeholder="AUTO GENERATED"/></label>
      </div>
      <div className="oldDmsProductArea">
        {shownItems.map((r,i)=><div className="oldDmsProductRow challanProductRow" key={i}>
          <label className="challanSerial"><span>SL NO.</span><input readOnly value={i+1}/></label>
          <label className="od-product" data-invoice-field="product"><span>PRODUCT NAME *</span>{view?<input readOnly value={r.nameSnapshot||""}/>:<select required value={r.productId} onChange={e=>selectProduct(i,e.target.value)}><option value="">SELECT PRODUCT</option>{masters.products.map(p=><option key={p._id} value={p._id} >{p.name}</option>)}</select>}</label>
          <label data-invoice-field="grossQty"><span>GROSS QTY</span><input type="number" step="any" min="0" readOnly={!!view} value={r.grossQty??0} onChange={e=>changeGross(i,e.target.value)}/></label>
          <label data-invoice-field="netQty"><span>NET QTY *</span><input required type="number" step="0.01" min="0.01" readOnly={!!view} value={r.qty} onChange={e=>changeNet(i,e.target.value)}/></label>
          <label data-invoice-field="sale"><span>SALE PRICE (₹)</span><input required type="number" step="0.01" min="0" readOnly={!!view} value={r.basicRate} onChange={e=>change(i,{basicRate:e.target.value})}/></label>
          <label data-invoice-field="total"><span>PRODUCT TOTAL</span><input readOnly value={money(view?r.basicTotal:amount(r))}/></label>
          {!view&&<button type="button" className="oldDmsRemoveBtn" disabled={items.length===1||busy} onClick={()=>setItems(old=>old.filter((_,j)=>i!==j))} title="REMOVE PRODUCT"><Trash2 size={14}/></button>}
        </div>)}
        {!view&&<button type="button" className="oldDmsAddRowBtn" disabled={busy||items.length>=200} onClick={()=>setItems(old=>[...old,blank()])} title="ADD PRODUCT"><Plus size={16}/></button>}
      </div>
      <div className="oldDmsInvoiceFoot"><div/><div className="oldDmsTotals"><div className="grand"><span>GRAND TOTAL</span><b>{money(view?view.basicTotal:items.reduce((s,r)=>s+amount(r),0))}</b></div>{!view&&<button type="submit" className="oldDmsSubmitBtn" disabled={busy||!ready||!party||!nextNo}>{busy?"SAVING...":editing?"UPDATE CHALLAN":"CREATE CHALLAN"}</button>}</div></div>
    </form>
  </section>;
  return <><PageHeader onAdd={ready&&!busy?openCreate:null} addLabel="CREATE CHALLAN" actions/>{banner}
    <section className="panel oldDmsSalesList">
      <div className="oldDmsTabs" style={{marginBottom:10}}><button disabled={busy} onClick={()=>closeChallan("INVOICE")}>INVOICE</button><button disabled={busy} onClick={()=>closeChallan("PERFORMA")}>PROFORMA</button><button className="active">CHALLAN</button></div>
      <div className="oldDmsToolbar">
        <button type="button" className="btn ghost" disabled={busy} onClick={()=>setLedger(true)}>CHALLAN LEDGER</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={()=>setReceipts(true)}>CHALLAN RECEIPT</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={()=>closeChallan()}>CLOSE CHALLAN</button>
        <div className="oldDmsSearch"><Search size={15}/><input placeholder="SEARCH..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <label className="oldDmsField"><span>FY</span><select value={fy} onChange={e=>setFy(e.target.value)}><option value="ALL">ALL FINANCIAL YEARS</option>{years.map(y=><option key={y} value={y}>FY {y}</option>)}</select></label>
        <label className="oldDmsField"><span>PERIOD</span><select value={period} onChange={e=>setPeriod(e.target.value)}><option value="MONTHLY">MONTHLY</option><option value="QUARTERLY">QUARTERLY</option><option value="HALF_YEARLY">HALF YEARLY</option><option value="YEARLY">YEARLY</option></select></label>
        {period==="MONTHLY"&&<label className="oldDmsField"><span>MONTH</span><select value={month} onChange={e=>setMonth(e.target.value)}>{months.map(m=><option key={m}>{m}</option>)}</select></label>}
        {period==="QUARTERLY"&&<label className="oldDmsField"><span>QUARTER</span><select value={quarter} onChange={e=>setQuarter(e.target.value)}><option value="Q1">Q1 (APR-JUN)</option><option value="Q2">Q2 (JUL-SEP)</option><option value="Q3">Q3 (OCT-DEC)</option><option value="Q4">Q4 (JAN-MAR)</option></select></label>}
        {period==="HALF_YEARLY"&&<label className="oldDmsField"><span>HALF</span><select value={half} onChange={e=>setHalf(e.target.value)}><option value="H1">H1 (APR-SEP)</option><option value="H2">H2 (OCT-MAR)</option></select></label>}
        <span className="oldDmsCount">{filtered.length}</span><button className="oldDmsIconBtn" onClick={()=>setVersion(v=>v+1)} title="REFRESH"><RefreshCw size={15}/></button>{access.download&&<button className="oldDmsIconBtn" disabled={listBusy} onClick={exportCsv} title="EXPORT"><Download size={15}/></button>}
      </div>
      <div className="oldDmsTableWrap"><table className="oldDmsInvoiceListTable"><thead><tr><th>#</th><th>STATUS</th><th>CHALLAN NO.</th><th>DATE</th><th>PARTY NAME / ACTIONS</th><th>GRAND TOTAL</th></tr></thead><tbody>
        {listBusy?<tr><td colSpan={6} className="oldDmsEmpty">LOADING...</td></tr>:!groups.length?<tr><td colSpan={6} className="oldDmsEmpty">NO CHALLAN FOUND FOR THIS PERIOD.</td></tr>:groups.map(group=>{const expanded=monthOpen[group.key]??true;return <React.Fragment key={group.key}><tr className="oldDmsMonthRow" onClick={()=>setMonthOpen(old=>({...old,[group.key]:!expanded}))}><td colSpan={6}><span>{expanded?<ChevronDown size={14}/>:<ChevronRight size={14}/>}<b>{group.label}</b><small>{group.rows.length} CHALLAN(S) • {money(group.rows.reduce((s,r)=>s+(r.status==="CANCELLED"?0:Number(r.basicTotal||0)),0))}</small></span></td></tr>{expanded&&group.rows.map((r,i)=><tr key={`${r.financialYear}-${r._id}`}><td>{i+1}</td><td><StatusBadge value={r.status}/></td><td><button className="tableClickLink" onClick={()=>setView(r)}>{r.challanNo}</button></td><td>{day(r.date)}</td><td><button className="tableClickLink" onClick={()=>setAction(r)} title="OPEN CHALLAN ACTIONS">{r.customerNameSnapshot||"—"}</button></td><td><b>{money(r.basicTotal)}</b></td></tr>)}</React.Fragment>;})}
      </tbody><tfoot><tr><td colSpan={5}>TOTAL (POSTED)</td><td>{money(listTotal)}</td></tr></tfoot></table></div>
    </section>
    {action&&<div className="modalOverlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setAction(null);}}><section className="panel modalPanel" style={{maxWidth:620}}><div className="formTitle"><div><h3><FileText size={18}/> CHALLAN ACTIONS</h3><span>{action.challanNo} • {action.customerNameSnapshot}</span></div><div className="formTitleActions"><button className="iconBtn" disabled={busy} onClick={()=>setAction(null)}><X/></button></div></div><div className="formGrid" style={{gridTemplateColumns:"repeat(2,minmax(0,1fr))"}}>{access.print&&<button className="btn primary" onClick={()=>{pdf(action,false);setAction(null);}}><FileText size={15}/> VIEW / PRINT CHALLAN</button>}{access.download&&<button className="btn ghost" onClick={()=>{pdf(action,true);setAction(null);}}><Download size={15}/> DOWNLOAD CHALLAN</button>}<button className="btn ghost" onClick={()=>{setView(action);setAction(null);}}>VIEW DETAILS</button>{access.edit&&action.status==="POSTED"&&<button className="btn ghost" onClick={()=>openEdit(action)}>EDIT CHALLAN</button>}{access.delete&&action.status==="POSTED"&&<button className="btn ghost" disabled={busy} onClick={()=>cancel(action)}><Trash2 size={15}/> CANCEL CHALLAN</button>}</div></section></div>}
  </>;
}
