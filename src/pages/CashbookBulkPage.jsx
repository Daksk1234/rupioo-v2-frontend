import FinancialPartyPicker,{financialPartyGroup} from "../components/FinancialPartyPicker.jsx";
import {fetchFinancialPartyOptions} from "../lib/financialPartyOptions.js";
import React,{useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {ArrowLeft,Download,Upload,CheckCircle} from 'lucide-react';
import {api} from '../lib/api.js';
import '../transaction-books.css';
const fmt=n=>`₹${Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const esc=x=>`"${String(x??'').replaceAll('"','""')}"`;
const reviewFlags=remarks=>({
 requiresContra:/\b(cash\s+(deposited|deposit)\s+(in|into|to)\s+(the\s+)?bank|bank\s+deposit|cash\s+withdrawn\s+from\s+bank|cash\s+withdrawal\s+from\s+bank)\b/i.test(String(remarks||'')),
 bankWarning:/\b(NEFT|RTGS|IMPS|UPI)\b/i.test(String(remarks||''))?'Confirm this was physical cash':'',
});
export function downloadCashbookTemplate(){
 const columns=['Date','Party Name','Remarks','Debit','Credit'];
 const blob=new Blob(['\uFEFF'+columns.map(esc).join(',')+'\r\n'],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='rupioo-cashbook-bulk-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function CashbookBulkPage(){
 const navigate=useNavigate();const [file,setFile]=useState(null),[preview,setPreview]=useState(null),[rows,setRows]=useState([]),[parties,setParties]=useState([]);
 const[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{fetchFinancialPartyOptions().then(setParties).catch(e=>setError(e.message));},[]);
 const fullName=p=>p.type==='CASH_ACCOUNT'?'CASH':`${p.name} • ${p.ledgerAccount?'LEDGER ACCOUNT':p.type}${p.identifier?' • '+p.identifier:''}`;
 const update=(i,key,v)=>setRows(all=>all.map((x,index)=>index===i?{...x,[key]:v,error:'',
  ...(key==='particulars'?{...reviewFlags(v),confirmCash:false}:{})}:x));
 const partyChange=(i,value)=>{
  const match=parties.find(p=>fullName(p)===value);
  setRows(all=>all.map((r,j)=>j===i?{...r,partySearch:value,partyName:match?.name||value,partyId:match?.id||'',partyType:match?.type||'OTHER',error:''}:r));
 };
 const review=async()=>{
  if(!file)return setError('Choose CSV, XLS or XLSX file');setBusy(true);setError('');setMessage('');
  try{const f=new FormData();f.append('file',file);
   const d=await api('/transactions/cashbook/bulk-preview',{method:'POST',body:f});
   setPreview(d);setRows((d.items||[]).map(x=>({...x,...reviewFlags(x.particulars),partySearch:x.partyId?
    fullName(parties.find(p=>p.id===x.partyId)||{name:x.partyName,type:x.partyType}):x.partyName||'',confirmCash:false})));
  }catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const post=async()=>{
  if(!preview||!rows.length)return;
  setBusy(true);setError('');setMessage('');
  try{const d=await api('/transactions/cashbook/bulk-post',{method:'POST',body:JSON.stringify({importId:preview.importId,rows:rows.map(x=>({
   rowNo:x.rowNo,date:x.date,particulars:x.particulars,debit:x.debit,credit:x.credit,
   partyName:x.partyName,partyId:x.partyId,partyType:x.partyType,mode:x.mode,confirmCash:x.confirmCash,
  }))})});
   const completed=new Set(d.postedRows||[]),failures=new Map((d.errors||[]).map(x=>[x.row,x.error]));
   setRows(previous=>previous.filter(r=>!completed.has(r.rowNo)).map(r=>({...r,error:failures.get(r.rowNo)||r.error})));
   setMessage(`${d.inserted||0} entries posted. ${d.skipped||0} already posted. ${(d.errors||[]).length} need correction. Only unposted rows remain.`);
   if(d.errors?.length)setError(d.errors.map(x=>`Row ${x.row}: ${x.error}`).join(' | '));
   else navigate('/dms/cashbook');
  }catch(e){setError(e.message+(e.details?.errors?': '+e.details.errors.map(x=>`Row ${x.row}: ${x.error}`).join(' | '):''));}
  finally{setBusy(false);}
 };
 // Illustration balance for rows INSIDE the file only. Actual Cashbook joins
 // chronological posted entries and FY opening when uploaded.
 let illustrative=0;
 const calculated=new Map(rows.filter(r=>!r.error).sort((a,b)=>a.date.localeCompare(b.date)||a.rowNo-b.rowNo).map(r=>{
  illustrative+=Number(r.credit||0)-Number(r.debit||0);return [r.rowNo,Math.round(illustrative*100)/100];
 }));
 return <div className="transactionPage transactionEntryFullPage">
  <div className="transactionSingleToolbar"><button className="btn ghost" onClick={()=>navigate('/dms/cashbook')}><ArrowLeft size={15}/>Back</button>
   <button className="btn ghost" onClick={downloadCashbookTemplate}><Download size={15}/>Template (5 columns)</button></div>
  {error&&<div className="resultBanner bad" role="alert">{error}</div>}
  {message&&<div className="resultBanner good">{message}</div>}
  <section className="panel transactionLedgerPanel">
   <div className="transactionSingleToolbar"><input type="file" accept=".xlsx,.xls,.csv" onChange={e=>{setFile(e.target.files?.[0]||null);setPreview(null);setRows([]);}}/>
    <button className="btn primary" disabled={busy||!file} onClick={review}><Upload size={15}/>{busy?'Processing…':'Upload & Review'}</button></div>
   <div className="financeSafetyNote">Excel columns: <strong>Date · Party Name · Remarks · Debit · Credit</strong>. Mode is automatically CASH. Debit is cash paid; Credit is cash received. A unique party in Remarks is matched automatically; unmatched entries post to Suspense Account. Use Contra for company Cash/Bank transfers.</div>
   {preview&&<>
    <div className="cashbookBalanceStrip"><span>Rows <strong>{rows.length}</strong></span><span>Payments <strong>{rows.filter(x=>!x.error&&x.debit>0).length}</strong></span><span>Receipts <strong>{rows.filter(x=>!x.error&&x.credit>0).length}</strong></span><span>Invalid <strong>{rows.filter(x=>x.error).length}</strong></span></div>

    <div className="transactionLineTableScroll"><table className="transactionLineTable cashbookBulkTable"><thead><tr>
     <th>Date</th><th>Remarks</th><th>Mode</th><th>Debit</th><th>Credit</th><th>File Net*</th><th>Matched Party / Ledger</th><th>Type</th><th>Review</th>
    </tr></thead><tbody>{rows.map((r,i)=><tr key={r.rowNo}>
     <td><input aria-label={`Date row ${r.rowNo}`} value={r.date||''} onChange={e=>update(i,'date',e.target.value)}/></td>
     <td className="cashbookParticular"><textarea aria-label={`Remarks row ${r.rowNo}`} value={r.particulars||''} onChange={e=>update(i,'particulars',e.target.value)}/><small>Excel row {r.rowNo}</small></td>
     <td><input aria-label={`Mode row ${r.rowNo}`} value={r.mode||'CASH'} onChange={e=>update(i,'mode',e.target.value)}/></td>
     <td><input aria-label={`Debit row ${r.rowNo}`} value={r.debit??''} onChange={e=>update(i,'debit',e.target.value)}/></td>
     <td><input aria-label={`Credit row ${r.rowNo}`} value={r.credit??''} onChange={e=>update(i,'credit',e.target.value)}/></td>
     <td>{r.error?'—':fmt(calculated.get(r.rowNo))}</td>
     <td><FinancialPartyPicker ariaLabel={`Party row ${r.rowNo}`} value={r.partySearch||''} options={parties.map(p=>({value:fullName(p),group:financialPartyGroup(p)}))} allowManual onChange={value=>partyChange(i,value)}/></td>
     <td><select value={r.partyType||'OTHER'} onChange={e=>setRows(all=>all.map((x,j)=>j===i?{...x,partyType:e.target.value,error:'',...(x.partyType!==e.target.value?{partyId:''}:{})}:x))}><option value="CUSTOMER">Customer / Supplier</option><option value="USER">User/Ledger</option><option value="TRANSPORTER">Transporter</option><option value="OTHER">Suspense Account</option><option value="CASH_ACCOUNT" disabled>CASH (USE CONTRA)</option></select></td>
     <td>{r.error&&<span className="cashbookError">{r.error}</span>}{r.requiresContra?<span className="cashbookError">Cash/Bank Contra required</span>:r.bankWarning?<label className="cashbookWarning"><input type="checkbox" checked={Boolean(r.confirmCash)} onChange={e=>update(i,'confirmCash',e.target.checked)}/> Confirm CASH (not bank)</label>:r.partyId?<span title={r.confidence}><CheckCircle size={16}/> Matched</span>:<span>Suspense Account</span>}</td>
    </tr>)}</tbody></table></div>
    <div className="financeSafetyNote">*File Net starts from zero. The Cashbook includes opening cash and existing transactions. Valid rows post immediately; failed rows stay here for correction, and successful rows are excluded from retries.</div>
    <div className="formActions"><button className="btn primary" disabled={busy||!rows.length} onClick={post}>{busy?'Posting…':`Post Valid Rows (${rows.length})`}</button></div>
   </>}
  </section>
 </div>;
}
