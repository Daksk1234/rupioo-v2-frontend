import React,{useEffect,useRef,useState} from 'react';
import {Download,Upload,X} from 'lucide-react';
import {api,apiBlob} from '../lib/api.js';

const endpoint='/catalog/old-dms-price-list';
const money=value=>value==null?'—':Number(value).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function saveBlob(blob,name){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const csv=value=>`"${String(value??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')}"`;

export function PriceListBulkDialog({financialYear,onClose,onDone}){
  const dialog=useRef(null),input=useRef(null);
  const [file,setFile]=useState(null),[preview,setPreview]=useState(null),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1),[filter,setFilter]=useState('ALL');
  useEffect(()=>{dialog.current?.showModal();},[]);
  const form=()=>{const data=new FormData();data.append('file',file);data.append('financialYear',financialYear);if(preview?.previewToken)data.append('previewToken',preview.previewToken);return data;};
  const choose=selected=>{setPreview(null);setResult(null);setError('');setPage(1);setFilter('ALL');if(selected?.size>5*1024*1024){setFile(null);setError('Use a file smaller than 5 MB.');}else setFile(selected||null);};
  const review=async()=>{if(!file||busy)return;setBusy(true);setError('');setPreview(null);setResult(null);try{setPreview(await api(`${endpoint}/bulk-preview`,{method:'POST',body:form()}));setPage(1);setFilter('ALL');}catch(e){setError(e.message);}finally{setBusy(false);}};
  const apply=async()=>{if(!preview?.ready||busy||result)return;setBusy(true);setError('');try{const data=await api(`${endpoint}/bulk-apply`,{method:'POST',body:form()});setResult(data);setPage(1);setFilter('ALL');try{await onDone?.(data);}catch{setError('Changes applied. Refresh the Price List to load them.');}}catch(e){setError(e.message);setPreview(null);}finally{setBusy(false);}};
  const data=result||preview,reviewed=new Map((preview?.entries||[]).map(row=>[row.row,row]));
  const entries=result?result.entries.map(row=>({...reviewed.get(row.row),...row})):preview?.entries||[];
  const errors=entries.filter(row=>['ERROR','CONFLICT'].includes(row.status));
  const shown=entries.filter(row=>filter==='ALL'?true:filter==='ERROR'?['ERROR','CONFLICT'].includes(row.status):filter==='READY'?['READY','APPLIED'].includes(row.status):row.status==='UNCHANGED');
  const pages=Math.max(1,Math.ceil(shown.length/50));
  const downloadErrors=()=>saveBlob(new Blob(['\uFEFF'+[['Row','Product ID','SKU','Product Name','Status','Error'],...errors.map(row=>[row.row,row.id,row.sku,row.name,row.status,row.error])].map(row=>row.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'price-list-row-errors.csv');
  return <dialog ref={dialog} className={`pricingBulkDialog${data?' hasReview':''}`} aria-label="Bulk pricing upload" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}><header><div><span className="pricingEyebrow">BULK PRICING</span><h2>Review before you apply</h2><p>Excel or CSV · up to 2,000 products · 5 MB</p></div><button type="button" aria-label="Close bulk pricing" disabled={busy} onClick={onClose}><X size={20}/></button></header>
    <div className="pricingBulkBody"><div className="pricingBulkFile"><input ref={input} type="file" accept=".xlsx,.xls,.csv" aria-label="Pricing spreadsheet" disabled={busy} onChange={event=>choose(event.target.files?.[0])}/><button className="pricingCreateButton" type="button" disabled={!file||busy} onClick={review}>{busy?'Processing...':'Preview file'}</button></div>
    <p className="pricingFieldHint">Match by Product ID or unique SKU. Set Basic → MRP, MRP → Basic, or CLASSIFICATION_ONLY. Scheme labels share the common discounts.</p>
    {error&&<p className="pricingPageMessage error" role="alert">{error}</p>}
    {data&&<><div className="pricingBulkSummary" role="status"><span><b>{data.total}</b> rows</span><span><b>{result?data.applied:data.ready}</b> {result?'applied':'ready'}</span><span><b>{data.unchanged}</b> unchanged</span><span><b>{result?data.failed:data.invalid}</b> {result?'failed':'errors'}</span></div>
      {!result&&<p className="pricingFieldHint">Only valid changes will be applied. Rows with errors are skipped. Preview expires after 15 minutes; changed prices or discounts require a fresh preview.</p>}
      <div className="pricingBulkTableTools"><label>Show<select value={filter} onChange={event=>{setFilter(event.target.value);setPage(1);}}><option value="ALL">All rows</option><option value="READY">{result?'Applied':'Ready'}</option><option value="ERROR">Errors</option><option value="UNCHANGED">Unchanged</option></select></label>{errors.length>0&&<button type="button" className="pricingToolbarButton" onClick={downloadErrors}><Download size={14}/>Download errors</button>}</div>
      <div className="pricingBulkTable"><table><thead><tr>{['Row','Product / SKU','Type','Basic: before → after','MRP: before → after','Margin','Status / issue'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{shown.slice((page-1)*50,page*50).map(row=><tr key={row.row} className={row.status==='ERROR'||row.status==='CONFLICT'?'pricingBulkRowError':''}><td>{row.row}</td><td><b>{row.name||row.id}</b><small>{row.sku}</small></td><td>{row.type?.replace('_',' ')||'—'}</td><td>{`${money(row.beforeBasic)} → ${money(row.basic)}`}</td><td>{`${money(row.beforeMrp)} → ${money(row.mrp)}`}</td><td>{row.margin==null?'—':`${money(row.margin)}%`}{row.estimated&&<small>Estimated landed price</small>}</td><td><b>{row.status}</b>{row.error&&<small>{row.error}</small>}</td></tr>)}</tbody></table></div>
      <div className="pricingBulkPagination"><button type="button" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>Previous</button><span>{shown.length} rows · Page {page} of {pages}</span><button type="button" disabled={page>=pages} onClick={()=>setPage(value=>value+1)}>Next</button></div>
    </>}
    </div><footer><span>{result?'Upload completed. Review any failed rows.':preview?`${preview.ready} changes ready; ${preview.invalid} error rows will be skipped.`:'Download the template or current Price List to begin.'}</span><button className="pricingToolbarButton" type="button" disabled={busy} onClick={onClose}>Close</button>{!result&&<button className="pricingCreateButton" type="button" disabled={busy||!preview?.ready} onClick={apply}>{busy?'Processing...':`Apply ${preview?.ready||0} valid changes`}</button>}</footer>
  </dialog>;
}
export default function PriceListBulkTools({financialYear,query='',productType='ALL',disabled=false,onDone}){
  const [open,setOpen]=useState(false),[downloading,setDownloading]=useState(false),[error,setError]=useState('');
  const download=async template=>{if(downloading)return;setDownloading(true);setError('');try{const params=new URLSearchParams({financialYear,q:query,productType,template:template?'1':'0'});const {blob}=await apiBlob(`${endpoint}/export?${params}`);saveBlob(blob,template?'price-list-template.xlsx':'price-list.xlsx');}catch(e){setError(e.message);}finally{setDownloading(false);}};
  return <><div className="pricingBulkActions"><button className="pricingToolbarButton" type="button" disabled={disabled||downloading} onClick={()=>download(false)}><Download size={15}/>Download Excel</button><button className="pricingToolbarButton" type="button" disabled={disabled||downloading} onClick={()=>download(true)}>Blank template</button><button className="pricingToolbarButton" type="button" disabled={disabled||downloading} onClick={()=>setOpen(true)}><Upload size={15}/>Bulk upload</button></div>{error&&<span className="pricingInlineError" role="alert">{error}</span>}{open&&<PriceListBulkDialog financialYear={financialYear} onClose={()=>setOpen(false)} onDone={onDone}/>}</>;
}
