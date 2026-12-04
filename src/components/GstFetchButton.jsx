import React, {useRef, useState} from "react";
import {Loader2, Search} from "lucide-react";
import {cleanGstin} from "../lib/companyLookup.js";
import "../gst-fields.css";

export default function GstFetchButton({gstin, onFetch, busy = false}) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const value = cleanGstin(gstin);
  const valid = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value);
  const loading = busy || pending;
  const fetchDetails = async () => {
    if (!valid || loading || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {await onFetch(value);}
    finally {inFlight.current = false; setPending(false);}
  };
  return <button type="button" className="gstLookupButton" disabled={!valid || loading} onClick={fetchDetails} aria-busy={loading}>
    {loading ? <Loader2 size={14} className="spin"/> : <Search size={14}/>}
    {loading ? "Fetching..." : "Fetch GST Details"}
  </button>;
}
