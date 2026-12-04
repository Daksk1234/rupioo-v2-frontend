import React, {createContext, useContext, useEffect, useRef, useState} from "react";
import {api, getUser} from "../lib/api.js";
import "../sales-invoice-layout.css";

const Context = createContext(null);
export function layoutUserKey(formId, user = getUser()) {
  return `rupio.form-layout.v2:${user?.tenantKey || user?.tenantId || "default"}:${user?.sub || user?._id || user?.id || user?.email || "local"}:${formId}`;
}
export function sanitizeLayout(value, groups) {
  const clean = {};
  for (const group of groups) for (const [id] of group.fields) {
    if (Number.isFinite(value?.[id])) clean[id] = Math.max(group.min, Math.min(group.max, Math.round(value[id])));
    if (Number.isFinite(value?.[`${id}Height`])) clean[`${id}Height`] = Math.max(28, Math.min(1200, Math.round(value[`${id}Height`])));
  }
  return clean;
}
export default function FormLayout({formId, title, groups, legacyKey, children, className = ""}) {
  const key = layoutUserKey(formId), scope = `form-${formId}`;
  const read = () => {try {return sanitizeLayout(JSON.parse(localStorage.getItem(key) || (legacyKey && localStorage.getItem(legacyKey)) || "{}"),groups);} catch {return {};}};
  const [saved,setSaved] = useState(read), [draft,setDraft] = useState(read), [open,setOpen] = useState(false), [message,setMessage] = useState(""), [busy,setBusy] = useState(false);
  const touched = useRef(false);
  useEffect(()=>{
    let alive = true;
    api(`/reference/form-layouts/${formId}`).then(result=>{
      if (!alive || touched.current || result?.layout == null) return;
      const value = sanitizeLayout(result.layout,groups);setSaved(value);setDraft(value);
      try {localStorage.setItem(key,JSON.stringify(value));} catch {}
    }).catch(()=>{});
    const sync = event => {if ((event.type === "storage" && event.key === key) || event.detail?.key === key) {setSaved(read()); if(!touched.current)setDraft(read());}};
    window.addEventListener("storage",sync);window.addEventListener("rupio-form-layout",sync);
    return ()=>{alive=false;window.removeEventListener("storage",sync);window.removeEventListener("rupio-form-layout",sync);};
  },[key]);
  const active = open ? draft : saved;
  const variables = {};
  for(const group of groups) for(const [id] of group.fields) {
    if(active[id]!=null) variables[`--si-${id}`]=`${active[id]}${group.unit}`;
    if(active[`${id}Height`]!=null) variables[`--si-${id}Height`]=`${active[`${id}Height`]}px`;
  }
  const css = groups.flatMap(group=>group.fields.map(([id])=>group.unit==="%"
    ? `.${scope} [data-layout-box="${id}"]{min-height:var(--si-${id}Height,auto);width:var(--si-${id},100%);max-width:100%;}`
    : `.${scope} [data-invoice-field="${id}"]{--si-field-width:var(--si-${id},${id==="product"||id==="name"?300:160}px)}`+(active[`${id}Height`]!=null?`.salesInvoiceLayout.${scope} [data-invoice-field="${id}"] :is(input,select,textarea,output){min-height:var(--si-${id}Height)!important;height:var(--si-${id}Height)!important;}`:""))).join("\n");
  const save = async()=>{
    if(busy)return;setBusy(true);setMessage("");const value=sanitizeLayout(draft,groups);
    try {
      await api(`/reference/form-layouts/${formId}`,{method:"PUT",body:JSON.stringify({layout:value})});
      try {localStorage.setItem(key,JSON.stringify(value));} catch {}
      setSaved(value);setOpen(false);touched.current=false;setMessage("Layout saved to your account.");
      window.dispatchEvent(new CustomEvent("rupio-form-layout",{detail:{key}}));
    } catch(error){setMessage(`Could not save layout: ${error.message}`);} finally {setBusy(false);}
  };
  const customFields=groups.filter(g=>g.unit!=="%").some(g=>g.fields.some(([id])=>active[id]!=null));
  const value={title,groups,draft,setDraft,open,setOpen,message,busy,save,touched,saved};
  return <Context.Provider value={value}><div className={`salesInvoiceLayout ${scope} ${customFields?"siCustomFields":""} ${active.detailsBox!=null||active.totalsBox!=null?"siCustomFooter":""} ${className}`} style={variables}><style>{css}</style>{children}</div></Context.Provider>;
}
export function FormLayoutControls() {
  const value=useContext(Context);if(!value)return null;
  const {title,groups,draft,setDraft,open,setOpen,message,busy,save,touched,saved}=value;
  const change=(id,raw)=>{touched.current=true;setDraft(old=>{const next={...old};if(raw==="")delete next[id];else next[id]=Number(raw);return next;});};
  const invalid=groups.some(g=>g.fields.some(([id])=>[ [id,g.min,g.max], [`${id}Height`,28,1200] ].some(([key,min,max])=>draft[key]!=null&&(!Number.isFinite(draft[key])||draft[key]<min||draft[key]>max))));
  return <div className="formLayoutControls">
    <div className="siLayoutToolbar"><button type="button" className="btn ghost" aria-expanded={open} onClick={()=>{if(!open){setDraft(saved);touched.current=true;}setOpen(!open);}}>{open?"Close layout settings":"Arrange boxes / sizes"}</button><span role="status">{message}</span></div>
    {open&&<section className="siLayoutEditor" aria-label={`${title} layout settings`}><strong>{title} · Layout</strong>
      {groups.map(group=><details key={group.title} open><summary>{group.title}</summary><div className="siWidthGrid">{group.fields.map(([id,label])=><div className="layoutDimension" key={id}><b>{label}</b><label>Width ({group.unit})<input type="number" placeholder="Auto" aria-label={`${label} width in ${group.unit}`} min={group.min} max={group.max} value={draft[id]??""} onChange={e=>change(id,e.target.value)}/></label><label>Height (px)<input type="number" placeholder="Auto" aria-label={`${label} height in px`} min="28" max="1200" value={draft[`${id}Height`]??""} onChange={e=>change(`${id}Height`,e.target.value)}/></label></div>)}</div></details>)}
      {invalid&&<p role="alert">Enter dimensions within the shown limits, or leave them blank for Auto.</p>}
      <div className="siLayoutActions"><button className="btn ghost" type="button" onClick={()=>{touched.current=true;setDraft({});}}>Reset to Auto</button><button className="btn ghost" type="button" onClick={()=>{setOpen(false);touched.current=false;}}>Cancel</button><button className="btn primary" type="button" disabled={busy||invalid} onClick={save}>{busy?"Saving…":"Save layout"}</button></div>
    </section>}
  </div>;
}
