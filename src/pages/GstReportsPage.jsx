import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Printer, RefreshCw, Search } from "lucide-react";
import { api, apiBlob, getUser } from "../lib/api.js";
import { currentFinancialYear, financialYearOptions } from "../lib/financialYear.js";
import { TOTAL_FIELDS, gstReportTotals, salesInvoiceTotals } from "../lib/gstReportTotals.js";

const REPORTS = [
  ["GSTR1", "GSTR 1"],
  ["GSTR2B", "GSTR 2B"],
  ["GSTR3B", "GSTR 3B"],
  ["HSN", "HSN Wise"],
  ["INPUTOUTPUT", "GST Input/Output"],
  ["TAX", "Tax"],
  ["GSTR9", "GSTR 9"],
  ["GSTR9C", "GSTR 9C"],
];
const MONTHS = [[4,"April"],[5,"May"],[6,"June"],[7,"July"],[8,"August"],[9,"September"],[10,"October"],[11,"November"],[12,"December"],[1,"January"],[2,"February"],[3,"March"]];
const money = (v) => Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits:2, maximumFractionDigits:2 });
const text = (v) => v == null || v === "" ? "-" : String(v);
const escCsv = (v) => `"${String(v ?? "").replaceAll('"','""')}"`;

function fyStart(fy){return Number(String(fy).split("-")[0])||new Date().getFullYear();}
function pad(n){return String(n).padStart(2,"0");}
function periodRange(fy,type,month,quarter,half,customStart,customEnd){
  const y=fyStart(fy);
  if(type==="CUSTOM")return {startDate:customStart,endDate:customEnd};
  if(type==="MONTH"){const m=Number(month),year=m>=4?y:y+1;const last=new Date(Date.UTC(year,m,0)).getUTCDate();return{startDate:`${year}-${pad(m)}-01`,endDate:`${year}-${pad(m)}-${pad(last)}`};}
  if(type==="QUARTER"){const q=Number(quarter),starts=[[4,y],[7,y],[10,y],[1,y+1]],ends=[[6,y],[9,y],[12,y],[3,y+1]],a=starts[q-1]||starts[0],b=ends[q-1]||ends[0],last=new Date(Date.UTC(b[1],b[0],0)).getUTCDate();return{startDate:`${a[1]}-${pad(a[0])}-01`,endDate:`${b[1]}-${pad(b[0])}-${pad(last)}`};}
  if(type==="HALF")return Number(half)===1?{startDate:`${y}-04-01`,endDate:`${y}-09-30`}:{startDate:`${y}-10-01`,endDate:`${y+1}-03-31`};
  return {startDate:`${y}-04-01`,endDate:`${y+1}-03-31`};
}
function downloadBlob(blob,name){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);}
function csvDownload(rows,name){if(!rows?.length)return;const keys=Object.keys(rows[0]);const csv=[keys.map(escCsv).join(","),...rows.map(r=>keys.map(k=>escCsv(r[k])).join(","))].join("\n");downloadBlob(new Blob([csv],{type:"text/csv;charset=utf-8"}),name);}

const COLS={
 GSTR1:[['invoiceNo','Invoice No.'],['invoiceDate','Invoice Date'],['partyName','Party Name'],['gstin','GSTIN/UIN'],['placeOfSupply','Place of Supply'],['rate','Rate'],['taxableValue','Taxable Value'],['cgst','CGST'],['sgst','SGST'],['igst','IGST'],['roundOff','Round Off'],['grandTotal','Grand Total']],
 CDNR:[['recipientGSTIN','GSTIN/UIN of Recipient'],['receiverName','Receiver Name'],['noteNumber','Note Number'],['noteDate','Note Date'],['noteType','Note Type'],['placeOfSupply','Place of Supply'],['noteValue','Note Value'],['rate','Rate'],['taxableValue','Taxable Value']],
 CDNUR:[['urType','UR Type'],['noteNumber','Note Number'],['noteDate','Note Date'],['noteType','Note Type'],['placeOfSupply','Place of Supply'],['noteValue','Note Value'],['rate','Rate'],['taxableValue','Taxable Value']],
 GSTR2B:[['srNo','Sr No'],['supplierGSTIN','Supplier GSTIN'],['supplierName','Supplier Name'],['invoiceNo','Invoice Number'],['invoiceDate','Invoice Date'],['invoiceValue','Invoice Value'],['taxableValue','Taxable Value'],['placeOfSupply','Place of Supply'],['reverseCharge','Reverse Charge'],['gstRate','GST Rate'],['igstAmount','IGST'],['cgstAmount','CGST'],['sgstAmount','SGST'],['roundOff','Round Off'],['eligibleITC','Eligible ITC'],['reasonForIneligibility','Reason for Ineligibility']],
 HSN:[['HSN_Code','HSN'],['Product_Desc','Description'],['uqc','UQC'],['qty','Total Quantity'],['grandTotal','Total Value'],['gstPercentage','Rate'],['taxableAmount','Taxable Value'],['sgstAmt','SGST'],['cgstAmt','CGST'],['igstAmt','IGST'],['cessAmount','Cess Amount']],
 IO:[['type','Type'],['partyName','Party'],['invoiceNo','Invoice No'],['date','Date'],['invoiceValue','Invoice Value'],['taxableValue','Taxable Value'],['roundOff','Round Off'],['cgstInput','CGST Input'],['sgstInput','SGST Input'],['igstInput','IGST Input'],['totalInput','Total Input'],['cgstOutput','CGST Output'],['sgstOutput','SGST Output'],['igstOutput','IGST Output'],['totalOutput','Total Output'],['availableGST','Available GST']],
 TAX:[['totalTaxInput','Total Tax Input'],['totalTaxOut','Total Tax Output'],['BalanceTax','BALANCE TAX']],
 GSTR9_SUPPLY:[['particular','Particular'],['invoiceValue','Invoice Value'],['taxableValue','Taxable Value'],['cgst','CGST'],['sgst','SGST'],['igst','IGST'],['totalTax','Total Tax']],
 GSTR9_NOTE:[['noteType','Type'],['noteNumber','Note No.'],['noteDate','Date'],['partyName','Party'],['taxableValue','Taxable Value'],['cgst','CGST'],['sgst','SGST'],['igst','IGST'],['totalTax','Total Tax'],['noteValue','Note Value']],
 GSTR9_ITC:[['particular','Particular'],['taxableValue','Taxable Value'],['cgst','CGST'],['sgst','SGST'],['igst','IGST'],['totalTax','Total ITC']],
 GSTR9_TAX:[['taxType','Tax Type'],['liability','Liability']],
 GSTR9_RECON:[['particular','Particular'],['sourceALabel','Source A'],['sourceA','Amount A'],['sourceBLabel','Source B'],['sourceB','Amount B'],['difference','Difference'],['status','Status']],
 GSTR9C_RECON:[['particular','Particular'],['books','Books / Ledger'],['gstr9','GSTR-9 / GST'],['difference','Difference'],['status','Status']],
 GSTR9C_REVIEW:[['area','Area'],['difference','Difference'],['status','Status']],
};
const numericKeys=new Set(['liability','totalTax','sourceA','sourceB','difference','books','gstr9','noteValue','rate','taxableValue','cgst','sgst','igst','roundOff','grandTotal','invoiceValue','noteValue','igstAmount','cgstAmount','sgstAmount','qty','grandTotal','gstPercentage','taxableAmount','sgstAmt','cgstAmt','igstAmt','cessAmount','cgstInput','sgstInput','igstInput','totalInput','cgstOutput','sgstOutput','igstOutput','totalOutput','availableGST','integratedTax','centralTax','stateTax','cess','hsn','sales','totalTaxInput','totalTaxOut','BalanceTax']);

function Table({rows=[],cols,onInvoice}){
 const [q,setQ]=useState("");
 const filtered=useMemo(()=>{const t=q.trim().toLowerCase();if(!t)return rows;return rows.filter(r=>cols.some(([k])=>String(r?.[k]??'').toLowerCase().includes(t)));},[rows,cols,q]);
 return <div className="gst-old-table-card">
   <div className="gst-old-table-tools"><div className="gst-old-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search rows"/></div><span>{filtered.length} rows</span></div>
   <div className="gst-old-table-wrap"><table className="gst-old-table"><thead><tr><th>#</th>{cols.map(([k,l])=><th key={k}>{l}</th>)}</tr></thead><tbody>
   {!filtered.length?<tr><td colSpan={cols.length+1} className="gst-empty">No records</td></tr>:filtered.map((r,i)=><tr key={r.rowId||r.id||`${i}-${r.invoiceNo||''}`}><td>{i+1}</td>{cols.map(([k])=><td key={k} className={`${numericKeys.has(k)?'num':''} ${k==='status'?(r[k]==='MATCH'?'gst-recon-ok':'gst-recon-bad'):''}`}>{k==='invoiceNo'&&onInvoice&&r.invoiceId?<button className="gst-link" onClick={()=>onInvoice(r)}>{text(r[k])}</button>:numericKeys.has(k)?money(r[k]):text(r[k])}</td>)}</tr>)}
   </tbody></table></div>
 </div>;
}
function Section({title,rows,cols,onInvoice,downloadCsv}){return <section className="gst-section"><div className="gst-section-head"><h3>{title}<span>{rows?.length||0}</span></h3>{downloadCsv&&<button className="gst-mini" onClick={()=>csvDownload(rows,`${title.replace(/\s+/g,'_')}.csv`)}>CSV</button>}</div><Table rows={rows} cols={cols} onInvoice={onInvoice}/></section>}
function StatGrid({items}){return <div className="gst-stat-grid">{items.map(([k,v])=><div className="gst-stat" key={k}><span>{k}</span><strong>{money(v)}</strong></div>)}</div>}

function TotalsRow({title,period,totals,loading,error}){
 return <section className="gst-totals-row" aria-label={title} aria-busy={loading}>
  <div className="gst-totals-heading"><h3>{title}</h3><span>{period}</span></div>
  {error&&<div className="gst-error" role="alert">{error}</div>}
  <div className="gst-totals-grid">{TOTAL_FIELDS.map(([key,label])=><div className="gst-stat" key={key}><span>{label}</span><strong>{loading?'Loading…':totals?money(totals[key]):'—'}</strong></div>)}</div>
 </section>;
}
async function loadSalesTotals(financialYear,range){
 const params=new URLSearchParams({financialYear,invoiceType:'INVOICE',fromDate:range.startDate,toDate:range.endDate,limit:'100'});
 const path=`/transactions/sales-invoices?${params}`;
 const first=await api(`${path}&page=1`);
 const invoices=[...(first?.items||[])];
 const pages=Number(first?.meta?.pages||1);
 for(let page=2;page<=pages;page+=5){
  const results=await Promise.all(Array.from({length:Math.min(5,pages-page+1)},(_,i)=>api(`${path}&page=${page+i}`)));
  invoices.push(...results.flatMap(result=>result?.items||[]));
 }
 return salesInvoiceTotals(invoices);
}

export default function GstReportsPage({initialReport="GSTR1",hideReportTabs=false}){
 const user=getUser();
 const [active,setActive]=useState(initialReport);
 const [fy,setFy]=useState(currentFinancialYear());
 const fyYears=financialYearOptions(user,{count:8,extra:[fy]});
 const [periodType,setPeriodType]=useState("MONTH"),[month,setMonth]=useState(new Date().getMonth()+1),[quarter,setQuarter]=useState(1),[half,setHalf]=useState(1),[customStart,setCustomStart]=useState(""),[customEnd,setCustomEnd]=useState("");
 const [data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const [salesTotals,setSalesTotals]=useState(null),[salesError,setSalesError]=useState('');
 const requestId=useRef(0);
 const [downloadingFull,setDownloadingFull]=useState(false);
 const [g1Tab,setG1Tab]=useState("B2"),[ioMode,setIoMode]=useState("ALL");
 const range=useMemo(()=>periodRange(fy,periodType,month,quarter,half,customStart,customEnd),[fy,periodType,month,quarter,half,customStart,customEnd]);
 const annualReport=active==='GSTR9'||active==='GSTR9C';
 const showComparison=active==='GSTR1'||active==='HSN';
 const effectiveRange=useMemo(()=>annualReport?periodRange(fy,'FY',month,quarter,half,customStart,customEnd):range,[annualReport,fy,month,quarter,half,customStart,customEnd,range]);
 const fyRange=periodRange(fy,'FY');
 const validRange=Boolean(effectiveRange.startDate&&effectiveRange.endDate&&effectiveRange.startDate<=effectiveRange.endDate&&effectiveRange.startDate>=fyRange.startDate&&effectiveRange.endDate<=fyRange.endDate);
 useEffect(()=>setActive(initialReport),[initialReport]);
 const query=()=>`financialYear=${encodeURIComponent(fy)}&startDate=${encodeURIComponent(effectiveRange.startDate||'')}&endDate=${encodeURIComponent(effectiveRange.endDate||'')}`;
 async function load(){
  const id=++requestId.current;
  setLoading(true);setError('');setSalesError('');setData(null);setSalesTotals(null);
  if(!validRange){
   setError('Select a valid date range within the selected financial year.');setLoading(false);return;
  }
  const results=await Promise.allSettled([
   api(`/reports/gst/${active}?${query()}`),
   showComparison?loadSalesTotals(fy,effectiveRange):Promise.resolve(null),
  ]);
  if(id!==requestId.current)return;
  if(results[0].status==='fulfilled')setData(results[0].value);else setError(results[0].reason.message);
  if(results[1].status==='fulfilled')setSalesTotals(results[1].value);else setSalesError(`Sales invoice totals could not be loaded: ${results[1].reason.message}`);
  setLoading(false);
 }
 useEffect(()=>{load();return()=>{requestId.current++;};/* eslint-disable-next-line react-hooks/exhaustive-deps */},[active,fy,periodType,month,quarter,half,customStart,customEnd]);
 async function excel(){if(!validRange){setError('Select a valid date range within the selected financial year.');return;}try{const {blob}=await apiBlob(`/reports/gst-export/${active}.xlsx?${query()}`);downloadBlob(blob,`${active}_${fy}.xlsx`);}catch(e){setError(e.message);}}
 async function downloadFullReport(){
  if(!validRange){setError('Select a valid date range within the selected financial year.');return;}
  setDownloadingFull(true);setError('');
  try{const {blob}=await apiBlob(`/reports/gst-full-export.xlsx?${query()}`);downloadBlob(blob,`GST_Full_Report_${effectiveRange.startDate}_${effectiveRange.endDate}.xlsx`);}
  catch(e){setError(e.message);}finally{setDownloadingFull(false);}
 }
 async function openInvoice(row){try{const {blob}=await apiBlob(`/transactions/sales-invoices/${encodeURIComponent(row.invoiceId)}/pdf?financialYear=${encodeURIComponent(fy)}`);const u=URL.createObjectURL(blob);window.open(u,"_blank","noopener,noreferrer");setTimeout(()=>URL.revokeObjectURL(u),60000);}catch(e){setError(e.message);}}
 const print=()=>window.print();
 const ioRows=useMemo(()=>{const rows=data?.rows||[];if(ioMode==='ALL')return rows;return rows.filter(r=>r.type===ioMode);},[data,ioMode]);
 const filterTotals=useMemo(()=>data?gstReportTotals(active,data,ioMode):null,[active,data,ioMode]);
 const totalsPeriod=`${effectiveRange.startDate||'Start date'} to ${effectiveRange.endDate||'End date'}`;
 const totalsScope=active==='GSTR1'?'B2B + B2CL + B2CS':active==='INPUTOUTPUT'?`GST Input / Output (${ioMode})`:REPORTS.find(([id])=>id===active)?.[1];
 return <div className="gst-old-root">
 <style>{`
 .gst-totals-row{margin:12px 0;padding:12px;border:1px solid #dbe3ef;border-radius:14px;background:#f8fafc;break-inside:avoid}.gst-totals-heading{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}.gst-totals-heading h3{margin:0;font-size:14px;color:#334155}.gst-totals-heading>span{font-size:12px;color:#64748b}.gst-totals-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}.gst-totals-grid .gst-stat{min-width:0}.gst-totals-grid strong{overflow-wrap:anywhere;font-variant-numeric:tabular-nums}@media(max-width:1000px){.gst-totals-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:520px){.gst-totals-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
 .gst-old-root{padding:0 2px 24px}.gst-old-toolbar,.gst-old-tabs,.gst-subtabs{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gst-old-tabs{margin-bottom:10px}.gst-old-tab,.gst-btn,.gst-mini{border:1px solid #dbe3ef;background:#fff;border-radius:10px;padding:8px 12px;font-weight:800;cursor:pointer}.gst-old-tab.active{background:#2448d8;color:#fff;border-color:#2448d8}.gst-old-toolbar{background:#fff;border:1px solid #e4e8ef;border-radius:14px;padding:10px;margin-bottom:12px}.gst-field{display:flex;flex-direction:column;gap:3px}.gst-field label{font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase}.gst-field select,.gst-field input{height:34px;border:1px solid #dbe3ef;border-radius:9px;padding:0 9px}.gst-spacer{flex:1}.gst-btn:disabled{opacity:.6;cursor:not-allowed}.gst-btn{display:inline-flex;gap:6px;align-items:center}.gst-error{background:#fee2e2;color:#991b1b;border:1px solid #fecaca;padding:9px 12px;border-radius:10px;margin-bottom:10px;font-weight:700}.gst-loading{padding:28px;text-align:center;font-weight:800}.gst-section{margin:12px 0}.gst-section-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}.gst-section-head h3{font-size:15px;margin:0}.gst-section-head h3 span{margin-left:7px;background:#eef2ff;color:#3730a3;border-radius:999px;padding:2px 8px;font-size:11px}.gst-old-table-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden}.gst-old-table-tools{display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border-bottom:1px solid #eef2f7;font-size:12px;color:#64748b}.gst-old-search{display:flex;align-items:center;gap:5px}.gst-old-search input{border:0;outline:0;min-width:190px}.gst-old-table-wrap{overflow:auto}.gst-old-table{width:100%;border-collapse:collapse;min-width:980px}.gst-old-table th{background:#f4f7f6;padding:7px 8px;white-space:nowrap;font-size:11px;text-transform:uppercase}.gst-old-table td{padding:7px 8px;border-top:1px solid #eef2f7;font-size:12px;text-align:center}.gst-old-table td.num{text-align:right;font-variant-numeric:tabular-nums}.gst-empty{padding:22px!important;color:#64748b}.gst-link{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font-weight:700;cursor:pointer}.gst-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin:8px 0 12px}.gst-stat{border:1px solid #e5e7eb;background:#fff;border-radius:10px;padding:9px}.gst-stat span{display:block;color:#64748b;font-size:11px}.gst-stat strong{display:block;margin-top:4px}.gst-note{padding:9px 12px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;color:#9a3412;font-size:12px;margin:8px 0}.gst-recon-ok{color:#166534}.gst-recon-bad{color:#991b1b}@media print{.gst-old-tabs,.gst-old-toolbar,.gst-old-table-tools,.gst-mini{display:none!important}.app-sidebar,.topbar{display:none!important}.gst-old-root{padding:0}.gst-old-table-card{break-inside:avoid}}
 `}</style>
 {!hideReportTabs&&<div className="gst-old-tabs">{REPORTS.map(([id,label])=><button key={id} className={`gst-old-tab ${active===id?'active':''}`} onClick={()=>setActive(id)}>{label}</button>)}</div>}
 <div className="gst-old-toolbar">
  <div className="gst-field"><label>Financial Year</label><select value={fy} onChange={e=>setFy(e.target.value)}>{fyYears.map(year=><option key={year} value={year}>{year}</option>)}</select></div>
  {!annualReport&&<div className="gst-field"><label>Filter Type</label><select value={periodType} onChange={e=>setPeriodType(e.target.value)}><option value="FY">Full FY</option><option value="MONTH">Month</option><option value="QUARTER">Quarter</option><option value="HALF">Half Year</option><option value="CUSTOM">Custom Date</option></select></div>}
  {!annualReport&&periodType==='MONTH'&&<div className="gst-field"><label>Month</label><select value={month} onChange={e=>setMonth(Number(e.target.value))}>{MONTHS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>}
  {!annualReport&&periodType==='QUARTER'&&<div className="gst-field"><label>Quarter</label><select value={quarter} onChange={e=>setQuarter(Number(e.target.value))}>{[1,2,3,4].map(x=><option key={x} value={x}>Q{x}</option>)}</select></div>}
  {!annualReport&&periodType==='HALF'&&<div className="gst-field"><label>Half</label><select value={half} onChange={e=>setHalf(Number(e.target.value))}><option value={1}>H1 (Apr-Sep)</option><option value={2}>H2 (Oct-Mar)</option></select></div>}
  {!annualReport&&periodType==='CUSTOM'&&<><div className="gst-field"><label>Start Date</label><input type="date" min={fyRange.startDate} max={fyRange.endDate} value={customStart} onChange={e=>setCustomStart(e.target.value)}/></div><div className="gst-field"><label>End Date</label><input type="date" min={fyRange.startDate} max={fyRange.endDate} value={customEnd} onChange={e=>setCustomEnd(e.target.value)}/></div></>}
  {annualReport&&<div className="gst-note" style={{margin:0}}>FULL FINANCIAL YEAR · {effectiveRange.startDate} TO {effectiveRange.endDate}</div>}
  <div className="gst-spacer"/><button className="gst-btn" onClick={load}><RefreshCw size={15}/>Refresh</button><button className="gst-btn" disabled={!validRange} onClick={excel}><Download size={15}/>Excel</button><button className="gst-btn" disabled={downloadingFull||!validRange} onClick={downloadFullReport}><Download size={15}/>{downloadingFull?'Generating Full Report...':'Download Full Report'}</button><button className="gst-btn" onClick={print}><Printer size={15}/>Print / PDF</button>
 </div>
 {showComparison&&<>
  <TotalsRow title={`Current Filter — ${totalsScope}`} period={totalsPeriod} totals={filterTotals} loading={loading}/>
  <TotalsRow title="Sales Invoices — Same Filter" period={totalsPeriod} totals={salesTotals} loading={loading} error={salesError}/>
 </>}
 {error&&<div className="gst-error">{error}</div>}{loading?<div className="gst-loading">Loading GST report…</div>:data?<>
 {active==='GSTR1'&&<><div className="gst-subtabs">{['B2','CDNR','CDNUR'].map(x=><button key={x} className={`gst-old-tab ${g1Tab===x?'active':''}`} onClick={()=>setG1Tab(x)}>{x==='B2'?'B2 (B2B / B2CL / B2CS)':x}</button>)}</div>{g1Tab==='B2'?<>{['B2B','B2CL','B2CS'].map(x=><Section key={x} title={x} rows={data?.sections?.[x]||[]} cols={COLS.GSTR1} onInvoice={openInvoice} downloadCsv/>)}</>:<Section title={g1Tab} rows={data?.sections?.[g1Tab]||[]} cols={COLS[g1Tab]} downloadCsv/>}</>}
 {active==='GSTR2B'&&<><StatGrid items={[["Invoice Value",data?.totals?.invoiceValue],["Taxable Value",data?.totals?.taxableValue],["IGST",data?.totals?.igst],["CGST",data?.totals?.cgst],["SGST",data?.totals?.sgst]]}/><Section title="GSTR 2B — B2B Purchases" rows={data?.rows||[]} cols={COLS.GSTR2B} downloadCsv/></>}
 {active==='GSTR3B'&&<><Section title="3.1 Nature of Supplies" rows={data?.natureOfSupplies||[]} cols={[["label","Nature of Supplies"],["taxableValue","Taxable Value"],["integratedTax","Integrated Tax"],["centralTax","Central Tax"],["stateTax","State Tax"],["cess","Cess"]]} downloadCsv/><div className="gst-note">Legacy-compatible behavior: this table follows the old DMS GSTR 3B structure. The old DMS kept the Eligible ITC table at zero, so V2 preserves that behavior here rather than inventing ITC eligibility rules.</div><Section title="4. Eligible ITC" rows={data?.eligibleITC||[]} cols={[["label","Details"],["taxableValue","Taxable Value"],["integratedTax","Integrated Tax"],["centralTax","Central Tax"],["stateTax","State Tax"],["cess","Cess"]]} downloadCsv/></>}
 {active==='HSN'&&<><Section title="Regular" rows={data?.regular||[]} cols={COLS.HSN} downloadCsv/><Section title="UnRegister" rows={data?.unregister||[]} cols={COLS.HSN} downloadCsv/><section className="gst-section"><div className="gst-section-head"><h3>HSN vs Sales Reconciliation</h3></div><Table rows={['taxable','cgst','sgst','igst','roundOff','grand'].map(k=>({metric:k.toUpperCase(),hsn:data?.reconciliation?.hsn?.[k],sales:data?.reconciliation?.sales?.[k],difference:Number(data?.reconciliation?.hsn?.[k]||0)-Number(data?.reconciliation?.sales?.[k]||0)}))} cols={[["metric","Metric"],["hsn","HSN Total"],["sales","Sales Total"],["difference","Difference"]]}/></section></>}
 {active==='INPUTOUTPUT'&&<><div className="gst-subtabs">{['ALL','INPUT','OUTPUT'].map(x=><button key={x} className={`gst-old-tab ${ioMode===x?'active':''}`} onClick={()=>setIoMode(x)}>{x==='ALL'?'All':'GST '+x}</button>)}</div><StatGrid items={[["Total Input",data?.totals?.totalInput],["Total Output",data?.totals?.totalOutput],["Available GST",data?.totals?.availableGST]]}/><Section title={`GST Input / Output — ${ioMode}`} rows={ioRows} cols={COLS.IO} downloadCsv/></>}
 {active==='TAX'&&<Section title="Tax Report" rows={data?.rows||[]} cols={COLS.TAX} downloadCsv/>}
 {active==='GSTR9'&&<>
  <div className="gst-note"><b>GSTR-9 ANNUAL RETURN WORKING</b> · GSTIN: {text(data?.company?.gstin)} · {text(data?.company?.legalName||data?.company?.tradeName)}. This screen is generated from V2 books for annual reconciliation and filing preparation.</div>
  <StatGrid items={[["Taxable Turnover",data?.summary?.taxableTurnover],["Output Tax",data?.summary?.outputTax],["Purchase Books ITC",data?.summary?.purchaseBooksITC],["GSTR-2B ITC",data?.summary?.gstr2bITC],["ITC Difference",data?.summary?.itcDifference]]}/>
  <Section title="4 & 5. Outward Supplies" rows={data?.sections?.["Outward Supplies"]||[]} cols={COLS.GSTR9_SUPPLY} downloadCsv/>
  <Section title="Credit / Debit Notes" rows={data?.sections?.["Credit Debit Notes"]||[]} cols={COLS.GSTR9_NOTE} downloadCsv/>
  <Section title="6-8. ITC Summary" rows={data?.sections?.["ITC Summary"]||[]} cols={COLS.GSTR9_ITC} downloadCsv/>
  <Section title="9. Tax Liability" rows={data?.sections?.["Tax Liability"]||[]} cols={COLS.GSTR9_TAX} downloadCsv/>
  <Section title="17. HSN Outward" rows={data?.sections?.["HSN Outward"]||[]} cols={COLS.HSN} downloadCsv/>
  <Section title="18. HSN Inward" rows={data?.sections?.["HSN Inward"]||[]} cols={COLS.HSN} downloadCsv/>
  <Section title="Annual Cross Check" rows={data?.sections?.["Annual Reconciliation"]||[]} cols={COLS.GSTR9_RECON} downloadCsv/>
  {(data?.reviewNotes||[]).map((n,i)=><div className="gst-note" key={i}>{n}</div>)}
 </>}
 {active==='GSTR9C'&&<>
  <div className="gst-note"><b>GSTR-9C RECONCILIATION</b> · GSTIN: {text(data?.company?.gstin)} · Overall Status: <b className={data?.summary?.overallStatus==='MATCH'?'gst-recon-ok':'gst-recon-bad'}>{text(data?.summary?.overallStatus)}</b></div>
  <StatGrid items={[["Books Turnover",data?.summary?.booksTurnover],["GSTR-9 Turnover",data?.summary?.gstr9Turnover],["Turnover Difference",data?.summary?.turnoverDifference],["Tax Difference",data?.summary?.taxDifference],["ITC Difference",data?.summary?.itcDifference]]}/>
  <Section title="Turnover Reconciliation" rows={data?.sections?.["Turnover Reconciliation"]||[]} cols={COLS.GSTR9C_RECON} downloadCsv/>
  <Section title="Tax Reconciliation" rows={data?.sections?.["Tax Reconciliation"]||[]} cols={COLS.GSTR9C_RECON} downloadCsv/>
  <Section title="ITC Reconciliation" rows={data?.sections?.["ITC Reconciliation"]||[]} cols={COLS.GSTR9C_RECON} downloadCsv/>
  <Section title="Items Requiring Review" rows={data?.sections?.["Review Items"]||[]} cols={COLS.GSTR9C_REVIEW} downloadCsv/>
  {(data?.reviewNotes||[]).map((n,i)=><div className="gst-note" key={i}>{n}</div>)}
 </>}
 </>:null}
 </div>;
}
