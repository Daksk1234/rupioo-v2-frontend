import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Check,Download,FileCheck,Mail,Search,ShieldCheck,Trash2} from 'lucide-react';
import {api,apiBlob} from '../lib/api.js';
import {accessForPath} from '../lib/permissionAccess.js';
import '../cashier-workflow.css';

const cash=n=>`₹${Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const date=v=>v?String(v).slice(0,10):'—';
const send=(method,body)=>({method,body:JSON.stringify(body)});
const wait=s=>s==='WITH_COLLECTOR'||s==='WITH_CASHIER';
const today=()=>{const now=new Date();return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')};
function Pager({meta,page,onPage}){return <div className="cashierV2Pager"><span>{meta?.total||0} entries</span><button disabled={page<=1} onClick={()=>onPage(page-1)}>Previous</button><span>{page}/{meta?.pages||1}</span><button disabled={page>=(meta?.pages||1)} onClick={()=>onPage(page+1)}>Next</button></div>}
export default function ChequeWorkflowPage({tab,fy,banks=[],bankAccountId,onBankChange}){
 const rights=accessForPath('/dms/cheque-control');
 const [data,setData]=useState({items:[],meta:{pages:1,total:0}}),[pending,setPending]=useState({bundles:[],onlineOverdue:[]}),[slips,setSlips]=useState([]);
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[status,setStatus]=useState('ALL');
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [depositDate,setDepositDate]=useState(today()),[selected,setSelected]=useState([]);
 const load=useCallback(async()=>{
  setLoading(true);try{
   if(tab==='pending')setPending(await api(`/collection-workflow/cheques/pending?financialYear=${encodeURIComponent(fy)}`));
   else {const params=new URLSearchParams({financialYear:fy,page:String(page),limit:'50'});
    if(tab==='received'){params.set('status',status);if(search.trim())params.set('search',search.trim())}
    setData(await api(`/collection-workflow/${tab==='online'?'online':'cheques/company-received'}?${params}`));}
   if(tab==='received')setSlips((await api(`/collection-workflow/cheques/slips?financialYear=${encodeURIComponent(fy)}`)).items||[]);
   setError('');
  }catch(e){setError(e.message||'Unable to load cheque workflow')}finally{setLoading(false)}
 },[tab,fy,page,search,status]);
 useEffect(()=>{load()},[load]);useEffect(()=>{setPage(1);setSelected([])},[tab,fy]);
 const run=async(key,fn,notice)=>{setBusy(key);setError('');setMessage('');try{const value=await fn();setMessage(typeof notice==='function'?notice(value):notice);setSelected([]);await load();return value;}catch(e){setError(e.message||'Action failed');return null}finally{setBusy('')}};
 const maybe=async(text,fn)=>{if(window.confirm(text))await fn();};
 const editOnline=r=>{const remarks=window.prompt('Update online receipt remarks',r.remarks||'');if(remarks===null)return;
  run(r.id,()=>api(`/collection-workflow/online/${r.id}/notes`,send('PATCH',{financialYear:fy,remarks})),'Remarks saved')};
 const deleteOnline=r=>{const reason=window.prompt('Enter an audit reason for voiding this unposted online receipt','');
  if(!reason||reason.trim().length<5)return;
  maybe(`Void receipt ${r.receiptNo}?`,()=>run(r.id,()=>api(`/collection-workflow/online/${r.id}`,send('DELETE',{financialYear:fy,reason})),'Online receipt voided with audit history'));};
 const postOnline=r=>maybe(`Post online receipt ${r.receiptNo} for ${cash(r.amount)} to ${r.partyName}'s ledger?`,()=>run(r.id,()=>api(`/collection-workflow/online/${r.id}/post-ledger`,send('POST',{financialYear:fy})),'Online receipt posted to ledger'));
 const bankResult=(r,st)=>{const reason=st==='BOUNCED'||st==='UNCLEARED'?window.prompt(st==='BOUNCED'?'Bounce reason':'Reason cheque remains uncleared',''):'';
  if(reason===null)return;maybe(`Confirm cheque ${r.chequeNo} status as ${st}?`,()=>run(r.id,()=>api(`/collection-workflow/cheques/${r.id}/bank-result`,send('POST',{status:st,reason})),'Bank status updated'))};
 const postCheque=r=>{
  const receivingBank=r.depositBankAccountId||bankAccountId;
  if(r.status==='CLEARED'&&!receivingBank)return setError('Select the receiving company bank account before posting this cheque');
  return maybe(r.status==='BOUNCED'?`Post configured bounce charge for ${r.chequeNo}? The cheque principal will not be treated as paid.`:`Post cleared cheque ${r.chequeNo}, ${cash(r.amount)}, to ${r.partyName}'s ledger and Bank Statement?`,
   ()=>run(r.id,()=>api(`/collection-workflow/cheques/${r.id}/post-ledger`,send('POST',{bankAccountId:receivingBank})),r.status==='BOUNCED'?'Cheque bounce result posted':'Cheque posted to customer ledger and Bank Statement'));
 };
 const changeDeposit=r=>{const depositDate=window.prompt('Deposit Date (YYYY-MM-DD). Cannot be before the cheque date.',r.depositDate||r.chequeDate);
  if(depositDate===null)return;run(r.id,()=>api(`/collection-workflow/cheques/${r.id}/deposit-date`,send('PATCH',{depositDate})),'Scheduled deposit date updated')};
 const waiting=useMemo(()=>(data.items||[]).filter(r=>r.status==='WAITING_FOR_DEPOSIT'),[data.items]);
 const slipFor=async(r)=>{if(!bankAccountId)return setError('Select a receiving company bank account');
  const ids=r?[r.id]:selected.length?selected:null;
  if(r&&!ids?.[0])return setError('Choose a registered cheque first');
  await run('slip',()=>api('/collection-workflow/cheques/slips',send('POST',{financialYear:fy,bankAccountId,depositDate,...(ids?{chequeIds:ids}:{})})),
   x=>`Deposit slip generated for ${x.chequeCount} cheque(s); review PDF and Confirm Slip.`);};
 const slipAction=(s,action,msg)=>run(`${s.id}:${action}`,()=>api(`/collection-workflow/cheques/slips/${s.id}/${action}`,send('POST',{})),msg);
 const showSlip=async(s)=>{setBusy(s.id);setError('');try{
  const {blob}=await apiBlob(`/collection-workflow/cheques/slips/${s.id}/pdf`);
  const u=URL.createObjectURL(blob);window.open(u,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(u),120000);
 }catch(e){setError(e.message||'Could not generate PDF')}finally{setBusy('')}};
 const selectable=(data.items||[]).filter(r=>r.status==='WAITING_FOR_DEPOSIT'&&r.depositDate<=depositDate);
 const toggleAll=()=>setSelected(old=>selectable.length&&selectable.every(r=>old.includes(r.id))?[]:selectable.map(r=>r.id));
 return <div className="cashierV2 chequeWorkflowV2">
  <div className="cashierV2Toolbar">
   {tab==='received'&&<>
    <select aria-label="Cheque status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>{['ALL','WITH_COLLECTOR','WITH_CASHIER','WAITING_FOR_DEPOSIT','SLIP_READY','BANK_DEPOSIT_PREPARED','DEPOSITED','UNCLEARED','CLEARED','BOUNCED','LEDGER_POSTED'].map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select>
    <label className="cashierSearch"><Search size={14}/><input placeholder="Cheque, party, IFSC" aria-label="Find cheque" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label>
    <select aria-label="Receiving company bank" value={bankAccountId||''} onChange={e=>onBankChange(e.target.value)}>
     <option value="">Receiving Bank Account</option>{banks.map(b=><option value={b.bankAccountId} key={b.bankAccountId}>{b.bankName} · {b.accountNumber}</option>)}
    </select>
    <label>Deposit date <input aria-label="Deposit slip date" type="date" value={depositDate} onChange={e=>setDepositDate(e.target.value)}/></label>
    <button onClick={()=>slipFor(null)} disabled={!rights.edit||!!busy}><FileCheck size={14}/> Generate All Due</button>
   </>}
   {tab==='online'&&<span>Verified online payments · post individually · unposted receipts move to Pending Handover after 72 hours</span>}
   {tab==='pending'&&<span>Accounts OTP is visible here for the authorized DMS user. Cashier enters it on the Cashier page after handing over cheque(s).</span>}
  </div>
  {error&&<div className="cashierV2Error" role="alert">{error}</div>}{message&&<div className="cashierV2Success" role="status">{message}</div>}
  {tab==='pending'?<>
   <div className="cashierV2TableWrap"><table><thead><tr><th>Cashier</th><th>Cheque Count</th><th>Total</th><th>Requested</th><th>Accounts OTP</th><th>Expiry</th></tr></thead><tbody>
    {(pending.bundles||[]).map(b=><tr key={b.id}><td>{b.cashier}</td><td>{b.count}</td><td>{cash(b.amount)}</td><td>{date(b.createdAt)}</td><td><strong style={{fontSize:16,letterSpacing:2}}>{b.otp||'EXPIRED'}</strong></td><td>{date(b.expiresAt)}</td></tr>)}
    {!(pending.bundles||[]).length&&<tr><td colSpan={6}>No cheque bundles awaiting Accounts OTP</td></tr>}
   </tbody></table></div>
   <div className="cashierV2TableWrap"><table><thead><tr><th>Overdue Online Receipt</th><th>Party</th><th>Amount</th><th>Customer OTP Verified</th><th>Action</th></tr></thead><tbody>
    {(pending.onlineOverdue||[]).map(r=><tr key={r.receiptId}><td>{r.receiptNo}</td><td>{r.partyName}</td><td>{cash(r.amount)}</td><td>{date(r.customerOtpVerifiedAt)}</td><td><button disabled={!rights.edit||!!busy} onClick={()=>postOnline({...r,id:r.receiptId})}>Post to Ledger</button></td></tr>)}
    {!(pending.onlineOverdue||[]).length&&<tr><td colSpan={5}>No overdue unposted online receipts</td></tr>}
   </tbody></table></div>
  </>:tab==='online'?<>
   <div className="cashierV2TableWrap"><table><thead><tr><th>Receipt</th><th>Party</th><th>Amount</th><th>OTP Date</th><th>Reference / UTR</th><th>Status</th><th>Actions</th></tr></thead><tbody>
    {(data.items||[]).map(r=><tr key={r.id}><td>{r.receiptNo}</td><td><strong>{r.partyName}</strong></td><td>{cash(r.amount)}</td><td>{date(r.date)}</td><td>{r.reference||'—'}</td><td>{r.status}</td><td>
     {r.status!=='POSTED'?<div className="cashierV2RowActions">
      <button disabled={!rights.edit||!!busy} title="Edit remarks" onClick={()=>editOnline(r)}>Edit</button>
      <button disabled={!rights.delete||!!busy} title="Void" onClick={()=>deleteOnline(r)}>Delete</button>
      <button disabled={!rights.edit||!!busy} onClick={()=>postOnline(r)}>Post to Ledger</button>
     </div>:<span className="cashierV2Posted"><Check size={12}/> Posted</span>}
    </td></tr>)}
    {!(data.items||[]).length&&<tr><td colSpan={7}>{loading?'Loading…':'No verified online receipts'}</td></tr>}
   </tbody></table></div><Pager meta={data.meta} page={page} onPage={setPage}/>
  </>:<>
   <div className="cashierV2TableWrap"><table><thead><tr><th><input type="checkbox" aria-label="Select due cheques" checked={!!selectable.length&&selectable.every(r=>selected.includes(r.id))} onChange={toggleAll}/></th><th>Cheque No</th><th>Party Name</th><th>IFSC</th><th>Bank Details</th><th>Received</th><th>Cheque Date</th><th>Deposit Date</th><th>Amount</th><th>Status</th><th>Status Date</th><th>Actions</th></tr></thead><tbody>
    {(data.items||[]).map(r=>{
     const due=r.status==='WAITING_FOR_DEPOSIT'&&r.depositDate<=depositDate;
     return <tr key={r.receiptId}><td><input type="checkbox" aria-label={`Select ${r.chequeNo}`} checked={selected.includes(r.id)} disabled={!due||!rights.edit} onChange={e=>setSelected(old=>e.target.checked?[...old,r.id]:old.filter(x=>x!==r.id))}/></td>
      <td>{r.chequeNo}</td><td><strong>{r.partyName}</strong><small>{r.receiptNo}</small></td><td>{r.ifsc||'—'}</td><td style={{whiteSpace:'normal',minWidth:120}}>{r.bankDetails||'Registry details missing'}</td>
      <td>{date(r.receivedDate)}</td><td>{date(r.chequeDate)}</td><td>{date(r.depositDate)}</td><td>{cash(r.amount)}</td>
      <td><span className="cashierV2Pill">{r.status.replaceAll('_',' ')}{r.disputeStatus==='HOLD'?' · HOLD':''}</span></td><td>{date(r.statusDate)}</td>
      <td><div className="cashierV2RowActions">
       {r.status==='WAITING_FOR_DEPOSIT'&&r.disputeStatus!=='HOLD'&&<><button disabled={!rights.edit||!!busy} onClick={()=>changeDeposit(r)}>Edit Date</button><button disabled={!rights.edit||!!busy||!due} onClick={()=>slipFor(r)}>Generate Slip</button></>}
       {r.status==='DEPOSITED'&&<><button disabled={!rights.edit||!!busy} onClick={()=>bankResult(r,'CLEARED')}>Cleared</button><button disabled={!rights.edit||!!busy} onClick={()=>bankResult(r,'UNCLEARED')}>Uncleared</button><button disabled={!rights.edit||!!busy} onClick={()=>bankResult(r,'BOUNCED')}>Bounced</button></>}
       {r.status==='UNCLEARED'&&<><button disabled={!rights.edit||!!busy} onClick={()=>bankResult(r,'CLEARED')}>Cleared</button><button disabled={!rights.edit||!!busy} onClick={()=>bankResult(r,'BOUNCED')}>Bounced</button></>}
       {['CLEARED','BOUNCED'].includes(r.status)&&<button disabled={!rights.edit||!!busy} onClick={()=>postCheque(r)}>Post to Ledger</button>}
       {r.status==='LEDGER_POSTED'&&<span className="cashierV2Posted"><ShieldCheck size={12}/> Final</span>}
       {wait(r.status)&&<span>View only</span>}{r.unregistered&&<span>Link required</span>}
      </div></td></tr>})}
    {!(data.items||[]).length&&<tr><td colSpan={12}>{loading?'Loading…':'No matching cheques'}</td></tr>}
   </tbody></table></div><Pager meta={data.meta} page={page} onPage={setPage}/>
   <div className="cashierV2TableWrap"><table><thead><tr><th>Deposit Slip</th><th>Receiving Bank</th><th>Deposit Date</th><th>Cheques</th><th>Total</th><th>State</th><th>Actions</th></tr></thead><tbody>
    {slips.map(s=><tr key={s.id}><td>{s.id.slice(-8)}</td><td>{s.bankName}</td><td>{date(s.depositDate)}</td><td>{s.chequeIds?.length||0}</td><td>{cash(s.amount)}</td><td>{s.status}</td><td><div className="cashierV2RowActions">
     <button disabled={!!busy} onClick={()=>showSlip(s)}><Download size={12}/> Slip PDF</button>
     {s.status==='DRAFT'&&<button disabled={!rights.edit||!!busy} onClick={()=>slipAction(s,'confirm','Deposit slip confirmed')}>Confirm Slip</button>}
     {s.status==='CONFIRMED'&&<button disabled={!rights.edit||!!busy} onClick={()=>slipAction(s,'prepare-deposit','Slip prepared for bank submission')}>Deposit to Bank</button>}
     {s.status==='PREPARED'&&<button disabled={!rights.edit||!!busy} onClick={()=>maybe('Have these cheques been physically deposited at the bank?',()=>slipAction(s,'deposited','Physical bank deposit recorded'))}>Deposited in Bank</button>}
    </div></td></tr>)}
    {!slips.length&&<tr><td colSpan={7}>No deposit slips generated for this financial year</td></tr>}
   </tbody></table></div>
  </>}
 </div>;
}
