import React,{useId,useMemo} from 'react';
import {ChevronDown,ChevronRight} from 'lucide-react';
import DataTable from './DataTable.jsx';
import {groupProductsBySubcategory} from '../lib/productSubcategories.js';

export function ProductSubcategoryControls({rows,expanded,onExpandedChange,query='',busy=false}){
  const groups=useMemo(()=>groupProductsBySubcategory(rows),[rows]);
  const isOpen=key=>expanded[key]??Boolean(query.trim());
  const allOpen=groups.length>0&&groups.every(group=>isOpen(group.key)),anyOpen=groups.some(group=>isOpen(group.key));
  const setAll=open=>onExpandedChange(Object.fromEntries(groups.map(group=>[group.key,open])));
  return <div className="productSubcategoryControls" role="group" aria-label="Product subcategory controls"><button type="button" className="btn ghost" disabled={busy||!groups.length||allOpen} onClick={()=>setAll(true)}>Expand all</button><button type="button" className="btn ghost" disabled={busy||!anyOpen} onClick={()=>setAll(false)}>Collapse all</button></div>;
}

export default function ProductSubcategoryGroups({rows,columns,expanded,onExpandedChange,query='',busy=false,selectedIds=[],onToggle,onToggleAll}){
  const groups=useMemo(()=>groupProductsBySubcategory(rows),[rows]),prefix=useId();
  const selected=new Set(selectedIds.map(String));
  return <div className="productSubcategories" aria-label="Products by subcategory" aria-busy={busy}>
    {busy&&<p className="productGroupStatus" role="status">Loading products...</p>}
    {!groups.length&&!busy&&<div className="empty" role="status">No products found. Try another product or subcategory.</div>}
    {groups.map((group,index)=>{
      const open=expanded[group.key]??Boolean(query.trim()),contentId=`${prefix}-products-${index}`,headingId=`${prefix}-heading-${index}`;
      const selectedCount=group.rows.filter(row=>selected.has(String(row._id))).length;
      return <section className={`productSubcategory${open?' isOpen':''}`} key={group.key}>
        <h3><button type="button" id={headingId} className="productSubcategoryToggle" aria-expanded={open} aria-controls={contentId} onClick={()=>onExpandedChange(current=>({...current,[group.key]:!open}))}>
          {open?<ChevronDown size={18}/>:<ChevronRight size={18}/>}<span className="productSubcategoryName">{group.name}</span>{group.category&&<span className="productSubcategoryParent">{group.category}</span>}{selectedCount>0&&<span className="productSubcategorySelected">{selectedCount} selected</span>}<span className="productSubcategoryCount">{group.rows.length} {group.rows.length===1?'product':'products'}</span>
        </button></h3>
        <div id={contentId} role="region" aria-labelledby={headingId} hidden={!open}>
          {open&&<DataTable rows={group.rows} columns={columns} selectable selectedIds={selectedIds} onToggle={onToggle} onToggleAll={onToggleAll} mobileCards stickyFirstColumn className="productSubcategoryTable"/>}
        </div>
      </section>;
    })}
  </div>;
}
