import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import "../auth.css";
export default function PerformaResetPage() {
  const [params, setParams] = useSearchParams();
  const [password, setPassword] = useState(""), [confirm, setConfirm] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  const resetToken = params.get("token") || "";
  async function submit(e) {
    e.preventDefault(); setError("");
    if (!resetToken || password !== confirm || password.length < 8 || new TextEncoder().encode(password).length > 72) { setError("Invalid link or passwords. Enter matching passwords of 8–72 UTF-8 bytes."); return; }
    setBusy(true);
    try {
      await api("/challan-access/reset-password", { method: "POST", body: JSON.stringify({ token: resetToken, password }) });
      setPassword(""); setConfirm(""); setDone(true); setParams({}, { replace: true });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <main className="authPage"><form className="authCard authCardSmall" onSubmit={submit}>
    <div className="authHeading"><h1>RESET CHALLAN PASSWORD</h1><p>YOUR SHORTCUT AND NORMAL DMS PASSWORD WILL NOT CHANGE.</p></div>
    {done ? <><p role="status">CHALLAN PASSWORD RESET SUCCESSFULLY.</p><Link to="/">RETURN TO DMS</Link></> : <>
      {!resetToken && <p role="alert">INVALID OR MISSING RESET LINK.</p>}
      <label className="authField"><span>NEW CHALLAN PASSWORD</span><div className="authInputWrap"><input type="password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} /></div></label>
      <label className="authField"><span>CONFIRM PASSWORD</span><div className="authInputWrap"><input type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></div></label>
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" type="submit" disabled={!resetToken || busy}>{busy ? "RESETTING..." : "RESET PASSWORD"}</button>
    </>}
  </form></main>;
}
