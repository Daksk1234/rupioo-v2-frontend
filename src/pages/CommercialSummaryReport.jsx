import React,{useEffect,useMemo,useState} from 'react';
import {ChevronRight,ChevronDown,Download,RefreshCw} from 'lucide-react';
import {api,apiBlob,getUser} from '../lib/api.js';
import {configuredFinancialYear,financialYearOptions,normalizeFinancialYear} from '../lib/financialYear.js';
import './commercial-summary-report.css';
const summaryColumns=[['date','Date'],['number','Invoice Number'],['warehouse','Warehouse'],['partyName','Party Name'],['personName','Sales Person Name'],['territory','Territory'],['productName','Product Name'],['hsn','HSN Code'],['paymentType','Payment Type'],['basicAmount','Basic Amount'],['cgst','CGST'],['sgst','SGST'],['igst','IGST'],['discount','Discount'],['charges','Charges'],['roundOff','Round Off'],['grandTotal','Grand Total']];
const partyColumns=[['partyName','Party Name'],['personName','Sales Person Name'],['mobile','Party Mobile Number'],['pendingOrderAmount','Pending Order Amount'],['territory','Territory'],['creditPeriod','Credit Period'],['dueDays','Due Days'],['status','Party Status'],['lastPaymentDate','Last Payment Received Date'],['currentBalance','Current Balance']];
const moneyKeys=new Set(['basicAmount','cgst','sgst','igst','discount','charges','roundOff','grandTotal','pendingOrderAmount','currentBalance']);
const filtersList=[['partyType','Party Type'],['registrationType','GST Registration'],['partyKey','Party Name'],['hsn','HSN'],['productKey','Product'],['personKey','Sales Person'],['territory','Territory'],['warehouse','Warehouse'],['paymentType','Payment Type'],['status','Party Status']];
const months=['April','May','June','July','August','September','October','November','December','January','February','March'];
const empty={view:'YEARLY',period:'',dateFrom:'',dateTo:''};
const money=v=>Number(v||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateText=v=>v?String(v).slice(0,10).split('-').reverse().join('-'):'—';
const totalFor=(rows,key)=>rows.reduce((s,r)=>s+Math.round(Number(r[key]||0)*100),0)/100;
const format=(r,k)=>k==='date'||k==='lastPaymentDate'?dateText(r[k]):k==='currentBalance'?`${money(Math.abs(r[k]||0))}${r[k]<0?' CR':r[k]>0?' DR':''}`:moneyKeys.has(k)?money(r[k]):r[k]??'—';
export default function CommercialSummaryReport({kind='sales'}){
  const party=kind==='party',purchase=kind==='purchase';
  const [fy,setFy]=useState(()=>normalizeFinancialYear(window.localStorage.getItem("rupioo.globalFinancialYear"))||configuredFinancialYear(getUser()));
  const [filters,setFilters]=useState(empty);
  const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[exporting,setExporting]=useState(false);
  const [expanded,setExpanded]=useState({});
  const columns=useMemo(()=>(party?partyColumns:summaryColumns).map(([k,l])=>[k,purchase&&k==='personName'?'Purchase User Name':l]),[party,purchase]);
  const query=useMemo(()=>new URLSearchParams(Object.fromEntries(Object.entries({...(!party?{financialYear:fy}:{}),...filters}).filter(([,v])=>v))).toString(),[party,fy,filters]);
  const endpoint=`/reports/commercial-summary/${kind}`;
  useEffect(()=>{const change=e=>{const next=normalizeFinancialYear(e.detail?.financialYear);if(next){setFy(next);setFilters(empty)}};window.addEventListener('rupioo:financial-year-change',change);return()=>window.removeEventListener('rupioo:financial-year-change',change)},[]);
  useEffect(()=>{let active=true;setLoading(true);setError('');setData(null);setExpanded({});
    api(`${endpoint}?${query}`).then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message||'Report could not be loaded')}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[endpoint,query,refresh]);
  const rows=useMemo(()=>data?.rows||[],[data]);
  const groups=useMemo(()=>{
    if(party)return [];
    const m=new Map();for(const row of rows){const key=String(row.date).slice(0,7);if(!m.has(key))m.set(key,[]);m.get(key).push(row)}
    return [...m.entries()].sort(([a],[b])=>a.localeCompare(b));
  },[rows,party]);
  const selectFilter=(key,value)=>setFilters(old=>({...old,[key]:value,...(!party?empty:{})}));
  const setView=value=>setFilters(old=>({...old,view:value,period:value==='MONTHLY'?'4':value==='QUARTERLY'?'1':value==='HALF_YEARLY'?'H1':'',dateFrom:value==='DATE_WISE'?`${fy.slice(0,4)}-04-01`:'',dateTo:value==='DATE_WISE'?`${Number(fy.slice(0,4))+1}-03-31`:''}));
  const download=async(format)=>{setExporting(true);setError('');try{const {blob}=await apiBlob(`${endpoint}/${format}?${query}`);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${kind}-report${party?'':`-${fy}`}.${format}`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError(e.message||'Export failed')}finally{setExporting(false)}};
  const options=data?.options||{};
  // Keep the previous options while a filter request is running, so selections don't disappear.
  const [knownOptions,setKnownOptions]=useState({});
  useEffect(()=>{if(data)setKnownOptions(data.options||{})},[data]);
  const allOptions=data?options:knownOptions;
  const shownFilters=filtersList.filter(([k])=>party?['partyType','registrationType','partyKey','personKey','territory','paymentType','status'].includes(k):k!=='status');
  const cell=(row,k)=>k==='status'?<span className={`commercial-status ${String(row[k]).toLowerCase()}`}>{row[k]}</span>:format(row,k);
  const detailRow=r=><tr key={r.id}>{columns.map(([k])=><td key={k} className={moneyKeys.has(k)?'commercial-number':''}>{cell(r,k)}</td>)}</tr>;
  return <div className="commercial-report">
    <div className="commercial-filters">
      {!party&&<><label>Financial Year<select value={fy} onChange={e=>{setFy(e.target.value);setFilters(empty)}}>{financialYearOptions(getUser(),{extra:[fy]}).map(y=><option key={y}>{y}</option>)}</select></label>
      <label>View<select value={filters.view} onChange={e=>setView(e.target.value)}>{[['YEARLY','Yearly'],['HALF_YEARLY','Half Yearly'],['QUARTERLY','Quarterly'],['MONTHLY','Monthly'],['DATE_WISE','Date Wise']].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
      {filters.view==='MONTHLY'&&<label>Month<select value={filters.period} onChange={e=>setFilters(f=>({...f,period:e.target.value}))}>{months.map((m,i)=><option key={m} value={(i+3)%12+1}>{m}</option>)}</select></label>}
      {filters.view==='QUARTERLY'&&<label>Quarter<select value={filters.period} onChange={e=>setFilters(f=>({...f,period:e.target.value}))}>{[1,2,3,4].map(q=><option key={q} value={q}>Q{q}</option>)}</select></label>}
      {filters.view==='HALF_YEARLY'&&<label>Half<select value={filters.period} onChange={e=>setFilters(f=>({...f,period:e.target.value}))}><option value="H1">April – September</option><option value="H2">October – March</option></select></label>}
      {filters.view==='DATE_WISE'&&['dateFrom','dateTo'].map((k,i)=><label key={k}>{i?'To':'From'}<input type="date" value={filters[k]} onChange={e=>setFilters(f=>({...f,[k]:e.target.value}))}/></label>)}</>}
      {shownFilters.map(([key,label])=><label key={key}>{purchase&&key==='personKey'?'Purchase User':label}<select value={filters[key]||''} onChange={e=>selectFilter(key,e.target.value)}><option value="">All</option>{(allOptions[key]||[]).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>)}
      <button type="button" onClick={()=>setFilters(empty)}>Clear Filters</button><button type="button" title="Refresh" aria-label="Refresh" onClick={()=>setRefresh(x=>x+1)} disabled={loading}><RefreshCw size={16}/></button><button type="button" onClick={()=>download('xlsx')} disabled={loading||!data||exporting}><Download size={16}/> {exporting?'Exporting…':'Excel'}</button><button type="button" onClick={()=>download('pdf')} disabled={loading||!data||exporting}><Download size={16}/> PDF</button>
    </div>
    {party&&<div className="commercial-note">Current balances: DR = receivable, CR = advance. Pending order amount includes open undelivered orders, including those already invoiced; do not add it to current balance as credit exposure.</div>}
    {error&&<div role="alert" className="commercial-error">{error}</div>}
    {loading?<div className="commercial-empty">Loading report…</div>:data&&<div className="commercial-scroll"><table className="commercial-table"><thead><tr>{columns.map(([k,label])=><th key={k} scope="col">{label}</th>)}</tr></thead><tbody>
      {!rows.length&&<tr><td colSpan={columns.length} className="commercial-empty">No records found.</td></tr>}
      {party?rows.map(detailRow):groups.map(([key,items])=>{
        const open=expanded[key]??(filters.view!=='YEARLY');const title=new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
        return <React.Fragment key={key}><tr className="commercial-month"><td colSpan={9}><button type="button" onClick={()=>setExpanded(x=>({...x,[key]:!(x[key]??(filters.view!=='YEARLY'))}))} aria-expanded={open}>{open?<ChevronDown size={16}/>:<ChevronRight size={16}/>} {title} <span>({new Set(items.map(i=>i.number)).size} invoices)</span></button></td>{columns.slice(9).map(([k])=><td key={k} className="commercial-number">{money(totalFor(items,k))}</td>)}</tr>{open&&items.map(detailRow)}</React.Fragment>
      })}
    </tbody><tfoot><tr>{columns.map(([k],i)=><td key={k} className={moneyKeys.has(k)?'commercial-number':''}>{i===0?'TOTAL':moneyKeys.has(k)?format(data.totals||{},k):''}</td>)}</tr></tfoot></table></div>}
  </div>
}
