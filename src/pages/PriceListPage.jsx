import React,{useEffect,useMemo,useRef,useState} from "react";
import {ArrowRight,Search,Pencil,SlidersHorizontal,X} from "lucide-react";
import PriceSetupBuilder from "../components/PriceSetupBuilder.jsx";
import PriceListGroups from "../components/PriceListGroups.jsx";
import PriceListBasicCell from "../components/PriceListBasicCell.jsx";
import CommonPricingDiscounts from "../components/CommonPricingDiscounts.jsx";
import PriceListBulkTools from '../components/PriceListBulkTools.jsx';
import {priceListProductType,priceListMargin,priceListMarginTone} from '../lib/priceListPresentation.js';
import {api} from "../lib/api.js";
import {currentFinancialYear} from "../lib/financialYear.js";
import {isAdminUser} from "../lib/adminVisibility.js";
import {highestActiveGrade,minimumBasicSalePrice,productLandedPrice,pricingSetupMode,PROTECTED_PRICING_STYLE} from "../lib/protectedPriceSetup.js";
import {basicPriceSetupPayload} from "../lib/priceListEditing.js";
import {priceListDiscountColumns,priceListFlow} from "../lib/priceListFlow.js";
import {indexPriceListProducts,searchPriceList} from "../lib/priceListSearch.js";
import "../pricing-studio.css";
import "../price-list-layout.css";

const money=value=>`\u20b9${Number(value||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const exact=value=>`\u20b9${Number(value||0).toFixed(8)}`;
const draftFrom=(row,grades,common)=>{
  const config=row.priceListSettings||{};
  return {pricingStyle:common?PROTECTED_PRICING_STYLE:config.pricingStyle||"LEGACY",mode:pricingSetupMode(config),landedCost:productLandedPrice(row),gstRate:row.gstRate||0,
    minimumSalePrice:config.enabled?(config.salePrice??row.minimumSalePrice??row.salePrice??0):(row.minimumSalePrice||row.salePrice||0),
    mrp:config.mrp??row.mrp??0,discountReserves:common?.reserves||config.discountReserves,discountOverrides:{},minimumProfitPct:row.minimumProfitPct||3,
    targetGradeCode:highestActiveGrade(grades)?.code||""};
};
export default function PriceListPage(){
  const admin=isAdminUser();
  const [rows,setRows]=useState([]),[grades,setGrades]=useState([]),[rules,setRules]=useState([]);
  const [setupOpen,setSetupOpen]=useState(false),[setupProduct,setSetupProduct]=useState(null);
  const [common,setCommon]=useState(null),[commonOpen,setCommonOpen]=useState(false);
  const [expanded,setExpanded]=useState({}),[basicEditing,setBasicEditing]=useState(false),[basicDrafts,setBasicDrafts]=useState({}),[savingBasics,setSavingBasics]=useState({});
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  const [fy,setFy]=useState(currentFinancialYear()),[q,setQ]=useState("");
  const [productType,setProductType]=useState('ALL'),[savingTypes,setSavingTypes]=useState({});
  const loadRequest=useRef(0);
  const hasBasicChanges=Object.keys(basicDrafts).length>0,hasSavingBasics=Object.values(savingBasics).some(Boolean);
  const editLocked=hasBasicChanges||hasSavingBasics||Object.values(savingTypes).some(Boolean);
  const contextLocked=busy||editLocked;
  const searchIndex=useMemo(()=>indexPriceListProducts(rows),[rows]);
  const searchRows=useMemo(()=>searchPriceList(searchIndex,q),[searchIndex,q]);
  const visibleRows=useMemo(()=>productType==='ALL'?searchRows:searchRows.filter(row=>priceListProductType(row)===productType),[searchRows,productType]);
  const load=async()=>{
    const request=++loadRequest.current;
    setBusy(true);setError("");
    const fetchPage=page=>api(`/catalog/old-dms-price-list/products?financialYear=${encodeURIComponent(fy)}&page=${page}&limit=200`);
    try{
      const data=await fetchPage(1);
      if(request!==loadRequest.current)return;
      const items=[...(data.items||[])];
      // Group the complete search result: flat product pagination would split a
      // subcategory across unrelated pages and show misleading product counts.
      const pages=Math.max(1,Number(data.meta?.pages)||1);
      for(let start=2;start<=pages;start+=3){
        const batch=await Promise.all(Array.from({length:Math.min(3,pages-start+1)},(_,index)=>fetchPage(start+index)));
        if(request!==loadRequest.current)return;
        for(const result of batch)items.push(...(result.items||[]));
      }
      setRows([...new Map(items.map(item=>[String(item._id),item])).values()]);setGrades(data.grades||[]);setRules(data.discountRules||[]);setCommon(data.commonDiscounts||null);
    }catch(e){if(request===loadRequest.current)setError(e.message);}finally{if(request===loadRequest.current)setBusy(false);}
  };
  useEffect(()=>{load();return()=>{loadRequest.current++;};},[fy]);
  useEffect(()=>{setExpanded({});},[q,productType,fy]);
  const openSetup=(product=null)=>{if(contextLocked||busy)return;setSetupProduct(product);setSetupOpen(true);};
  const drafts=useMemo(()=>Object.fromEntries(rows.map(row=>[row._id,{...draftFrom(row,grades,common),...(Object.hasOwn(basicDrafts,row._id)?{mode:"SALE_TO_MRP",minimumSalePrice:basicDrafts[row._id],previewOnly:true}:{})}])),[rows,grades,common,basicDrafts]);
  const discounts=useMemo(()=>priceListDiscountColumns(rules,{hasLegacy:rows.some(row=>drafts[row._id].pricingStyle!==PROTECTED_PRICING_STYLE),hasProtected:rows.some(row=>drafts[row._id].pricingStyle===PROTECTED_PRICING_STYLE)}),[rules,rows,drafts]);
  const flows=useMemo(()=>Object.fromEntries(rows.map(row=>{
    try{const flow=priceListFlow(drafts[row._id],grades,rules,discounts);return [row._id,{...flow,validationError:flow.price.validationError||""}];}
    catch(e){return [row._id,{error:e.message,steps:{}}];}
  })),[rows,drafts,grades,rules,discounts]);
  const highest=highestActiveGrade(grades);
  const cancelBasic=id=>setBasicDrafts(current=>{const next={...current};delete next[id];return next;});
  const changeBasic=(row,value)=>{
    if(busy||savingBasics[row._id])return;
    const original=draftFrom(row,grades,common).minimumSalePrice;
    setBasicDrafts(current=>{const next={...current};if(value!==""&&Number(value)===Number(original))delete next[row._id];else next[row._id]=value;return next;});
    setMessage("");
  };
  const saveBasic=async row=>{
    const id=row._id;
    if(busy||!Object.hasOwn(basicDrafts,id)||savingBasics[id]||flows[id]?.error||flows[id]?.validationError)return;
    setSavingBasics(current=>({...current,[id]:true}));setError("");
    try{
      const result=await api(`/catalog/old-dms-price-list/products/${encodeURIComponent(id)}/pricing-setup`,{method:"POST",body:JSON.stringify(basicPriceSetupPayload({row,salePrice:basicDrafts[id],common,financialYear:fy}))});
      setRows(current=>current.map(item=>item._id===id?{...item,priceListSettings:result.settings,salePrice:result.price.salePrice,minimumSalePrice:result.price.salePrice,mrp:result.price.mrp}:item));
      cancelBasic(id);setMessage(`${row.name}: basic price saved and MRP updated.`);
    }catch(e){setError(`${row.name}: ${e.message}`);}finally{setSavingBasics(current=>({...current,[id]:false}));}
  };
  const changeProductType=async(row,type)=>{
    if(contextLocked||priceListProductType(row)===type)return;
    setSavingTypes(current=>({...current,[row._id]:true}));setError('');
    try{
      await api(`/catalog/old-dms-price-list/products/${encodeURIComponent(row._id)}/classification`,{method:'PATCH',body:JSON.stringify({productType:type,expectedProductType:priceListProductType(row)})});
      await load();setMessage(`${row.name}: product type saved.`);
    }catch(e){setError(e.message);}finally{setSavingTypes(current=>({...current,[row._id]:false}));}
  };
  const flowHeader=label=><span className="pricingColumnHeader"><span>{label}</span><ArrowRight size={13}/></span>;
  const columns=useMemo(()=>[
    {key:"name",label:"Product Name",width:260,render:row=><div className="pricingProductCell"><div>{admin?<button type="button" className="pricingProductName" onClick={()=>openSetup(row)}>{row.name}</button>:<span className="pricingProductName">{row.name}</span>}{row.sku&&<small>{row.sku}</small>}</div>{admin&&<button type="button" className="pricingEditButton" aria-label={`Review pricing for ${row.name}`} onClick={()=>openSetup(row)}><Pencil size={13}/></button>}</div>},
    {key:'productType',label:'Product Type',width:240,render:row=>admin?<select className="pricingProductType" aria-label={`Product type for ${row.name}`} value={priceListProductType(row)} disabled={contextLocked} onChange={event=>changeProductType(row,event.target.value)}><option value="SCHEME">Scheme</option><option value="NON_SCHEME">Non-scheme</option></select>:<span>{priceListProductType(row)==='SCHEME'?'Scheme':'Non-scheme'}</span>},
    {key:"landedPrice",label:"Landed Price",width:155,render:row=><span className="pricingPriceCell" title={flows[row._id]?.price?.landedCostEstimated?"Estimated from Basic ÷ 1.03 until a product landed price is set":undefined}>{money(flows[row._id]?.price?.landedCost??row.landedPrice)}{(flows[row._id]?.price?.landedCostEstimated||row.landedCostSource==="BASIC_ESTIMATE")&&<small className="pricingPreviewLabel">Estimated</small>}</span>},
    {key:"minimumSalePrice",label:"Basic Sale Price",width:basicEditing?225:160,headerContent:admin?<button type="button" className={`pricingEditableHeader${basicEditing?" active":""}`} aria-pressed={basicEditing} disabled={contextLocked} title={basicEditing?"Save or cancel changed prices, then click to finish editing":"Click to edit basic sale prices"} onClick={()=>setBasicEditing(current=>!current)}><span>Basic Sale Price</span><Pencil size={13}/><small>{basicEditing?"Done editing":"Click to edit"}</small></button>:flowHeader("Basic Sale Price"),render:row=>basicEditing?<PriceListBasicCell row={row} value={Object.hasOwn(basicDrafts,row._id)?basicDrafts[row._id]:drafts[row._id].minimumSalePrice} minimum={minimumBasicSalePrice(productLandedPrice(row),row.minimumProfitPct||3)} dirty={Object.hasOwn(basicDrafts,row._id)} saving={savingBasics[row._id]} error={Object.hasOwn(basicDrafts,row._id)?flows[row._id]?.error||flows[row._id]?.validationError:""} onChange={value=>changeBasic(row,value)} onSave={()=>saveBasic(row)} onCancel={()=>cancelBasic(row._id)}/>:<span className="pricingPriceCell" title={flows[row._id]?.price?.basicExact!=null?`Exact basic after all discounts: ${exact(flows[row._id].price.basicExact)}`:undefined}>{money(flows[row._id]?.price?.salePrice??drafts[row._id].minimumSalePrice)}</span>},
    ...discounts.map(column=>({key:column.key,label:column.label,width:150,headerContent:flowHeader(column.label.replace(/ Discount$/i,"").replace(/^Other Allowance$/i,"Other")),render:row=>{
      const step=flows[row._id]?.steps[column.key];
      if(!step){const value=common?.reserves?.[column.reserveKey];const percent=column.reserveKey==="quantitySlabs"?Math.max(0,...(value||[]).map(slab=>Number(slab.discountPct)||0)):Number(value)||0;return common?<div className="pricingDiscountCell"><b>{percent}%</b><small>Common</small></div>:<span className="pricingMuted">-</span>;}
      return <div className="pricingDiscountCell" title={step.scope==="BILLING"?"Applied to eligible invoices. Configure pricing to include this allowance in MRP.":`Running price: ${exact(step.afterExact)}`}><b>{step.percent}%{step.slabs.length>0?" max":""}</b><small>{step.scope==="BILLING"?"On invoice":!step.enabled?"Not applied":money(step.after)}</small></div>;
    }})),
    {key:"gradeDiscount",label:"Customer Grade Discount",width:180,headerContent:flowHeader("Customer Grade"),render:row=><div className="pricingGradeCell" title="Grade is loaded once after all regular discounts and before GST. Each customer receives their assigned grade."><b>{Number(highest?.discountPct)||0}%</b><small>{highest?.code||"No grade"} / highest baseline</small>{flows[row._id]?.grade&&<small title={`Grade loading only: ${exact(flows[row._id].grade.loadingExact)}`}>After grade {money(flows[row._id].grade.afterExact)}</small>}</div>},
    {key:"gstRate",label:"GST Rate",width:130,headerContent:flowHeader("GST Rate"),render:row=><div className="pricingDiscountCell"><b>{Number(row.gstRate)||0}%</b>{flows[row._id]?.gst&&<small title={`Price after grade x GST / 100 = ${exact(flows[row._id].gst.amountExact)}`}>GST {money(flows[row._id].gst.amountExact)}</small>}</div>},
    {key:"mrp",label:"MRP",width:130,render:row=>flows[row._id]?.error?(Object.hasOwn(basicDrafts,row._id)?<span className="pricingInlineError">Review basic price</span>:<button className="pricingProductName" title={flows[row._id].error} disabled={!admin||contextLocked} onClick={()=>openSetup(row)}>Set pricing</button>):<strong className="pricingMrpCell" title={Object.hasOwn(basicDrafts,row._id)?"Preview - save the basic price to apply":""}>{money(flows[row._id]?.price?.mrp??row.mrp)}{Object.hasOwn(basicDrafts,row._id)&&<small className="pricingPreviewLabel">Preview</small>}</strong>},
  ],[admin,discounts,flows,drafts,highest,common,basicEditing,basicDrafts,savingBasics,contextLocked]);
  return <div className="pricingPage">
    <header className="pricingPageHeading"><div><span className="pricingEyebrow">PRODUCT PRICING</span><h2>Price list</h2><p>Common regular discounts. Separate customer grade discounts.</p></div></header>
    {common&&<div className="pricingCommonSummary"><strong>Regular discounts / all products</strong><span>Cash {common.reserves.cashPct}%</span><span>Quantity up to {Math.max(0,...common.reserves.quantitySlabs.map(slab=>Number(slab.discountPct)||0))}%</span><span>Monthly {common.reserves.monthlyTargetPct}%</span><span>Yearly {common.reserves.yearlyTargetPct}%</span>{common.reserves.otherPct>0&&<span>Other {common.reserves.otherPct}%</span>}</div>}
    {error&&<div className="pricingPageMessage error" role="alert">{error}</div>}{message&&<div className="pricingPageMessage" role="status">{message}</div>}
    <section className="pricingPagePanel"><div className="pricingPageToolbar">
      <div className="pricingPageSearch" role="search"><Search size={16}/><input type="search" aria-label="Search products, SKU, category or HSN" aria-describedby="pricing-search-help" placeholder="Search products, SKU, category or HSN" value={q} disabled={editLocked} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setQ("");}}/>{q&&<button type="button" className="pricingSearchClear" aria-label="Clear price list search" disabled={editLocked} onClick={()=>setQ("")}><X size={15}/></button>}</div>
      <div className="pricingTypeTabs" role="group" aria-label="Scheme product views">{[['ALL','All products'],['SCHEME','Scheme'],['NON_SCHEME','Non-scheme']].map(([value,label])=><button key={value} type="button" aria-pressed={productType===value} disabled={editLocked} onClick={()=>setProductType(value)}>{label}<b>{value==='ALL'?searchRows.length:searchRows.filter(row=>priceListProductType(row)===value).length}</b></button>)}</div>
      <label className="pricingPageYear">FY<input aria-label="Pricing financial year" disabled={contextLocked} value={fy} onChange={e=>setFy(e.target.value)}/></label>
      <span className="pricingProductCount" role="status" aria-live="polite">{busy?"Loading...":q.trim()?`${visibleRows.length} of ${rows.length} products`:`${visibleRows.length} products`}</span>
    </div>
      <p id="pricing-search-help" className="pricingSearchHint">Search words in any order. Use &quot;cake base&quot; for a phrase or -paper to exclude a word.</p>
      <div className="pricingPageTools">
        {admin&&<><button type="button" className="pricingToolbarButton" disabled={!common||contextLocked} onClick={()=>setCommonOpen(true)}><SlidersHorizontal size={16}/>Common discounts</button><PriceListBulkTools financialYear={fy} query={q} productType={productType} disabled={contextLocked} onDone={async result=>{await load();setMessage(`${result.applied} product changes applied. ${result.failed} rows need review.`);}}/></>}
        <div className="pricingMarginLegend"><span className="green">15%+ margin</span><span className="neutral">5% to below 15%</span><span className="red">Below 5%</span></div>
      </div>
      <PriceListGroups rows={visibleRows} columns={columns} query={q} busy={busy} expanded={expanded} onExpandedChange={setExpanded} rowClassName={row=>`pricingMargin--${priceListMarginTone(priceListMargin(flows[row._id]?.price))}`}/>
      <footer className="pricingPageNote"><span>{basicEditing?"Edit a basic price, then save with the check button or Enter. Escape cancels that change. Save or cancel changes before searching or switching financial year.":"Expand a subcategory. Click the Basic Sale Price header to edit prices, or open a product for the full calculation."}</span></footer>
    </section>
    {setupOpen&&<PriceSetupBuilder initialProduct={setupProduct} products={rows} grades={grades} rules={rules} commonDiscounts={common} financialYear={fy} onClose={()=>setSetupOpen(false)} onCommonSaved={async result=>{setCommon(result);await load();setMessage("Discount structure updated for all products.");}} onSaved={async()=>{await load();setMessage("Pricing setup saved.");}}/>}
    {commonOpen&&<CommonPricingDiscounts profile={common} grades={grades} rules={rules} financialYear={fy} onClose={()=>setCommonOpen(false)} onSaved={async result=>{await load();setMessage(`Common discounts saved for all products. ${result.updated} product prices updated.${result.needsPricing?.length?` ${result.needsPricing.length} products need a landed cost or basic price.`:""}${result.cacheWarning?` ${result.cacheWarning}`:""}`);}}/>}
  </div>;
}
