import React, {useEffect, useRef, useState} from "react";
import {RefreshCw, Search} from "lucide-react";
import DataTable from "../components/DataTable.jsx";
import {api} from "../lib/api.js";

const emptyMeta = {page:1, pages:1, total:0, limit:50};
const contacts = rows => (rows || []).filter(row => row.active !== false).map(row => row.value).filter(Boolean).join(", ") || "—";

export function GlobalCustomerRegistryTable({rows = [], empty = "No global customers found."}) {
  return <DataTable rows={rows} empty={empty} columns={[
    {key:"hiddenId", label:"Registry ID"},
    {key:"legalName", label:"Legal / Customer Name"},
    {key:"tradeName", label:"Trade Name"},
    {key:"customerType", label:"Type"},
    {key:"gstins", label:"GSTIN / Status", width:240, render:row => (row.gstins || []).map(gst => [gst.value, gst.profile?.tradeName || gst.profile?.legalName, gst.status].filter(Boolean).join(" · ")).join(", ") || "—"},
    {key:"pan", label:"PAN"},
    {key:"aadhaarMasked", label:"Masked Aadhaar"},
    {key:"mobiles", label:"Mobile", render:row => contacts(row.mobiles)},
    {key:"emails", label:"Email", render:row => contacts(row.emails)},
    {key:"registeredAddress", label:"Registered Address", width:300},
    {key:"globalHealth", label:"Global Health", render:row => row.globalHealth ? [row.globalHealth.grade, row.globalHealth.score != null ? `${row.globalHealth.score}/100` : "", row.globalHealth.confidence].filter(Boolean).join(" · ") || "—" : "—"},
    {key:"linkedTenants", label:"Linked Companies", render:row => new Set((row.linkedTenants || []).map(link => link.tenantKey).filter(Boolean)).size},
  ]}/>;
}

export default function GlobalCustomerRegistryPage() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(emptyMeta);
  const [q, setQ] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const sequence = useRef(0);

  const load = async (page = 1, search = appliedQuery) => {
    const request = ++sequence.current;
    setBusy(true);
    setError("");
    try {
      const data = await api(`/master/customers?q=${encodeURIComponent(search.trim())}&page=${page}&limit=50`);
      if (request !== sequence.current) return;
      setRows(data.items || []);
      setMeta(data.meta || emptyMeta);
      setAppliedQuery(search.trim());
    } catch (err) {
      if (request !== sequence.current) return;
      setRows([]);
      setMeta(emptyMeta);
      setError(err.message);
    } finally {
      if (request === sequence.current) setBusy(false);
    }
  };

  useEffect(() => {
    load(1);
    return () => {sequence.current++;};
  }, []);

  return <>
    {error && <div className="resultBanner" role="alert">{error}</div>}
    <section className="panel" aria-label="Global Customer Registry" aria-busy={busy}>
      <form className="toolbar" onSubmit={event => {event.preventDefault(); load(1, q);}}>
        <div className="searchBox"><Search size={16}/><input aria-label="Search global customers" value={q} onChange={event => setQ(event.target.value)} placeholder="Search name, GSTIN, PAN, mobile, email..."/></div>
        <button className="btn ghost" type="submit" disabled={busy}>Search</button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => load(meta.page)}><RefreshCw size={15}/>Refresh</button>
        {!error && <span className="recordCount" role="status">{busy ? "Loading customers..." : `${meta.total.toLocaleString("en-IN")} customers`}</span>}
      </form>
      <GlobalCustomerRegistryTable rows={busy ? [] : rows} empty={busy ? "Loading global customers..." : error ? "Unable to load global customers. Retry with Refresh." : "No global customers found."}/>
      <div className="tableFooter">
        <span>Page {meta.page} of {meta.pages}</span>
        <button className="btn ghost" disabled={busy || meta.page <= 1} onClick={() => load(meta.page-1)}>Previous</button>
        <button className="btn ghost" disabled={busy || meta.page >= meta.pages} onClick={() => load(meta.page+1)}>Next</button>
      </div>
    </section>
  </>;
}
