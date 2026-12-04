import React,{useEffect,useState} from 'react';
import {api} from '../lib/api.js';
import {targetProductRow,updateTargetProduct} from '../lib/targetProductForm.js';
import '../target-products.css';
const money=value=>Number(value||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export default function TargetProducts({rows=[],onChange,achievements=false}){
  const [query,setQuery]=useState(''),[products,setProducts]=useState([]),[error,setError]=useState('');
  useEffect(()=>{if(!onChange)return;let active=true;const timer=setTimeout(()=>api(`/products?limit=100&q=${encodeURIComponent(query)}`).then(data=>{if(active){setProducts(data.items||[]);setError('');}}).catch(error=>{if(active)setError(error.message);}),250);return()=>{active=false;clearTimeout(timer);};},[query,Boolean(onChange)]);
  const patch=(index,key,value)=>onChange(rows.map((row,i)=>i===index?updateTargetProduct(row,key,value):row));
  const choose=(id,index)=>{
    const product=products.find(row=>String(row._id)===id);if(!product||rows.some((row,i)=>row.productId===id&&i!==index))return;
    const next=targetProductRow(product,rows[index]);
    onChange(index===undefined?[...rows,next]:rows.map((row,i)=>i===index?next:row));
  };
  const options=index=>products.filter(product=>!rows.some((row,i)=>row.productId===String(product._id)&&i!==index));
  const rowAmount=row=>onChange?updateTargetProduct(row,'basicPrice',row.basicPrice).targetAmount:Number(row.targetAmount||0);
  const total=rows.reduce((sum,row)=>sum+rowAmount(row),0),columns=5+(achievements?3:0)+(onChange?1:0);
  return <section className="targetProducts">
    {onChange&&<div className="tpToolbar"><input aria-label="Find target products" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find product by name, SKU or category"/><small>Enter either quantity; packing conversion and total update automatically.</small></div>}
    {error&&<p role="alert">{error}</p>}
    <div className="tableWrap"><table className="tpTable" aria-label="Product targets"><thead><tr><th>Product name</th><th>Target qty (Sec)</th><th>Target qty (Primary)</th><th>Basic sale price</th><th>Total</th>{achievements&&<><th>Achieved quantity</th><th>Pending quantity</th><th>Achieved %</th></>}{onChange&&<th aria-label="Row actions"/>}</tr></thead><tbody>
      {rows.map((row,index)=><tr key={row.productId}><td>{onChange?<select aria-label={`Product name for row ${index+1}`} value={row.productId} onChange={event=>choose(event.target.value,index)}><option value={row.productId}>{row.productName||row.productId}</option>{options(index).filter(product=>String(product._id)!==row.productId).map(product=><option key={product._id} value={product._id}>{product.name} {product.sku}</option>)}</select>:<b>{row.productName||row.productId}</b>}<small>{[row.category,row.subCategory,row.color].filter(Boolean).join(' / ')}</small></td><td>{onChange?<input aria-label={`Secondary quantity for ${row.productName}`} type="number" min="0" step="any" required value={row.secondaryQty??''} onChange={event=>patch(index,'secondaryQty',event.target.value)}/>:money(row.secondaryQty)}<small>{row.secondaryUnitName||'Packing'} × {row.secondarySize||1}</small></td><td>{onChange?<input aria-label={`Primary quantity for ${row.productName}`} type="number" min="0" step=".01" required value={row.primaryQty??''} onChange={event=>patch(index,'primaryQty',event.target.value)}/>:money(row.primaryQty)}<small>{row.primaryUnitName||'PCS'}</small></td><td>{onChange?<input aria-label={`Basic price for ${row.productName}`} type="number" min="0" step=".01" required value={row.basicPrice??0} onChange={event=>patch(index,'basicPrice',event.target.value)}/>:money(row.basicPrice)}</td><td className="tpAmount">{money(rowAmount(row))}</td>{achievements&&<><td>{money(row.achievedQty)}</td><td>{money(row.pendingQty)}</td><td>{money(row.achievementPct)}%</td></>}{onChange&&<td><button className="tpRemove" aria-label={`Remove ${row.productName}`} type="button" onClick={()=>onChange(rows.filter((_,i)=>i!==index))}>Remove</button></td>}</tr>)}
      {onChange&&<tr className="tpAddRow"><td><select aria-label="Add target product" value="" onChange={event=>choose(event.target.value)}><option value="">+ Add product</option>{options().map(product=><option key={product._id} value={product._id}>{product.name} {product.sku}</option>)}</select></td><td colSpan={columns-1}><small>Select a product, then enter the target quantity and basic sale price.</small></td></tr>}
      {!rows.length&&!onChange&&<tr><td colSpan={columns}>No product targets.</td></tr>}
    </tbody><tfoot><tr><th colSpan="4">Total target value</th><td className="tpAmount">{money(total)}</td>{columns>5&&<td colSpan={columns-5}/>}</tr></tfoot></table></div>
  </section>;
}
