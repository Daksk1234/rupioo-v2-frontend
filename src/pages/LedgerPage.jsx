import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshCw,
  Search,
} from "lucide-react";
import { api, apiBlob, getUser } from "../lib/api.js";
import { currentFinancialYear, financialYearOptions } from "../lib/financialYear.js";
import { accessForPath } from "../lib/permissionAccess.js";
import { monthBounds } from "../lib/periodFilters.js";

const money = (value) => Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateOnly = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString("en-GB");
};

const optionValue = (row) => `${row.entityType}|${row.entityId}`;
const parseOptionValue = (value) => {
  const [entityType, ...rest] = String(value || "").split("|");
  return { entityType, entityId: rest.join("|") };
};

const queryString = (params) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) query.set(key, value);
  });
  return query.toString();
};

const downloadBlob = async (path, fallbackName) => {
  const result = await apiBlob(path);
  const blob = result?.blob instanceof Blob ? result.blob : result;
  if (!(blob instanceof Blob)) throw new Error("Invalid file response");
  const disposition = String(result?.disposition || "");
  const match = disposition.match(/filename\*?=(?:UTF-8''|\")?([^\";]+)/i);
  const serverName = match ? decodeURIComponent(match[1].replace(/^\"|\"$/g, "")) : "";
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = serverName || fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export default function LedgerPage({ page, challan = false, onBack, onClose }) {
  const access = accessForPath(challan ? "/dms/sales-invoices" : (page?.path || "/dms/ledger"));
  const base = challan ? "/challans/ledger" : "/reports/ledger";
  const label = challan ? "Challan Ledger" : "Ledger";
  const generation = useRef(0);
  const [fy, setFy] = useState(currentFinancialYear());
  const [options, setOptions] = useState([]);
  const [optionSearch, setOptionSearch] = useState("");
  const [selectedValue, setSelectedValue] = useState("");
  const [filters, setFilters] = useState(() => monthBounds(currentFinancialYear(), "ALL"));
  const [ledgerPage, setLedgerPage] = useState(1);
  const pageSize = 50;
  const [statement, setStatement] = useState(null);
  const [loading, setLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("good");

  const selected = useMemo(() => parseOptionValue(selectedValue), [selectedValue]);
  const selectedOption = useMemo(
    () => options.find((row) => optionValue(row) === selectedValue) || null,
    [options, selectedValue],
  );

  const visibleOptions = useMemo(() => {
    const query = optionSearch.trim().toLowerCase();
    if (!query) return options;
    return options.filter((row) =>
      [row.name, row.accountType, row.accountCode, row.email]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [options, optionSearch]);

  const years = useMemo(() => financialYearOptions(getUser(), { count: 8, extra: [fy] }), [fy]);

  const flash = (text, type = "good") => {
    setMessage(text);
    setMessageType(type);
  };

  const loadOptions = async () => {
    setOptionsLoading(true);
    try {
      const data = await api(`${base}/options`);
      setOptions(Array.isArray(data?.items) ? data.items : []);
    } catch (error) {
      flash(error.message || "Unable to load ledger accounts", "bad");
      setOptions([]);
    } finally {
      setOptionsLoading(false);
    }
  };

  const loadStatement = async (overrides = {}) => {
    const request = ++generation.current;
    const nextValue = overrides.selectedValue ?? selectedValue;
    const entity = parseOptionValue(nextValue);
    if (!entity.entityId) {
      setStatement(null);
      setLoading(false);
      return;
    }
    const nextFy = overrides.fy ?? fy;
    const nextFilters = overrides.filters ?? filters;
    setLoading(true);
    setStatement(null);
    setMessage("");
    try {
      const qs = queryString({
        financialYear: nextFy,
        entityType: entity.entityType,
        entityId: entity.entityId,
        startDate: nextFilters.startDate,
        endDate: nextFilters.endDate,
      });
      const data = await api(`${base}/statement?${qs}`);
      if(request !== generation.current) return;
      setStatement(data);
      setLedgerPage(1);
    } catch (error) {
      if(request !== generation.current) return;
      setStatement(null);
      flash(error.message || "Unable to generate ledger", "bad");
    } finally {
      if(request === generation.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadOptions();
  }, []);

  const onEntityChange = (value) => {
    setSelectedValue(value);
    setMessage("");
    loadStatement({ selectedValue: value, filters });
  };

  const onFyChange = (value) => {
    setFy(value);
    const nextRange = monthBounds(value, "ALL");
    setFilters(nextRange);
    if (selectedValue) loadStatement({ fy: value, filters: nextRange });
  };

  const fileQuery = () => queryString({
    financialYear: fy,
    entityType: selected.entityType,
    entityId: selected.entityId,
    startDate: filters.startDate,
    endDate: filters.endDate,
  });

  const exportExcel = async () => {
    if (!selected.entityId) return flash("Select a party/account first", "bad");
    try {
      await downloadBlob(
        `${base}/export.xlsx?${fileQuery()}`,
        `${challan ? "Challan_Ledger" : "Ledger"}_${String(statement?.entity?.name || "Account").replace(/[^a-z0-9_-]+/gi, "_")}_${fy}.xlsx`,
      );
    } catch (error) {
      flash(error.message || "Excel download failed", "bad");
    }
  };

  const exportPdf = async () => {
    if (!selected.entityId) return flash("Select a party/account first", "bad");
    try {
      await downloadBlob(
        `${base}/pdf?${fileQuery()}`,
        `${challan ? "Challan_Ledger" : "Ledger"}_${String(statement?.entity?.name || "Account").replace(/[^a-z0-9_-]+/gi, "_")}_${fy}.pdf`,
      );
    } catch (error) {
      flash(error.message || "PDF download failed", "bad");
    }
  };

  const sendMail = async () => {
    if (selected.entityType !== "PARTY" || !selected.entityId) {
      return flash("Email is available for customer/supplier ledgers only", "bad");
    }
    if(challan && !window.confirm("Email this non-accounting Challan Ledger to the selected party's registered email?")) return;
    setSending(true);
    setMessage("");
    try {
      const result = await api(`${base}/email`, {
        method: "POST",
        body: JSON.stringify({
          financialYear: fy,
          entityType: selected.entityType,
          entityId: selected.entityId,
          startDate: filters.startDate,
          endDate: filters.endDate,
        }),
      });
      flash(`Ledger sent${result?.to ? ` to ${result.to}` : ""}.`, "good");
    } catch (error) {
      flash(error.message || "Unable to email ledger", "bad");
    } finally {
      setSending(false);
    }
  };

  const openInvoice = async (row) => {
    if (row?.sourceDocumentType !== (challan ? "CHALLAN" : "SALES_INVOICE") || !row?.sourceDocumentId) return;
    try {
      const result = await apiBlob(
        `${challan ? "/challans" : "/transactions/sales-invoices"}/${encodeURIComponent(row.sourceDocumentId)}/pdf?financialYear=${encodeURIComponent(fy)}`,
      );
      const blob = result?.blob instanceof Blob ? result.blob : result;
      if (!(blob instanceof Blob)) throw new Error("Invalid invoice PDF response");
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      flash(error.message || "Unable to open invoice PDF", "bad");
    }
  };

  const summary = statement?.summary || {};
  const rows = statement?.rows || [];
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const activePage = Math.min(ledgerPage, totalPages);
  const company = statement?.company || {};
  const entity = statement?.entity || {};

  return (
    <>
      <style>{`
        .oldLedgerPanel{padding:16px 18px;}
        .oldLedgerToolbar{display:flex;align-items:flex-end;gap:7px;flex-wrap:wrap;margin-bottom:9px;}
        .oldLedgerField{display:flex;flex-direction:column;gap:4px;min-width:128px;font-size:10px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;}
        .oldLedgerField.party{min-width:300px;flex:1 1 335px;}
        .oldLedgerPartyControls{display:flex;align-items:center;gap:5px;min-width:0;}
        .oldLedgerPartyControls .oldLedgerSearch{flex:0 1 42%;min-width:110px;}
        .oldLedgerPartyControls>select{flex:1 1 58%;min-width:145px;width:100%;}
        .oldLedgerField input,.oldLedgerField select{height:35px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--text);padding:0 10px;font:inherit;font-size:12px;font-weight:600;text-transform:none;letter-spacing:0;}
        .oldLedgerSearch{position:relative;display:flex;align-items:center;}
        .oldLedgerSearch svg{position:absolute;left:10px;width:15px;height:15px;color:var(--muted);}
        .oldLedgerSearch input{width:100%;padding-left:32px;}
        .oldLedgerSelectMeta{font-size:9px;color:var(--muted);font-weight:600;text-transform:none;letter-spacing:0;margin-top:2px;}
        .oldLedgerTableWrap{width:100%;overflow:visible;border:1px solid var(--line);border-radius:12px;background:var(--card);}
        .oldLedgerTable{width:100%;min-width:0;table-layout:fixed;border-collapse:collapse;}
        .oldLedgerTable th{background:#f4f7f6;color:#0f172a;font-weight:800;text-transform:uppercase;font-size:9px;letter-spacing:.02em;border:1px solid #dfe4e8;padding:5px 4px;text-align:center;white-space:normal;}
        .oldLedgerTable td{border:1px solid #e6eaed;padding:3px 5px;font-size:11px;line-height:1.15;color:var(--text);vertical-align:middle;text-align:center;overflow-wrap:anywhere;}
        .oldLedgerTable td:nth-child(n+5){font-variant-numeric:tabular-nums;}
        .oldLedgerTable th:nth-child(1){width:11%;}.oldLedgerTable th:nth-child(2){width:32%;}.oldLedgerTable th:nth-child(3){width:14%;}.oldLedgerTable th:nth-child(4){width:13%;}.oldLedgerTable th:nth-child(5),.oldLedgerTable th:nth-child(6){width:9%;}.oldLedgerTable th:nth-child(7){width:12%;}
        .oldLedgerHiddenPage{display:none;}
        .oldLedgerColumnsAnchor{display:flex;align-items:center;min-width:125px;}
        .oldLedgerColumnsAnchor .v2ColumnStudioSlot{padding:0;min-height:0;}
        .oldLedgerActionSelect{height:38px;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:0 10px;color:var(--text);font-size:12px;font-weight:700;max-width:185px;}
        .oldLedgerPager{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;}
        .oldLedgerPager .btn{min-width:70px;}
        .oldLedgerOpening td,.oldLedgerClosing td,.oldLedgerTotal td{font-weight:800;background:#fafafa;}
        .oldLedgerTotal td{background:#f1f5f9;}
        .oldLedgerVoucher{border:0;background:transparent;padding:0;color:#085bf5;text-decoration:underline;cursor:pointer;font:inherit;font-weight:700;}
        .oldLedgerVoucher:disabled{color:inherit;text-decoration:none;cursor:default;}
        .oldLedgerEmpty{padding:34px;text-align:center;color:var(--muted);font-size:12px;}
        .oldLedgerPrintHeader{display:none;text-align:center;margin-bottom:12px;}
        .oldLedgerPrintHeader h2{margin:4px 0;font-size:18px;}.oldLedgerPrintHeader p{margin:2px 0;font-size:10px;}.oldLedgerPrintHeader h3{margin:10px 0 4px;font-size:15px;}
        @media print{
          body *{visibility:hidden!important;}
          .oldLedgerPanel,.oldLedgerPanel *{visibility:visible!important;}
          .oldLedgerPanel{position:absolute;left:0;top:0;width:100%;padding:0!important;border:0!important;box-shadow:none!important;}
          .oldLedgerNoPrint{display:none!important;}
          .oldLedgerHiddenPage{display:table-row!important;}
          .oldLedgerPager{display:none!important;}
          .oldLedgerPrintHeader{display:block!important;}
          .oldLedgerTableWrap{overflow:visible;border:0;}
          .oldLedgerTable{min-width:0;font-size:9px;}
          .oldLedgerTable th,.oldLedgerTable td{font-size:9px;padding:4px 5px;}
          .oldLedgerTable thead{display:table-header-group;}
          .oldLedgerTable tr{page-break-inside:avoid;}
        }
      `}</style>
      {message && <div className={`resultBanner ${messageType === "bad" ? "bad" : "good"}`}>{message}</div>}
      <section className="panel oldLedgerPanel">
        {challan && <div className="oldLedgerNoPrint" style={{marginBottom:8}}><b>CHALLAN LEDGER</b> — OPERATIONAL SETTLEMENT REGISTER — NOT GENERAL LEDGER</div>}
        <div className="oldLedgerNoPrint">
          <div className="oldLedgerToolbar">
            {challan && <><button className="btn ghost" onClick={onBack}>BACK TO CHALLANS</button><button className="btn ghost" onClick={onClose}>CLOSE CHALLAN</button></>}
            <label className="oldLedgerField">
              Financial Year
              <select value={fy} onChange={(event) => onFyChange(event.target.value)}>
                {years.map((year) => <option key={year}>{year}</option>)}
              </select>
            </label>
            <label className="oldLedgerField party">
              Party / Account
              <div className="oldLedgerPartyControls">
              <div className="oldLedgerSearch">
                <Search />
                <input
                  value={optionSearch}
                  onChange={(event) => setOptionSearch(event.target.value)}
                  placeholder={challan ? "Search party..." : "Search customer, supplier, user, bank or ledger..."}
                />
              </div>
              <select value={selectedValue} onChange={(event) => onEntityChange(event.target.value)} disabled={optionsLoading}>
                <option value="">{optionsLoading ? "Loading accounts..." : "Select Party / Account"}</option>
                {visibleOptions.map((row) => (
                  <option key={optionValue(row)} value={optionValue(row)}>
                    {row.name} • {row.accountType || "ACCOUNT"}{row.accountCode ? ` • ${row.accountCode}` : ""}
                  </option>
                ))}
              </select>
              </div>
              {selectedOption && (
                <span className="oldLedgerSelectMeta">
                  {selectedOption.accountType || "Account"}{selectedOption.email ? ` • ${selectedOption.email}` : ""}
                </span>
              )}
            </label>
            <label className="oldLedgerField">
              Start Date
              <input type="date" value={filters.startDate} onChange={(event) => { setFilters((prev) => ({ ...prev, startDate: event.target.value })); }} />
            </label>
            <label className="oldLedgerField">
              End Date
              <input type="date" value={filters.endDate} onChange={(event) => { setFilters((prev) => ({ ...prev, endDate: event.target.value })); }} />
            </label>
            <button className="btn primary" onClick={() => loadStatement()} disabled={!selected.entityId || loading}>
              <RefreshCw /> {loading ? "Loading..." : "Apply"}
            </button>
            <button className="btn ghost" onClick={() => loadStatement()} disabled={!selected.entityId || loading}>
              <RefreshCw /> Refresh
            </button>
            {!challan && <div data-column-studio-anchor="ledger" className="oldLedgerColumnsAnchor" />}
            <select className="oldLedgerActionSelect" aria-label="Export and share ledger" defaultValue="" disabled={!selected.entityId || loading || sending || !statement}
              onChange={(event) => {
                const action = event.target.value;
                event.target.value = "";
                if (action === "excel") exportExcel();
                if (action === "pdf") exportPdf();
                if (action === "print") window.print();
                if (action === "mail") sendMail();
              }}>
              <option value="">Export / Share ▾</option>
              {access.download && <option value="excel">Excel</option>}
              {access.download && <option value="pdf">PDF</option>}
              {access.print && <option value="print">Print (Full FY)</option>}
              {(!challan || access.download) && <option value="mail" disabled={selected.entityType !== "PARTY"}>Send Mail</option>}
            </select>
          </div>
        </div>

        <div className="oldLedgerPrintHeader">
          <p><strong>THIS LEDGER IS GENERATED IN RUPIO SOFT</strong></p>
          <h2>{company.companyName || company.tradeName || "Company"}</h2>
          {company.registeredAddress && <p>{company.registeredAddress}</p>}
          {(company.email || company.mobile) && <p>{[company.email, company.mobile].filter(Boolean).join(" | ")}</p>}
          {company.gstin && <p>GSTIN: {company.gstin}</p>}
          <h3>{entity.name || "Party"} - {label} ({statement?.financialYear || fy})</h3>
        </div>

        {!selected.entityId ? (
          <div className="oldLedgerEmpty">Select a party/account to view the ledger.</div>
        ) : loading ? (
          <div className="oldLedgerEmpty">Generating ledger...</div>
        ) : !statement ? (
          <div className="oldLedgerEmpty">No ledger data available.</div>
        ) : (
          <>
          <div className="oldLedgerTableWrap">
            <table className="oldLedgerTable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Particular</th>
                  <th>Voucher Type</th>
                  <th>Voucher No</th>
                  <th>Debit</th>
                  <th>Credit</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                <tr className={`oldLedgerOpening ${activePage > 1 ? "oldLedgerHiddenPage" : ""}`}>
                  <td />
                  <td>Opening Balance ({statement.financialYear})</td>
                  <td />
                  <td />
                  <td>{summary.openingDebit ? money(summary.openingDebit) : ""}</td>
                  <td>{summary.openingCredit ? money(summary.openingCredit) : ""}</td>
                  <td>{money(summary.openingDebit || summary.openingCredit)} {summary.openingDebit ? "DR" : summary.openingCredit ? "CR" : ""}</td>
                </tr>
                {rows.map((row, index) => {
                  const canOpenInvoice = row.sourceDocumentType === (challan ? "CHALLAN" : "SALES_INVOICE") && row.sourceDocumentId && (!challan || access.print);
                  return (
                    <tr key={row.id || `${row.transactionId}-${index}`} className={index < (activePage-1)*pageSize || index >= activePage*pageSize ? "oldLedgerHiddenPage" : ""}>
                      <td>{dateOnly(row.date)}</td>
                      <td>{row.particular || entity.name || ""}</td>
                      <td>{row.voucherType || "-"}</td>
                      <td>
                        <button className="oldLedgerVoucher" disabled={!canOpenInvoice} onClick={() => openInvoice(row)} title={canOpenInvoice ? (challan ? "Open Challan PDF" : "Open Sales Invoice PDF") : ""}>
                          {row.voucherNo || "-"}
                        </button>
                      </td>
                      <td>{Number(row.debit || 0) ? money(row.debit) : ""}</td>
                      <td>{Number(row.credit || 0) ? money(row.credit) : ""}</td>
                      <td>{money(row.runningBalance)} {row.runningBalanceType || ""}</td>
                    </tr>
                  );
                })}
                <tr className={`oldLedgerClosing ${activePage < totalPages ? "oldLedgerHiddenPage" : ""}`}>
                  <td />
                  <td>Closing Balance</td>
                  <td />
                  <td />
                  <td>{summary.showOnDebit ? money(summary.closingDiff) : ""}</td>
                  <td>{summary.showOnCredit ? money(summary.closingDiff) : ""}</td>
                  <td>{money(summary.actualClosingBalance)} {summary.actualClosingType || ""}</td>
                </tr>
                <tr className={`oldLedgerTotal ${activePage < totalPages ? "oldLedgerHiddenPage" : ""}`}>
                  <td />
                  <td>Total</td>
                  <td />
                  <td />
                  <td>{money(challan ? summary.totalDebit : summary.balancedTotal)}</td>
                  <td>{money(challan ? summary.totalCredit : summary.balancedTotal)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <div className="oldLedgerPager oldLedgerNoPrint">
            <span>{rows.length} transactions · Page {activePage} of {totalPages}</span>
            <div style={{display:"flex",gap:6}}>
              <button className="btn ghost" onClick={() => setLedgerPage(1)} disabled={activePage === 1}>First</button>
              <button className="btn ghost" onClick={() => setLedgerPage(page => Math.max(1,page-1))} disabled={activePage === 1}>Previous</button>
              <button className="btn ghost" onClick={() => setLedgerPage(page => Math.min(totalPages,page+1))} disabled={activePage >= totalPages}>Next</button>
              <button className="btn ghost" onClick={() => setLedgerPage(totalPages)} disabled={activePage >= totalPages}>Last</button>
            </div>
          </div>
          </>
        )}
      </section>
    </>
  );
}
