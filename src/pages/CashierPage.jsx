import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Check,ChevronDown,ChevronRight,Download,Edit3,LockKeyhole,Search,ShieldAlert,Trash2} from 'lucide-react';
import {api,getUser} from '../lib/api.js';
import {currentFinancialYear,financialYearOptions} from '../lib/financialYear.js';
import {accessForPath} from '../lib/permissionAccess.js';
import CashierDayClose from '../components/CashierDayClose.jsx';
import '../cashier-workflow.css';

const cash=n=>`₹${Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const date=x=>x?new Date(x).toLocaleString('en-IN'):'—';
const upper=x=>String(x||'').trim().toUpperCase();
const canAct=r=>r.status==='WITH_CASHIER'&&!r.ledgerPostedAt&&upper(r.disputeStatus)!=='HOLD'&&
  (r.channel==='CASH'||(r.channel==='CHEQUE'&&upper(r.cheque?.status)==='WITH_CASHIER'));
const apiBody=(method,body)=>({method,body:JSON.stringify(body)});
const pages=financialYearOptions(getUser(),{count:10,extra:[currentFinancialYear()]}).map(y=>typeof y==='string'?y:y.value);

export default function CashierPage(){
 const rights=accessForPath('/dms/cashier');
 const [fy,setFy]=useState(currentFinancialYear()),[mode,setMode]=useState('ALL'),[holder,setHolder]=useState('ALL');
 const [query,setQuery]=useState(''),[page,setPage]=useState(1),[data,setData]=useState({items:[],pendingHandovers:[],accountHandovers:[],summary:{},meta:{pages:1,total:0}});
 const [postingDate,setPostingDate]=useState(()=>new Date().toLocaleDateString('en-CA'));
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [selected,setSelected]=useState([]),[expanded,setExpanded]=useState({}),[otpInputs,setOtpInputs]=useState({});
 const load=useCallback(async()=>{setLoading(true);try{
  const p=new URLSearchParams({financialYear:fy,page:String(page),limit:'50',channel:mode,holder,search:query});
  const result=await api(`/collection-workflow/cashier?${p}`);setData(result);setError('');
 }catch(e){setError(e.message||'Cannot load cashier receipts')}finally{setLoading(false)}},[fy,page,mode,holder,query]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{setSelected([])},[fy,page,mode,holder,query]);
 const rows=data.items||[],groups=useMemo(()=>{
  const map=new Map();for(const r of rows){const id=r.collectorId||r.collector||'UNASSIGNED';
   if(!map.has(id))map.set(id,{id,name:r.collector||'Unassigned Collector',rows:[],amount:0});
   const g=map.get(id);g.rows.push(r);g.amount+=Number(r.amount||0);}
  return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
 },[rows]);
 const selectedRows=rows.filter(x=>selected.includes(x.id)&&canAct(x));
 const selectedCash=selectedRows.filter(row=>row.channel==='CASH');
 const alertAction=async(task,fn,success)=>{setBusy(task);setError('');setNotice('');try{await fn();setNotice(success);setSelected([]);await load();}catch(e){setError(e.message||'Request failed')}finally{setBusy('')}};
 const postCash=()=>{
  if(!selectedCash.length||selectedCash.length!==selectedRows.length)return setError('Select received, undisputed cash receipts only.');
  alertAction('post',()=>api('/collection-workflow/cashier/cash/post',apiBody('POST',{
   financialYear:fy,postingDate,receiptIds:selectedCash.map(row=>row.id)})),
   'Cash receipts posted to the customer ledgers and Cashbook.');
 };
 const editRow=r=>{if(!rights.edit||!canAct(r))return;
  const remarks=window.prompt('Edit receipt remarks (verified party and amount cannot be changed)',r.remarks||'');if(remarks===null)return;
  const reason=window.prompt('Reason for correcting receipt details','Cashier correction');if(reason===null)return;
  alertAction(r.id,()=>api(`/collection-workflow/cashier/${r.id}/notes`,apiBody('PATCH',{financialYear:fy,remarks,reason})),'Receipt remarks updated.');};
 const disputeRow=r=>{if(!rights.edit||!r||r.status!=='WITH_CASHIER'||r.ledgerPostedAt)return;
  const hold=upper(r.disputeStatus)==='HOLD';
  const reason=window.prompt(hold?'Reason for resolving HOLD':'Reason to place receipt on HOLD','');if(!reason||reason.trim().length<5)return;
  alertAction(r.id,()=>api(`/collection-workflow/cashier/${r.id}/dispute`,apiBody('POST',{financialYear:fy,action:hold?'RESOLVE':'HOLD',reason}))
   ,hold?'Dispute resolved.':'Receipt placed on HOLD.');};
 const voidRow=r=>{if(!rights.delete||!canAct(r))return;
  const reason=window.prompt(`Reason to void ${r.receiptNo}? This retains a permanent audit and does not undo physical handover.`,'');
  if(!reason||reason.trim().length<5||!window.confirm(`Void unposted receipt ${r.receiptNo}?`))return;
  alertAction(r.id,()=>api(`/collection-workflow/cashier/${r.id}`,apiBody('DELETE',{financialYear:fy,reason})),'Receipt voided. Reconcile the physical instrument separately.');};
 const cancelAccounts=b=>{if(!window.confirm('Cancel unverified Accounts OTP request? The cheque(s) will remain with Cashier and can be resubmitted.'))return;
  alertAction(b.id,()=>api(`/collection-workflow/cashier/cheques/handover/${b.id}/cancel`,apiBody('POST',{financialYear:fy})),
    'Unverified Accounts request cancelled. Cheques returned to the eligible Cashier list.');};
 const verifyAccounts=b=>{const otp=String(otpInputs[b.id]||'').trim();if(!/^\d{6}$/.test(otp))return setError('Enter the six-digit Accounts OTP');
  alertAction(b.id,()=>api(`/collection-workflow/cashier/cheques/handover/${b.id}/verify`,apiBody('POST',{financialYear:fy,otp})),
   'Accounts OTP verified. Cheque(s) moved to Waiting for Deposit.');};
 const chooseGroup=g=>{const ids=g.rows.filter(canAct).map(r=>r.id);setSelected(old=>ids.every(x=>old.includes(x))?old.filter(x=>!ids.includes(x)):[...new Set([...old,...ids])]);};
 const download=()=>{const lines=[['Receipt','Party','Collector','Mode','Amount','Holder','Dispute','Ledger'],...rows.map(r=>[r.receiptNo,r.partyName,r.collector,r.channel,r.amount,r.status,r.disputeStatus,r.ledgerPostedAt?'POSTED':'NOT POSTED'])];
  const csv=lines.map(row=>row.map(x=>`"${String(x??'').replaceAll('"','""')}"`).join(',')).join('\r\n');const u=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));const a=document.createElement('a');a.href=u;a.download=`cashier-${fy}.csv`;a.click();URL.revokeObjectURL(u);};
 return <div className="cashierV2">
  <div className="cashierV2Toolbar">
   <select aria-label="Financial year" value={fy} onChange={e=>{setFy(e.target.value);setPage(1)}}>{pages.map(y=><option key={y}>{y}</option>)}</select>
   <select aria-label="Payment mode" value={mode} onChange={e=>{setMode(e.target.value);setPage(1)}}><option value="ALL">Cash + Cheque</option><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option></select>
   <select aria-label="Holder" value={holder} onChange={e=>{setHolder(e.target.value);setPage(1)}}><option value="ALL">All Custody</option><option value="WITH_COLLECTOR">With Collector</option><option value="HANDOVER_PENDING">Awaiting OTP</option><option value="WITH_CASHIER">With Cashier</option></select>
   <label className="cashierSearch"><Search size={14}/><input aria-label="Search receipts" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder="Receipt, collector or customer"/></label>
   <button aria-label="Export visible rows" title="Export current page" onClick={download}><Download size={15}/></button>
   <div className="cashierInlineStats"><span>Collector <strong>{data.summary?.withCollector||0}</strong></span><span>Cashier <strong>{data.summary?.withCashier||0}</strong></span><span>HOLD <strong>{data.summary?.held||0}</strong></span><span>Cash to post <strong>{cash(data.summary?.unpostedCash)}</strong></span></div>
  </div>
  {error&&<div role="alert" className="cashierV2Error">{error}</div>}{notice&&<div role="status" className="cashierV2Success">{notice}</div>}
  {(data.pendingHandovers||[]).length>0&&<section className="cashierV2OtpTray">
   {(data.pendingHandovers||[]).map(h=><div key={h.id} className="cashierV2OtpCard"><LockKeyhole size={15}/><span>{h.collector} · {h.movementNo} · {h.count} receipt(s) · {cash(h.amount)} — With Collector until OTP verification</span>
    {h.otp?<strong title="Share this code only after physically checking the cash/cheques">OTP {h.otp}</strong>:<em>OTP not available for this login / expired</em>}</div>)}
  </section>}
  {(data.accountHandovers||[]).length>0&&<section className="cashierV2OtpTray">
   {(data.accountHandovers||[]).map(b=><div key={b.id} className="cashierV2OtpCard">
    <LockKeyhole size={15}/><span>Accounts handover · {b.count} cheque(s) · {cash(b.amount)}</span>
    <input type="text" inputMode="numeric" maxLength={6} placeholder="Accounts OTP" aria-label="Accounts handover OTP" value={otpInputs[b.id]||''} onChange={e=>setOtpInputs(v=>({...v,[b.id]:e.target.value.replace(/\D/g,'').slice(0,6)}))}/>
    <button className="primary" disabled={!!busy||!rights.edit||new Date(b.expiresAt).getTime()<=Date.now()} onClick={()=>verifyAccounts(b)}>Verify</button>
    <button disabled={!!busy||!rights.edit} title="Cancel expired or incorrect OTP request, keeping cheques with Cashier" onClick={()=>cancelAccounts(b)}>Cancel / Retry</button>
   </div>)}
  </section>}
  <CashierDayClose financialYear={fy} disabled={!!busy||!rights.edit} onClosed={async result=>{
    setNotice(`Day Close completed: ${result.cashPosted||0} cash receipts posted; ${result.chequesTransferred||0} cheques transferred to Company Received.`);
    setSelected([]);await load();
  }}/>
  <div className="cashierV2Bulk"><span>{selectedRows.length} eligible selected · {cash(selectedRows.reduce((s,r)=>s+r.amount,0))}</span>
   <label>Posting date <input type="date" aria-label="Cash ledger posting date" value={postingDate}
    min={`${fy.slice(0,4)}-04-01`} max={`${Number(fy.slice(0,4))+1}-03-31`} onChange={e=>setPostingDate(e.target.value)}/></label>
   <button disabled={!!busy||!rights.edit||!selectedCash.length||selectedCash.length!==selectedRows.length} onClick={postCash}>Post Cash to Ledger</button>
  </div>
  <div className="cashierV2TableWrap"><table><thead><tr><th>Collector / Salesperson</th><th>Receipts</th><th>Cash</th><th>Cheque</th><th>Total</th><th>Holder</th></tr></thead><tbody>
   {groups.map(g=>{
    const opened=expanded[g.id]!==false,eligible=g.rows.filter(canAct),allChosen=eligible.length&&eligible.every(r=>selected.includes(r.id));
    return <React.Fragment key={g.id}><tr className="cashierV2Group"><td><button className="cashierV2Toggle" onClick={()=>setExpanded(v=>({...v,[g.id]:!opened}))}>{opened?<ChevronDown size={15}/>:<ChevronRight size={15}/>} {g.name}</button></td>
     <td>{g.rows.length}</td><td>{cash(g.rows.filter(r=>r.channel==='CASH').reduce((s,r)=>s+r.amount,0))}</td>
     <td>{cash(g.rows.filter(r=>r.channel==='CHEQUE').reduce((s,r)=>s+r.amount,0))}</td><td><strong>{cash(g.amount)}</strong></td>
     <td><button disabled={!eligible.length} onClick={()=>chooseGroup(g)}>{allChosen?'Unselect eligible':'Select eligible'}</button></td></tr>
     {opened&&<tr><td colSpan={6} className="cashierV2SubTableCell"><table className="cashierV2Detail"><thead><tr><th>✓</th><th>Receipt</th><th>Party</th><th>Mode</th><th>Amount</th><th>Collected</th><th>Custody</th><th>Dispute</th><th>Ledger</th><th>Actions</th></tr></thead><tbody>
      {g.rows.map(r=><tr key={r.id} className={upper(r.disputeStatus)==='HOLD'?'cashierV2Hold':''}>
       <td><input type="checkbox" checked={selected.includes(r.id)} disabled={!canAct(r)} onChange={e=>setSelected(old=>e.target.checked?[...old,r.id]:old.filter(x=>x!==r.id))}/></td>
       <td>{r.receiptNo}</td><td><strong>{r.partyName}</strong></td><td>{r.channel}{r.channel==='CHEQUE'?<small>#{r.cheque?.chequeNo||'—'}</small>:null}</td>
       <td>{cash(r.amount)}</td><td>{date(r.date)}</td><td><span className="cashierV2Pill">{r.status.replaceAll('_',' ')}</span></td>
       <td>{upper(r.disputeStatus)==='HOLD'?<span className="cashierV2BadgeDanger" title={r.disputeRemark}>{r.disputeRemark||'HOLD'}</span>:'—'}</td>
       <td>{r.ledgerPostedAt?<span className="cashierV2Posted"><Check size={12}/> POSTED</span>:'NOT POSTED'}</td>
       <td><div className="cashierV2RowActions">
        <button title="Edit notes" aria-label={`Edit ${r.receiptNo}`} disabled={!rights.edit||!canAct(r)||!!busy} onClick={()=>editRow(r)}><Edit3 size={14}/></button>
        <button title={upper(r.disputeStatus)==='HOLD'?'Resolve dispute':'Add dispute'} disabled={!rights.edit||r.status!=='WITH_CASHIER'||!!r.ledgerPostedAt||!!busy} onClick={()=>disputeRow(r)}><ShieldAlert size={14}/></button>
        <button title="Void unposted receipt" disabled={!rights.delete||!canAct(r)||!!busy} onClick={()=>voidRow(r)}><Trash2 size={14}/></button>
       </div></td></tr>)}
      </tbody></table></td></tr>}
    </React.Fragment>})}
   {!groups.length&&<tr><td colSpan={6} className="cashierV2Empty">{loading?'Loading receipts…':'No matching verified physical collections in this FY.'}</td></tr>}
  </tbody></table></div>
  <div className="cashierV2Pager"><span>{data.meta?.total||0} receipts</span><button disabled={page<=1||loading} onClick={()=>setPage(x=>x-1)}>Previous</button><span>Page {page} / {data.meta?.pages||1}</span><button disabled={page>=(data.meta?.pages||1)||loading} onClick={()=>setPage(x=>x+1)}>Next</button></div>
 </div>;
}
