import React from "react";
import {X,ShieldCheck} from "lucide-react";
import PricingDiscountFields,{PricingGradeReference} from "./PricingDiscountFields.jsx";
import PricingCalculation from "./PricingCalculation.jsx";
import {minimumBasicSalePrice,productLandedPrice} from "../lib/protectedPriceSetup.js";

const money=value=>`₹${Number(value||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;

export default function PriceSetupView({dialogRef,state,actions}){
  const {product,options,search,name,mode,salePrice,mrp,preview,error,gaps,reserves,busy,searching,highest,gradeFloor,message,discountSaving,discountsChanged,discountValidation,discountMessage}=state;
  const {setProduct,setSearch,setName,changeMode,setSalePrice,setMrp,changeReserves,saveDiscounts,save,onClose}=actions;
  const reverse=mode==="MRP_TO_SALE";
  const hasCost=productLandedPrice(product)>0;
  const minimum=product?minimumBasicSalePrice(productLandedPrice(product),Math.max(3,Number(product.minimumProfitPct)||3)):0;
  return <dialog ref={dialogRef} className="pricingStudio pricingSetupDialog" aria-modal="true" aria-label="Create pricing setup" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}><section className="pricingStudioFrame">
    <header className="pricingStudioHeader"><div><span className="pricingEyebrow">PRICING SETUP</span><h2>{product?.name||"Create pricing setup"}</h2><p>Basic → regular discounts → grade discount → GST → MRP</p><div className="pricingHeaderRules"><span>Other <b>{Number(reserves.otherPct)||0}%</b> / optional</span><span>Grade <b>{gradeFloor||0}%</b> / full highest grade</span><span>GST <b>{product?`${Number(product.gstRate)||0}%`:"Select product"}</b></span></div></div><button className="pricingClose" type="button" aria-label="Close pricing setup" disabled={busy} onClick={onClose}><X size={20}/></button></header>
    <div className="pricingStudioBody"><div className="pricingStudioForm"><fieldset disabled={busy}>
      <section className="pricingFormSection"><details className="pricingProductSelector" open={!product}><summary>Product &amp; setup <span>{product?"Change":"Select product"}</span></summary>
        <div className="pricingFormGrid"><label>Find a product<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or SKU"/></label><label>Product<select value={product?._id||""} onChange={e=>setProduct(options.find(row=>String(row._id)===e.target.value)||null)}><option value="">{searching?"Searching…":"Choose a product"}</option>{product&&!options.some(row=>row._id===product._id)&&<option value={product._id}>{product.name}</option>}{options.map(row=><option key={row._id} value={row._id}>{row.name}</option>)}</select></label></div>
        {search.trim()&&!searching&&!options.length&&<p className="pricingFieldHint" role="status">No matching products. Try another name or SKU.</p>}
        {product&&<label className="pricingSetupName">Setup name<input value={name} maxLength="90" onChange={e=>setName(e.target.value)}/></label>}</details>{product&&<div className="pricingProductFacts"><div><span>{hasCost?"Product landed price":"Estimated landed price"}</span><b title={preview?.landedCost?.toFixed(8)}>{hasCost?money(productLandedPrice(product)):preview?money(preview.landedCost):"Enter Basic or MRP"}</b></div><div><span>{hasCost?"Minimum basic":"Estimated margin"}</span><b>{hasCost?money(minimum):"3%"}</b></div></div>}
      </section>
      {product&&<><section className="pricingFormSection"><h3 className="pricingStepTitle"><span className="pricingStepBadge">1</span>Basic &amp; MRP</h3><div className="pricingDirection" role="group" aria-label="Pricing calculation direction"><button type="button" data-mode="SALE_TO_MRP" className={!reverse?"active":""} aria-pressed={!reverse} onClick={()=>changeMode("SALE_TO_MRP")}>Basic → MRP</button><button type="button" data-mode="MRP_TO_SALE" className={reverse?"active":""} aria-pressed={reverse} onClick={()=>changeMode("MRP_TO_SALE")}>MRP → Basic</button></div>
        <div className="pricingPriceInputs"><label className={!reverse?"pricingEditablePrice":""}><span>Basic sale price<small>{reverse?"Calculated":"You enter"}</small></span><div><i>₹</i><input autoFocus={!reverse} readOnly={reverse} type="number" min={minimum} step="0.01" value={reverse?preview?.salePrice??"":salePrice} onChange={e=>setSalePrice(e.target.value)} aria-label="Protected basic sale price"/></div></label><label className={reverse?"pricingEditablePrice":""}><span>MRP · incl. GST<small>{reverse?"You enter":"Calculated"}</small></span><div><i>₹</i><input autoFocus={reverse} readOnly={!reverse} type="number" min="0.01" step="0.01" value={reverse?mrp:preview?.mrp??""} onChange={e=>setMrp(e.target.value)} aria-label="Pricing MRP"/></div></label></div>
        <div className="pricingMinimum"><ShieldCheck size={16}/><span>{hasCost?<>Minimum basic sale price: <b>{money(minimum)}</b></>:<>Estimated landed price: <b>{preview?money(preview.landedCost):"Enter Basic or MRP"}</b></>}<small>{preview?.validationError||(hasCost?`Landed cost + ${Math.max(3,Number(product.minimumProfitPct)||3)}%`:"Basic ÷ 1.03. Updates automatically until the product has a landed price.")}</small></span></div>
      </section></>}
      <PricingDiscountFields reserves={reserves} stepNumber="2" onChange={changeReserves}/>
      <section className="pricingFormSection pricingDiscountActions">
        <p className="pricingFieldHint">These editable discounts are common to all products. Grade discount and GST are separate.</p>
        {(discountValidation.error||discountValidation.gaps.length>0)&&<div className="pricingProblem" role="alert">{discountValidation.error||discountValidation.gaps.join(". ")}</div>}
        <button type="button" className="pricingSave" disabled={busy||!discountsChanged||Boolean(discountValidation.error)||discountValidation.gaps.length>0} onClick={saveDiscounts}>{discountSaving?"Saving discounts...":"Save discount structure for all products"}</button>
        {discountMessage&&<p className="pricingDiscountMessage" role="status">{discountMessage}</p>}
        {discountsChanged&&<p className="pricingFieldHint">Save the shared discount structure before saving this product's price.</p>}
      </section>
      <PricingGradeReference highest={highest}/>
      {product&&<section className="pricingFormSection pricingGstReference"><div className="pricingSectionTitle"><h3><span className="pricingStepBadge">4</span>GST</h3><span>From product HSN</span></div><div className="pricingGstRate"><strong>{Number(product.gstRate)||0}%</strong><span>Added after the full grade discount step.</span></div></section>}
    </fieldset></div><PricingCalculation price={preview} error={error} gaps={gaps}/></div>
    {message&&<div className="pricingSaveError" role="alert">{message}</div>}
    <footer className="pricingStudioFooter"><span>{preview?<>Basic <b>{money(preview.reverseBasic)}</b><i>·</i>MRP <b>{money(preview.mrp)}</b></>:"Enter a basic price or MRP to calculate"}</span><button className="pricingCancel" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="pricingSave" type="button" title={preview?.validationError||undefined} disabled={busy||!preview||preview.canSave===false||gaps.length>0||!name.trim()||discountsChanged} onClick={save}>{busy?"Saving…":"Save pricing setup"}</button></footer>
  </section></dialog>;
}
