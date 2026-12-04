import React from "react";
import {Check,X} from "lucide-react";

export default function PriceListBasicCell({row,value,minimum,dirty,saving,error,onChange,onSave,onCancel}){
  return <div className="pricingBasicEditor"><div><input type="number" step="0.01" min={minimum} aria-label={`Basic sale price for ${row.name}`} aria-invalid={Boolean(error)} value={value} disabled={saving} onChange={event=>onChange(event.target.value)} onKeyDown={event=>{
    if(event.key==="Enter"){event.preventDefault();if(dirty&&!saving&&!error)onSave();}
    if(event.key==="Escape"){event.preventDefault();if(!saving)onCancel();}
  }}/>{dirty&&<><button type="button" aria-label={`Save basic price for ${row.name}`} title="Save price (Enter)" disabled={saving||Boolean(error)} onClick={onSave}><Check size={15}/></button><button type="button" aria-label={`Cancel basic price for ${row.name}`} title="Cancel change (Escape)" disabled={saving} onClick={onCancel}><X size={15}/></button></>}</div>{(error||saving)&&<small className={error?"pricingInlineError":""} role={error?"alert":"status"}>{error||"Saving..."}</small>}</div>;
}
