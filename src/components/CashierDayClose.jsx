import React,{useEffect,useState} from 'react';
import {api} from '../lib/api.js';

const denominations=[500,200,100,50,20,10,5,2,1,0.5];
const money=n=>`₹${Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const today=()=>new Date().toLocaleDateString('en-CA');

export default function CashierDayClose({financialYear,disabled,onClosed}){
  const [opened,setOpened]=useState(false),[preview,setPreview]=useState(null),[counts,setCounts]=useState({});
  const [date,setDate]=useState(today),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{setOpened(false);setPreview(null);setError('');},[financialYear]);
  const load=async()=>{
    setOpened(true);setBusy(true);setError('');setPreview(null);
    try{const d=await api(`/transactions/cashier/close-preview?financialYear=${encodeURIComponent(financialYear)}`);
      setPreview(d);if(d.closingDate)setDate(String(d.closingDate).slice(0,10));
      setCounts(Object.fromEntries((d.savedDenominations||[]).map(x=>[x.denomination,String(x.count)])));
    }catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const declared=Math.round(denominations.reduce((sum,n)=>sum+n*Number(counts[n]||0),0)*100)/100;
  const validCounts=Object.values(counts).every(n=>Number.isSafeInteger(Number(n))&&Number(n)>=0);
  const matches=preview&&Math.abs(declared-Number(preview.expectedAmount||0))<0.005;
  const close=async()=>{
    setBusy(true);setError('');
    try{const result=await api('/transactions/cashier/close',{method:'POST',body:JSON.stringify({
      financialYear,date,denominations:denominations.map(n=>({denomination:n,count:Number(counts[n]||0)})).filter(x=>x.count>0),
    })});setOpened(false);await onClosed(result);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const start=Number(financialYear.slice(0,4));
  return <section className="panel cashierDayClose">
    <button type="button" className="btn primary" disabled={disabled||busy} onClick={load}>Cashier Day Close</button>
    {opened&&<div>
      {error&&<div className="cashierV2Error" role="alert">{error}</div>}
      {busy&&!preview&&<p role="status">Loading received collections…</p>}
      {preview&&<>
        <p>{preview.batchCount} accepted handover(s) · Cash {money(preview.expectedAmount)} · Cheques {money(preview.chequeAmount)}.</p>
        <p>Count the cash received. Day Close posts cash to each party ledger and the company Cashbook, and releases accepted cheques to Company Received.</p>
        {preview.integrityWarningCount>0&&<p role="alert">Some source receipts have changed or been removed. Correct the handover records before closing.</p>}
        <div className="formGrid compactGrid">
          <label>Closing date<input type="date" min={`${start}-04-01`} max={`${start+1}-03-31`} value={date} disabled={busy||preview.pendingClosing} onChange={e=>setDate(e.target.value)}/></label>
          {denominations.map(n=><label key={n}>₹{n} × count<input aria-label={`Count of ₹${n}`} type="number" min="0" step="1" value={counts[n]||''}
            disabled={busy||preview.pendingClosing} onChange={e=>setCounts(previous=>({...previous,[n]:e.target.value}))}/></label>)}
        </div>
        <p>Counted cash: <strong>{money(declared)}</strong> · Difference: {money(declared-Number(preview.expectedAmount||0))}</p>
        <div className="formActions">
          <button className="btn primary" disabled={busy||disabled||!preview.batchCount||!!preview.integrityWarningCount||!validCounts||!matches||!date} onClick={close}>
            {busy?'Closing…':preview.pendingClosing?'Resume Day Close':'Close & Post'}
          </button>
          <button className="btn ghost" disabled={busy} onClick={()=>setOpened(false)}>Cancel</button>
        </div>
      </>}
    </div>}
  </section>;
}
