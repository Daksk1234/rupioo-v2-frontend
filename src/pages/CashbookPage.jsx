import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Search,Upload,Plus,Pencil,Trash2} from 'lucide-react';
import {api,getUser} from '../lib/api.js';
import {mayEditPostedVoucher,mayDeletePostedVoucher} from '../lib/voucherEditPermissions.js';
import {isBookSuperadmin,bookCorrectionSourceKey,deleteBookRow} from '../lib/superadminBookCorrection.js';
import {useBankCashColumnEditor} from '../lib/useBankCashColumnEditor.jsx';
import {downloadCashbookTemplate} from './CashbookBulkPage.jsx';
import {currentFinancialYear,financialYearOptions} from '../lib/financialYear.js';
import {monthBounds} from '../lib/periodFilters.js';
import {exportTransactionList} from '../lib/transactionExport.js';
import {BookMonthRow,useBookMonthRows} from '../components/BookMonthRows.jsx';
import '../transaction-books.css';
import '../profile-bank.css';

const money=n=>`\u20b9${Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const date=v=>v?new Date(v).toLocaleDateString('en-IN',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}):'-';
const CASH_CATEGORIES={CASH_SALE:'Cash Sales',CASH_RECEIPT:'Cash Receipts',
 CASHIER_RECEIPT:'Cash Receipts - Cashier',CASH_PAYMENT:'Cash Payments',
 CONTRA_IN:'Bank to Cash Receipts',CONTRA_OUT:'Cash to Bank Payments',
 CASH_ADJUSTMENT_IN:'Other Posted Cash Receipts',CASH_ADJUSTMENT_OUT:'Other Posted Cash Payments'};
const CATEGORY_OPTIONS=[['ALL','All Cash Movements'],...Object.entries(CASH_CATEGORIES)];

export default function CashbookPage(){
 const user=getUser(),navigate=useNavigate(),superadmin=isBookSuperadmin(user);
 const [detectedYears,setDetectedYears]=useState([]),[fy,setFy]=useState(currentFinancialYear());
 const years=[...new Set([...financialYearOptions(user,{count:15}),...detectedYears])].sort((a,b)=>b.localeCompare(a));
 const [query,setQuery]=useState(''),[submittedQuery,setSubmittedQuery]=useState('');
 const [category,setCategory]=useState('ALL'),[selected,setSelected]=useState([]);
 const [rows,setRows]=useState([]);
 const [total,setTotal]=useState(0);
 const [opening,setOpening]=useState(0),[fyDebit,setFyDebit]=useState(0),[fyCredit,setFyCredit]=useState(0);
 const [openingSource,setOpeningSource]=useState(''),[openingNeedsSetup,setOpeningNeedsSetup]=useState(false),[notice,setNotice]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[detailBusy,setDetailBusy]=useState(false),[exportBusy,setExportBusy]=useState(false);
 const [yearRows,setYearRows]=useState(null);
 const summarySequence=useRef(0);
 const visibleRows=useMemo(()=>yearRows||rows.filter(r=>(category==='ALL'||r.category===category)&&(!submittedQuery.trim()||`${r.particular||''} ${r.transactionId||''} ${r.remarks||''} ${r.partyName||''}`.toLowerCase().includes(submittedQuery.trim().toLowerCase()))),[yearRows,rows,category,submittedQuery]);
 const monthView=useBookMonthRows(visibleRows,fy);
 const inline=useBankCashColumnEditor({channel:'cash',user,rows:visibleRows,financialYear:fy,onSaved:()=>refresh(),setError,setMessage:setNotice});
 useEffect(()=>{inline.cancel();setSelected([]);},[fy,category,submittedQuery]);
 const canSelectRow=r=>superadmin||Boolean(r.voucherId&&r.voucherKind&&mayDeletePostedVoucher(user,r.voucherKind,'cash'));
 const rowKey=r=>bookCorrectionSourceKey(r,'cash');
 const eligibleRows=visibleRows.filter(canSelectRow),selectedRows=eligibleRows.filter(r=>selected.includes(rowKey(r)));
 const allVisibleSelected=eligibleRows.length>0&&eligibleRows.every(r=>selected.includes(rowKey(r)));
 const canBulkDelete=superadmin||mayDeletePostedVoucher(user,'receipts','cash')||mayDeletePostedVoucher(user,'payments','cash');
 const canMultiEdit=superadmin||mayEditPostedVoucher(user,'receipts','cash')||mayEditPostedVoucher(user,'payments','cash');
 useEffect(()=>{let live=true;api('/transactions/cashbook/financial-years').then(d=>{if(live)setDetectedYears(d.years||[]);}).catch(()=>{});
  return()=>{live=false;summarySequence.current++;};},[]);
 const path=useCallback((month='ALL',page=1,limit=50,kind='detail')=>{
  const {startDate,endDate}=monthBounds(fy,month);
  return `/transactions/cashbook?financialYear=${encodeURIComponent(fy)}&fromDate=${startDate}&toDate=${endDate}&page=${page}&limit=${limit}${kind==='all'?'&allRows=1':''}`;
 },[fy]);
 const loadYear=useCallback(async()=>{
  const seq=++summarySequence.current;
  setBusy(true);setDetailBusy(true);setError('');setSelected([]);
  try{
   const d=await api(path('ALL',1,1,'all'),{cache:'no-store'});
   if(seq!==summarySequence.current)return null;
   const all=(d.items||[]).slice().reverse();setRows(all);
   setTotal(Number(d.closingBalance||0));
   setOpening(Number(d.openingBalance||0));setFyDebit(Number(d.periodDebitTotal||0));setFyCredit(Number(d.periodCreditTotal||0));
   setOpeningSource(d.openingSource||'');setOpeningNeedsSetup(Boolean(d.openingNeedsSetup));return all;
  }catch(e){if(seq===summarySequence.current){setError(e.message);setRows([]);}return null;}
  finally{if(seq===summarySequence.current){setBusy(false);setDetailBusy(false);}}
 },[path]);
 useEffect(()=>{setRows([]);setYearRows(null);setTotal(0);setOpening(0);setFyDebit(0);setFyCredit(0);loadYear();return()=>{summarySequence.current++;};},[loadYear]);
 const refresh=async()=>{const all=await loadYear();if(yearRows)setYearRows(all);};
 const startMultiEdit=()=>{inline.cancel();setSelected([]);setError('');setYearRows(rows);};
 const closeMultiEdit=()=>{inline.cancel();setYearRows(null);setSelected([]);};
 const remove=async row=>{
  if(superadmin){
   setBusy(true);setError('');
   try{const result=await deleteBookRow({row,channel:'cash',financialYear:fy});
    if(!result.cancelled){setNotice('Entry deleted from Cashbook.');await refresh();}}
   catch(e){setError(e.message);}finally{setBusy(false);}return;
  }
  if(!window.confirm(`Delete ${row.transactionId} from Cashbook?`))return;
  setBusy(true);setError('');
  try{await api(`/transactions/vouchers/${row.voucherKind}/${encodeURIComponent(row.voucherId)}/void`,{
   method:'POST',body:JSON.stringify({financialYear:fy})});await refresh();}
  catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const bulkDelete=async()=>{
  if(!selectedRows.length)return;
  if(!window.confirm(`Delete ${selectedRows.length} selected Cashbook entries?`))return;
  setBusy(true);setError('');
  try{
   if(superadmin){
    let completed=0;const failures=[];
    for(const row of selectedRows){try{
     await api('/transactions/book-corrections',{method:'POST',body:JSON.stringify({book:'CASH',sourceKey:rowKey(row),
      financialYear:fy,date:String(row.date).slice(0,10),deleted:true,debit:0,credit:0,
      remarks:row.remarks||row.particular||'',partyName:row.partyName||''})});completed++;
    }catch(e){failures.push(`${row.transactionId}: ${e.message}`);}}
    setNotice(`${completed} entries deleted.`);
    await refresh();if(failures.length)setError(failures.join(' | '));
   }else{
    const result=await api('/transactions/cashbook/bulk-void',{method:'POST',body:JSON.stringify({financialYear:fy,
     items:selectedRows.map(row=>({kind:row.voucherKind,id:row.voucherId}))})});
    setNotice(`${result.voided||0} Cashbook vouchers voided.`);await refresh();
   }
   setSelected([]);
  }catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const exportRows=async(format,printWindow)=>{
  setExportBusy(true);setError('');
  try{
   const ordered=rows;
   if(ordered.length>4998)throw new Error('Export supports up to 4,998 transactions.');
   const headers=['Date','Party','Particulars','Mode','Debit (Paid)','Credit (Received)','Cash in Hand'];
   const records=[['','','Opening Balance','','','',opening.toFixed(2)],
    ...ordered.map(r=>[date(r.date),r.partyName,r.particular||r.remarks||'',
     r.type==='RECEIPT'?'Receipt':'Payment',r.debit?Number(r.debit).toFixed(2):'',r.credit?Number(r.credit).toFixed(2):'',Number(r.runningBalance||0).toFixed(2)]),
    ['','','Closing Balance','',fyDebit.toFixed(2),fyCredit.toFixed(2),total.toFixed(2)]];
   await exportTransactionList('Cashbook',format,headers,records,`${fy}-Full-FY`,printWindow);
  }catch(e){setError(e.message);if(printWindow)printWindow.close();}
  finally{setExportBusy(false);}
 };
 const detail=()=> <>
  <div className="transactionLineTableScroll oldDmsTableWrap bookInlineMonthTableWrap"><table className="transactionLineTable cashbookRestoredTable oldDmsInvoiceListTable bookInlineMonthTable">
   <colgroup><col className="cashbookSelectCol"/><col className="cashbookDateCol"/><col className="cashbookPartyCol"/>
    <col/><col className="cashbookModeCol"/><col className="cashbookAmountCol"/><col className="cashbookAmountCol"/>
    <col className="cashbookBalanceCol"/><col className="cashbookActionCol"/><col className="cashbookActionCol"/></colgroup>
   <thead><tr>
    <th><input type="checkbox" aria-label="Select all eligible Cashbook entries across all months" checked={allVisibleSelected} disabled={Boolean(yearRows)||!eligibleRows.length||busy||detailBusy||inline.loading}
     onChange={e=>setSelected(e.target.checked?eligibleRows.map(rowKey):[])}/></th>
    <th>{inline.header('date','Date')}</th><th>{inline.header('party','Party')}</th>
    <th>{inline.header('remarks','Particulars')}</th><th>Mode</th><th>{inline.header('debit','Debit (Paid)')}</th>
    <th>{inline.header('credit','Credit (Received)')}</th><th>Cash in Hand</th><th>Edit</th><th>Delete</th>
   </tr></thead>
   <tbody>{monthView.groups.map(group=><React.Fragment key={group.key}>
    <BookMonthRow group={group} colSpan={10} expanded={monthView.isOpen(group.key)} onToggle={()=>monthView.toggle(group.key)} money={money}/>
    {monthView.isOpen(group.key)&&group.rows.map(r=><tr key={rowKey(r)}>
    <td>{canSelectRow(r)?<input type="checkbox" aria-label={`Select ${r.transactionId}`} checked={selected.includes(rowKey(r))} disabled={Boolean(yearRows)||busy||detailBusy||inline.loading}
     onChange={e=>setSelected(previous=>e.target.checked?[...new Set([...previous,rowKey(r)])]:previous.filter(key=>key!==rowKey(r)))}/>:'-'}</td>
    <td>{inline.cell(r,'date',date(r.date))}</td>
    <td>{inline.cell(r,'party',r.partyName||'-')}</td><td className="cashbookParticular" title={r.transactionId}>{inline.cell(r,'remarks',r.particular||r.remarks||'-')}</td>
    <td>{r.type==='RECEIPT'?'Receipt':'Payment'}</td><td>{inline.cell(r,'debit',r.debit?money(r.debit):'-')}</td>
    <td>{inline.cell(r,'credit',r.credit?money(r.credit):'-')}</td><td><strong>{money(r.runningBalance)}</strong></td>
    <td>{superadmin?<button className="btn ghost" title="Edit Cashbook entry" disabled={Boolean(yearRows)||inline.editing||inline.loading} onClick={()=>inline.selectedColumns.length?inline.begin():inline.beginAll()}><Pencil size={15}/></button>:
     r.voucherId&&mayEditPostedVoucher(user,r.voucherKind,'cash')?<button className="btn ghost" title="Edit voucher" disabled={Boolean(yearRows)} onClick={()=>navigate(`/dms/transactions/edit/${r.voucherKind}/${encodeURIComponent(r.voucherId)}?fy=${encodeURIComponent(fy)}&back=cash`)}><Pencil size={15}/></button>:'-'}</td>
    <td>{canSelectRow(r)?<button className="btn ghost danger" title="Delete entry" disabled={Boolean(yearRows)||busy||inline.loading} onClick={()=>remove(r)}><Trash2 size={15}/></button>:'-'}</td>
   </tr>)}</React.Fragment>)}{!visibleRows.length&&<tr><td colSpan={10} className="bookMonthEmpty">No matching transactions for this financial year.</td></tr>}</tbody>
   <tfoot><tr><td colSpan={5}>TOTAL</td><td>{money(monthView.totals.debit)}</td><td>{money(monthView.totals.credit)}</td><td/><td/><td/></tr></tfoot>
  </table></div>
  {inline.editing&&!yearRows&&<div className="transactionLineActions">
   <button className="btn primary" disabled={inline.loading} onClick={inline.save}>Save All Changes{inline.changedCount?` (${inline.changedCount})`:''}</button>
   <button className="btn ghost" disabled={inline.loading} onClick={inline.cancel}>Cancel Editing</button>
  </div>}
  <div className="bookMonthPager"><span>{visibleRows.length} entries · {fy}</span></div>
 </>;
 return <div className="transactionPage"><section className="panel transactionLedgerPanel">
  <div className="transactionSingleToolbar">
   <select aria-label="Financial Year" value={fy} disabled={Boolean(yearRows)||exportBusy||inline.loading} onChange={e=>{summarySequence.current++;setFy(e.target.value);}}>{years.map(y=><option key={y}>{y}</option>)}</select>
   <select aria-label="Cashbook source" value={category} disabled={Boolean(yearRows)||inline.loading} onChange={e=>setCategory(e.target.value)}>{CATEGORY_OPTIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
   <div className="searchBox"><Search size={15}/><input aria-label="Search Cashbook" value={query} disabled={Boolean(yearRows)} onChange={e=>setQuery(e.target.value)} placeholder="Search invoice or remarks" onKeyDown={e=>e.key==='Enter'&&setSubmittedQuery(query)}/></div>
   <select aria-label="Download Cashbook" value="" disabled={Boolean(yearRows)||busy||exportBusy} onChange={e=>{const format=e.target.value;if(format==='template')downloadCashbookTemplate();else if(format)exportRows(format,format==='print'?window.open('','_blank'):null);}}>
    <option value="">Download</option><option value="excel">Excel</option><option value="pdf">PDF</option><option value="print">Print</option><option value="template">Bulk Template</option>
   </select>
   <button className="btn ghost" disabled={Boolean(yearRows)||inline.loading} onClick={()=>navigate('/dms/cashbook/bulk')}><Upload size={15}/>Bulk Upload</button>
   <button className="btn primary" disabled={Boolean(yearRows)||inline.loading} onClick={()=>navigate('/dms/cashbook/add')}><Plus size={15}/>Create Transaction</button>
   {canMultiEdit&&<button className="btn ghost" disabled={Boolean(yearRows)||busy||inline.editing||inline.loading||!rows.length} onClick={startMultiEdit}><Pencil size={15}/>Multi Edit</button>}
   {canBulkDelete&&<button className="btn ghost danger" title="Bulk delete selected entries" aria-label="Bulk delete selected Cashbook entries" disabled={Boolean(yearRows)||busy||detailBusy||inline.loading||!selectedRows.length} onClick={bulkDelete}><Trash2 size={16}/></button>}
  </div>
  {error&&<div className="resultBanner bad" role="alert">{error}</div>}
  {notice&&<div className="resultBanner" role="status">{notice}</div>}
  {yearRows&&<div className="cashbookMultiEditPanel" role="region" aria-label="Edit cashbook across all months">
   <div><strong>Multi Edit · {fy} · Full year</strong><p>{yearRows.length} entries loaded. Select columns, then edit entries. Save All Changes saves your edits across the full year.</p></div>
   <div className="cashbookMultiEditColumns" aria-label="Columns to edit">{[['date','Date'],['party','Party'],['remarks','Particulars'],['debit','Debit (Paid)'],['credit','Credit (Received)']].map(([key,label])=><React.Fragment key={key}>{inline.header(key,label)}</React.Fragment>)}</div>
   <div className="cashbookMultiEditActions">{!inline.editing?
    <button className="btn primary" disabled={inline.loading||!yearRows.length||!inline.selectedColumns.length} onClick={()=>inline.begin()}>Start Editing</button>:
    <button className="btn primary" disabled={inline.loading} onClick={inline.save}>{inline.loading?'Saving…':'Save All Changes'}{inline.changedCount?` (${inline.changedCount})`:''}</button>}
    <button className="btn ghost" disabled={inline.loading} onClick={closeMultiEdit}>{inline.editing?'Cancel Editing':'Done'}</button>
   </div>
  </div>}
  {openingNeedsSetup&&<div className="resultBanner bad" role="alert">Confirm the first-year cash opening in the Superadmin Profile.</div>}
  <div className="cashbookBalanceStrip"><span>Opening Cash <strong>{money(opening)}</strong></span><span>Cash Received (+) <strong>{money(fyCredit)}</strong></span>
   <span>Cash Paid (-) <strong>{money(fyDebit)}</strong></span><span>Cash in Hand <strong>{money(total)}</strong></span>
   <span>{busy?'Loading year...':openingSource==='SUPERADMIN_PROFILE'?'Opening from Superadmin Profile - April to March':'Previous closing carried forward - April to March'}</span></div>
  {total< -0.005&&<div className="resultBanner bad" role="alert">Negative Cash in Hand: check opening cash and transaction dates.</div>}
  {detailBusy?<div className="bookMonthLoading" role="status">Loading complete financial year…</div>:detail()}
 </section></div>;
}
