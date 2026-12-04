import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CloudCog,
  CalendarDays,
  KeyRound,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ReceiptIndianRupee,
  Save,
  ShieldCheck,
  UserRound,
  UploadCloud,
  WalletCards,
  X,
} from "lucide-react";
import { api, getUser, updateSessionUser } from "../lib/api.js";
import { saveWithGstTenantDecision } from "../lib/gstTenantMigration.js";
import { useGstTenantMigrationDialog } from "../components/GstTenantMigrationDialog.jsx";
import GstFetchButton from "../components/GstFetchButton.jsx";
import {profileEditPayload,withInvoiceAsset} from "../lib/companyInvoiceAssets.js";
import {usePrivateImagePreview} from "../lib/usePrivateImagePreview.js";
import { bankDetailsFromIfsc, fetchGstCompany, fetchIfscCompany, fetchPincodeCompany, gstCompanyFields, pincodeCompanyFields } from "../lib/companyLookup.js";
import "../profile-bank.css";

const emptyPassword = { currentPassword: "", newPassword: "", confirmPassword: "" };

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

export default function SuperadminProfilePage() {
  const navigate = useNavigate();
  const sessionUser = getUser();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState(emptyPassword);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const {url:logoPreview,error:logoPreviewError,retry:retryLogoPreview}=usePrivateImagePreview(data?.company?.logoFileId);
  const {url:signaturePreview,error:signaturePreviewError,retry:retrySignaturePreview}=usePrivateImagePreview(data?.company?.signatureFileId);
  const [assetBusy, setAssetBusy] = useState("");
  const [gstLoading, setGstLoading] = useState(false);
  const [pinLoading, setPinLoading] = useState(false);
  const [ifscLoading, setIfscLoading] = useState(false);
  const [mailAppPassword, setMailAppPassword] = useState("");
  const [mailBusy, setMailBusy] = useState(false);
  const [mailAdvancedOpen, setMailAdvancedOpen] = useState(false);
  const [mailAdvanced, setMailAdvanced] = useState({ smtpHost: "", smtpPort: 587, smtpSecure: false });
  const { askGstTenantMigration, gstTenantMigrationDialog } = useGstTenantMigrationDialog();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api("/profile");
      setData(result);
      const company = result.company || {};
      const detection=result.financialYearDiscovery||{};
      const savedYears=Array.isArray(company.financialYears)?company.financialYears:[];
      const allYears=[...new Set([...savedYears,...(detection.discovered||[])])].filter(Boolean).sort();
      const firstExisting=company.firstFinancialYear||allYears[0]||company.financialYear||'';
      const user = result.user || {};
      setForm({
        gstin: company.gstin || user.tenantKey || "",
        name: user.name || "",
        email: user.email || "",
        mobile: user.mobile || company.mobile || "",
        companyName: company.companyName || "",
        tradeName: company.tradeName || "",
        registeredAddress: company.registeredAddress || "",
        pincode: company.pincode || "",
        area: company.area || "",
        city: company.city || "",
        district: company.district || "",
        state: company.state || "",
        bankDetails: company.bankDetails || {},
        gstVerified: Boolean(company.gstVerification?.verified),
        gstSource: company.gstVerification?.source || "",
        gstStatus: company.gstVerification?.status || "",
        gstTaxpayerType: company.gstVerification?.taxpayerType || "",
        gstConstitution: company.gstVerification?.constitution || "",
        financialYear: company.financialYear || "",
        financialYears: allYears,
        firstFinancialYear: firstExisting,
        firstCashFinancialYear: allYears[0] || company.firstCashFinancialYear || firstExisting || '',
        firstCashOpeningBalance: company.firstCashOpeningBalance ?? 0,
        salesInvoicePrefix: company.salesInvoicePrefix || "",
        salesInvoiceSuffix: company.salesInvoiceSuffix || "",
        salesInvoiceStartingNumber: Number(company.salesInvoiceStartingNumber || 1),
        logoFileId: company.logoFileId || "",
        signatureFileId: company.signatureFileId || "",
        invoiceTerms: company.invoiceTerms || "GOODS ONCE SOLD CANNOT BE TAKEN BACK, TRANSPORTATION RISK AT BUYER SIDE",
        gpayNumber: company.gpayNumber || "",
        chequeBounceCharge: Number(company.chequeBounceCharge || 0),
        stockOverdueDays: Number(company.stockOverdueDays || 60),
        deadStockDays: Number(company.deadStockDays || 180),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);


  const subscription = data?.subscription || {};
  const company = data?.company || {};
  const user = data?.user || sessionUser || {};
  const plan = data?.plan || {};
  const stakeholders = company?.stakeholders || [];
  const mail = data?.mail || {};

  const statusTone = useMemo(() => {
    const value = String(subscription.status || company.subscriptionStatus || "ACTIVE").toUpperCase();
    if (["EXPIRED", "DELETED", "SUSPENDED"].includes(value)) return "bad";
    if (value === "EXPIRING") return "warn";
    return "good";
  }, [subscription.status, company.subscriptionStatus]);

  const lookupGst = async (value) => {
    const gstin = String(value || "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0,15);
    if (gstin.length !== 15) return;
    setGstLoading(true);
    setError("");
    try {
      const taxpayer = await fetchGstCompany(gstin);
      const raw = taxpayer?.principalAddressRaw || {};
      const pin = String(raw.pncd || raw.pincode || "").replace(/\D/g, "").slice(0,6);
      setForm((current) => ({ ...gstCompanyFields(taxpayer, current), gstin }));
      if (pin.length === 6) await lookupPincode(pin);
    } catch (e) { setError(e.message); } finally { setGstLoading(false); }
  };

  const changeGstin = (raw) => {
    const gstin = String(raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0,15);
    setForm((current) => ({ ...current, gstin, gstVerified:false }));
  };

  const lookupPincode = async (value) => {
    const pincode = String(value || "").replace(/\D/g, "").slice(0,6);
    if (pincode.length !== 6) return;
    setPinLoading(true);
    try {
      const row = await fetchPincodeCompany(pincode);
      setForm((current) => pincodeCompanyFields(row, current));
    } catch (e) { setError(e.message); } finally { setPinLoading(false); }
  };

  const changePincode = (raw) => {
    const pincode = String(raw || "").replace(/\D/g, "").slice(0,6);
    setForm((current) => ({ ...current, pincode }));
    if (pincode.length === 6) lookupPincode(pincode);
  };

  const lookupIfsc = async (value) => {
    const ifsc = String(value || "").toUpperCase().replace(/\s+/g, "").slice(0,11);
    if (ifsc.length !== 11) return;
    setIfscLoading(true);
    try {
      const row = await fetchIfscCompany(ifsc);
      setForm((current) => ({ ...current, bankDetails:bankDetailsFromIfsc(row, current.bankDetails||{}) }));
    } catch (e) { setError(e.message); } finally { setIfscLoading(false); }
  };

  const changeIfsc = (raw) => {
    const ifsc = String(raw || "").toUpperCase().replace(/\s+/g, "").slice(0,11);
    setForm((current) => ({ ...current, bankDetails:{ ...(current.bankDetails||{}), ifsc } }));
    if (ifsc.length === 11) lookupIfsc(ifsc);
  };

  const saveProfile = async () => {
    setMessage("");
    setError("");
    const years = (form.financialYears || []).map(y => String(y || '').trim());
    if (!years.length || years.some(y => !/^(\d{4})-(\d{2})$/.test(y) || Number(y.slice(-2)) !== (Number(y.slice(0,4)) + 1) % 100)) {
      setError("Enter valid financial years in YYYY-YY format before saving.");
      return;
    }
    if (!years.includes(form.financialYear) || !years.includes(form.firstFinancialYear)) {
      setError("Choose Default FY and First FY from the enabled financial years.");
      return;
    }
    const removedYears = (company.financialYears || []).filter(y => !years.includes(y));
    if (removedYears.length && !window.confirm(`Remove ${removedYears.join(', ')} from this company? Only EMPTY financial-year databases can be deleted. Years with business records will be rejected, and eligible empty FY databases will be removed from MongoDB.`)) return;
    try {
      const saved = await saveWithGstTenantDecision({
        path: "/profile",
        method: "PUT",
        payload: {...profileEditPayload(form), financialYears: years},
        askDecision: askGstTenantMigration,
        currentGstin: company.gstin || user.tenantKey || "",
        currentTenantKey: company.tenantKey || user.tenantKey || "",
      });
      if (saved.cancelled) return;
      const result = saved.data;
      setData(result);
      setForm(current => ({ ...current,
        financialYears: result.company?.financialYears || years,
        firstFinancialYear: result.company?.firstFinancialYear || current.firstFinancialYear,
        firstCashFinancialYear: result.company?.firstCashFinancialYear || current.firstCashFinancialYear,
        financialYear: result.company?.financialYear || current.financialYear,
      }));
      updateSessionUser({
        ...result.user,
        tenantKey: result.newTenantKey || result.user?.tenantKey || result.company?.tenantKey,
        companyProfile: result.company,
        plan: result.plan,
      });
      setEditing(false);
      setMessage(
        result.tenantKeyChanged
          ? `GSTIN updated and all company data moved to tenant ${result.newTenantKey}.`
          : saved.migrateTenantData === false
            ? "GSTIN updated. Existing tenantKey and data location were kept unchanged."
            : "Profile updated successfully",
      );
    } catch (e) {
      setError(e.message);
    }
  };

  const changePassword = async () => {
    setMessage("");
    setError("");
    if (passwordForm.newPassword.length < 8) {
      setError("New password must be at least 8 characters");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError("New password and confirmation do not match");
      return;
    }
    try {
      await api("/profile/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      setPasswordOpen(false);
      setPasswordForm(emptyPassword);
      setMessage("Password changed successfully");
    } catch (e) {
      setError(e.message);
    }
  };

  const saveMailAppPassword = async () => {
    setMessage("");
    setError("");
    if (!mailAppPassword.trim()) {
      setError("Enter the App Password generated by your email provider");
      return;
    }
    setMailBusy(true);
    try {
      const result = await api("/profile/mail-app-password", {
        method: "POST",
        body: JSON.stringify({
          appPassword: mailAppPassword,
          ...(mailAdvancedOpen ? mailAdvanced : {}),
        }),
      });
      setData(result);
      setMailAppPassword("");
      setMessage(`Email connected. Invoice mail will be sent from ${result?.mail?.email || user.email || "the Superadmin email"}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setMailBusy(false);
    }
  };

  const removeMailAppPassword = async () => {
    if (!window.confirm("Remove the saved App Password and disconnect SMTP email?")) return;
    setMessage("");
    setError("");
    setMailBusy(true);
    try {
      const result = await api("/profile/mail-app-password", { method: "DELETE" });
      setData(result);
      setMailAppPassword("");
      setMessage("App Password removed. OAuth email, if configured separately, is not deleted by this action.");
    } catch (e) {
      setError(e.message);
    } finally {
      setMailBusy(false);
    }
  };

  const applyInvoiceAsset = (field, result) => {
    setData(current=>({...current,company:withInvoiceAsset(current?.company || {},field,result.company)}));
    setForm(current=>withInvoiceAsset(current,field,result.company));
    updateSessionUser({
      companyProfile:withInvoiceAsset(getUser()?.companyProfile || {},field,result.company),
    });
  };

  const uploadInvoiceAsset = async (file, field) => {
    if (!file) return;
    setMessage("");
    setError("");
    setAssetBusy(field);
    try {
      if (!String(file.type || "").startsWith("image/")) {
        throw new Error("Please upload an image file");
      }
      if (Number(file.size || 0) > 5 * 1024 * 1024) {
        throw new Error("Image must be 5 MB or smaller");
      }

      const fd = new FormData();
      fd.append("file", file);
      fd.append("field", field);
      const result = await api("/profile/invoice-assets", { method: "POST", body: fd });
      applyInvoiceAsset(field, result);
      setMessage(
        field === "logoFileId"
          ? "Company logo uploaded and saved. It will now appear on invoices."
          : "Authorized signature uploaded and saved. It will now appear on invoices.",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setAssetBusy("");
    }
  };

  const removeInvoiceAsset = async (field) => {
    setMessage("");
    setError("");
    setAssetBusy(field);
    try {
      const result = await api("/profile/invoice-assets", {method:"PATCH",body:JSON.stringify({field,remove:true})});
      applyInvoiceAsset(field, result);
      setMessage(field === "logoFileId" ? "Company logo removed from invoice settings." : "Authorized signature removed from invoice settings.");
    } catch (e) {
      setError(e.message);
    } finally {
      setAssetBusy("");
    }
  };

  const updateYear = (index, value) => {
    const years = [...(form.financialYears || [])];
    const previous = years[index];
    years[index] = value;
    setForm({ ...form, financialYears: years,
      financialYear: form.financialYear === previous ? value : form.financialYear,
      firstFinancialYear: form.firstFinancialYear === previous ? value : form.firstFinancialYear,
      firstCashFinancialYear: form.firstCashFinancialYear === previous && !Number(form.firstCashOpeningBalance || 0) ? value : form.firstCashFinancialYear,
    });
  };

  const addYear = () => setForm({ ...form, financialYears: [...(form.financialYears || []), ""] });
  const removeYear = (index) => {
    const years = (form.financialYears || []).filter((_, i) => i !== index);
    const first = years.includes(form.firstFinancialYear) ? form.firstFinancialYear : years[0] || "";
    setForm({ ...form, financialYears: years,
      financialYear: years.includes(form.financialYear) ? form.financialYear : years[0] || "",
      firstFinancialYear: first,
      firstCashFinancialYear: years.includes(form.firstCashFinancialYear) ? form.firstCashFinancialYear :
        Number(form.firstCashOpeningBalance || 0) === 0 ? first : form.firstCashFinancialYear,
    });
  };

  if (loading) return <section className="panel profileLoading">Loading Superadmin profile…</section>;

  return (
    <>
      <div className="profileTopActions">
        <div>
          <strong>{company.companyName || user.name}</strong>
          <span>Superadmin Profile & Company Subscription</span>
        </div>
        <div>
          <button className="btn ghost" onClick={() => navigate("/storage-settings")}><CloudCog size={15}/>Storage & Backup</button>
          <button className="btn ghost" onClick={() => setPasswordOpen(true)}><KeyRound size={15}/>Change Password</button>
          <button className="btn primary" onClick={() => setEditing(true)}><Pencil size={15}/>Edit Profile</button>
        </div>
      </div>

      {message && <div className="resultBanner good">{message}</div>}
      {error && <div className="resultBanner bad">{error}</div>}

      <section className="profileHero">
        <div className="profileAvatar"><UserRound size={28}/></div>
        <div className="profileIdentity">
          <h2>{user.name}</h2>
          <p>{user.email}</p>
          <div className="profilePills">
            <span>SUPERADMIN</span>
            <span>{company.companyType || "COMPANY"}</span>
            <span className={statusTone}>{subscription.status || "ACTIVE"}</span>
          </div>
        </div>
        <div className="profileTenant">
          <small>Tenant ID</small>
          <strong>{user.tenantId || company._id || "—"}</strong>
          <small>Tenant Key</small>
          <strong>{user.tenantKey || company.tenantKey || "—"}</strong>
        </div>
      </section>

      <div className="profileMetricGrid">
        <div><CalendarDays/><span>Days Left<strong>{subscription.daysLeft ?? "—"}</strong></span></div>
        <div><WalletCards/><span>Plan<strong>{plan.name || company.planCode || "—"}</strong></span></div>
        <div><CalendarDays/><span>Renewal<strong>{fmtDate(subscription.renewalDate)}</strong></span></div>
        <div><ShieldCheck/><span>Payment<strong>{company.paymentStatus || "—"}</strong></span></div>
        <div><Building2/><span>Branches<strong>{company.branchCount || 1}</strong></span></div>
      </div>

      <div className="profileContentGrid">
        <section className="panel profileCard">
          <h3><UserRound size={16}/>Superadmin Details</h3>
          <div className="profileInfoList">
            <div><span>Name</span><strong>{user.name || "—"}</strong></div>
            <div><span>Email</span><strong>{user.email || "—"}</strong></div>
            <div><span>Mobile</span><strong>{user.mobile || company.mobile || "—"}</strong></div>
            <div><span>Last Login</span><strong>{fmtDate(user.lastLoginAt)}</strong></div>
            <div><span>Login Count</span><strong>{user.loginCount || 0}</strong></div>
          </div>
        </section>

        <section className="panel profileCard">
          <h3><Building2 size={16}/>Company Identity</h3>
          <div className="profileInfoList">
            <div><span>Company</span><strong>{company.companyName || "—"}</strong></div>
            <div><span>Trade Name</span><strong>{company.tradeName || "—"}</strong></div>
            <div><span>GSTIN</span><strong>{company.gstin || "—"}</strong></div>
            <div><span>PAN</span><strong>{company.pan || "—"}</strong></div>
            <div><span>Company Type</span><strong>{company.companyType || "—"}</strong></div>
          </div>
        </section>

        <section className="panel profileCard">
          <h3><MapPin size={16}/>Registered Address</h3>
          <div className="profileInfoList">
            <div><span>Address</span><strong>{company.registeredAddress || "—"}</strong></div>
            <div><span>Pincode</span><strong>{company.pincode || "—"}</strong></div>
            <div><span>City</span><strong>{company.city || "—"}</strong></div>
            <div><span>State</span><strong>{company.state || "—"}</strong></div>
          </div>
        </section>

        <section className="panel profileCard">
          <h3><WalletCards size={16}/>Subscription</h3>
          <div className="profileInfoList">
            <div><span>Plan</span><strong>{plan.name || company.planCode || "—"}</strong></div>
            <div><span>Group</span><strong>{data?.group?.name || company.planGroupCode || "—"}</strong></div>
            <div><span>Billing</span><strong>{subscription.billingCycle || company.billingCycle || "—"}</strong></div>
            <div><span>Start</span><strong>{fmtDate(subscription.startAt)}</strong></div>
            <div><span>End</span><strong>{fmtDate(subscription.endAt)}</strong></div>
            <div><span>Monthly / Yearly</span><strong>{money(subscription.billingCycle === "MONTHLY" ? plan.monthlyAmount : plan.yearlyAmount)}</strong></div>
          </div>
        </section>

        <section className="panel profileCard profileWide">
          <h3><Mail size={16}/>Invoice Email / App Password</h3>
          <p style={{margin:"0 0 14px", color:"var(--muted, #667085)", fontSize:13}}>Use the Superadmin email for invoice delivery. For Gmail/Google Workspace, Outlook/Microsoft 365, Yahoo and iCloud, enter the provider-generated App Password below. It is encrypted on the backend and is never shown again.</p>
          <div style={{display:"grid", gridTemplateColumns:"minmax(220px,1fr) minmax(240px,1fr) auto", gap:12, alignItems:"end"}}>
            <label><span>Sender Email</span><input value={user.email || ""} readOnly /></label>
            <label><span>App Password</span><input type="password" autoComplete="new-password" value={mailAppPassword} onChange={e=>setMailAppPassword(e.target.value)} placeholder={mail.hasAppPassword ? "Saved • enter new code to replace" : "Enter provider App Password"}/></label>
            <button type="button" className="btn primary" disabled={mailBusy || !mailAppPassword.trim()} onClick={saveMailAppPassword}>{mailBusy ? "Checking..." : mail.hasAppPassword ? "Replace App Password" : "Save App Password"}</button>
          </div>
          <div style={{display:"flex", gap:10, alignItems:"center", flexWrap:"wrap", marginTop:12}}>
            <span className={mail.connected ? "statusBadge good" : "statusBadge warn"}>{mail.connected ? "EMAIL CONNECTED" : "EMAIL NOT CONNECTED"}</span>
            {mail.email && <span style={{fontSize:13}}>Sender: <b>{mail.email}</b></span>}
            {mail.smtpHost && <span style={{fontSize:13}}>SMTP: <b>{mail.smtpHost}:{mail.smtpPort || ""}</b></span>}
            {mail.hasAppPassword && <button type="button" className="btn ghost" disabled={mailBusy} onClick={removeMailAppPassword}>Remove App Password</button>}
            <button type="button" className="btn ghost" onClick={()=>setMailAdvancedOpen(v=>!v)}>{mailAdvancedOpen ? "Hide Advanced SMTP" : "Advanced SMTP"}</button>
          </div>
          {mail.lastError && <div className="resultBanner bad" style={{marginTop:12}}>Last email error: {mail.lastError}</div>}
          {mailAdvancedOpen && <div className="formGrid compactGrid" style={{marginTop:12}}>
            <label>SMTP Host<input value={mailAdvanced.smtpHost} onChange={e=>setMailAdvanced({...mailAdvanced,smtpHost:e.target.value})} placeholder="Only for custom email providers"/></label>
            <label>SMTP Port<input type="number" value={mailAdvanced.smtpPort} onChange={e=>setMailAdvanced({...mailAdvanced,smtpPort:Number(e.target.value)})}/></label>
            <label style={{display:"flex", alignItems:"center", gap:8, paddingTop:24}}><input type="checkbox" checked={mailAdvanced.smtpSecure} onChange={e=>setMailAdvanced({...mailAdvanced,smtpSecure:e.target.checked})}/> Secure SMTP / SSL</label>
          </div>}
        </section>

        <section className="panel profileCard profileWide">
          <h3><CalendarDays size={16}/>Financial Years</h3>
          <div className="profileYearChips">
            {(company.financialYears || []).map((year) => <span key={year} className={year === company.financialYear ? "active" : ""}>{year}{year === company.financialYear ? " • Default" : ""}</span>)}
            {!company.financialYears?.length && <span>{company.financialYear || "No FY configured"}</span>}
          </div>
        </section>

        <section className="panel profileCard profileWide">
          <div className="profileInfoList profileInvoiceSeries">
            <div><span>First FY (Company)</span><strong>{company.firstFinancialYear||[...(company.financialYears||[])].sort()[0]||"—"}</strong></div>
            <div><span>Cash Opening FY</span><strong>{company.firstCashFinancialYear||"—"}</strong></div>
            <div><span>Cash Opening Balance</span><strong>₹{Number(company.firstCashOpeningBalance||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</strong></div>
            <div><span>Cheque Bounce Charge</span><strong>₹{Number(company.chequeBounceCharge||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div>
          </div>
        </section>

        <section className="panel profileCard profileWide">
          <h3><CalendarDays size={16}/>Stock Age Rules</h3>
          <div className="profileInfoList profileInvoiceSeries">
            <div><span>Overdue Days</span><strong>{Number(company.stockOverdueDays || 60)} DAYS</strong></div>
            <div><span>Dead Stock Days</span><strong>{Number(company.deadStockDays || 180)} DAYS</strong></div>
          </div>
        </section>

        <section className="panel profileCard profileWide">
          <h3><ReceiptIndianRupee size={16}/>Sales Invoice Numbering</h3>
          <div className="profileInfoList profileInvoiceSeries">
            <div><span>Prefix</span><strong>{company.salesInvoicePrefix || "—"}</strong></div>
            <div><span>Starting Number</span><strong>{Number(company.salesInvoiceStartingNumber || 1)}</strong></div>
            <div><span>Suffix</span><strong>{company.salesInvoiceSuffix || "—"}</strong></div>
            <div><span>Next Number</span><strong>{Number(company.salesInvoiceNextNumber || company.salesInvoiceStartingNumber || 1)}</strong></div>
            <div><span>Example</span><strong>{[company.salesInvoicePrefix, String(company.salesInvoiceNextNumber || company.salesInvoiceStartingNumber || 1), company.salesInvoiceSuffix].filter(Boolean).join("-") || "Configure invoice series"}</strong></div>
          </div>
        </section>

        <section className="panel profileCard profileWide">
          <h3><ReceiptIndianRupee size={16}/>Invoice Print Template</h3>
          <p style={{margin:"0 0 14px", color:"var(--muted, #667085)", fontSize:13}}>Upload once to save the company logo and authorized signature in the database. They stay saved across sign-ins and server restarts and are used automatically on invoices until you replace or remove them.</p>

          <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))", gap:14, marginBottom:16}}>
            <div style={{border:"1px solid var(--line, #e4e7ec)", borderRadius:12, padding:14}}>
              <div style={{display:"flex", justifyContent:"space-between", gap:12, alignItems:"center", marginBottom:10}}>
                <div><strong>Company Logo</strong><div style={{fontSize:12, color:"var(--muted, #667085)", marginTop:3}}>PNG/JPG/WebP • Max 5 MB</div></div>
                <span className={company.logoFileId && !logoPreviewError ? "statusBadge good" : "statusBadge warn"}>{logoPreviewError ? "IMAGE UNAVAILABLE" : company.logoFileId ? "UPLOADED" : "NOT UPLOADED"}</span>
              </div>
              <div style={{height:100, border:"1px dashed var(--line, #d0d5dd)", borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center", background:"var(--soft, #f8fafc)", marginBottom:12, overflow:"hidden"}}>
                {logoPreview ? <img src={logoPreview} alt="Company logo preview" style={{maxWidth:"100%", maxHeight:"92px", objectFit:"contain"}}/> : <span style={{fontSize:12, color:"var(--muted, #667085)"}}>Logo preview</span>}
              </div>
              {logoPreviewError && <div role="alert" className="resultBanner bad">{logoPreviewError}<button type="button" className="btn ghost" onClick={retryLogoPreview}>Retry preview</button></div>}
              <div style={{display:"flex", gap:8, flexWrap:"wrap"}}>
                <label className="btn primary" style={{cursor:assetBusy === "logoFileId" ? "wait" : "pointer", margin:0}}>
                  <UploadCloud size={14}/>{assetBusy === "logoFileId" ? "Uploading..." : company.logoFileId ? "Replace Logo" : "Upload Logo"}
                  <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={!!assetBusy} onChange={e=>{const file=e.target.files?.[0]; e.target.value=""; uploadInvoiceAsset(file,"logoFileId");}}/>
                </label>
                {company.logoFileId && <button type="button" className="btn ghost" disabled={!!assetBusy} onClick={()=>removeInvoiceAsset("logoFileId")}><X size={14}/>Remove</button>}
              </div>
            </div>

            <div style={{border:"1px solid var(--line, #e4e7ec)", borderRadius:12, padding:14}}>
              <div style={{display:"flex", justifyContent:"space-between", gap:12, alignItems:"center", marginBottom:10}}>
                <div><strong>Authorized Signature</strong><div style={{fontSize:12, color:"var(--muted, #667085)", marginTop:3}}>Transparent PNG preferred • Max 5 MB</div></div>
                <span className={company.signatureFileId && !signaturePreviewError ? "statusBadge good" : "statusBadge warn"}>{signaturePreviewError ? "IMAGE UNAVAILABLE" : company.signatureFileId ? "UPLOADED" : "NOT UPLOADED"}</span>
              </div>
              <div style={{height:100, border:"1px dashed var(--line, #d0d5dd)", borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center", background:"var(--soft, #f8fafc)", marginBottom:12, overflow:"hidden"}}>
                {signaturePreview ? <img src={signaturePreview} alt="Authorized signature preview" style={{maxWidth:"100%", maxHeight:"92px", objectFit:"contain"}}/> : <span style={{fontSize:12, color:"var(--muted, #667085)"}}>Signature preview</span>}
              </div>
              {signaturePreviewError && <div role="alert" className="resultBanner bad">{signaturePreviewError}<button type="button" className="btn ghost" onClick={retrySignaturePreview}>Retry preview</button></div>}
              <div style={{display:"flex", gap:8, flexWrap:"wrap"}}>
                <label className="btn primary" style={{cursor:assetBusy === "signatureFileId" ? "wait" : "pointer", margin:0}}>
                  <UploadCloud size={14}/>{assetBusy === "signatureFileId" ? "Uploading..." : company.signatureFileId ? "Replace Signature" : "Upload Signature"}
                  <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={!!assetBusy} onChange={e=>{const file=e.target.files?.[0]; e.target.value=""; uploadInvoiceAsset(file,"signatureFileId");}}/>
                </label>
                {company.signatureFileId && <button type="button" className="btn ghost" disabled={!!assetBusy} onClick={()=>removeInvoiceAsset("signatureFileId")}><X size={14}/>Remove</button>}
              </div>
            </div>
          </div>

          <div className="profileInfoList profileInvoiceSeries">
            <div><span>GPay / PhonePe No.</span><strong>{company.gpayNumber || company.mobile || "—"}</strong></div>
            <div><span>Payment QR</span><strong>Dynamic from Primary Bank UPI</strong></div>
            <div><span>GST e-Invoice</span><strong>IRN / Ack / IRP QR Ready</strong></div>
            <div><span>Rupio Footer</span><strong>Generated automatically</strong></div>
            <div><span>Template</span><strong>MASTER INVOICE TEMPLATE</strong></div>
          </div>
        </section>

        <section className="panel profileCard profileWide">
          <h3><UserRound size={16}/>Stakeholders</h3>
          <div className="profileStakeholders">
            {stakeholders.length ? stakeholders.map((item) => (
              <article key={item.stakeholderId || item.name}>
                <div className="profileStakeholderAvatar">{String(item.name || "S").slice(0,1).toUpperCase()}</div>
                <div><strong>{item.name}</strong><span>{item.roleType}</span></div>
                <div><span>PAN</span><strong>{item.pan || "—"}</strong></div>
                <div><span>Mobile</span><strong>{item.mobile || "—"}</strong></div>
                <div><span>Ownership</span><strong>{Number(item.ownershipPct || 0)}%</strong></div>
              </article>
            )) : <div className="empty">No stakeholders recorded.</div>}
          </div>
        </section>
      </div>

      {editing && (
        <div className="modalOverlay">
          <section className="panel modalPanel wideModal profileModal">
            <div className="formTitle"><div><h3>Edit Superadmin Profile</h3><span>GSTIN, PAN and legal constitution remain protected.</span></div><button className="iconBtn" onClick={() => setEditing(false)}><X/></button></div>
            <div className="formGrid compactGrid">
              <label className="gstNumberField">GSTIN<div className="gstInputRow gstNumberRow"><input value={form.gstin || ""} disabled={gstLoading} onChange={e=>changeGstin(e.target.value)} maxLength={15}/><GstFetchButton gstin={form.gstin} busy={gstLoading} onFetch={lookupGst}/></div><small>Fetch GST Details saves the latest details to the Global Customer Registry. If GSTIN changes, you will choose whether all company data should move to the new GST tenantKey when saving the profile.</small></label>
              <label>Name<input value={form.name || ""} onChange={e => setForm({...form,name:e.target.value})}/></label>
              <label>Email<input type="email" value={form.email || ""} onChange={e => setForm({...form,email:e.target.value})}/></label>
              <label>Mobile<input value={form.mobile || ""} onChange={e => setForm({...form,mobile:e.target.value})}/></label>
              <label>Company Name<input value={form.companyName || ""} onChange={e => setForm({...form,companyName:e.target.value})}/></label>
              <label>Trade Name<input value={form.tradeName || ""} onChange={e => setForm({...form,tradeName:e.target.value})}/></label>
              <label>Pincode<div className="lookupSelectRow"><input value={form.pincode || ""} onChange={e=>changePincode(e.target.value)} maxLength={6}/>{pinLoading&&<span>Fetching…</span>}</div></label>
              <label>Area<input value={form.area || ""} onChange={e=>setForm({...form,area:e.target.value})}/></label>
              <label>City<input value={form.city || ""} onChange={e=>setForm({...form,city:e.target.value})}/></label>
              <label>District<input value={form.district || ""} onChange={e=>setForm({...form,district:e.target.value})}/></label>
              <label>State<input value={form.state || ""} onChange={e=>setForm({...form,state:e.target.value})}/></label>
              <label>IFSC<div className="lookupSelectRow"><input value={form.bankDetails?.ifsc||""} onChange={e=>changeIfsc(e.target.value)} maxLength={11}/>{ifscLoading&&<span>Fetching…</span>}</div></label>
              <label>Bank<input value={form.bankDetails?.bankName||""} readOnly/></label>
              <label>Branch<input value={form.bankDetails?.branchName||""} readOnly/></label>
              <label>Bank City<input value={form.bankDetails?.city||""} readOnly/></label>
              <label>Bank State<input value={form.bankDetails?.state||""} readOnly/></label>
              <label>Branch Area<input value={form.bankDetails?.branchArea||""} readOnly/></label>
              <label>STD Code<input value={form.bankDetails?.stdCode||""} readOnly/></label>
              <label>Phone<input value={form.bankDetails?.phone||""} readOnly/></label>
              <label>Contact<input value={form.bankDetails?.contactNo||""} readOnly/></label>
              <label className="wideField">Bank Address<input value={form.bankDetails?.bankAddress||""} readOnly/></label>
              <label>Sales Invoice Prefix<input value={form.salesInvoicePrefix || ""} onChange={e => setForm({...form,salesInvoicePrefix:e.target.value})} placeholder="e.g. EKO"/></label>
              <label>Sales Invoice Starting Number<input type="number" min="1" value={form.salesInvoiceStartingNumber || 1} onChange={e => setForm({...form,salesInvoiceStartingNumber:Number(e.target.value)})}/></label>
              <label>Sales Invoice Suffix<input value={form.salesInvoiceSuffix || ""} onChange={e => setForm({...form,salesInvoiceSuffix:e.target.value})} placeholder="e.g. 26-27"/></label>
              <label>GPay / PhonePe No.<input value={form.gpayNumber || ""} onChange={e => setForm({...form,gpayNumber:e.target.value})} placeholder="Payment mobile number"/></label>
              <label>Cheque Bounce Charge (₹)<input type="number" min="0" max="100000" step="0.01" value={form.chequeBounceCharge ?? 0} onChange={e => setForm({...form,chequeBounceCharge:e.target.value})}/><small>Charged to the customer only after the bank confirms that a cheque is bounced and Accounts posts the bounce entry.</small></label>
              <label>Overdue Days<input type="number" min="1" max="3650" value={form.stockOverdueDays || 60} onChange={e => setForm({...form,stockOverdueDays:Number(e.target.value)})}/><small>Products with no purchase or sale for this many days appear in OVERDUE.</small></label>
              <label>Dead Stock Days<input type="number" min="1" max="3650" value={form.deadStockDays || 180} onChange={e => setForm({...form,deadStockDays:Number(e.target.value)})}/><small>Products with no purchase or sale for this many days appear in DEAD STOCK.</small></label>
              <label>Company Logo<div className="lookupSelectRow"><input value={form.logoFileId || ""} readOnly placeholder="Not uploaded"/><label className="btn ghost" style={{cursor:"pointer"}}><UploadCloud size={14}/>Upload<input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={!!assetBusy} onChange={e=>uploadInvoiceAsset(e.target.files?.[0],"logoFileId")}/></label></div></label>
              <label>Authorized Signature<div className="lookupSelectRow"><input value={form.signatureFileId || ""} readOnly placeholder="Not uploaded"/><label className="btn ghost" style={{cursor:"pointer"}}><UploadCloud size={14}/>Upload<input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={!!assetBusy} onChange={e=>uploadInvoiceAsset(e.target.files?.[0],"signatureFileId")}/></label></div></label>
              <label className="wideField">Registered Address<textarea value={form.registeredAddress || ""} onChange={e => setForm({...form,registeredAddress:e.target.value})}/></label>
              <label className="wideField">Invoice Terms & Conditions<textarea value={form.invoiceTerms || ""} onChange={e => setForm({...form,invoiceTerms:e.target.value})}/></label>
            </div>
            <div className="formGrid compactGrid">
              <label>Cash Opening Financial Year
                <select value={form.firstCashFinancialYear||""} onChange={e=>setForm({...form,firstCashFinancialYear:e.target.value})}>
                  {[...new Set([...(form.financialYears||[]),form.firstCashFinancialYear].filter(Boolean))].sort().map(y=><option key={y} value={y}>{y}</option>)}
                </select>
                <small>Set opening cash in the earliest company financial year, including discovered historical records. Later years carry forward the previous closing cash.</small>
              </label>
              <label>First-Year Cash Opening Balance (₹)<input type="number" step="0.01" value={form.firstCashOpeningBalance??0} onChange={e=>setForm({...form,firstCashOpeningBalance:e.target.value})}/></label>
            </div>
            <div className="profileFyEditor">
              <div className="sectionHeader"><h3>Financial Years</h3><button className="btn ghost" onClick={addYear}>Add Year</button></div>
              <small>Tick First FY to make it the company's starting financial year. Only one First FY is allowed. An FY with recorded transactions or opening balances cannot be removed; an empty FY's MongoDB database is deleted after saving.</small>
              {(form.financialYears || []).map((year,index)=><div className="profileFyRow" key={`${index}-${year}`}>
                <input value={year} placeholder="2026-27" onChange={e=>updateYear(index,e.target.value)}/>
                <label><input type="radio" name="default-fy" checked={form.financialYear===year} onChange={()=>setForm({...form,financialYear:year})}/> Default</label>
                <label><input type="checkbox" checked={form.firstFinancialYear===year} onChange={e=>setForm({...form,firstFinancialYear:e.target.checked?year:""})}/> First FY</label>
                <button type="button" aria-label={`Remove ${year}`} onClick={()=>removeYear(index)}><X size={14}/></button>
              </div>)}
            </div>
            <div className="formActions"><button className="btn ghost" onClick={() => setEditing(false)}>Cancel</button><button className="btn primary" onClick={saveProfile}><Save size={15}/>Save Changes</button></div>
          </section>
        </div>
      )}

      {passwordOpen && (
        <div className="modalOverlay">
          <section className="panel modalPanel profilePasswordModal">
            <div className="formTitle"><div><h3>Change Password</h3><span>Use at least 8 characters.</span></div><button className="iconBtn" onClick={() => setPasswordOpen(false)}><X/></button></div>
            <div className="formGrid">
              <label>Current Password<input type="password" value={passwordForm.currentPassword} onChange={e=>setPasswordForm({...passwordForm,currentPassword:e.target.value})}/></label>
              <label>New Password<input type="password" value={passwordForm.newPassword} onChange={e=>setPasswordForm({...passwordForm,newPassword:e.target.value})}/></label>
              <label>Confirm New Password<input type="password" value={passwordForm.confirmPassword} onChange={e=>setPasswordForm({...passwordForm,confirmPassword:e.target.value})}/></label>
            </div>
            <div className="formActions"><button className="btn ghost" onClick={() => setPasswordOpen(false)}>Cancel</button><button className="btn primary" onClick={changePassword}><KeyRound size={15}/>Change Password</button></div>
          </section>
        </div>
      )}
      {gstTenantMigrationDialog}
    </>
  );
}
