import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, getUser, token } from "../lib/api.js";
import { clearPerformaGrant, setPerformaGrant } from "../lib/performaSession.js";
import "../performa-access.css";

const SALES = "/dms/sales-invoices";
const Context = createContext({ unlocked: false, close: () => {} });
export const usePerformaAccess = () => useContext(Context);
const modifiers = ["control", "alt", "shift", "meta"];
const normalizeKey = key => key === " " ? "space" : String(key || "").toLowerCase();
const pretty = key => ({ control: "CTRL", meta: "META", alt: "ALT", shift: "SHIFT", space: "SPACE" }[key] || key.toUpperCase());
const editable = target => target?.closest?.("input, textarea, select, [contenteditable=true]");
const post = (path, body, options = {}) => api(`/challan-access/${path}`, { method: "POST", body: JSON.stringify(body), ...options });
const validPassword = value => value.length >= 8 && new TextEncoder().encode(value).length <= 72;

export default function PerformaAccessProvider({ children }) {
  const location = useLocation(), navigate = useNavigate();
  const loginToken = token();
  const user = getUser();
  const allowed = Boolean(loginToken && user?.role === "SUPERADMIN" && user?.pageAccess?.[SALES]?.view === true);
  const [settings, setSettings] = useState(null);
  const [mode, setMode] = useState("");
  const [keys, setKeys] = useState(["", ""]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [expiry, setExpiry] = useState(0);
  const pressed = useRef(new Set());
  const requestVersion = useRef(0);
  const onChallan = location.pathname === SALES && new URLSearchParams(location.search).get("invoiceType")?.toUpperCase() === "CHALLAN";
  const previousChallan = useRef(false);
  const unlocked = allowed && expiry > Date.now() && location.pathname === SALES;

  const lock = useCallback((goToList = false, documentType = "INVOICE") => {
    requestVersion.current += 1;
    const old = clearPerformaGrant();
    setExpiry(0); setMode(""); setBusy(false); setPassword(""); setConfirm("");
    if (old?.accessToken && old.loginToken === token()) {
      post("lock", {}, { headers: { "X-Challan-Access": old.accessToken }, keepalive: true }).catch(() => {});
    }
    if (goToList) navigate(documentType === "PERFORMA" ? `${SALES}?invoiceType=PERFORMA` : SALES, { replace: true });
  }, [navigate]);
  // Login changes and full reloads always start locked.
  useEffect(() => {
    let active = true;
    lock(); setSettings(null);
    if (allowed) api("/challan-access/settings", { cache: "no-store" }).then(data => { if (active) setSettings(data); }).catch(() => {});
    return () => { active = false; };
  }, [allowed, loginToken]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const wasChallan = previousChallan.current;
    previousChallan.current = onChallan;
    if (expiry && (location.pathname !== SALES || (wasChallan && !onChallan))) lock();
  }, [expiry, location.pathname, onChallan, lock]);
  useEffect(() => {
    if (!expiry) return;
    const timer = setTimeout(() => lock(onChallan), Math.max(0, expiry - Date.now()));
    return () => clearTimeout(timer);
  }, [expiry, onChallan, lock]);
  useEffect(() => {
    const onLocked = () => lock(onChallan);
    window.addEventListener("performa:locked", onLocked);
    return () => window.removeEventListener("performa:locked", onLocked);
  }, [lock, onChallan]);

  const showSettings = async () => {
    setPassword(""); setConfirm(""); setError(""); setNotice(""); setMode("loading");
    const version = ++requestVersion.current;
    try {
      const data = await api("/challan-access/settings", { cache: "no-store" });
      if (version !== requestVersion.current) return;
      setSettings(data); setKeys(["", ""]);
      setMode(data.available === false ? "unavailable" : data.configured ? "reset" : "setup");
    } catch (e) { if (version === requestVersion.current) { setError(e.message); setMode("unavailable"); } }
  };
  useEffect(() => {
    if (!allowed) return;
    const down = e => {
      if (e.repeat || e.defaultPrevented || e.isComposing || mode) return;
      const k = normalizeKey(e.key); pressed.current.add(k);
      if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && k === "m") {
        e.preventDefault(); e.stopPropagation(); pressed.current.clear(); showSettings(); return;
      }
      const shortcut = settings?.available && settings?.configured ? settings.shortcut : [];
      if (!Array.isArray(shortcut) || shortcut.length !== 2) return;
      const held = new Set(pressed.current);
      for (const [name, active] of [["control", e.ctrlKey], ["shift", e.shiftKey], ["alt", e.altKey], ["meta", e.metaKey]]) {
        if (active) held.add(name); else held.delete(name);
      }
      if (!shortcut.includes(k) || !shortcut.every(key => held.has(key)) || held.size !== 2) return;
      if (editable(e.target) && !shortcut.some(key => ["control", "alt", "meta"].includes(key))) return;
      e.preventDefault(); e.stopPropagation(); pressed.current.clear();
      if (unlocked) { navigate(`${SALES}?invoiceType=CHALLAN`); return; }
      setError(""); setNotice(""); setPassword(""); setConfirm("");
      navigate(SALES); setMode("unlock");
    };
    const up = e => pressed.current.delete(normalizeKey(e.key));
    const blur = () => pressed.current.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); pressed.current.clear(); };
  }, [allowed, settings, mode, navigate, unlocked]);

  const dismiss = () => { requestVersion.current++; setMode(""); setPassword(""); setConfirm(""); setBusy(false); };
  const submit = async e => {
    e.preventDefault(); setError(""); setNotice("");
    if (busy) return;
    if (mode === "setup" && (!validPassword(password) || password !== confirm || !keys[0] || !keys[1])) { setError("Select both keys and enter matching passwords (minimum 8 characters, maximum 72 UTF-8 bytes)."); return; }
    const version = ++requestVersion.current;
    setBusy(true);
    try {
      if (mode === "setup") {
        const result = await post("setup", { shortcut: keys, email: settings.email, password });
        if (version !== requestVersion.current) return;
        setSettings(result); setMode("reset"); setNotice("Shortcut saved permanently. Use it to open Challan.");
      } else if (mode === "unlock") {
        const result = await post("unlock", { password });
        if (version !== requestVersion.current || token() !== loginToken) {
          if (result.accessToken && token() === loginToken) post("lock", {}, { headers: { "X-Challan-Access": result.accessToken } }).catch(() => {});
          return;
        }
        setPerformaGrant(result.accessToken, result.expiresAt, loginToken); setExpiry(Date.parse(result.expiresAt));
        setMode(""); navigate(`${SALES}?invoiceType=CHALLAN`, { replace: true });
      } else if (mode === "reset") {
        await post("request-reset", {});
        if (version === requestVersion.current) setNotice("Password reset link sent to your registered email.");
      }
    } catch (e) { if (version === requestVersion.current) setError(e.message); }
    finally { if (version === requestVersion.current) { setBusy(false); setPassword(""); setConfirm(""); } }
  };
  const capture = (e, index) => {
    e.preventDefault(); e.stopPropagation();
    if (e.repeat || e.isComposing) return;
    const k = normalizeKey(e.key);
    setKeys(old => old.map((key, i) => i === index ? k : key));
  };
  return <Context.Provider value={{ unlocked, close: (type) => lock(true, type) }}>
    {children}
    {allowed && mode && <div className="performaOverlay" onMouseDown={e => { if (e.target === e.currentTarget && !busy) dismiss(); }}>
      <form className="performaDialog" role="dialog" aria-modal="true" aria-labelledby="performaDialogTitle" onSubmit={submit} onKeyDown={e => { if (e.key === "Escape" && !busy) dismiss(); }}>
        <div className="performaTitle"><h2 id="performaDialogTitle">{mode === "unlock" ? "UNLOCK CHALLAN" : "CHALLAN ACCESS SETTINGS"}</h2><button type="button" aria-label="Close dialog" onClick={dismiss} disabled={busy}>×</button></div>
        {mode === "loading" && <p>LOADING SETTINGS...</p>}
        {mode === "setup" && <>
          <p>SELECT TWO KEYS. CLICK EACH BOX AND PRESS THE REQUIRED KEY. CTRL + M IS RESERVED FOR SETTINGS. THE SHORTCUT CANNOT BE CHANGED AFTER SAVING.</p>
          <div className="performaKeys">{keys.map((key, i) => <label key={i}>KEY {i+1}<input readOnly value={key ? pretty(key) : ""} placeholder="PRESS KEY" onKeyDown={e => capture(e, i)} /></label>)}</div>
          <label>REGISTERED SUPERADMIN EMAIL<input type="email" readOnly value={settings?.email || ""} /></label>
          <label>CREATE CHALLAN PASSWORD<input type="password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <label>CONFIRM PASSWORD<input type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? "SAVING..." : "SAVE SHORTCUT & PASSWORD"}</button>
        </>}
        {mode === "unlock" && <>
          <label>ENTER CHALLAN PASSWORD<input autoFocus type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? "VERIFYING..." : "UNLOCK"}</button>
        </>}
        {mode === "reset" && <><p>YOUR SHORTCUT IS ALREADY CONFIGURED. ONLY YOUR PASSWORD CAN BE RESET.</p><label>REGISTERED EMAIL<input readOnly type="email" value={settings?.email || ""}/></label><button className="btn primary" type="submit" disabled={busy}>{busy ? "SENDING..." : "RESET PASSWORD BY EMAIL"}</button></>}
        {mode === "unavailable" && !error && <p>CHALLAN ACCESS IS CONFIGURED BY ANOTHER SUPERADMIN.</p>}
        {error && <p role="alert" className="performaError">{error}</p>}
        {notice && <p role="status" className="performaNotice">{notice}</p>}
      </form>
    </div>}
  </Context.Provider>;
}
