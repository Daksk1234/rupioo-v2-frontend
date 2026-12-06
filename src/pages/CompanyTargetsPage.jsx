import React,{useEffect,useMemo,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {ChevronDown,ChevronRight,Pencil,ArrowLeft,Plus} from 'lucide-react';
import {api,getUser} from '../lib/api.js';
import {financialYearOptions,financialYearFromDate} from '../lib/financialYear.js';
import {isAdminUser} from '../lib/adminVisibility.js';
import {accessForPath} from '../lib/permissionAccess.js';
import LegacyTargetReport from '../components/LegacyTargetReport.jsx';
import TargetDiscountProgress from '../components/TargetDiscountProgress.jsx';
import TargetEditPage from '../components/TargetEditPage.jsx';
import '../target-workspace.css';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const money=value=>Number(value||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const monthName=month=>new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
const quantity=value=>Number(value||0).toLocaleString('en-IN',{maximumFractionDigits:2});
function TargetTable({nodes,roots,showTree,customerChildren,rowMonthToggle,admin,onEdit,search}){
  const [expanded,setExpanded]=useState(new Set(['node:COMPANY']));
  const [monthlyNodes,setMonthlyNodes]=useState(new Set());
  const toggleNodeMonths=nodeKey=>setMonthlyNodes(old=>{const next=new Set(old);next.has(nodeKey)?next.delete(nodeKey):next.add(nodeKey);return next;});
  const byKey=useMemo(()=>new Map(nodes.map(node=>[node.nodeKey,node])),[nodes]);
  const matches=node=>`${node.entityName} ${node.hierarchyLabel||node.hierarchyRole}`.toLowerCase().includes(search.trim().toLowerCase());
  const hasMatch=(node,seen=new Set())=>{if(seen.has(node.nodeKey))return false;seen.add(node.nodeKey);return matches(node)||(node.children||[]).some(key=>byKey.has(key)&&hasMatch(byKey.get(key),seen));};
  const isOpen=key=>expanded.has(key);
  const toggle=key=>setExpanded(old=>{const next=new Set(old);next.has(key)?next.delete(key):next.add(key);return next;});
  const expand=(key,label,depth,open)=> <button type="button" className="twExpand" aria-expanded={open} onClick={()=>toggle(key)} style={{paddingLeft:depth*15}}>{open?<ChevronDown size={15}/>:<ChevronRight size={15}/>}<span>{label}</span></button>;
  const stats=summary=><><td className="twNumber">₹{money(summary?.target)}</td><td className="twNumber">₹{money(summary?.achieved)}</td><td className="twNumber">₹{money(summary?.balance)}</td><td className="twNumber">{money(summary?.achievementPct)}%</td></>;
  const renderProducts=(products,depth)=>products.length?products.map(product=><tr className="twProduct" key={product.productId}><td><div style={{paddingLeft:depth*15+22}}>{product.productName||product.productId}<small>{product.secondaryUnitName&&<>{quantity(product.secondaryQty)} {product.secondaryUnitName} · </>}{quantity(product.primaryQty)} {product.primaryUnitName||'PCS'} target · {quantity(product.achievedQty)} achieved · {quantity(product.pendingQty??Math.max(0,product.primaryQty-Number(product.achievedQty||0)))} balance</small></div></td><td>Product</td><td className="twNumber">₹{money(product.targetAmount)}</td><td className="twNumber">—</td><td className="twNumber">—</td><td className="twNumber">{money(product.achievementPct)}% qty</td><td/></tr>):<tr><td colSpan={7} style={{paddingLeft:depth*15+22}}>No product quantities for this amount-based target.</td></tr>;
  const renderMonth=(node,month,depth)=>{
    const key=`month:${node.nodeKey}:${month.month}`,open=isOpen(key),products=month.summary?.products||month.productTargets||[];
    return <React.Fragment key={key}><tr className="twMonth"><td>{expand(key,monthName(month.month),depth,open)}</td><td>Month</td>{stats(month.summary||{target:month.sales})}<td>{admin&&month.month>=today().slice(0,7)&&<button className="btn ghost twEdit" type="button" onClick={()=>onEdit(node,month)}><Pencil size={14}/> Edit</button>}</td></tr>{open&&renderProducts(products,depth+1)}</React.Fragment>;
  };
  const renderNode=(node,depth=0,seen=new Set())=>{
    if(seen.has(node.nodeKey)||search&&!hasMatch(node))return null;
    const key=`node:${node.nodeKey}`,open=isOpen(key)||(node.level!=='CUSTOMER'&&Boolean(search)),children=(node.children||[]).map(k=>byKey.get(k)).filter(Boolean).filter(child=>showTree||(customerChildren&&child.level==='CUSTOMER'));
    const isCustomer=node.level==='CUSTOMER';
    const monthOpen=isCustomer?open:(rowMonthToggle?monthlyNodes.has(node.nodeKey):open);
    const months=node.monthly||[];
    const assignMonth=months.find(m=>m.month>=today().slice(0,7));
    const unassigned=isCustomer&&(node.pendingAssignment||!months.some(m=>Number(m.sales)>0||(m.productTargets||[]).some(p=>Number(p.primaryQty)>0)));
    return <React.Fragment key={key}>
      <tr className="twNode"><td>{expand(key,node.entityName,depth,open)}</td><td>{node.hierarchyLabel||node.hierarchyRole}</td>{stats(node.summary)}<td>{admin&&unassigned&&assignMonth&&<button type="button" className="btn primary twEdit" onClick={()=>onEdit(node,assignMonth)}>Assign Target</button>}{rowMonthToggle&&!isCustomer&&<button type="button" className={`btn ghost twRowMonthToggle${monthOpen?' twRowMonthActive':''}`} aria-expanded={monthOpen} aria-label={`${monthOpen?'Hide':'See'} month wise target for ${node.entityName}`} onClick={()=>toggleNodeMonths(node.nodeKey)}>{monthOpen?'Hide month wise target':'See month wise target'}</button>}</td></tr>
      {monthOpen&&(months.length?months.map(month=>renderMonth(node,month,depth+1)):<tr><td colSpan={7} style={{paddingLeft:(depth+1)*15+22}}>No allocated months in this financial year.</td></tr>)}
      {open&&children.map(child=>renderNode(child,depth+1,new Set([...seen,node.nodeKey])))}
    </React.Fragment>;
  };
  return <section className="panel twPanel"><div className="tableWrap"><table className={`twTable${rowMonthToggle?' twTableRowMonths':''}`}><thead><tr><th>Reporting hierarchy</th><th>Role</th><th>Target (₹)</th><th>Achieved (₹)</th><th>Balance (₹)</th><th>Achievement</th><th>Action</th></tr></thead><tbody>{roots.map(node=>renderNode(node))}{!roots.some(node=>!search||hasMatch(node))&&<tr><td colSpan={7}>No allocated users or targets in this view.</td></tr>}</tbody></table></div></section>;
}
export default function CompanyTargetsPage(){
  const [params,setParams]=useSearchParams(),admin=isAdminUser(),canDownload=admin||accessForPath('/dms/targets').download;
  const fy=params.get('financialYear')||financialYearFromDate(today()),main=params.get('view')==='roles'?'roles':'all',roleTab=params.get('role')||'auto',selectedPlan=params.get('plan')||'',editKey=params.get('edit')||'',editMonth=params.get('month')||'',create=params.get('create')==='1',draftId=params.get('draft')||'';
  const [plans,setPlans]=useState([]),[workspace,setWorkspace]=useState(null),[department,setDepartment]=useState(null),[drafts,setDrafts]=useState([]),[draft,setDraft]=useState(null),[search,setSearch]=useState(''),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[refresh,setRefresh]=useState(0),[busy,setBusy]=useState(false),[legacyAvailable,setLegacyAvailable]=useState(false);
  const update=(patch,replace=false)=>setParams(old=>{const next=new URLSearchParams(old);if(!next.has('financialYear'))next.set('financialYear',fy);for(const [key,value] of Object.entries(patch))value===null||value===''?next.delete(key):next.set(key,String(value));return next;},{replace});
  useEffect(()=>{let alive=true;setDepartment(null);api('/targets/plans/roles').then(data=>{if(alive)setDepartment(data)}).catch(error=>{if(alive)setMessage(error.message)});return()=>{alive=false};},[refresh]);
  useEffect(()=>{let alive=true;setLoading(true);setPlans([]);setWorkspace(null);setLegacyAvailable(false);(async()=>{try{const data=await api(`/targets/plans?financialYear=${encodeURIComponent(fy)}`);if(!alive)return;setPlans(data.items||[]);setLegacyAvailable(Boolean(data.legacyAvailable));}catch(error){if(alive)setMessage(error.message);}finally{if(alive)setLoading(false);}})();return()=>{alive=false};},[fy,refresh]);
  const planId=plans.some(plan=>plan.id===selectedPlan)?selectedPlan:plans[0]?.id||'';
  useEffect(()=>{let alive=true;setWorkspace(null);if(!planId)return;api(`/targets/plans/${encodeURIComponent(planId)}?financialYear=${encodeURIComponent(fy)}&period=YEARLY&includeMonths=1`).then(data=>{if(alive)setWorkspace(data)}).catch(error=>{if(alive)setMessage(error.message)});return()=>{alive=false};},[planId,fy,refresh]);
  useEffect(()=>{if(!admin)return;let alive=true;api('/targets/plans/drafts').then(data=>{if(alive)setDrafts(data.items||[])}).catch(error=>{if(alive)setMessage(error.message)});return()=>{alive=false};},[admin,refresh]);
  useEffect(()=>{setDraft(null);if(!draftId||!admin)return;let alive=true;api(`/targets/plans/drafts/${encodeURIComponent(draftId)}`).then(data=>{if(alive)setDraft(data)}).catch(error=>{if(alive)setMessage(error.message)});return()=>{alive=false};},[draftId,admin]);
  const nodes=workspace?.nodes||[],root=nodes.find(node=>node.nodeKey==='COMPANY'),roles=(department?.roles||[]).filter(role=>role.code!=='CUSTOMER'),activeRole=roles.find(role=>role.code===roleTab);
  const hasMonthToggle=main==='all'||activeRole?.code==='SALES_PERSON';
  const editNode=nodes.find(node=>node.nodeKey===editKey),month=editNode?.monthly?.find(row=>row.month===editMonth);
  const close=()=>update({edit:null,month:null,create:null,draft:null});
  const saveDone=(result,form)=>{if(form?.startsOn)update({financialYear:financialYearFromDate(form.startsOn),plan:result.id,view:'roles',role:'yearly',create:null,draft:null,edit:null,month:null});else close();setRefresh(n=>n+1);setMessage('Target saved successfully.');};
  const mutate=async(fn)=>{if(busy)return;setBusy(true);setMessage('');try{await fn();setRefresh(n=>n+1);}catch(error){setMessage(error.message);}finally{setBusy(false);}};
  const openEdit=(node,row)=>update({plan:planId,edit:node.nodeKey,month:row.month});
  const changeView=view=>{setSearch('');update({view,role:view==='roles'?'auto':null,monthly:null});};
  if(admin&&(create||draftId||editKey)){
    if(editKey&&(!workspace||!editNode||!month)||draftId&&!draft)return <section className="panel"><button className="btn ghost" onClick={close}><ArrowLeft size={15}/> Back to targets</button><p>{message||'Loading target editor…'}</p>{workspace&&editKey&&!month&&<p>Selected target month is no longer available.</p>}</section>;
    return <TargetEditPage key={`${planId}:${editKey}:${editMonth}:${draftId}:${create}:${fy}`} financialYear={fy} department={department} workspace={workspace} node={editKey?editNode:null} month={editKey?month:null} draft={draft} onClose={close} onSaved={saveDone}/>;
  }
  const allRoots=nodes.filter(node=>!node.parentKey||!nodes.some(parent=>parent.nodeKey===node.parentKey));
  const roleRoots=activeRole?nodes.filter(node=>node.hierarchyRole===activeRole.code):[];
  const visibleRoots=main==='all'?allRoots:roleTab==='yearly'?(root?[root]:allRoots):roleRoots;
  const reportProps={financialYear:fy,admin,canDownload,refreshKey:refresh};
  const exportCsv=()=>{
    const rows=[['Reporting hierarchy','Role','Month','Target','Achieved','Balance','Achievement %']];
    const seen=new Set(),visit=node=>{if(seen.has(node.nodeKey))return;seen.add(node.nodeKey);const label=node.hierarchyLabel||node.hierarchyRole;for(const month of node.monthly||[])rows.push([node.entityName,label,month.month,month.summary?.target||0,month.summary?.achieved||0,month.summary?.balance||0,month.summary?.achievementPct||0]);if(main==='all'||activeRole?.code==='SALES_PERSON')for(const child of nodes.filter(row=>row.parentKey===node.nodeKey&&(main==='all'||row.level==='CUSTOMER')))visit(child);};visibleRoots.forEach(visit);
    const csv='\uFEFF'+rows.map(row=>row.map(value=>`"${String(value??'').replaceAll('"','""')}"`).join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`targets-${fy}-${main}-${roleTab}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <div className="targetWorkspace"><div className="masterActionRow twToolbar"><div className="tabs"><button className={`btn ${main==='all'?'primary':'ghost'}`} onClick={()=>changeView('all')}>All in One</button><button className={`btn ${main==='roles'?'primary':'ghost'}`} onClick={()=>changeView('roles')}>Role wise</button></div><label>Financial year<select value={fy} onChange={event=>{setSearch('');update({financialYear:event.target.value,plan:null,edit:null,month:null});}}>{financialYearOptions(getUser(),{extra:[fy,`${Number(financialYearFromDate(today()).slice(0,4))+1}-${String((Number(financialYearFromDate(today()).slice(0,4))+2)%100).padStart(2,'0')}`]}).map(year=><option key={year}>{year}</option>)}</select></label><label>Target<select value={planId} onChange={event=>{setSearch('');update({plan:event.target.value});}}><option value="" disabled>Select target</option>{plans.map(plan=><option key={plan.id} value={plan.id}>{plan.targetName}</option>)}</select></label><button className="btn ghost" onClick={()=>setRefresh(n=>n+1)}>Refresh</button>{admin&&<button className="btn primary" onClick={()=>update({create:'1',draft:null})}><Plus size={15}/> Create target</button>}</div>
    {message&&<div className="resultBanner" role="status">{message}</div>}{department&&!department.valid&&<div className="resultBanner" role="alert">{department.error}</div>}
    {main==='roles'&&<div className="tabs twSubTabs">{[['auto','Auto Company Target'],['yearly','Yearly Target'],...roles.map(role=>[role.code,`${role.name} Target`])].map(([key,label])=><button className={`btn ${roleTab===key?'primary':'ghost'}`} key={key} onClick={()=>{setSearch('');update({role:key,monthly:null});}}>{label}</button>)}</div>}
    {main==='roles'&&roleTab==='auto'?<LegacyTargetReport {...reportProps} mode="SALES"/>:<><div className="masterActionRow twTableActions"><label>Search<input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Name or role"/></label>{canDownload&&workspace&&<button className="btn ghost" onClick={exportCsv}>Export CSV</button>}{admin&&(workspace||legacyAvailable)&&<details className="twManagement"><summary className="btn ghost">Manage targets</summary><div className="panel twManagementMenu">{workspace&&<><button type="button" className="btn ghost" disabled={busy} onClick={()=>{if(window.confirm('Sync the current reporting hierarchy? Existing customers still in the active scope keep their targets. Newly assigned customers start at zero; customers outside the active scope are excluded.'))mutate(()=>api(`/targets/plans/${planId}/sync-hierarchy`,{method:'POST',body:JSON.stringify({expectedVersion:workspace.plan.version})}));}}>Sync hierarchy</button><small>Update reporting and customer assignments.</small><button type="button" className="btn ghost" disabled={busy} onClick={()=>{if(window.confirm('Archive this target? It will no longer be used for active target tracking. Saved history is retained.'))mutate(()=>api(`/targets/plans/${planId}`,{method:'DELETE'}));}}>Archive target</button><small>Deactivate an obsolete target scheme.</small></>}{legacyAvailable&&<><button type="button" className="btn ghost" disabled={busy} onClick={()=>{if(window.confirm('Import the existing legacy sales and product allocations into the hierarchy? Original legacy records will remain unchanged.'))mutate(async()=>{const result=await api('/targets/plans/import-legacy',{method:'POST',body:JSON.stringify({financialYear:fy})});update({plan:result.id});});}}>Import legacy target</button><small>Available only when unmigrated legacy data exists.</small></>}</div></details>}</div>
    {loading||planId&&!workspace?<p role="status">{message||'Loading targets…'}</p>:!planId?<section className="panel">No target has been published for this financial year.</section>:<TargetTable key={`${planId}:${main}:${roleTab}:${fy}`} nodes={nodes} roots={visibleRoots} showTree={main==='all'} customerChildren={activeRole?.code==='SALES_PERSON'} rowMonthToggle={hasMonthToggle} admin={admin} onEdit={openEdit} search={search}/>}
    {main==='roles'&&roleTab==='yearly'&&planId&&<details className="panel"><summary>Profit wise report</summary><LegacyTargetReport {...reportProps} mode="TARGET" planId={planId}/></details>}
    {main==='all'&&planId&&<details className="panel"><summary>Discount target achievements</summary><TargetDiscountProgress financialYear={fy}/></details>}</>}
    {admin&&drafts.length>0&&<details className="panel"><summary>Saved drafts ({drafts.length})</summary>{drafts.map(item=><div className="masterActionRow" key={item.id}><span>{item.targetName} · {item.startsOn} to {item.endsOn}</span><button className="btn ghost" onClick={()=>update({create:null,draft:item.id})}>Resume</button></div>)}</details>}
  </div>;
}
