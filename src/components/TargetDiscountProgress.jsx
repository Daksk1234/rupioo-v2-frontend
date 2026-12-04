import React,{useEffect,useState} from 'react';
import {api} from '../lib/api.js';
import {financialYearFromDate,localToday} from '../lib/financialYear.js';
export default function TargetDiscountProgress({financialYear}){
  const [customers,setCustomers]=useState([]),[query,setQuery]=useState(''),[customer,setCustomer]=useState(''),[data,setData]=useState({rules:[],targetAchievements:{}}),[message,setMessage]=useState(''),[refresh,setRefresh]=useState(0);
  const [date,setDate]=useState(localToday);
  useEffect(()=>{setDate(financialYearFromDate(localToday())===financialYear?localToday():`${Number(financialYear.slice(0,4))+1}-03-31`)},[financialYear]);
  useEffect(()=>{let active=true;const timer=setTimeout(()=>api(`/discount-payments/customers?q=${encodeURIComponent(query)}`).then(d=>{if(active)setCustomers(d.items||[])}).catch(e=>{if(active)setMessage(e.message)}),250);return()=>{active=false;clearTimeout(timer)}},[query]);
  useEffect(()=>{if(!customer){setData({rules:[],targetAchievements:{}});return}let active=true;setMessage('Loading achievement...');api(`/discount-payments/eligibility?customerGlobalId=${encodeURIComponent(customer)}&financialYear=${encodeURIComponent(financialYear)}&date=${encodeURIComponent(date)}`).then(d=>{if(active){setData(d);setMessage('')}}).catch(e=>{if(active)setMessage(e.message)});return()=>{active=false}},[customer,financialYear,date,refresh]);
  const rules=data.rules.filter(r=>['TARGET','YEARLY_TARGET'].includes(r.basis));
  const progress=rules.flatMap(rule=>{const info=data.targetAchievements[rule.code];return info?.promotions?.length?info.promotions.map(a=>({rule,a,promotion:true})):[{rule,a:info,promotion:rule.target?.source==='DMS_FINAL'}]});
  return <section className="panel"><div className="masterActionRow"><h3>Customer target discount eligibility</h3><button type="button" className="btn ghost" onClick={()=>setRefresh(n=>n+1)}>Refresh eligibility</button></div><p>Monthly and yearly percentages come from Common discounts and use this customer's published targets. Additional schemes are configured in Customer Grades. Achievement counts posted sales up to the selected date; the next invoice does not contribute to its own eligibility.</p>
    <div className="formGrid"><label>Find customer<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search customer name"/></label><label>Customer<select value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">Select customer</option>{customer&&!customers.some(c=>c.globalCustomerId===customer)&&<option value={customer}>{customer}</option>}{customers.map(c=><option key={c.globalCustomerId} value={c.globalCustomerId}>{c.localName||c.globalCustomerId}</option>)}</select></label><label>As of invoice date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
    {message&&<div role="status" className="resultBanner">{message}</div>}
    {customer&&<div className="tableWrap"><table><thead><tr><th>Scheme / product</th><th>Measurement</th><th>Target</th><th>Achieved</th><th>Remaining</th><th>Achievement %</th><th>Available reward</th><th>Eligibility</th></tr></thead><tbody>{progress.map(({rule:r,a,promotion},index)=>{
      const pct=a?.threshold?Number(a.achieved)/a.threshold*100:0;
      const rewardReady=promotion?Boolean(a&&(a.availableAmount>0||a.availableQty>0||a.rewardType==='PERCENT'&&a.availableCycles>0)):Boolean(a&&pct>=100&&(r.slabs||[]).some(s=>pct>=s.min&&(s.max==null||pct<=s.max)));
      const eligible=rewardReady&&(!r.gradeCodes?.length||r.gradeCodes.includes(data.gradeCode))&&(!r.startsOn||date>=r.startsOn)&&(!r.endsOn||date<=r.endsOn);
      const reward=promotion?a?.rewardType==='FREE_PRODUCT'?`${a.availableQty} x ${a.productName||a.productId}`:a?.rewardType==='PERCENT'?`${a.discountPct}% (${a.availableCycles} unclaimed targets)`:`INR ${Number(a?.availableAmount||0).toFixed(2)}`:'Percentage slab';
      return <tr key={`${r.code}:${index}`}><td>{r.name}{a?.targetProductName&&<small> - {a.targetProductName}</small>}</td><td>{a?.type||a?.metric||r.target?.metric||'AMOUNT'}</td><td>{a?.threshold??r.target?.threshold??'No published target'}</td><td>{a?.achieved??0}</td><td>{a?Math.max(0,(a.threshold||0)-(a.achieved||0)).toFixed(2):'-'}</td><td>{pct.toFixed(2)}%</td><td>{reward}</td><td>{eligible?'Eligible':'Not eligible'}</td></tr>
    })}{!rules.length&&<tr><td colSpan={8}>No active target discount schemes.</td></tr>}</tbody></table></div>}

  </section>;
}
