import React,{useEffect,useState} from "react";
import {ArrowDown,ArrowUp,Calculator} from "lucide-react";
import {pricingExplanation} from "../lib/pricingExplanation.js";

const digits=(value,places=6)=>Number(value||0).toLocaleString("en-IN",{minimumFractionDigits:places,maximumFractionDigits:places});
const money=value=>`₹${digits(value,2)}`;

export default function PricingCalculation({price,error,gaps=[]}){
  const [view,setView]=useState(()=>price?.mode==="MRP_TO_SALE"?"BREAKDOWN":"BUILD");
  useEffect(()=>{setView(price?.mode==="MRP_TO_SALE"?"BREAKDOWN":"BUILD");},[price?.mode]);
  if(!price)return <section className="pricingCalculation pricingEmpty"><Calculator size={32}/><h3>{error?"Review your price":"Your calculation, explained"}</h3><p>{error||"Choose a product and enter a basic price or MRP to see the complete calculation."}</p></section>;
  const reverse=view==="BREAKDOWN";
  const explanation=pricingExplanation(price,reverse);
  const rows=explanation.rows.map(step=>({code:step.code,scope:step.scope,name:`${step.name} · ${step.percent}%`,formula:`${digits(step.beforeExact)} ${reverse?'÷':'×'} (1 + ${step.percent}/100)`,amount:step.amountExact,after:step.afterExact}));
  return <section className="pricingCalculation">
    <header className="pricingCalculationHeading"><div><span className="pricingEyebrow">LIVE PRICE PREVIEW</span><h3>Your price, step by step</h3></div><span className="pricingPrecision">6-decimal view</span></header>
    <div className="pricingFlowSummary" aria-label="Saved pricing flow">
      {explanation.summary.map((stage,index)=><div key={stage.key} className={({other:'pricingFlowOther',grade:'pricingFlowGrade',gst:'pricingFlowGst',final:'pricingFlowMrp'})[stage.key]||''}><span><i>{index+1}</i>{stage.title}</span><b>{stage.rounded?money(stage.value):`₹${digits(stage.value)}`}</b><small>{stage.before!=null?`${digits(stage.before)} ${reverse?'÷':'×'} ${digits(1+stage.percent/100,4)}`:stage.detail}</small></div>)}
    </div>
    {gaps.length>0&&<div className="pricingProblem" role="alert">{gaps.map(gap=><p key={gap}>{gap}</p>)}</div>}
    <div className="pricingMetrics">
      <div className="pricingMetric"><span>MRP · includes GST</span><strong>{money(price.mrp)}</strong></div>
      <div className="pricingMetric"><span>Final basic · before GST</span><strong>{money(price.reverseBasic)}</strong></div>
      <div className="pricingMetric"><span>{price.landedCostEstimated?"Estimated margin":"Profit on landed cost"}</span><strong>{price.profitPct==null?"—":<>{digits(price.profitPct,2)}<em>%</em></>}</strong>{price.landedCostEstimated&&<small>Basic ÷ 1.03 = estimated landed price</small>}</div>
    </div>
    <div className="pricingTaxProof">
      <div><span>{reverse?'Price after removing GST':'Price after grade / before GST'}</span><b>₹{digits(explanation.taxable)}</b><code>{reverse?`${digits(price.mrp,2)} ÷ ${digits(1+price.gstRate/100,2)}`:'Yearly → Other → Grade'}</code></div>
      <div><span>{reverse?'GST included in entered MRP':'GST added in this build'}</span><b>₹{digits(explanation.tax)}</b><code>{reverse?`${digits(price.mrp,2)} × ${price.gstRate} ÷ ${100+price.gstRate}`:`${digits(explanation.taxable)} × ${price.gstRate} ÷ 100`}</code></div>
    </div>
    <div className="pricingLedgerTop"><div className="pricingViewSwitch" aria-label="Calculation explanation"><button type="button" className={reverse?"active":""} aria-pressed={reverse} onClick={()=>setView("BREAKDOWN")}><ArrowDown size={14}/>MRP breakdown</button><button type="button" className={!reverse?"active":""} aria-pressed={!reverse} onClick={()=>setView("BUILD")}><ArrowUp size={14}/>Build MRP</button></div></div>
    <div className="pricingLedger" role="table" aria-label={reverse?"MRP to basic calculation":"Basic to MRP calculation"}>
      <div className="pricingLedgerRow pricingLedgerHead" role="row"><span role="columnheader">Step</span><span role="columnheader">Calculation</span><span role="columnheader">{reverse?"Deduct":"Add"} (₹)</span><span role="columnheader">Balance (₹)</span></div>
      <div className="pricingLedgerRow pricingLedgerStart" role="row"><span role="cell">{reverse?"Start with MRP":"Start with basic"}</span><span role="cell"/><span role="cell"/><b role="cell">{digits(reverse?price.mrp:price.mode==="MRP_TO_SALE"?price.basicExact:price.salePrice)}</b></div>
      {rows.map((row,index)=><div className={`pricingLedgerRow pricingStage${row.scope}`} data-pricing-stage={row.scope} role="row" key={row.code}><span className="pricingStepName" role="cell"><i>{index+1}</i>{row.name}</span><code role="cell">{row.formula}</code><span role="cell" className="pricingLedgerAmount">{reverse?"−":"+"}{digits(row.amount)}</span><b role="cell">{digits(row.after)}</b></div>)}
      {Math.abs(explanation.rounding)>1e-8&&<div className="pricingLedgerRow pricingRounding" role="row"><span role="cell">{reverse?'Basic rounding':'MRP rounding'}</span><span role="cell">{!reverse&&price.mrpRoundingReason==="MINIMUM_MARGIN"?"Round up to protect minimum margin":"Round to the nearest paise"}</span><span role="cell">{explanation.rounding<0?"−":"+"}{digits(Math.abs(explanation.rounding))}</span><b role="cell">{digits(explanation.final)}</b></div>}
    </div>
    <div className="pricingFinal"><div><span>{reverse?"Final basic sale price":"Final MRP"}</span><small>{reverse?`Exact result: ₹${digits(price.basicExact,8)}`:"Includes GST; minimum margin is protected"}</small></div><strong>{money(reverse?price.reverseBasic:price.mrp)}</strong></div>
    <p className="pricingCalculationNote">Each percentage is added to the preceding balance: <b>balance × (1 + percentage/100)</b>. Reverse calculation divides by the same factor. Only the final price is rounded to paise.</p>
    {price.roundTripDifference!==0&&<p className="pricingRoundingNote">Rounding MRP to paise changes the reverse basic by {money(price.roundTripDifference)}. The exact result above includes this difference; no discount is adjusted to force a match.</p>}
    {price.quantityScenarios.length>0&&<details className="pricingScenarios"><summary>Compare quantity slabs <span>{price.quantityScenarios.length} slabs</span></summary>{price.quantityScenarios.map(slab=><div key={slab.min}><span>{slab.min}–{slab.max??"∞"} units</span><span>{slab.discountPct}%</span><b title={digits(slab.netBasicExact,8)}>{money(slab.netBasic)}</b></div>)}</details>}
  </section>;
}
