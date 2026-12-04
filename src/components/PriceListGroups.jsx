import React,{useEffect,useId,useMemo,useState} from "react";
import {ChevronDown,ChevronRight} from "lucide-react";
import DataTable from "./DataTable.jsx";
import {groupProductsBySubcategory as groupPriceListProducts} from '../lib/productSubcategories.js';
export {groupPriceListProducts};

export default function PriceListGroups({rows,columns,query="",busy=false,expanded:controlledExpanded,onExpandedChange,rowClassName}){
  const groups=useMemo(()=>groupPriceListProducts(rows),[rows]);
  const fittedColumns=useMemo(()=>{
    const total=columns.reduce((sum,column)=>sum+(Number(column.width)||120),0);
    return columns.map(column=>({...column,width:`${(Number(column.width)||120)/total*100}%`}));
  },[columns]);
  const [internalExpanded,setInternalExpanded]=useState({});
  const expanded=controlledExpanded??internalExpanded,setExpanded=onExpandedChange??setInternalExpanded;
  const prefix=useId();
  useEffect(()=>{setInternalExpanded({});},[query]);
  const openKey=groups.find(group=>expanded[group.key]===true)?.key
    ??(Object.keys(expanded).length===0&&query.trim()?groups[0]?.key:null);
  return <div className="pricingSubcategories" aria-label="Price list by subcategory">
    {!groups.length&&<div className="pricingGroupEmpty" role="status">{busy?"Loading products…":"No products found. Try another product or subcategory."}</div>}
    {groups.map((group,index)=>{
      const open=openKey===group.key,contentId=`${prefix}-subcategory-${index}`,headingId=`${prefix}-heading-${index}`;
      return <section className={`pricingSubcategory${open?" isOpen":""}`} key={group.key}>
        <h3><button type="button" id={headingId} className="pricingSubcategoryToggle" aria-expanded={open} aria-controls={contentId} onClick={()=>setExpanded({[group.key]:!open})}>
          {open?<ChevronDown size={18}/>:<ChevronRight size={18}/>}<span className="pricingSubcategoryName">{group.name}</span>{group.category&&<span className="pricingSubcategoryParent">{group.category}</span>}<span className="pricingSubcategoryCount">{group.rows.length} {group.rows.length===1?"product":"products"}</span>
        </button></h3>
        <div id={contentId} role="region" aria-labelledby={headingId} hidden={!open}>
          {open&&<DataTable rows={group.rows} columns={fittedColumns} mobileCards className="pricingListTable" rowClassName={rowClassName}/>}
        </div>
      </section>;
    })}
  </div>;
}
