import React,{useEffect,useRef,useState} from "react";
import {X} from "lucide-react";
import {api} from "../lib/api.js";
import {defaultPriceReserves,highestActiveGrade} from "../lib/protectedPriceSetup.js";
import {regularDiscounts,validateRegularDiscounts,saveRegularDiscounts} from "../lib/regularPricingDiscounts.js";
import PricingDiscountFields from "./PricingDiscountFields.jsx";

export default function CommonPricingDiscounts({profile,grades=[],rules=[],financialYear,onClose,onSaved}){
  const dialog=useRef(null);
  const [draft,setDraft]=useState(()=>regularDiscounts(profile?.reserves||defaultPriceReserves(rules,[])));
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{dialog.current?.showModal();},[]);
  const highest=highestActiveGrade(grades),reserves=draft;
  const {reserves:normalized,gaps,error}=validateRegularDiscounts(draft,rules);
  const save=async()=>{
    if(!normalized||gaps.length||busy)return;setBusy(true);setMessage("");
    try{const result=await saveRegularDiscounts({draft,profile,financialYear,rules},api);await onSaved(result);onClose();}
    catch(e){setMessage(e.message);}finally{setBusy(false);}
  };
  return <dialog ref={dialog} className="pricingStudio commonDiscountDialog" aria-label="Common discounts for all products" aria-modal="true" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}><section className="pricingStudioFrame">
    <header className="pricingStudioHeader"><div><span className="pricingEyebrow">ALL PRODUCTS · ALL SUBCATEGORIES</span><h2>Common discounts</h2><p>Each product keeps its own basic price. MRP is recalculated with these shared percentages.</p></div><button type="button" className="pricingClose" aria-label="Close common discounts" disabled={busy} onClick={onClose}><X size={20}/></button></header>
    <div className="commonDiscountBody"><fieldset disabled={busy}><PricingDiscountFields reserves={reserves} onChange={setDraft}/></fieldset><p className="pricingGradeNotice">Customer grade discounts are managed separately in Customer Grades. MRP protects the highest active grade ({Number(highest?.discountPct)||0}%). Each customer receives their assigned grade.</p>{(error||gaps.length>0)&&<div className="pricingProblem" role="alert">{error||gaps.join(". ")}</div>}</div>
    {message&&<div className="pricingSaveError" role="alert">{message}</div>}
    <footer className="pricingStudioFooter"><span>Applies to existing and future product pricing</span><button className="pricingCancel" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="pricingSave" type="button" disabled={busy||!normalized||Boolean(error)||gaps.length>0} onClick={save}>{busy?"Saving…":"Save for all products"}</button></footer>
  </section></dialog>;
}
