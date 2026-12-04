import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import DataTable from "../components/DataTable.jsx";
import BulkTools from "../components/BulkTools.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import CreateLookupButton, {
  getLookupEditId,
  isLookupCreate,
  notifyLookupCreated,
} from "../components/CreateLookupButton.jsx";
import EditMasterLink from "../components/EditMasterLink.jsx";
import ScanAndFill from "../components/ScanAndFill.jsx";
import GstFetchButton from "../components/GstFetchButton.jsx";
import {fetchGstCompany} from "../lib/companyLookup.js";
import {customerGstRecord} from "../lib/customerGstin.js";
import {getAppSearch} from "../lib/appLocation.js";
import { api, apiBlob, getUser } from "../lib/api.js";
import {
  bankFieldsFromIfsc,
  lookupIfscMaster,
  normalizeIfsc,
} from "../lib/ifscLookup.js";
import { accessForPath } from "../lib/permissionAccess.js";
import { currentFinancialYear } from "../lib/financialYear.js";
import {applyCustomerFill, customerFillFields, customerFillValue, customerFormFromGst, normalizeCustomerGstin} from "../lib/customerFormRules.js";

const digits = (v) => String(v || "").replace(/\D/g, "");
const cityKey = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const needsTransport = (customerCity, firmCity) =>
  Boolean(
    cityKey(customerCity) &&
    cityKey(firmCity) &&
    cityKey(customerCity) !== cityKey(firmCity),
  );
const currentFY = () => currentFinancialYear();
const gstTypeFromApi = (value) => {
  const type = String(value || "").trim().toUpperCase();
  if (type.includes("COMPOS")) return "COMPOSITION";
  if (type.includes("UNREG")) return "UNREGISTERED";
  if (type.includes("REGULAR")) return "REGULAR";
  return "UNKNOWN";
};
const geoValue = (value) =>
  value === null || value === undefined || value === "" ? "" : String(value);
const recordArray = (value) =>
  Array.isArray(value)
    ? value.filter((item) => item && typeof item === "object")
    : value && typeof value === "object"
      ? [value]
      : [];
const safeText = (value, fallback = "") => {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    return String(value);
  return fallback;
};
const billingAddressOf = (value) => {
  const addresses = recordArray(value);
  return (
    addresses.find((address) => String(address?.type || "").toUpperCase() === "BILLING") ||
    addresses[0] ||
    {}
  );
};
const emptyBank = () => ({
  ifsc: "",
  bankName: "",
  branchName: "",
  branchArea: "",
  bankAddress: "",
  bankCity: "",
  bankState: "",
  bankStdCode: "",
  bankPhone: "",
  bankContactNo: "",
  accountNumber: "",
  accountName: "",
});
const conversionDraftKey = id => `dms-customer-draft:${getUser()?.tenantKey || ""}:${id}`;
const readConversionDraft = id => {try{return JSON.parse(localStorage.getItem(conversionDraftKey(id)) || "{}")}catch{return {}}};

export const blankCustomer = () => ({
  sourceLeadId: "",
  firstName: "",
  lastName: "",
  passportNumber: "",
  tradeName: "",
  businessType: "",
  firmType: "",
  gstStatus: "",
  gstRange: "",
  eInvoiceStatus: "",
  filingFrequency: "",
  businessLatitude: "",
  businessLongitude: "",
  additionalLatitude: "",
  additionalLongitude: "",
  additionalPincode: "",
  additionalArea: "",
  additionalCity: "",
  additionalDistrict: "",
  additionalState: "",
  ownerName: "",
  ownerMobile: "",
  ownerAadhaar: "",
  ownerAadhaarMasked: "",
  ownerPan: "",
  ownerPincode: "",
  ownerArea: "",
  ownerCity: "",
  ownerDistrict: "",
  ownerState: "",
  ownerAddress: "",
  legalName: "",
  partyType: "DEBITOR",
  registrationType: "UNKNOWN",
  gstin: "",
  gstApiVerified: false,
  pan: "",
  email: "",
  dealsInProducts: "",
  annualTurnover: 0,
  address: "",
  address2: "",
  companyContactNumber: "",
  pincode: "",
  area: "",
  city: "",
  district: "",
  state: "",
  shopSize: "",
  category: "",
  regionType: "LOCAL",
  paymentType: "CASH",
  dueDate: "",
  creditDays: 0,
  creditLimit: 0,
  graceDays: 0,
  assignedTransport: "",
  assignedTransportGlobalId: "",
  assignedTransportBookingStationId: "",
  assignedTransportDeliveryStationId: "",
  assignedTransporters: [],
  transporterMatchType: "NONE",
  serviceArea: "",
  salespersonId: "",
  priceList: "STANDARD",
  gradeCode: "",
  gradeDiscountPct: 0,
  geotagging: "",
  password: "",
  portalLoginEnabled: false,
  bankDetails: [emptyBank()],
  financialYear: currentFY(),
  openingBalance: 0,
  openingBalanceType: "DR",
  remarks: "",
});

const bulkFields = [
  {
    key: "legalName",
    label: "Company Name",
    example: "ABC Traders",
    noBulkEdit: true,
  },
  {
    key: "gstin",
    label: "GSTIN",
    example: "18AKRPJ2121L2ZX",
    noBulkEdit: true,
  },
  { key: "pan", label: "Company PAN", example: "AKRPJ2121L", noBulkEdit: true },
  { key: "ownerName", label: "Owner Name" },
  { key: "ownerMobile", label: "Owner Mobile" },
  {
    key: "pincode",
    label: "Company Pincode",
    example: "781001",
    noBulkEdit: true,
  },
  { key: "address", label: "Company Address", noBulkEdit: true },
  {
    key: "partyType",
    label: "Party Type",
    type: "select",
    options: ["DEBITOR", "CREDITOR", "ECOMMERCE"],
  },
  {
    key: "paymentType",
    label: "Payment Term",
    type: "select",
    options: ["CASH", "CREDIT"],
  },
  { key: "creditDays", label: "Credit Period", type: "number" },
  { key: "creditLimit", label: "Amount Limit", type: "number" },
  { key: "salespersonId", label: "Salesperson ID" },
];
const bulkUploadFields = [
  { key: "legalName", label: "Company Name", example: "ABC Traders" },
  { key: "tradeName", label: "Trade Name" },
  { key: "gstin", label: "GSTIN", example: "18AKRPJ2121L2ZX" },
  { key: "pan", label: "Company PAN", example: "AKRPJ2121L" },
  {
    key: "partyType",
    label: "Party Type",
    type: "select",
    options: ["DEBITOR", "CREDITOR", "ECOMMERCE"],
  },
  {
    key: "registrationType",
    label: "Registration Type",
    type: "select",
    options: ["UNKNOWN", "REGULAR", "COMPOSITION", "UNREGISTERED"],
  },
  { key: "ownerName", label: "Owner Name" },
  { key: "ownerMobile", label: "Owner Mobile" },
  { key: "ownerPincode", label: "Owner Pincode" },
  { key: "ownerAddress", label: "Owner Address" },
  { key: "email", label: "Email" },
  { key: "companyContactNumber", label: "Contact Number" },
  { key: "pincode", label: "Company Pincode", example: "781001" },
  { key: "address", label: "Address 1" },
  { key: "address2", label: "Address 2" },
  { key: "dealsInProducts", label: "Deals in Product" },
  { key: "annualTurnover", label: "Annual Turnover", type: "number" },
  { key: "shopSize", label: "Shop Size" },
  { key: "category", label: "Category" },
  {
    key: "paymentType",
    label: "Payment Term",
    type: "select",
    options: ["CASH", "CREDIT"],
  },
  { key: "dueDate", label: "Due Date" },
  { key: "creditDays", label: "Credit Period", type: "number" },
  { key: "creditLimit", label: "Amount Limit", type: "number" },
  { key: "graceDays", label: "Grace Days", type: "number" },
  { key: "salespersonId", label: "Salesperson ID" },
  { key: "gradeCode", label: "Customer Grade" },
  { key: "gradeDiscountPct", label: "Grade Discount %", type: "number" },
  { key: "openingBalance", label: "Opening Balance", type: "number" },
  {
    key: "openingBalanceType",
    label: "Balance Type",
    type: "select",
    options: ["DR", "CR"],
  },
  { key: "financialYear", label: "Opening Financial Year", example: "2026-27" },
];
const csvCell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
const saveCsv = (fields, rows, fileName) => {
  const header = fields.map((f) => csvCell(f.label || f.key)).join(",");
  const lines = rows.map((row) =>
    fields.map((f) => csvCell(row?.[f.key] ?? "")).join(","),
  );
  const blob = new Blob([`\uFEFF${[header, ...lines].join("\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
};
const firstValue = (items = []) => {
  const list = recordArray(items);
  const row =
    list.find((x) => x?.primary && x?.value) ||
    list.find((x) => x?.value) ||
    list[0];
  return row?.value || "";
};
const dateText = (v) => (v ? String(v).slice(0, 10) : "");
const customerBulkErrors = (row) => {
  const errors = [];
  if (!String(row?.legalName || "").trim())
    errors.push("Company Name is required");
  if (
    !String(row?.gstin || "").trim() &&
    !String(row?.pan || "").trim() &&
    !String(row?.ownerPan || "").trim() &&
    !digits(row?.ownerAadhaar)
  )
    errors.push("GSTIN, Company PAN, Owner PAN or Owner Aadhaar is required");
  if (row?._serverError) errors.push(String(row._serverError));
  return errors;
};
const parseJsonArray = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const normalizeBulkBank = (item) => ({
  ...emptyBank(),
  ...(item || {}),
  ifsc: normalizeIfsc(item?.ifsc || item?.Ifsc_code || ""),
  bankName: item?.bankName || item?.Bank_Name || "",
  accountName: item?.accountName || item?.Account_Name || "",
  accountNumber: item?.accountNumber || item?.Account_No || "",
});
const bulkRowToFullForm = (row) => {
  const banks = parseJsonArray(row?.bankDetails).map(normalizeBulkBank);
  const next = {
    ...blankCustomer(),
    ...row,
    sourceRow: row?.sourceRow,
    bankDetails: banks.length ? banks : [emptyBank()],
  };
  next.partyType = String(next.partyType || "DEBITOR").toUpperCase();
  if (next.partyType === "1") next.partyType = "DEBITOR";
  next.registrationType = String(
    next.registrationType || "UNKNOWN",
  ).toUpperCase();
  if (next.registrationType === "0") next.registrationType = "REGULAR";
  next.paymentType =
    String(next.paymentType || "CASH").toUpperCase() === "CREDIT"
      ? "CREDIT"
      : "CASH";
  next.openingBalanceType = String(next.openingBalanceType || "DR")
    .toUpperCase()
    .startsWith("C")
    ? "CR"
    : "DR";
  next.ownerAadhaar = digits(next.ownerAadhaar).slice(0, 12);
  next.pincode = digits(next.pincode).slice(0, 6);
  next.ownerPincode = digits(next.ownerPincode).slice(0, 6);
  next.financialYear = next.financialYear || currentFY();
  return next;
};

const canApprove = (u) =>
  ["MASTER", "SUPERADMIN"].includes(String(u?.role || "").toUpperCase()) ||
  (u?.permissions || []).includes("*") ||
  (u?.permissions || []).includes("customers.approve");

export default function CustomerPage({
  approvalsOnly = false,
  embedded = false,
  autoOpenCreate = false,
}) {
  const user = getUser();
  const [rows, setRows] = useState([]),
    [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [meta, setMeta] = useState({ pages: 1, total: 0 }),
    [selected, setSelected] = useState([]),
    [msg, setMsg] = useState(""),
    [deletingAll, setDeletingAll] = useState(false),
    [downloadingData, setDownloadingData] = useState(false),
    [listDrafts, setListDrafts] = useState({}),
    [savingCustomerId, setSavingCustomerId] = useState(""),
    [savingAllCustomers, setSavingAllCustomers] = useState(false),
    [customerType, setCustomerType] = useState("DEBITOR"),
    [typeCounts, setTypeCounts] = useState({ ALL: 0, DEBITOR: 0, CREDITOR: 0, BOTH: 0, OTHER: 0 });
  const isSuperAdmin = String(user?.role || "").toUpperCase() === "SUPERADMIN";
  const bulkUploadInput = useRef(null);
  const [bulkReview, setBulkReview] = useState(null),
    [bulkStage, setBulkStage] = useState("QUICK"),
    [bulkBusy, setBulkBusy] = useState(false),
    [bulkNotice, setBulkNotice] = useState("");
  const [show, setShow] = useState(false),
    [edit, setEdit] = useState(null),
    [form, setForm] = useState(blankCustomer()),
    [companyAreas, setCompanyAreas] = useState([]),
    [ownerAreas, setOwnerAreas] = useState([]),
    [assignment, setAssignment] = useState({
      users: [],
      requiresSelection: false,
      autoUserId: "",
    }),
    [grades, setGrades] = useState([]),
    [salesUsers, setSalesUsers] = useState([]),
    [transporterMatches, setTransporterMatches] = useState([]),
    [transporterMatchType, setTransporterMatchType] = useState("NONE"),
    [transporterBusy, setTransporterBusy] = useState(false),
    [review, setReview] = useState(null),
    [view360, setView360] = useState(null),
    [fy, setFy] = useState(currentFY()),
    [firmLocation, setFirmLocation] = useState(() => ({
      city: user?.companyProfile?.city || "",
      state: user?.companyProfile?.state || "",
      pincode: user?.companyProfile?.pincode || "",
    }));
  const customerFormRef=useRef(form);customerFormRef.current=form;
  const pageAccess = accessForPath(
    typeof window !== "undefined" ? window.location.pathname : "/dms/customers",
  );
  const assignedCustomerAccess=user?.pageAccess?.["/dms/customers"];
  const canCreateCustomers=["MASTER","SUPERADMIN"].includes(user?.role)||!assignedCustomerAccess||Boolean(assignedCustomerAccess.create);
  const canEditCustomers=["MASTER","SUPERADMIN"].includes(user?.role)||!assignedCustomerAccess||Boolean(assignedCustomerAccess.edit);
  const canDeleteCustomers =
    ["MASTER", "SUPERADMIN"].includes(String(user?.role || "").toUpperCase()) ||
    Boolean(pageAccess?.delete);
  const transportRequired = needsTransport(form.city, firmLocation.city);
  const deliveryMode = !form.city
    ? "PENDING"
    : transportRequired
      ? "OUTSIDE"
      : "LOCAL";
  const endpoint = approvalsOnly ? "/customers/approvals" : "/customers";
  const load = async (next = page) => {
    try {
      const d = await api(
        `${endpoint}?q=${encodeURIComponent(q)}&page=${next}&limit=50${!approvalsOnly && customerType !== "ALL" ? `&partyType=${encodeURIComponent(customerType)}` : ""}`,
      );
      const items = Array.isArray(d?.items)
        ? d.items.filter((row) => row && typeof row === "object")
        : Array.isArray(d)
          ? d.filter((row) => row && typeof row === "object")
          : [];
      const nextMeta = d?.meta && typeof d.meta === "object"
        ? d.meta
        : { pages: 1, total: items.length, page: next };
      setRows(items);
      if (d?.typeCounts && typeof d.typeCounts === "object") setTypeCounts(d.typeCounts);
      setMeta(nextMeta);
      setPage(Number(nextMeta.page || next));
    } catch (e) {
      setMsg(e.message);
    }
  };
  useEffect(() => {
    if (!approvalsOnly) load(1);
    // customerType is intentionally the trigger; load also uses current search text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerType]);

  const downloadCustomerData = async () => {
    if (!isSuperAdmin) return;
    setDownloadingData(true);
    setMsg("");
    try {
      const file = await apiBlob("/customers/export-data.xlsx");
      const blob = file?.blob instanceof Blob ? file.blob : file;
      if (!(blob instanceof Blob))
        throw new Error("Invalid customer export response");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `customers-data-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setMsg(
        "Customer data downloaded in Excel template format. Mobile columns are stored as Text so Excel will not change the digits.",
      );
    } catch (e) {
      setMsg(e.message);
    } finally {
      setDownloadingData(false);
    }
  };
  const loadTransportMatches = async (target = form) => {
    const pin = digits(target.pincode).slice(0, 6);
    const city = String(target.city || "").trim();
    if (pin.length !== 6 && !city) {
      setTransporterMatches([]);
      setTransporterMatchType("NONE");
      return [];
    }
    setTransporterBusy(true);
    try {
      const d = await api(
        `/operations/transporters/customer-match?pincode=${encodeURIComponent(pin)}&city=${encodeURIComponent(city)}`,
      );
      const items = Array.isArray(d?.items) ? d.items : [];
      setTransporterMatches(items);
      setTransporterMatchType(d?.matchType || "NONE");
      return items;
    } catch (e) {
      setMsg(e.message);
      setTransporterMatches([]);
      setTransporterMatchType("NONE");
      return [];
    } finally {
      setTransporterBusy(false);
    }
  };
  useEffect(() => {
    load(1);
    api("/catalog/grades?limit=200&status=ACTIVE")
      .then((d) => setGrades(Array.isArray(d?.items) ? d.items : []))
      .catch(() => {});
    api("/access/sales-pincode-users")
      .then((d) => setSalesUsers((Array.isArray(d) ? d : []).filter((u) => String(u?.roleCode || "").toUpperCase() === "SALES_PERSON")))
      .catch(() => setSalesUsers([]));
    api("/company/profile")
      .then((d) =>
        setFirmLocation({
          city: d?.city || "",
          state: d?.state || "",
          pincode: d?.pincode || "",
        }),
      )
      .catch(() => {});
  }, [approvalsOnly]);
  useEffect(() => {
    if (!form.city && digits(form.pincode).length !== 6) {
      setTransporterMatches([]);
      setTransporterMatchType("NONE");
      return;
    }
    const mode = form.city && needsTransport(form.city, firmLocation.city)
      ? "OUTSIDE"
      : "LOCAL";
    setForm((current) =>
      current.regionType === mode ? current : { ...current, regionType: mode },
    );
    loadTransportMatches({ ...form, regionType: mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.pincode, form.city, firmLocation.city]);
  const draftSaveSequence=useRef(0);
  useEffect(()=>{if(!show||!form.sourceLeadId)return;const sequence=++draftSaveSequence.current;const timer=setTimeout(()=>{api(`/leads/${encodeURIComponent(form.sourceLeadId)}/conversion-draft`,{method:"PUT",body:JSON.stringify({...form,password:undefined})}).catch(e=>{if(sequence===draftSaveSequence.current)setMsg("Draft saved on this device. Server save: "+e.message)});},700);return()=>clearTimeout(timer)},[form,show]);
  const gstLookupSequence = useRef(0);
  const formRef = useRef(form);
  formRef.current = form;
  useEffect(()=>{if(show && form.sourceLeadId){try{localStorage.setItem(conversionDraftKey(form.sourceLeadId),JSON.stringify({...form,password:undefined}))}catch{}}},[form,show]);
  const gstRequests = useRef(new Map());
  const [listEditIds,setListEditIds] = useState([]);
  const lookupCustomerGst = useCallback((gstin, refresh = false) => {
    const key = `${gstin}:${refresh}`;
    if (!gstRequests.current.has(key)) {
      const request = (refresh ? fetchGstCompany(gstin) : api(`/reference/gst/search?gstin=${encodeURIComponent(gstin)}`))
        .finally(() => gstRequests.current.delete(key));
      gstRequests.current.set(key, request);
    }
    return gstRequests.current.get(key);
  }, []);
  const change = (k, v) => {
    if (k === "gstin") gstLookupSequence.current++;
    setForm(f => ({...f,[k]:v,...(k === "gstin" ? {gstApiVerified:false} : {})}));
  };
  const applyCustomerScan = async (values) => {
    const bank = {
      ...emptyBank(),
      ...(form.bankDetails?.[0] || {}),
      ifsc: values.ifsc || form.bankDetails?.[0]?.ifsc || "",
      accountNumber:
        values.accountNumber || form.bankDetails?.[0]?.accountNumber || "",
      accountName:
        values.accountName || form.bankDetails?.[0]?.accountName || "",
      bankName: values.bankName || form.bankDetails?.[0]?.bankName || "",
      bankAddress:
        values.bankAddress || form.bankDetails?.[0]?.bankAddress || "",
    };
    setForm((f) => ({
      ...f,
      ...Object.fromEntries(
        Object.entries(values).filter(
          ([k]) =>
            ![
              "ifsc",
              "accountNumber",
              "accountName",
              "bankName",
              "bankAddress",
              "items",
            ].includes(k),
        ),
      ),
      bankDetails: [bank, ...(f.bankDetails || []).slice(1)],
    }));
    if (values.pincode)
      setTimeout(() => lookupPincode("company", values.pincode), 0);
    if (values.ifsc) setTimeout(() => lookupIfsc(0, values.ifsc), 50);
  };

  const downloadCustomerBulkTemplate = () => {
    const header = bulkUploadFields.map((f) => csvCell(f.label)).join(",");
    const sample = bulkUploadFields
      .map((f) => csvCell(f.example ?? ""))
      .join(",");
    const blob = new Blob([`\uFEFF${header}\n${sample}\n`], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "customers-bulk-review-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const previewCustomerBulk = async (file) => {
    if (!file) return;
    setBulkBusy(true);
    setBulkNotice("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const data = await api("/customers/bulk-preview", {
        method: "POST",
        body: fd,
      });
      setBulkReview({
        ...data,
        fileName: file.name,
        rows: (data.rows || []).map((r) => ({
          ...r,
          _errors: customerBulkErrors(r),
        })),
      });
      setBulkStage("QUICK");
      setBulkNotice(
        `${data.received || 0} customer row(s) loaded for quick review. Empty cells are allowed at this stage.`,
      );
    } catch (e) {
      setBulkNotice(e.message);
    } finally {
      setBulkBusy(false);
      if (bulkUploadInput.current) bulkUploadInput.current.value = "";
    }
  };
  const updateBulkReviewRow = (index, key, value) =>
    setBulkReview((prev) => {
      if (!prev) return prev;
      const rows = prev.rows.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, [key]: value, ...(key === "gstin" ? {gstApiVerified:false,_gstLookupDone:""} : {}) };
        delete next._serverError;
        return next;
      });
      return { ...prev, rows };
    });
  const replaceBulkReviewRow = (index, nextRow, sourceRow) =>
    setBulkReview((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((row, i) =>
              (sourceRow == null ? i === index : row.sourceRow === sourceRow)
                ? { ...row, ...(typeof nextRow === "function" ? nextRow(row) : nextRow), _serverError: undefined }
                : row,
            ),
          }
        : prev,
    );
  const removeBulkReviewRow = (index) =>
    setBulkReview((prev) =>
      prev ? { ...prev, rows: prev.rows.filter((_, i) => i !== index) } : prev,
    );
  const applyBulkReviewValue = async (key, rawValue) => {
    const value = customerFillValue(key,rawValue,{grades,salesUsers});
    setBulkBusy(true);
    let lookup = {},warning = "";
    try {
      try {
        if (key === "gstin") {
          lookup.gst = await lookupCustomerGst(value);
          const pin = digits(lookup.gst.principalAddressRaw?.pncd).slice(0,6);
          if (pin.length === 6) lookup.pin = await api(`/access/pincode-lookup/${pin}`);
        }
        if (["pincode","ownerPincode"].includes(key)) lookup.pin = await api(`/access/pincode-lookup/${value}`);
        if (key === "bankDetails.ifsc") lookup.bankFields = bankFieldsFromIfsc(await lookupIfscMaster(value));
        const pin = key === "pincode" ? value : key === "gstin" ? digits(lookup.gst?.principalAddressRaw?.pncd).slice(0,6) : "";
        if (pin.length === 6) lookup.assignment = await api(`/access/assignment-options?pincode=${pin}`);
      } catch (error) {warning = ` Lookup: ${error.message}`;}
      setBulkReview(previous => previous ? {...previous,rows:previous.rows.map(row => {
        let next = applyCustomerFill(row,key,value,{grades,bankFields:lookup.bankFields});
        if (lookup.gst) next = {...customerFormFromGst(next,lookup.gst,value),_gstLookupDone:value};
        if (lookup.pin) {
          const pin = lookup.pin,first = pin.alternatives?.[0] || pin;
          if (key === "ownerPincode") Object.assign(next,{ownerArea:first.area || "",ownerCity:first.city || first.area || "",ownerDistrict:first.district || "",ownerState:first.state || ""});
          else Object.assign(next,{area:first.area || "",city:first.city || first.area || "",district:first.district || "",state:first.state || ""});
        }
        if (String(next.partyType).toUpperCase() === "CREDITOR") next.salespersonId = "";
        else if (lookup.assignment) next.salespersonId = lookup.assignment.autoUserId || ((lookup.assignment.users || []).some(user => String(user._id) === String(next.salespersonId)) ? next.salespersonId : "");
        return next;
      })} : previous);
      return `Applied ${customerFillFields.find(field => field.key === key)?.label} to all customers.${warning}`;
    } finally {setBulkBusy(false);}
  };
  const lookupBulkReviewGst = async (index,gstin) => {
    const sourceRow = bulkReview?.rows?.[index]?.sourceRow;
    if (sourceRow == null) return;
    try {
      const result = await lookupCustomerGst(gstin, true);
      setBulkReview(previous => previous ? {...previous,rows:previous.rows.map(row => row.sourceRow === sourceRow && normalizeCustomerGstin(row.gstin) === gstin
        ? {...customerFormFromGst(row,result,gstin),_gstLookupDone:gstin,_serverError:undefined} : row)} : previous);
    } catch (error) {setBulkNotice(error.message);}
  };
  const continueToFullBulkReview = () => {
    setBulkReview((prev) =>
      prev ? { ...prev, rows: (prev.rows || []).map(bulkRowToFullForm) } : prev,
    );
    setBulkStage("FULL");
    setBulkNotice(
      "Full customer forms are ready. Expand each customer to review every Create Customer field before Final Import.",
    );
  };
  const commitCustomerBulk = async () => {
    if (!bulkReview?.rows?.length) return;
    setBulkBusy(true);
    setBulkNotice("");
    try {
      const data = await api("/customers/bulk-commit", {
        method: "POST",
        body: JSON.stringify({ rows: bulkReview.rows }),
      });
      await load(1);
      if (data.invalid > 0) {
        setBulkReview({
          ...bulkReview,
          received: data.rejectedRows?.length || 0,
          rows: (data.rejectedRows || []).map((r) =>
            bulkRowToFullForm({
              ...r,
              _serverError:
                r.error || r._errors?.[0] || "Import validation failed",
            }),
          ),
        });
        setBulkStage("FULL");
        setBulkNotice(
          `${data.inserted || 0} inserted • ${data.updated || 0} updated • ${data.invalid || 0} row(s) remain in the full-form review for correction.`,
        );
      } else {
        setBulkReview(null);
        setBulkStage("QUICK");
        setBulkNotice(
          `${data.inserted || 0} inserted • ${data.updated || 0} updated. Bulk import completed.`,
        );
      }
    } catch (e) {
      setBulkNotice(e.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const toggle = (id) =>
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
    );
  const toggleAll = (checked, ids) =>
    setSelected((s) =>
      checked
        ? [...new Set([...s, ...ids])]
        : s.filter((x) => !ids.includes(x)),
    );

  const loadAssignment = async (pin,partyType=customerFormRef.current.partyType) => {
    if (String(partyType).toUpperCase() === "CREDITOR") {
      setAssignment({users:[],requiresSelection:false,autoUserId:""});
      setForm(current=>({...current,salespersonId:""}));
      return;
    }
    const p = digits(pin).slice(0, 6);
    if (p.length !== 6) {
      setAssignment({ users: [], requiresSelection: false, autoUserId: "" });
      return;
    }
    const a = await api(`/access/assignment-options?pincode=${p}`).catch(
      () => ({ users: [], requiresSelection: false, autoUserId: "" }),
    );
    if(String(customerFormRef.current.partyType).toUpperCase()==="CREDITOR"){setAssignment({users:[],requiresSelection:false,autoUserId:""});return;}
    setAssignment(a || { users: [], requiresSelection: false, autoUserId: "" });
    setForm((f) => ({
      ...f,
      salespersonId:
        String(f.partyType).toUpperCase() === "CREDITOR" ? "" : a?.autoUserId ||
        ((a?.users || []).some((u) => String(u._id) === String(f.salespersonId))
          ? f.salespersonId
          : ""),
    }));
    if (!(a?.users || []).length) {
      const text = `Pincode ${p} is not assigned to any Sales Person. Assign the pincode first, then create the customer.`;
      setMsg(text);
      window.alert?.(text);
    }
    return a;
  };
  const lookupPincode = async (kind, raw, partyType=customerFormRef.current.partyType) => {
    const p = digits(raw).slice(0, 6);
    setForm((f) => ({
      ...f,
      [kind === "owner" ? "ownerPincode" : "pincode"]: p,
    }));
    if (p.length !== 6) return;
    try {
      const r = await api(`/access/pincode-lookup/${p}`);
      const areas = r.alternatives?.length ? r.alternatives : [r];
      const first = areas[0] || r;
      if (kind === "owner") {
        setOwnerAreas(areas);
        setForm((f) => ({
          ...f,
          ownerPincode: p,
          ownerArea: first.area || "",
          ownerCity: first.city || first.area || r.city || "",
          ownerDistrict: first.district || r.district || "",
          ownerState: first.state || r.state || "",
        }));
      } else {
        setCompanyAreas(areas);
        setForm((f) => ({
          ...f,
          pincode: p,
          area: first.area || "",
          city: first.city || first.area || r.city || "",
          district: first.district || r.district || "",
          state: first.state || r.state || "",
          serviceArea: f.serviceArea || first.area || "",
        }));
        await loadAssignment(p,partyType);
      }
    } catch (e) {
      setMsg(e.message);
    }
  };
  const selectArea = (kind, value) => {
    const rows = kind === "owner" ? ownerAreas : companyAreas;
    const x = rows.find((a) => a.area === value);
    if (kind === "owner")
      setForm((f) => ({
        ...f,
        ownerArea: value,
        ownerCity: x?.city || value,
        ownerDistrict: x?.district || f.ownerDistrict,
        ownerState: x?.state || f.ownerState,
      }));
    else
      setForm((f) => ({
        ...f,
        area: value,
        city: x?.city || value,
        district: x?.district || f.district,
        state: x?.state || f.state,
        serviceArea: f.serviceArea || value,
      }));
  };
  const searchGst = async (gstinValue = form.gstin) => {
    const gstin = normalizeCustomerGstin(gstinValue);
    if (gstin.length !== 15) return;
    const sequence = ++gstLookupSequence.current;
    setMsg("Fetching current GST details...");
    try {
      const result = await lookupCustomerGst(gstin, true);
      if (sequence !== gstLookupSequence.current || normalizeCustomerGstin(formRef.current.gstin) !== gstin) return;
      setForm(current => normalizeCustomerGstin(current.gstin) === gstin ? customerFormFromGst(current, result, gstin) : current);
      const pincode = digits(result.principalAddressRaw?.pncd).slice(0,6);
      if (pincode.length === 6) await lookupPincode("company",pincode);
      if (sequence === gstLookupSequence.current) setMsg("GST details fetched and saved to the Global Customer Registry.");
    } catch (error) {if (sequence === gstLookupSequence.current) setMsg(error.message);}
  };
  const captureGeo = () =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) =>
            change("geotagging", `${p.coords.latitude},${p.coords.longitude}`),
          (e) => setMsg(e.message),
          { enableHighAccuracy: true },
        )
      : setMsg("Geolocation not supported");

  const openCreate = () => {
    setListEditIds([]);
    setEdit(null);
    setForm(blankCustomer());
    setCompanyAreas([]);
    setOwnerAreas([]);
    setAssignment({ users: [], requiresSelection: false, autoUserId: "" });
    setTransporterMatches([]);
    setShow(true);
    setMsg("");
  };
  const openCreateFromLead = async (leadId) => {
    try {
      const d = await api(
        `/leads/${encodeURIComponent(leadId)}/conversion-prefill`,
      );
      const p = d?.prefill || {};
      const next = {
        ...blankCustomer(),
        ...p,
        sourceLeadId: leadId,
        ownerMobile: p.ownerMobile || p.mobile || "",
        companyContactNumber: p.mobile || "",
        dealsInProducts: p.dealsInProducts || "",
        ...readConversionDraft(leadId),
        sourceLeadId:leadId,
      };
      setEdit(null);
      setForm(next);
      setCompanyAreas([]);
      setOwnerAreas([]);
      setTransporterMatches([]);
      setShow(true);
      setMsg(`Customer onboarding from Lead ${leadId}`);
      if (next.pincode) await lookupPincode("company", next.pincode,next.partyType);
    } catch (e) {
      setMsg(e.message);
    }
  };
  const openEdit = async (row) => {
    try {
      const customerId = row?.globalCustomerId || row?._id || row?.id;
      if (!customerId) throw new Error("Customer ID is missing for this record");
      const d = await api(`/customers/${customerId}`);
      const c = d?.company && typeof d.company === "object" ? d.company : {};
      const g = d?.global && typeof d.global === "object" ? d.global : {};
      const contacts = recordArray(c.contacts);
      const addresses = recordArray(c.addresses);
      const selectedGst = customerGstRecord(c,g);
      const contact = contacts.find((x) => x?.primary) || contacts[0] || {};
      const a =
        addresses.find((x) => String(x?.type || "").toUpperCase() === "BILLING") ||
        addresses[0] ||
        {};
      const additional =
        addresses.find((x) => String(x?.type || "").toUpperCase() === "ADDITIONAL") || {};
      const next = {
        ...blankCustomer(),
        ownerName: c.ownerName || contact.name || "",
        ownerMobile: c.ownerMobile || contact.mobile || "",
        ownerAadhaarMasked: c.ownerAadhaarMasked || g.aadhaarMasked || "",
        ownerPan: c.ownerPan || "",
        ownerPincode: c.ownerPincode || "",
        ownerArea: c.ownerArea || "",
        ownerCity: c.ownerCity || "",
        ownerDistrict: c.ownerDistrict || "",
        ownerState: c.ownerState || "",
        ownerAddress: c.ownerAddress || "",
        legalName: c.localName || g.tradeName || g.legalName || "",
        tradeName: g.tradeName || "",
        businessType: c.businessType || "",
        firmType: c.firmType || g.gstProfile?.constitution || "",
        gstStatus: c.gstStatus || selectedGst.status || "",
        gstRange: c.gstRange || "",
        eInvoiceStatus: c.eInvoiceStatus || "",
        filingFrequency:
          c.filingFrequency || g.gstProfile?.filingStatus || "",
        partyType: c.partyType || "DEBITOR",
        registrationType:
          c.registrationType ||
          gstTypeFromApi(g.gstProfile?.taxpayerType) ||
          "UNKNOWN",
        gstin: selectedGst.value || "",
        gstApiVerified: String(selectedGst.status || "").toUpperCase() === "VERIFIED",
        pan: g.pan || "",
        email: contact.email || "",
        dealsInProducts: c.dealsInProducts || "",
        annualTurnover: c.annualTurnover || 0,
        address: a.address || g.registeredAddress || "",
        address2: additional.address || c.address2 || "",
        businessLatitude: geoValue(a.latitude),
        businessLongitude: geoValue(a.longitude),
        additionalLatitude: geoValue(additional.latitude),
        additionalLongitude: geoValue(additional.longitude),
        additionalPincode: additional.pincode || "",
        additionalArea: additional.area || "",
        additionalCity: additional.city || "",
        additionalDistrict: additional.district || "",
        additionalState: additional.state || "",
        companyContactNumber: c.companyContactNumber || contact.mobile || "",
        pincode: a.pincode || "",
        area: a.area || "",
        city: a.city || "",
        district: a.district || "",
        state: a.state || "",
        shopSize: c.shopSize || "",
        regionType: c.regionType || "LOCAL",
        paymentType: c.paymentType || "CASH",
        creditDays: c.creditDays || 0,
        creditLimit: c.creditLimit || 0,
        graceDays: c.graceDays || 0,
        assignedTransport: c.assignedTransport || "",
        assignedTransportGlobalId: c.assignedTransportGlobalId || "",
        assignedTransportBookingStationId:
          c.assignedTransportBookingStationId || "",
        assignedTransportDeliveryStationId:
          c.assignedTransportDeliveryStationId || "",
        assignedTransporters: Array.isArray(c.assignedTransporters) ? c.assignedTransporters : [],
        transporterMatchType: c.transporterMatchType || "NONE",
        serviceArea: c.serviceArea || "",
        salespersonId: c.salespersonId || "",
        priceList: c.priceList || "STANDARD",
        gradeCode: c.gradeCode || "",
        gradeDiscountPct: c.gradeDiscountPct || 0,
        geotagging: c.location?.latitude
          ? `${c.location.latitude},${c.location.longitude}`
          : "",
        portalLoginEnabled: Boolean(c.portalLoginEnabled),
        bankDetails: c.bankDetails?.length
          ? c.bankDetails.map((b) => ({ ...emptyBank(), ...b }))
          : [emptyBank()],
        financialYear: c.accountingProfile?.financialYear || currentFY(),
        openingBalance: c.accountingProfile?.openingBalance || 0,
        openingBalanceType: c.accountingProfile?.openingBalanceType || "DR",
      };
      setForm(next);
      setEdit(row);
      setShow(true);
      if (next.pincode) await lookupPincode("company", next.pincode,next.partyType);
      if (next.ownerPincode) await lookupPincode("owner", next.ownerPincode);
    } catch (e) {
      setMsg(e.message);
    }
  };
  useEffect(() => {
    if (approvalsOnly) return;
    const lookupEditId = getLookupEditId();
    const leadId = new URLSearchParams(getAppSearch()).get("leadId");
    if (lookupEditId) openEdit({ globalCustomerId: lookupEditId });
    else if (leadId) openCreateFromLead(leadId);
    else if (autoOpenCreate) openCreate();
  }, [autoOpenCreate, approvalsOnly]);
  const addBank = () =>
    setForm((f) => ({ ...f, bankDetails: [...f.bankDetails, emptyBank()] }));
  const updateBank = (i, k, v) =>
    setForm((f) => ({
      ...f,
      bankDetails: f.bankDetails.map((b, n) =>
        n === i ? { ...b, [k]: v } : b,
      ),
    }));
  const removeBank = (i) =>
    setForm((f) => ({
      ...f,
      bankDetails: f.bankDetails.filter((_, n) => n !== i),
    }));
  const lookupIfsc = async (i, raw) => {
    try {
      const code = normalizeIfsc(raw ?? form.bankDetails?.[i]?.ifsc);
      const row = await lookupIfscMaster(code);
      const auto = bankFieldsFromIfsc(row);
      setForm((f) => ({
        ...f,
        bankDetails: f.bankDetails.map((b, n) =>
          n === i ? { ...b, ...auto } : b,
        ),
      }));
      setMsg(`Bank details loaded from MASTER for ${code}`);
    } catch (e) {
      setMsg(e.message);
    }
  };
  const changeBankIfsc = (i, value) => {
    const code = normalizeIfsc(value).slice(0, 11);
    updateBank(i, "ifsc", code);
    if (code.length === 11) lookupIfsc(i, code);
  };

  const save = async () => {
    try {
      const migratedEdit = Boolean(edit?.migration?.legacyId);
      if (!form.legalName.trim())
        throw new Error("Company / Customer Name is required");

      // New V2 records keep the strict onboarding rules. Previous-DMS customers are
      // already usable and may be completed one field at a time without blocking Save.
      if (
        !edit &&
        !form.gstin &&
        !form.pan &&
        !form.ownerPan &&
        !form.ownerAadhaar
      )
        throw new Error(
          "GSTIN, Company PAN, Owner PAN or Owner Aadhaar is required",
        );
      const pin = digits(form.pincode).slice(0, 6);
      if (!migratedEdit && pin.length !== 6)
        throw new Error("Enter a valid 6-digit company pincode");
      if (migratedEdit && form.pincode && pin.length !== 6)
        throw new Error("Company pincode must contain 6 digits when entered");

      const hasFirmCity = Boolean(cityKey(firmLocation.city));
      if (!migratedEdit && !hasFirmCity)
        throw new Error(
          "Set the firm's City in Company Profile before creating customers",
        );
      const isCreditor = String(form.partyType || "").toUpperCase() === "CREDITOR";
      const nonLocal = Boolean(
        !isCreditor &&
        hasFirmCity &&
        form.city &&
        needsTransport(form.city, firmLocation.city),
      );
      for (const bank of form.bankDetails.filter(
        (b) => b.accountNumber || b.accountName || b.ifsc || b.bankName,
      )) {
        // Old DMS may have account data without IFSC. Do not block unrelated profile
        // updates; if IFSC is entered, however, it must be valid.
        if (
          bank.ifsc &&
          !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalizeIfsc(bank.ifsc))
        )
          throw new Error("Entered IFSC must be valid");
        if (!migratedEdit && !bank.ifsc)
          throw new Error("IFSC code is mandatory for every bank account");
      }

      if (!migratedEdit && !isCreditor) {
        if (!(assignment.users || []).length)
          throw new Error(
            `Pincode ${form.pincode} is not assigned to any Sales Person. Assign the pincode first, then create the customer.`,
          );
        if (assignment.requiresSelection && !form.salespersonId)
          throw new Error("Select a Sales Person assigned to this pincode");
      }

      const payload = {
        ...form,
        tradeName: form.legalName,
        salespersonId: isCreditor ? "" : form.salespersonId,
        regionType:
          hasFirmCity && form.city
            ? nonLocal
              ? "OUTSIDE"
              : "LOCAL"
            : form.regionType || "LOCAL",
        priceList: "STANDARD",
        aadhaar: digits(form.ownerAadhaar),
        mobile: form.companyContactNumber || form.ownerMobile,
        addresses: [
          {
            type: "BILLING",
            address: form.address,
            pincode: pin || form.pincode,
            area: form.area,
            city: form.city,
            district: form.district,
            state: form.state,
            latitude:
              form.businessLatitude === ""
                ? undefined
                : Number(form.businessLatitude),
            longitude:
              form.businessLongitude === ""
                ? undefined
                : Number(form.businessLongitude),
            capturedAt:
              form.businessLatitude !== "" && form.businessLongitude !== ""
                ? new Date().toISOString()
                : undefined,
          },
          ...(String(form.address2 || "").trim()
            ? [
                {
                  type: "ADDITIONAL",
                  address: form.address2,
                  pincode: form.additionalPincode,
                  area: form.additionalArea,
                  city: form.additionalCity,
                  district: form.additionalDistrict,
                  state: form.additionalState,
                  latitude:
                    form.additionalLatitude === ""
                      ? undefined
                      : Number(form.additionalLatitude),
                  longitude:
                    form.additionalLongitude === ""
                      ? undefined
                      : Number(form.additionalLongitude),
                  capturedAt:
                    form.additionalLatitude !== "" &&
                    form.additionalLongitude !== ""
                      ? new Date().toISOString()
                      : undefined,
                },
              ]
            : []),
        ],
        contacts: [
          {
            name: form.ownerName,
            mobile: form.companyContactNumber || form.ownerMobile,
            email: form.email,
            primary: true,
          },
        ],
        accountingProfile: {
          systemAccountCode:
            form.partyType === "CREDITOR"
              ? "SYS_SUNDRY_CREDITORS"
              : "SYS_SUNDRY_DEBTORS",
          ledgerName: `${form.legalName} A/c`,
          openingBalance: Number(form.openingBalance || 0),
          openingBalanceType: form.openingBalanceType,
          financialYear: form.financialYear,
        },
        bankDetails: form.bankDetails.filter(
          (b) => b.bankName || b.accountNumber || b.ifsc,
        ),
      };
      if (!payload.password) delete payload.password;
      const d = await api(
        edit ? `/customers/${edit.globalCustomerId}` : "/customers",
        { method: edit ? "PUT" : "POST", body: JSON.stringify(payload) },
      );
      setMsg(
        d?.message ||
          (!edit && String(user?.role).toUpperCase() === "SUPERADMIN"
            ? "Customer created and activated"
            : "Customer saved"),
      );
      if(form.sourceLeadId)localStorage.removeItem(conversionDraftKey(form.sourceLeadId));
      setShow(false);
      setEdit(null);
      await load(1);
      if (isLookupCreate() || getLookupEditId())
        notifyLookupCreated("customer", {
          id: d?.globalCustomerId || d?._id || edit?.globalCustomerId,
          name: d?.localName || form.legalName,
        });
    } catch (e) {
      setMsg(e.message);
    }
  };
  const deleteCustomer = async (r) => {
    if (!canDeleteCustomers)
      return setMsg("You do not have Delete permission for Customers");
    if (
      !confirm(
        `Delete ${r.localName} from the active customer list?\n\nCustomers already used in invoices, receipts, payments or ledger are protected automatically.`,
      )
    )
      return;
    try {
      const d = await api(`/customers/${r.globalCustomerId}`, {
        method: "DELETE",
        body: JSON.stringify({ remarks: "Deleted from customer master" }),
      });
      setSelected((x) =>
        x.filter((id) => String(id) !== String(r.globalCustomerId)),
      );
      setMsg(d?.message || "Customer deleted from active list");
      if (edit && String(edit.globalCustomerId) === String(r.globalCustomerId)) { setShow(false); setEdit(null); }
      const nextPage = rows.length === 1 && page > 1 ? page - 1 : page;
      await load(nextPage);
    } catch (e) {
      setMsg(e.message);
    }
  };
  const deleteAllCustomers = async () => {
    if (!canDeleteCustomers)
      return setMsg("You do not have Delete permission for Customers");
    if (
      !confirm(
        `DELETE ALL active customers accessible to you?\n\nThis applies to the full Customer Master, not only the current page or search result.\n\nV2 will safely delete/deactivate customers that have no transaction history. Customers used in invoices, receipts, payments or ledger will be protected and skipped.`,
      )
    )
      return;
    setDeletingAll(true);
    try {
      const d = await api("/customers/delete-all", {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      });
      const protectedCount = Number(d?.protected || 0);
      const sample = (d?.protectedCustomers || [])
        .slice(0, 8)
        .map((x) => x.name)
        .filter(Boolean);
      setMsg(
        `${d?.message || "Delete All completed"}${protectedCount && sample.length ? ` • Protected: ${sample.join(", ")}${protectedCount > sample.length ? "…" : ""}` : ""}`,
      );
      setSelected([]);
      await load(1);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setDeletingAll(false);
    }
  };
  const rowDraftValue = (row, field, fallback = "") => {
    const id = row?.globalCustomerId;
    return Object.prototype.hasOwnProperty.call(listDrafts[id] || {}, field)
      ? listDrafts[id][field]
      : fallback;
  };
  const setRowDraft = (row, field, value) => {
    const id = row?.globalCustomerId;
    if (!id) return;
    setListDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
  };
  const saveCustomerListRow = async (row, event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    const id = row?.globalCustomerId;
    const fields = listDrafts[id] || {};
    if (!id || !Object.keys(fields).length) {
      setMsg("No changes to save for this customer.");
      return;
    }
    try {
      setSavingCustomerId(id);
      const result = await api(`/customers/${id}/list-fields-save`, {
        method: "PUT",
        body: JSON.stringify({ fields }),
      });
      setMsg(result?.message || `${row?.localName || "Customer"} saved everywhere required.`);
      setListDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await load(page);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSavingCustomerId("");
    }
  };
  const saveAllCustomerListRows = async (event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    const entries = Object.entries(listDrafts).filter(([, fields]) => fields && Object.keys(fields).length);
    if (!entries.length) {
      setMsg("No customer changes to save.");
      return;
    }
    try {
      setSavingAllCustomers(true);
      const result = await api("/customers/list-fields-bulk-save", {
        method: "PUT",
        body: JSON.stringify({ customers: entries.map(([globalCustomerId, fields]) => ({ globalCustomerId, fields })) }),
      });
      const failedRows = Array.isArray(result?.failed) ? result.failed : [];
      const failedIds = new Set(failedRows.map((x) => String(x.globalCustomerId || "")));
      setListDrafts((prev) => {
        const next = { ...prev };
        entries.forEach(([id]) => { if (!failedIds.has(String(id))) delete next[id]; });
        return next;
      });
      setListEditIds(current=>current.filter(id=>failedIds.has(String(id))));
      const failed = Number(result?.failedCount ?? failedRows.length);
      const saved = Number(result?.savedCount ?? (entries.length - failed));
      const sample = failedRows.slice(0, 3).map((x) => `${x.name || x.globalCustomerId}: ${x.error}`).join(" | ");
      setMsg(`${saved} customer(s) saved${failed ? `; ${failed} failed${sample ? `: ${sample}` : ""}` : " successfully"}.`);
      await load(page);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSavingAllCustomers(false);
    }
  };

  const open360 = async (r) => {
    try {
      setView360(
        await api(
          `/customers/${r.globalCustomerId}/360?financialYear=${encodeURIComponent(fy)}`,
        ),
      );
    } catch (e) {
      setMsg(e.message);
    }
  };
  const reviewCustomer = async (r) => {
    try {
      const d = await api(`/customers/${r.globalCustomerId}`);
      setReview({ ...d.company, global: d.global });
    } catch (e) {
      setMsg(e.message);
    }
  };
  const approval = async (action) => {
    try {
      await api(`/customers/${review.globalCustomerId}/approval`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setReview(null);
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  if (show && !approvalsOnly)
    return (
      <>
        {form.sourceLeadId && (
          <div className="resultBanner good">
            Converting Sales Lead <strong>{form.sourceLeadId}</strong> →
            complete customer details → submit for verification → customer
            becomes ACTIVE only after approval.
          </div>
        )}
        {msg && <div className="resultBanner bad">{msg}</div>}
        <section className="panel">
          <div className="formTitle">
            <div>
              <h3>{edit ? "Edit Customer" : "Create Customer"}</h3>
              <span>Full old-DMS customer form in one page. No tabs.</span>
            </div>
            <div className="formTitleActions">
              <ScanAndFill
                documentType="CUSTOMER"
                targetPath="/dms/customers"
                onApply={applyCustomerScan}
              />
              <button className="iconBtn" onClick={() => setShow(false)}>
                <X />
              </button>
            </div>
          </div>
        </section>
        <CustomerFormFields
          form={form}
          setForm={setForm}
          change={change}
          edit={edit}
          searchGst={searchGst}
          lookupPincode={lookupPincode}
          selectArea={selectArea}
          companyAreas={companyAreas}
          ownerAreas={ownerAreas}
          assignment={assignment}
          loadAssignment={loadAssignment}
          firmLocation={firmLocation}
          deliveryMode={deliveryMode}
          transportRequired={transportRequired}
          transporterBusy={transporterBusy}
          transporterMatches={transporterMatches}
          transporterMatchType={transporterMatchType}
          grades={grades}
          setGrades={setGrades}
          updateBank={updateBank}
          changeBankIfsc={changeBankIfsc}
          lookupIfsc={lookupIfsc}
          removeBank={removeBank}
          addBank={addBank}
          captureGeo={captureGeo}
        />
        {["SUPERADMIN", "MASTER"].includes(
          String(user?.role || "").toUpperCase(),
        ) && (
          <div className="resultBanner good">
            Customers created by Superadmin/Master are activated immediately and
            do not require Customer Approval.
          </div>
        )}
        <div className="formActions" style={{ marginBottom: 24 }}>
          {edit && canDeleteCustomers && (
            <button className="btn dangerBtn" onClick={() => deleteCustomer(edit)}>
              <Trash2 /> Delete Customer
            </button>
          )}
          <button className="btn ghost" onClick={() => setShow(false)}>
            Cancel
          </button>
          <button className="btn primary" onClick={save}>
            {edit
              ? "Update Customer"
              : ["SUPERADMIN", "MASTER"].includes(
                    String(user?.role || "").toUpperCase(),
                  )
                ? "Create & Activate Customer"
                : "Create Customer"}
          </button>
        </div>
      </>
    );

  return (
    <>
      {!embedded && (
        <PageHeader
          title={approvalsOnly ? "Customer Approvals" : "Customers"}
          description="Full customer master and pincode-based salesperson assignment."
        />
      )}
      {msg && <div className="resultBanner good">{msg}</div>}
      <section className="panel">
        <div className="masterActionRow">
          <div className="searchBox"><Search/><input value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==="Enter"&&load(1)} placeholder="Search customer..."/></div>
          {!approvalsOnly&&<>
            <button className="btn primary" disabled={!canCreateCustomers} onClick={openCreate}><Plus size={15}/>Create Customer</button>
            <button className="btn ghost" onClick={downloadCustomerBulkTemplate}><Download size={15}/>Template</button>
            <button className="btn ghost" disabled={bulkBusy||!canCreateCustomers} onClick={()=>bulkUploadInput.current?.click()}><Upload size={15}/>Bulk Upload & Review</button>
            <input ref={bulkUploadInput} hidden type="file" accept=".xlsx,.xls,.csv" onChange={e=>previewCustomerBulk(e.target.files?.[0])}/>
            {isSuperAdmin&&<button className="btn ghost" disabled={downloadingData} onClick={downloadCustomerData}><Download size={15}/>Download Data</button>}
            <span>{selected.length} selected</span>
            <button className="btn ghost" disabled={!selected.length||!canEditCustomers} onClick={()=>setListEditIds([...selected])}><Pencil size={15}/>Edit Selected</button>
            <button className="btn primary" disabled={!canEditCustomers||savingAllCustomers||!Object.keys(listDrafts).length} onClick={saveAllCustomerListRows}>{savingAllCustomers?"Saving...":"Save Changes"}</button>
          </>}
          <button className="btn ghost" onClick={()=>load()}><RefreshCw size={15}/>Refresh</button>
        </div>
        {bulkNotice&&<div className="resultBanner">{bulkNotice}</div>}
        {!approvalsOnly && (
          <div className="customerTypeTabs" role="tablist" aria-label="Customer type">
            {[
              ["ALL", "All"],
              ["DEBITOR", "Customers (Debtors)"],
              ["CREDITOR", "Suppliers (Creditors)"],
              ["BOTH", "Both"],
              ["OTHER", "Other"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`btn ${customerType === value ? "primary" : "ghost"}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCustomerType(value);
                  setPage(1);
                }}
              >
                {label} ({Number(typeCounts?.[value] || 0)})
              </button>
            ))}
          </div>
        )}
        <DataTable
          rows={rows}
          selectable={!approvalsOnly}
          selectedIds={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          rowId={(r) => r?.globalCustomerId || r?._id || r?.id || "customer-row"}
          columns={[
            {
              key: "localName",
              label: "Customer",
              render: (r) => (
                <div className="customerCell">
                  <EditMasterLink onClick={() => openEdit(r)}>
                    {safeText(r?.localName, "Unnamed Customer")}
                  </EditMasterLink>
                  <small>{safeText(r?.displayIdentifier, "—")}</small>
                </div>
              ),
            },
            {
              key: "gstin",
              label: "GSTIN",
              render: (r) => {
                const gst = customerGstRecord(r);
                const verified = String(gst?.status || "").toUpperCase() === "VERIFIED";
                return <div><span>{safeText(gst?.value, "—")}</span>{verified && <small style={{display:"block",fontWeight:700}}>✓ Verified GSTIN</small>}</div>;
              },
            },
            {
              key: "transporter",
              label: "Transporter",
              render: (r) => {
                if (String(r?.partyType || "").toUpperCase() === "CREDITOR") return <small>Not required</small>;
                const mapped = Array.isArray(r?.assignedTransporters) ? r.assignedTransporters : [];
                if (!mapped.length) return <small>Not mapped</small>;
                return (
                  <div>
                    {mapped.map((t, index) => (
                      <div key={`${t.transporterId || t.globalTransporterId || index}`}>
                        {t.transporterName || "Transporter"}
                      </div>
                    ))}
                    <small>{r.transporterMatchType === "PINCODE" ? "Exact pincode" : r.transporterMatchType === "CITY" ? "City fallback" : "Auto mapped"}</small>
                  </div>
                );
              },
            },
            {
              key: "salesperson",
              label: "Sales Person",
              render: (r) => String(r?.partyType || "").toUpperCase() === "CREDITOR" ? <small>Not required</small> : (
                <select disabled={!canEditCustomers||!selected.includes(r.globalCustomerId)||!listEditIds.includes(r.globalCustomerId)} onClick={(e) => e.stopPropagation()} value={rowDraftValue(r, "salespersonId", r?.salespersonId || "")} onChange={(e) => setRowDraft(r, "salespersonId", e.target.value)}>
                  <option value="">Select Sales Person</option>
                  {salesUsers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                </select>
              ),
            },
            {
              key: "password",
              label: "Password",
              render: (r) => (
                <input disabled={!canEditCustomers||!selected.includes(r.globalCustomerId)||!listEditIds.includes(r.globalCustomerId)} onClick={(e) => e.stopPropagation()} type="password" value={rowDraftValue(r, "password", "")} placeholder={r?.portalLoginEnabled ? "Set new password" : "Set password"} onChange={(e) => setRowDraft(r, "password", e.target.value)} />
              ),
            },
            {
              key: "paymentType",
              label: "Payment Type",
              render: (r) => (
                <select disabled={!canEditCustomers||!selected.includes(r.globalCustomerId)||!listEditIds.includes(r.globalCustomerId)} onClick={(e) => e.stopPropagation()} value={rowDraftValue(r, "paymentType", r?.paymentType || "CASH")} onChange={(e) => setRowDraft(r, "paymentType", e.target.value)}>
                  <option value="CASH">Cash</option><option value="CREDIT">Credit</option>
                </select>
              ),
            },
            {
              key: "openingBalance",
              label: "Opening Balance",
              render: (r) => (
                <input disabled={!canEditCustomers||!selected.includes(r.globalCustomerId)||!listEditIds.includes(r.globalCustomerId)} onClick={(e) => e.stopPropagation()} type="number" value={rowDraftValue(r, "openingBalance", Number(r?.accountingProfile?.openingBalance || 0))} onChange={(e) => setRowDraft(r, "openingBalance", e.target.value)} style={{width:110}} />
              ),
            },
            {
              key: "gradeCode",
              label: "Grade",
              render: (r) => (
                <select disabled={!canEditCustomers||!selected.includes(r.globalCustomerId)||!listEditIds.includes(r.globalCustomerId)} onClick={(e) => e.stopPropagation()} value={rowDraftValue(r, "gradeCode", r?.gradeCode || "")} onChange={(e) => setRowDraft(r, "gradeCode", e.target.value)}>
                  <option value="">No Grade</option>
                  {grades.map((g) => <option key={g._id || g.code} value={g.code}>{g.name || g.code}</option>)}
                </select>
              ),
            },
            {
              key: "pincode",
              label: "Pincode",
              render: (r) => safeText(billingAddressOf(r?.addresses)?.pincode, "—"),
            },
            {key:"partyType",label:"Party Type",render:r=>safeText(r.partyType,"?")},
            {key:"registrationType",label:"GST Type",render:r=>safeText(r.registrationType,"?")},
            {key:"pan",label:"Company PAN",render:r=>safeText(r.global?.pan,"?")},
            {key:"ownerName",label:"Owner",render:r=>safeText(r.ownerName,"?")},
            {key:"ownerMobile",label:"Owner Mobile",render:r=>safeText(r.ownerMobile,"?")},
            {key:"contactNumber",label:"Contact Number",render:r=>safeText(r.companyContactNumber,"?")},
            {key:"email",label:"Email",render:r=>safeText(r.contacts?.find(c=>c.email)?.email,"?")},
            {key:"businessType",label:"Business Type",render:r=>safeText(r.businessType,"?")},
            {key:"firmType",label:"Firm Type",render:r=>safeText(r.firmType,"?")},
            {key:"gstRange",label:"Range",render:r=>safeText(r.gstRange,"?")},
            {key:"address",label:"Business Address",render:r=>safeText(billingAddressOf(r.addresses).address,"?")},
            {key:"additionalAddress",label:"Additional Address",render:r=>safeText(r.address2,"?")},
            {key:"area",label:"Area",render:r=>safeText(billingAddressOf(r.addresses).area,"?")},
            {key:"city",label:"City",render:r=>safeText(billingAddressOf(r.addresses).city,"?")},
            {key:"district",label:"District",render:r=>safeText(billingAddressOf(r.addresses).district,"?")},
            {key:"state",label:"State",render:r=>safeText(billingAddressOf(r.addresses).state,"?")},
            {key:"creditDays",label:"Credit Days",render:r=>safeText(r.creditDays,"?")},
            {key:"creditLimit",label:"Credit Limit",render:r=>safeText(r.creditLimit,"?")},
            {key:"graceDays",label:"Grace Days",render:r=>safeText(r.graceDays,"?")},
            {key:"gstStatus",label:"GST Status",render:r=>safeText(r.gstStatus,"\u2014")},
            {key:"eInvoiceStatus",label:"E-Invoice Status",render:r=>safeText(r.eInvoiceStatus,"\u2014")},
            {key:"filingFrequency",label:"Filing Frequency",render:r=>safeText(r.filingFrequency,"\u2014")},
            {key:"dealsInProducts",label:"Deals in Products",render:r=>safeText(r.dealsInProducts,"\u2014")},
            {key:"annualTurnover",label:"Annual Turnover",render:r=>safeText(r.annualTurnover,"\u2014")},
            {key:"shopSize",label:"Shop Size",render:r=>safeText(r.shopSize,"\u2014")},
            {key:"category",label:"Category",render:r=>safeText(r.category,"\u2014")},
            {key:"ownerPincode",label:"Owner Pincode",render:r=>safeText(r.ownerPincode,"\u2014")},
            {key:"ownerAddress",label:"Owner Address",render:r=>safeText(r.ownerAddress,"\u2014")},
            {key:"openingType",label:"Opening Type",render:r=>safeText(r.accountingProfile?.openingBalanceType,"\u2014")},
            {key:"financialYear",label:"Financial Year",render:r=>safeText(r.accountingProfile?.financialYear,"\u2014")},
            {key:"bankNames",label:"Banks",render:r=>safeText((r.bankDetails||[]).map(b=>b.bankName).filter(Boolean).join("; "),"\u2014")},
            {key:"bankAccounts",label:"Bank Accounts",render:r=>safeText((r.bankDetails||[]).map(b=>b.accountNumber).filter(Boolean).join("; "),"\u2014")},
            {key:"ifsc",label:"IFSC",render:r=>safeText((r.bankDetails||[]).map(b=>b.ifsc).filter(Boolean).join("; "),"\u2014")},
            {key:"businessLatitude",label:"Latitude",render:r=>safeText(billingAddressOf(r.addresses).latitude,"\u2014")},
            {key:"businessLongitude",label:"Longitude",render:r=>safeText(billingAddressOf(r.addresses).longitude,"\u2014")},
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusBadge value={safeText(r?.status, "—")} />,
            },
            ...(approvalsOnly ? [{
              key: "actions",
              label: "Actions",
              render: (r) => canApprove(user) ? (
                <button title="Review Customer" onClick={() => reviewCustomer(r)}><UserCheck /></button>
              ) : null,
            }] : []),
          ]}
        />
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => load(page - 1)}>
            <ChevronLeft />
          </button>
          <span>
            Page {page} / {meta.pages || 1} • {meta.total || 0}
          </span>
          <button disabled={page >= meta.pages} onClick={() => load(page + 1)}>
            <ChevronRight />
          </button>
        </div>
      </section>

      <style>{`.customerTypeTabs{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px}.customerTypeTabs .btn{min-width:auto}`}</style>
      {bulkReview && bulkStage === "QUICK" && (
        <CustomerBulkReviewModal
          review={bulkReview}
          busy={bulkBusy}
          onClose={() => {
            setBulkReview(null);
            setBulkStage("QUICK");
          }}
          onChangeRow={updateBulkReviewRow}
          onRemoveRow={removeBulkReviewRow}
          onApplyAll={applyBulkReviewValue}
          onChangeGst={(index,value) => lookupBulkReviewGst(index,value)}
          onContinue={continueToFullBulkReview}
        />
      )}
      {bulkReview && bulkStage === "FULL" && (
        <CustomerBulkFullReviewModal
          review={bulkReview}
          busy={bulkBusy}
          grades={grades}
          setGrades={setGrades}
          firmLocation={firmLocation}
          lookupCustomerGst={lookupCustomerGst}
          onApplyAll={applyBulkReviewValue}
          onBack={() => setBulkStage("QUICK")}
          onClose={() => {
            setBulkReview(null);
            setBulkStage("QUICK");
          }}
          onChangeRow={replaceBulkReviewRow}
          onRemoveRow={removeBulkReviewRow}
          onImport={commitCustomerBulk}
        />
      )}
      {review && (
        <div className="modalOverlay">
          <section className="panel modalPanel extraWideModal">
            <div className="formTitle">
              <div>
                <h3>Customer Approval</h3>
                <span>{review.localName}</span>
              </div>
              <button className="iconBtn" onClick={() => setReview(null)}>
                <X />
              </button>
            </div>
            <div className="approvalCards">
              <div>
                <span>Customer</span>
                <strong>{review.localName}</strong>
              </div>
              <div>
                <span>Owner</span>
                <strong>{review.ownerName || "—"}</strong>
              </div>
              <div>
                <span>Payment</span>
                <strong>{review.paymentType}</strong>
                <small>
                  ₹{Number(review.creditLimit || 0).toLocaleString("en-IN")}
                </small>
              </div>
            </div>
            <div className="formActions">
              <button
                className="btn ghost danger"
                onClick={() => approval("REJECT")}
              >
                Reject
              </button>
              <button
                className="btn ghost"
                onClick={() => approval("SEND_BACK")}
              >
                Send Back
              </button>
              <button
                className="btn primary"
                onClick={() => approval("APPROVE")}
              >
                Approve
              </button>
            </div>
          </section>
        </div>
      )}
      {view360 && (
        <div className="modalOverlay">
          <section className="panel modalPanel extraWideModal">
            <div className="formTitle">
              <div>
                <h3>{view360.company?.localName} — Customer 360°</h3>
              </div>
              <button className="iconBtn" onClick={() => setView360(null)}>
                <X />
              </button>
            </div>
            <div className="toolbar">
              <label>
                Financial Year{" "}
                <input value={fy} onChange={(e) => setFy(e.target.value)} />
              </label>
            </div>
            <div className="approvalCards">
              <div>
                <span>Sales</span>
                <strong>
                  ₹
                  {Number(view360.financial?.sales || 0).toLocaleString(
                    "en-IN",
                  )}
                </strong>
              </div>
              <div>
                <span>Receipts</span>
                <strong>
                  ₹
                  {Number(view360.financial?.receipts || 0).toLocaleString(
                    "en-IN",
                  )}
                </strong>
              </div>
              <div>
                <span>Outstanding</span>
                <strong>
                  ₹
                  {Number(view360.financial?.outstanding || 0).toLocaleString(
                    "en-IN",
                  )}
                </strong>
              </div>
              <div>
                <span>Owner</span>
                <strong>{view360.company?.ownerName || "—"}</strong>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function CustomerBulkReviewModal({
  review,
  busy,
  onClose,
  onChangeRow,
  onRemoveRow,
  onApplyAll,
  onChangeGst,
  onContinue,
}) {
  const rows = review?.rows || [];
  const incompleteCount = rows.filter(
    (row) => customerBulkErrors(row).length,
  ).length;
  return (
    <div className="modalOverlay">
      <section
        className="panel modalPanel"
        style={{
          width: "96vw",
          maxWidth: "1600px",
          height: "90vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div className="formTitle">
          <div>
            <h3>Step 1 of 2 — Quick Customer Preview</h3>
            <span>
              {review.fileName || "Uploaded file"} • {rows.length} row(s) •{" "}
              <b style={{ color: incompleteCount ? "#b54708" : "#067647" }}>
                {incompleteCount
                  ? `${incompleteCount} have missing basic fields — allowed here`
                  : "Basic fields available"}
              </b>
            </span>
          </div>
          <button className="iconBtn" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="resultBanner good" style={{ marginBottom: 10 }}>
          <CheckCircle2 size={16} />
          <div>
            <strong>Nothing is saved during this preview.</strong>
            <span>
              Blank cells are allowed. Make quick spreadsheet-style corrections
              here, then continue to the full expandable customer forms.
            </span>
          </div>
        </div>
        <CustomerBulkFillAll busy={busy} count={rows.length} onApplyAll={onApplyAll}/>
        <div
          className="tableWrap"
          style={{
            overflow: "auto",
            flex: 1,
            border: "1px solid var(--border, #d0d5dd)",
            borderRadius: 10,
          }}
        >
          <table
            style={{ minWidth: Math.max(1600, bulkUploadFields.length * 150) }}
          >
            <thead>
              <tr>
                <th
                  style={{
                    position: "sticky",
                    left: 0,
                    zIndex: 4,
                    background: "var(--panel,#fff)",
                  }}
                >
                  Row
                </th>
                <th
                  style={{
                    position: "sticky",
                    left: 58,
                    zIndex: 4,
                    background: "var(--panel,#fff)",
                  }}
                >
                  Status
                </th>
                {bulkUploadFields.map((f) => (
                  <th key={f.key}>{f.label}</th>
                ))}
                <th>Remove</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const errors = customerBulkErrors(row);
                return (
                  <tr
                    key={`${row.sourceRow || index}-${index}`}
                    style={
                      errors.length
                        ? { background: "rgba(181,71,8,.04)" }
                        : undefined
                    }
                  >
                    <td
                      style={{
                        position: "sticky",
                        left: 0,
                        zIndex: 2,
                        background: "inherit",
                        fontWeight: 700,
                      }}
                    >
                      {row.sourceRow || index + 2}
                    </td>
                    <td
                      style={{
                        position: "sticky",
                        left: 58,
                        zIndex: 2,
                        background: "inherit",
                        minWidth: 190,
                      }}
                    >
                      {errors.length ? (
                        <span
                          title={errors.join(" • ")}
                          style={{
                            display: "inline-flex",
                            gap: 5,
                            alignItems: "center",
                            color: "#b54708",
                          }}
                        >
                          <AlertTriangle size={14} />
                          Incomplete — can continue
                        </span>
                      ) : (
                        <span
                          style={{
                            display: "inline-flex",
                            gap: 5,
                            alignItems: "center",
                            color: "#067647",
                          }}
                        >
                          <CheckCircle2 size={14} />
                          Looks good
                        </span>
                      )}
                    </td>
                    {bulkUploadFields.map((field) => (
                      <td
                        key={field.key}
                        style={{
                          minWidth: field.key === "gstin" ? 260 : field.key.includes("address") ? 220 : 145,
                        }}
                      >
                        <div className={field.key === "gstin" ? "gstInputRow gstNumberRow" : undefined}>
                        <BulkReviewInput
                          field={field}
                          value={row[field.key] ?? ""}
                          onChange={(value) => {
                            const next = field.key === "gstin" ? normalizeCustomerGstin(value) : value;
                            onChangeRow(index, field.key, next);
                          }}
                        />
                        {field.key === "gstin" && <GstFetchButton gstin={row.gstin} onFetch={value => onChangeGst(index, value)}/>}
                        </div>
                      </td>
                    ))}
                    <td>
                      <button
                        className="iconBtn"
                        title="Remove row from this import"
                        onClick={() => onRemoveRow(index)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div
          className="formActions"
          style={{ paddingTop: 12, justifyContent: "space-between" }}
        >
          <div className="tableSubText">
            Step 1 never blocks because of empty cells. Step 2 contains the
            complete Create Customer form for every row.
          </div>
          <div className="toolbarActions">
            <button className="btn ghost" onClick={onClose}>
              Cancel Import
            </button>
            <button
              className="btn primary"
              disabled={busy || !rows.length}
              onClick={onContinue}
            >
              Continue to Full Customer Forms <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function BulkReviewInput({ field, value, onChange, compact = false }) {
  if (field.type === "select")
    return (
      <select
        style={compact ? { minWidth: 160 } : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value=""></option>
        {(field.options || []).map((option) => (
          <option key={option} value={option}>
            {String(option).replaceAll("_", " ")}
          </option>
        ))}
      </select>
    );
  return (
    <input
      style={compact ? { minWidth: 180 } : undefined}
      type={field.type === "number" ? "number" : "text"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function CustomerBulkFullReviewModal({
  review,
  busy,
  grades,
  setGrades,
  firmLocation,
  lookupCustomerGst,
  onApplyAll,
  onBack,
  onClose,
  onChangeRow,
  onRemoveRow,
  onImport,
}) {
  const rows = review?.rows || [];
  const [openRows, setOpenRows] = useState(() => ({ 0: true }));
  const invalidCount = rows.filter(
    (row) => customerBulkErrors(row).length,
  ).length;
  const toggle = (index) =>
    setOpenRows((prev) => ({ ...prev, [index]: !prev[index] }));
  const openAll = () =>
    setOpenRows(Object.fromEntries(rows.map((_, i) => [i, true])));
  const closeAll = () => setOpenRows({});
  return (
    <div className="modalOverlay">
      <section
        className="panel modalPanel"
        style={{
          width: "96vw",
          maxWidth: "1500px",
          height: "94vh",
          display: "flex",
          flexDirection: "column",
          padding: 0,
          overflow: "hidden",
        }}
      >
        <div
          className="formTitle"
          style={{
            padding: "16px 18px",
            borderBottom: "1px solid var(--border,#d0d5dd)",
          }}
        >
          <div>
            <h3>Step 2 of 2 — Full Customer Form Review</h3>
            <span>
              {review.fileName || "Uploaded file"} • {rows.length} customer(s) •
              expand each customer and review the same details used in Create
              Customer
            </span>
          </div>
          <button className="iconBtn" onClick={onClose}>
            <X />
          </button>
        </div>
        <div style={{ padding: "12px 18px 0" }}>
          <div className="resultBanner good">
            <CheckCircle2 size={16} />
            <div>
              <strong>Still nothing has been imported.</strong>
              <span>
                Every uploaded value is prefilled below. Complete only what you
                want now; use the expandable forms to inspect the full customer
                profile.
              </span>
            </div>
          </div>
        </div>
        <div style={{padding:"0 18px"}}><CustomerBulkFillAll busy={busy} count={rows.length} onApplyAll={onApplyAll}/></div>
        <div
          className="toolbar"
          style={{ padding: "10px 18px", flexWrap: "wrap" }}
        >
          <div className="toolbarActions">
            <button className="btn ghost" onClick={openAll}>
              Expand All
            </button>
            <button className="btn ghost" onClick={closeAll}>
              Collapse All
            </button>
          </div>
          <div className="tableSubText">
            {invalidCount
              ? `${invalidCount} customer(s) still miss the minimum identity needed for final import. Other blank fields are okay.`
              : "All customers have minimum identity fields."}
          </div>
        </div>
        <div style={{ flex: 1, overflow: "auto", padding: "0 18px 18px" }}>
          <style>{`
    .bulkCustomerAccordion{border:1px solid var(--border,#d0d5dd);border-radius:12px;margin-bottom:12px;overflow:hidden;background:var(--panel,#fff)}
    .bulkCustomerAccordionHeader{width:100%;border:0;background:transparent;display:grid;grid-template-columns:36px minmax(220px,1.4fr) minmax(160px,1fr) minmax(140px,.8fr) minmax(150px,.8fr) 120px;gap:10px;align-items:center;text-align:left;padding:13px 14px;cursor:pointer}
    .bulkCustomerAccordionHeader:hover{background:rgba(16,24,40,.025)}
    .bulkCustomerAccordionBody{padding:14px;border-top:1px solid var(--border,#d0d5dd);background:rgba(16,24,40,.012)}
    .bulkRowStatus{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700}
    @media(max-width:1100px){.bulkCustomerAccordionHeader{grid-template-columns:32px 1fr 120px}.bulkHideSmall{display:none}}
   `}</style>
          {rows.map((row, index) => {
            const errors = customerBulkErrors(row);
            const open = Boolean(openRows[index]);
            return (
              <div
                className="bulkCustomerAccordion"
                key={`${row.sourceRow || index}-${index}`}
              >
                <div style={{ display: "flex", alignItems: "stretch" }}>
                  <button
                    className="bulkCustomerAccordionHeader"
                    onClick={() => toggle(index)}
                  >
                    <ChevronRight
                      size={18}
                      style={{
                        transform: open ? "rotate(90deg)" : "none",
                        transition: "transform .15s",
                      }}
                    />
                    <div>
                      <strong>
                        {row.legalName ||
                          `Customer Row ${row.sourceRow || index + 2}`}
                      </strong>
                      <div className="tableSubText">
                        Uploaded row {row.sourceRow || index + 2}
                      </div>
                    </div>
                    <div className="bulkHideSmall">
                      <strong>
                        {row.gstin ||
                          row.pan ||
                          row.ownerPan ||
                          "No GST/PAN yet"}
                      </strong>
                      <div className="tableSubText">Identity</div>
                    </div>
                    <div className="bulkHideSmall">
                      <strong>{row.pincode || "—"}</strong>
                      <div className="tableSubText">Pincode</div>
                    </div>
                    <div className="bulkHideSmall">
                      <strong>
                        {row.ownerMobile || row.companyContactNumber || "—"}
                      </strong>
                      <div className="tableSubText">Contact</div>
                    </div>
                    <div>
                      {errors.length ? (
                        <span
                          className="bulkRowStatus"
                          style={{ color: "#b42318" }}
                        >
                          <AlertTriangle size={14} />
                          Needs identity
                        </span>
                      ) : (
                        <span
                          className="bulkRowStatus"
                          style={{ color: "#067647" }}
                        >
                          <CheckCircle2 size={14} />
                          Importable
                        </span>
                      )}
                    </div>
                  </button>
                  <button
                    className="iconBtn"
                    style={{ margin: "10px 10px 10px 0", alignSelf: "center" }}
                    title="Remove customer from this import"
                    onClick={() => onRemoveRow(index)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {open && (
                  <div className="bulkCustomerAccordionBody">
                    <BulkCustomerExpandedForm
                      row={row}
                      index={index}
                      grades={grades}
                      setGrades={setGrades}
                      firmLocation={firmLocation}
                      lookupCustomerGst={lookupCustomerGst}
                      onChange={(next) => onChangeRow(index, next, row.sourceRow)}
                    />
                    {errors.length > 0 && (
                      <div
                        className="resultBanner bad"
                        style={{ marginTop: 12 }}
                      >
                        <AlertTriangle size={16} />
                        <div>
                          <strong>
                            Minimum identity still required for this row
                          </strong>
                          <span>{errors.join(" • ")}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div
          className="formActions"
          style={{
            padding: "12px 18px",
            borderTop: "1px solid var(--border,#d0d5dd)",
            justifyContent: "space-between",
            background: "var(--panel,#fff)",
          }}
        >
          <button className="btn ghost" onClick={onBack}>
            <ChevronLeft size={16} />
            Back to Quick Preview
          </button>
          <div className="toolbarActions">
            <button className="btn ghost" onClick={onClose}>
              Cancel Import
            </button>
            <button
              className="btn primary"
              disabled={busy || !rows.length}
              onClick={onImport}
            >
              {busy
                ? "Importing..."
                : `Final Import ${rows.length} Customer${rows.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function BulkCustomerExpandedForm({row, grades = [], setGrades, firmLocation = {}, onChange, lookupCustomerGst}) {
  const [companyAreas,setCompanyAreas] = useState([]);
  const [ownerAreas,setOwnerAreas] = useState([]);
  const [assignment,setAssignment] = useState({users:[],requiresSelection:false,autoUserId:""});
  const [transporterMatches,setTransporterMatches] = useState([]);
  const [transporterMatchType,setTransporterMatchType] = useState("NONE");
  const [transporterBusy,setTransporterBusy] = useState(false);
  const [localMsg,setLocalMsg] = useState("");
  const rowRef = useRef(row);
  rowRef.current = row;
  const gstSequence = useRef(0);
  const setForm = update => onChange(current => typeof update === "function" ? update(current) : update);
  const patch = values => setForm(current => ({...current,...values}));
  const change = (key,value) => {
    if (key === "gstin") gstSequence.current++;
    patch({[key]:value,...(key === "gstin" ? {gstApiVerified:false,_gstLookupDone:""} : {})});
  };
  const form = {...blankCustomer(),...row,bankDetails:Array.isArray(row.bankDetails) && row.bankDetails.length ? row.bankDetails : [emptyBank()]};
  const updateBank = (index,key,value) => setForm(current => ({...current,bankDetails:(current.bankDetails || [emptyBank()]).map((bank,i) => i === index ? {...bank,[key]:value} : bank)}));
  const addBank = () => setForm(current => ({...current,bankDetails:[...(current.bankDetails || []),emptyBank()]}));
  const removeBank = index => setForm(current => ({...current,bankDetails:current.bankDetails.filter((_,i) => i !== index)}));
  const lookupIfsc = async (index,raw) => {
    const code = normalizeIfsc(raw);
    try {
      const auto = bankFieldsFromIfsc(await lookupIfscMaster(code));
      setForm(current => ({...current,bankDetails:current.bankDetails.map((bank,i) => i === index && normalizeIfsc(bank.ifsc) === code ? {...bank,...auto} : bank)}));
      setLocalMsg(`Bank details loaded for ${code}`);
    } catch (error) {setLocalMsg(error.message);}
  };
  const changeBankIfsc = (index,value) => {
    const code = normalizeIfsc(value).slice(0,11);
    updateBank(index,"ifsc",code);
    if (code.length === 11) lookupIfsc(index,code);
  };
  const loadAssignment = async (pin,partyType=rowRef.current.partyType) => {
    if (String(partyType).toUpperCase() === "CREDITOR") {setAssignment({users:[],requiresSelection:false,autoUserId:""});setForm(current=>({...current,salespersonId:""}));return;}
    const p = digits(pin).slice(0,6);
    if (p.length !== 6) {setAssignment({users:[],requiresSelection:false,autoUserId:""});return;}
    try {
      const result = await api(`/access/assignment-options?pincode=${p}`);
      if (rowRef.current.pincode !== p) return;
      setAssignment(result);
      setForm(current => ({...current,salespersonId:String(current.partyType).toUpperCase() === "CREDITOR" ? "" : result.autoUserId || ((result.users || []).some(user => String(user._id) === String(current.salespersonId)) ? current.salespersonId : "")}));
    } catch (error) {setLocalMsg(error.message);}
  };
  const lookupPincode = async (kind,raw) => {
    const p = digits(raw).slice(0,6),key = kind === "owner" ? "ownerPincode" : "pincode";
    patch({[key]:p});
  };
  useEffect(() => {
    let cancelled = false;
    const p = digits(row.pincode).slice(0,6);
    if (p.length !== 6) {setCompanyAreas([]);setAssignment({users:[],requiresSelection:false,autoUserId:""});return;}
    api(`/access/pincode-lookup/${p}`).then(result => {
      if (cancelled) return;
      const areas = result.alternatives?.length ? result.alternatives : [result],first = areas[0] || result;
      setCompanyAreas(areas);
      setForm(current => {
        if (digits(current.pincode).slice(0,6) !== p) return current;
        const selected = areas.find(area => area.area === current.area) || first;
        return {...current,pincode:p,area:selected.area || "",city:selected.city || selected.area || result.city || "",district:selected.district || result.district || "",state:selected.state || result.state || "",serviceArea:current.serviceArea || selected.area || ""};
      });
    }).catch(error => {if (!cancelled) setLocalMsg(error.message);});
    loadAssignment(p);
    return () => {cancelled = true;};
  },[row.pincode]);
  useEffect(() => {
    let cancelled = false;
    const p = digits(row.ownerPincode).slice(0,6);
    if (p.length !== 6) {setOwnerAreas([]);return;}
    api(`/access/pincode-lookup/${p}`).then(result => {
      if (cancelled) return;
      const areas = result.alternatives?.length ? result.alternatives : [result],first = areas[0] || result;
      setOwnerAreas(areas);
      setForm(current => {
        if (digits(current.ownerPincode).slice(0,6) !== p) return current;
        const selected = areas.find(area => area.area === current.ownerArea) || first;
        return {...current,ownerArea:selected.area || "",ownerCity:selected.city || selected.area || result.city || "",ownerDistrict:selected.district || result.district || "",ownerState:selected.state || result.state || ""};
      });
    }).catch(error => {if (!cancelled) setLocalMsg(error.message);});
    return () => {cancelled = true;};
  },[row.ownerPincode]);
  useEffect(() => {
    let cancelled = false;
    const p = digits(row.pincode).slice(0,6),city = String(row.city || "");
    if (p.length !== 6 && !city) {setTransporterMatches([]);setTransporterMatchType("NONE");return;}
    setTransporterBusy(true);
    api(`/operations/transporters/customer-match?pincode=${encodeURIComponent(p)}&city=${encodeURIComponent(city)}`).then(result => {
      if (!cancelled) {setTransporterMatches(result.items || []);setTransporterMatchType(result.matchType || "NONE");}
    }).catch(error => {if (!cancelled) setLocalMsg(error.message);}).finally(() => {if (!cancelled) setTransporterBusy(false);});
    return () => {cancelled = true;};
  },[row.pincode,row.city]);
  const selectArea = (kind,value) => {
    const first = (kind === "owner" ? ownerAreas : companyAreas).find(area => area.area === value);
    if (!first) return;
    patch(kind === "owner" ? {ownerArea:value,ownerCity:first.city || value,ownerDistrict:first.district || "",ownerState:first.state || ""}
      : {area:value,city:first.city || value,district:first.district || "",state:first.state || ""});
  };
  const searchGst = async raw => {
    const gstin = normalizeCustomerGstin(raw);
    if (gstin.length !== 15) return;
    const sequence = ++gstSequence.current;
    setLocalMsg("Fetching current GST details...");
    try {
      const result = await lookupCustomerGst(gstin, true);
      if (sequence !== gstSequence.current || normalizeCustomerGstin(rowRef.current.gstin) !== gstin) return;
      setForm(current => normalizeCustomerGstin(current.gstin) === gstin ? {...customerFormFromGst(current,result,gstin),_gstLookupDone:gstin} : current);
      setLocalMsg("GST details fetched and saved to the Global Customer Registry.");
    } catch (error) {if (sequence === gstSequence.current) setLocalMsg(error.message);}
  };
  useEffect(() => () => {gstSequence.current++;}, []);
  const captureGeo = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(position => change("geotagging",`${position.coords.latitude},${position.coords.longitude}`),error => setLocalMsg(error.message),{enableHighAccuracy:true}) : setLocalMsg("Geolocation not supported");
  const transportRequired = needsTransport(row.city,firmLocation.city);
  const deliveryMode = !row.city ? "PENDING" : transportRequired ? "OUTSIDE" : "LOCAL";
  return <>
    {localMsg && <div className={`resultBanner ${/loaded|fetching|saved/i.test(localMsg) ? "good" : "bad"}`} role="status">{localMsg}</div>}
    <CustomerFormFields form={form} setForm={setForm} change={change} edit={null} searchGst={searchGst}
      lookupPincode={lookupPincode} selectArea={selectArea} companyAreas={companyAreas} ownerAreas={ownerAreas}
      assignment={assignment} loadAssignment={loadAssignment} firmLocation={firmLocation} deliveryMode={deliveryMode}
      transportRequired={transportRequired} transporterBusy={transporterBusy} transporterMatches={transporterMatches}
      transporterMatchType={transporterMatchType} grades={grades} setGrades={setGrades}
      updateBank={updateBank} changeBankIfsc={changeBankIfsc} lookupIfsc={lookupIfsc} removeBank={removeBank}
      addBank={addBank} captureGeo={captureGeo} autoFocusGst={false}/>
  </>;
}

export function CustomerFormFields({form, setForm, change, edit, searchGst, lookupPincode, selectArea, companyAreas, ownerAreas, assignment, loadAssignment, firmLocation, deliveryMode, transportRequired, transporterBusy, transporterMatches, transporterMatchType, grades, setGrades, updateBank, changeBankIfsc, lookupIfsc, removeBank, addBank, captureGeo, autoFocusGst = true}) {
  const [geoMessage,setGeoMessage]=useState({});
  const lookupAddressGeo=async(kind)=>{
    const key=kind==="business"?"address":"address2",prefix=kind==="business"?"business":"additional";
    const address=form[key];if(!String(address||"").trim())return;
    setGeoMessage(m=>({...m,[kind]:"Looking up coordinates..."}));
    try{const result=await api("/reference/address-coordinates",{method:"POST",body:JSON.stringify({address,pincode:kind==="business"?form.pincode:form.additionalPincode||form.pincode})});
      if(result.found)setForm(current=>current[key]===address?{...current,[prefix+"Latitude"]:String(result.latitude),[prefix+"Longitude"]:String(result.longitude)}:current);
      setGeoMessage(m=>({...m,[kind]:result.found?(result.approximate?"Pincode area coordinates (approximate)":"Address coordinates loaded"):result.message}));
    }catch(e){setGeoMessage(m=>({...m,[kind]:e.message}))}
  };
  const captureAddressGeo=kind=>navigator.geolocation?.getCurrentPosition(p=>{const prefix=kind==="business"?"business":"additional";setForm(current=>({...current,[prefix+"Latitude"]:String(p.coords.latitude),[prefix+"Longitude"]:String(p.coords.longitude)}));setGeoMessage(m=>({...m,[kind]:"Captured current device location"}))},e=>setGeoMessage(m=>({...m,[kind]:e.message})),{enableHighAccuracy:true});
  return <>
        <style>{`
   .customerCreateColumns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start;margin-bottom:16px}
   .customerCreateColumn{display:flex;flex-direction:column;gap:16px;min-width:0}
   .customerCreateColumn>.panel{margin:0}
   @media(max-width:1100px){.customerCreateColumns{grid-template-columns:1fr}}
  `}</style>
        <div className="customerCreateColumns">
          <div className="customerCreateColumn">
            <section className="panel">
              <div className="sectionLabel">Company Information</div>
              <div className="formGrid">
                <label className="gstNumberField">
                  GSTIN *
                  <div className="gstInputRow gstNumberRow">
                  <input
                    autoFocus={autoFocusGst}
                    value={form.gstin}
                    onChange={(e) => {
                      const gstin = String(e.target.value || "")
                        .toUpperCase()
                        .replace(/[^0-9A-Z]/g, "")
                        .slice(0, 15);
                      change("gstin", gstin);
                    }}
                    maxLength={15}
                    placeholder="Enter 15-character GSTIN"
                    autoComplete="off"
                  />
                  <GstFetchButton gstin={form.gstin} onFetch={searchGst}/>
                  </div>
                  <small className="fieldHint">
                    Click Fetch GST Details to load current details and save them to the Global Customer Registry.
                  </small>
                </label>
                <label>
                  Customer / Business Name *
                  <input
                    value={form.legalName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setForm((f) => ({
                        ...f,
                        legalName: value,
                        tradeName: value,
                      }));
                    }}
                  />
                </label>
                <label>
                  Party Type
                  <select
                    value={form.partyType}
                    onChange={(e) => {change("partyType", e.target.value);if(e.target.value === "CREDITOR") change("salespersonId", "");else if(form.pincode) loadAssignment(form.pincode,e.target.value);}}
                  >
                    <option value="DEBITOR">Customer (Debtor) — buys from us</option>
                    <option value="CREDITOR">Supplier (Creditor) — sells to us</option>
                    <option>ECOMMERCE</option>
                  </select>
                </label>
                <label>
                  GST Type
                  <select
                    value={form.registrationType}
                    onChange={(e) => change("registrationType", e.target.value)}
                  >
                    <option value="UNKNOWN">UNKNOWN</option>
                    <option value="REGULAR">REGULAR</option>
                    <option value="UNREGISTERED">UNREGISTERED</option>
                    <option value="COMPOSITION">COMPOSITE</option>
                  </select>
                </label>
                <label className="span2">
                  Business Type
                  <input
                    value={form.businessType}
                    onChange={(e) => change("businessType", e.target.value)}
                    placeholder="Nature of business returned by GST"
                  />
                </label>
                <label>
                  Firm Type
                  <input
                    value={form.firmType}
                    onChange={(e) => change("firmType", e.target.value)}
                  />
                </label>
                <label>
                  GST Status
                  <input value={form.gstStatus} readOnly />
                </label>
                <label>
                  Range
                  <input value={form.gstRange} readOnly />
                </label>
                <label>
                  E-Invoice Status
                  <input value={form.eInvoiceStatus} readOnly />
                </label>
                <label>
                  Filing Frequency
                  <input
                    value={form.filingFrequency}
                    readOnly
                    placeholder="Not available"
                  />
                </label>
                <label>
                  Company PAN
                  <input
                    value={form.pan}
                    onChange={(e) =>
                      change("pan", e.target.value.toUpperCase())
                    }
                  />
                </label>
                <label>
                  Email
                  <input
                    value={form.email}
                    onChange={(e) => change("email", e.target.value)}
                  />
                </label>
                <label>
                  Deals in Products
                  <input
                    value={form.dealsInProducts}
                    onChange={(e) => change("dealsInProducts", e.target.value)}
                  />
                </label>
                <label>
                  Annual Turnover
                  <input
                    type="number"
                    value={form.annualTurnover}
                    onChange={(e) => change("annualTurnover", e.target.value)}
                  />
                </label>
                <label>
                  Contact Number
                  <input
                    value={form.companyContactNumber}
                    onChange={(e) =>
                      change("companyContactNumber", e.target.value)
                    }
                  />
                </label>
                <label>
                  Shop Size
                  <input
                    value={form.shopSize}
                    onChange={(e) => change("shopSize", e.target.value)}
                  />
                </label>
                <label>
                  Delivery Mode (Auto)
                  <input
                    readOnly
                    value={
                      deliveryMode === "PENDING"
                        ? "Enter Pincode / City"
                        : deliveryMode === "LOCAL"
                          ? `LOCAL — ${firmLocation.city}`
                          : `TRANSPORT — ${firmLocation.city} → ${form.city}`
                    }
                  />
                  <small>
                    GST locality is separate; transport is based on city.
                  </small>
                </label>
                <label>
                  Pincode *
                  <input
                    value={form.pincode}
                    onChange={(e) => lookupPincode("company", e.target.value)}
                    maxLength={6}
                  />
                </label>
                <label>
                  Area / Post Office *
                  {companyAreas.length > 1 ? (
                    <select
                      value={form.area}
                      onChange={(e) => selectArea("company", e.target.value)}
                    >
                      <option value="">Select Area</option>
                      {companyAreas.map((a, i) => (
                        <option key={`${a.area}-${i}`} value={a.area}>
                          {a.area}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input value={form.area} readOnly />
                  )}
                </label>
                <label>
                  City
                  <input value={form.city} readOnly />
                </label>
                <label>
                  District
                  <input value={form.district} readOnly />
                </label>
                <label>
                  State
                  <input value={form.state} readOnly />
                </label>
                <label>
                  Business Address
                  <textarea
                    value={form.address}
                    onChange={(e) => {change("address", e.target.value);change("businessLatitude", "");change("businessLongitude", "");}}
                    onBlur={()=>lookupAddressGeo("business")}
                  />
                  <small className="fieldHint">
                    Lat: {form.businessLatitude || "—"} · Long:{" "}
                    {form.businessLongitude || "—"}
                  </small>
                </label>
                <div className="coordinateFields"><label>Latitude<input aria-label="business latitude" type="number" min="-90" max="90" step="any" value={form.businessLatitude} onChange={e=>change("businessLatitude",e.target.value)}/></label><label>Longitude<input aria-label="business longitude" type="number" min="-180" max="180" step="any" value={form.businessLongitude} onChange={e=>change("businessLongitude",e.target.value)}/></label><button type="button" className="btn ghost" onClick={()=>captureAddressGeo("business")}>Capture Location</button><small>{geoMessage.business}</small></div>
                <label>
                  Additional Address
                  <textarea
                    value={form.address2}
                    onChange={(e) => {change("address2", e.target.value);change("additionalLatitude", "");change("additionalLongitude", "");}}
                    onBlur={()=>lookupAddressGeo("additional")}
                  />
                  <small className="fieldHint">
                    Lat: {form.additionalLatitude || "—"} · Long:{" "}
                    {form.additionalLongitude || "—"}
                  </small>
                </label>
                <div className="coordinateFields"><label>Latitude<input aria-label="additional latitude" type="number" min="-90" max="90" step="any" value={form.additionalLatitude} onChange={e=>change("additionalLatitude",e.target.value)}/></label><label>Longitude<input aria-label="additional longitude" type="number" min="-180" max="180" step="any" value={form.additionalLongitude} onChange={e=>change("additionalLongitude",e.target.value)}/></label><button type="button" className="btn ghost" onClick={()=>captureAddressGeo("additional")}>Capture Location</button><small>{geoMessage.additional}</small></div>
              </div>
            </section>
            <section className="panel">
              <div className="sectionLabel">Assignment</div>
              {String(form.partyType).toUpperCase() === "CREDITOR" ? <small className="fieldHint">Suppliers (creditors) sell goods to the company. No salesperson assignment is required.</small> : <>
              {form.pincode && !(assignment.users || []).length ? (
                <div className="resultBanner bad">
                  Pincode <b>{form.pincode}</b> is not assigned to any Sales
                  Person. Go to User creation / Sales Person pincode assignment
                  first, assign this pincode, then create the customer.
                </div>
              ) : (
                <div className="formGrid">
                  <label>
                    Assigned Sales Person *
                    <div className="lookupSelectRow">
                      <select
                        value={form.salespersonId}
                        onChange={(e) =>
                          change("salespersonId", e.target.value)
                        }
                      >
                        <option value="">Select Sales Person</option>
                        {(assignment.users || []).map((u) => (
                          <option key={u._id} value={u._id}>
                            {u.name} — {u.departmentName || "Sales"}
                          </option>
                        ))}
                      </select>
                      <CreateLookupButton
                        to="/dms/users"
                        label="Create"
                        resource="user"
                        selectedValue={form.salespersonId}
                        onReturn={() =>
                          form.pincode && loadAssignment(form.pincode)
                        }
                      />
                    </div>
                  </label>
                  <label>
                    Assignment Pincode
                    <input value={form.pincode} readOnly />
                  </label>
                </div>
              )}
              {assignment.requiresSelection && (
                <div className="resultBanner good">
                  Multiple Sales Persons are assigned to this pincode. Select
                  the correct salesperson for this customer.
                </div>
              )}
              </>}
            </section>
            <section className="panel">
              <div className="sectionLabel">Bank Accounts — IFSC First</div>
              {form.bankDetails.map((b, i) => (
                <div key={i} className="subCard" style={{ marginBottom: 12 }}>
                  <div className="formGrid">
                    <label>
                      IFSC Code *
                      <div className="bankIfscRow">
                        <input
                          value={b.ifsc}
                          maxLength={11}
                          onChange={(e) => changeBankIfsc(i, e.target.value)}
                          onBlur={() => b.ifsc && lookupIfsc(i, b.ifsc)}
                          onKeyDown={(e) =>
                            e.key === "Enter" && lookupIfsc(i, b.ifsc)
                          }
                        />
                        <button
                          type="button"
                          className="gstLookupButton iconOnlyLookup"
                          onClick={() => lookupIfsc(i, b.ifsc)}
                          title="Find IFSC in MASTER"
                        >
                          <Search size={14} />
                        </button>
                      </div>
                    </label>
                    <label className="bankAutoField">
                      Bank Name
                      <input value={b.bankName} readOnly />
                    </label>
                    <label className="bankAutoField">
                      Branch / Area
                      <input
                        value={b.branchName || b.branchArea || ""}
                        readOnly
                      />
                    </label>
                    <label className="bankAutoField span2">
                      Bank Address
                      <textarea value={b.bankAddress || ""} readOnly />
                    </label>
                    <label className="bankAutoField">
                      City
                      <input value={b.bankCity || b.city || ""} readOnly />
                    </label>
                    <label className="bankAutoField">
                      State
                      <input value={b.bankState || b.state || ""} readOnly />
                    </label>
                    <label className="bankAutoField">
                      Contact No.
                      <input
                        value={b.bankContactNo || b.contactNo || ""}
                        readOnly
                      />
                    </label>
                    <label>
                      Account Number
                      <input
                        value={b.accountNumber}
                        onChange={(e) =>
                          updateBank(i, "accountNumber", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Account Name
                      <input
                        value={b.accountName}
                        onChange={(e) =>
                          updateBank(i, "accountName", e.target.value)
                        }
                      />
                    </label>
                    <div className="formActions">
                      <button
                        type="button"
                        className="btn ghost danger"
                        disabled={form.bankDetails.length === 1}
                        onClick={() => removeBank(i)}
                      >
                        <Trash2 />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              <button type="button" className="btn ghost" onClick={addBank}>
                <Plus />
                Add Bank Account
              </button>
            </section>
          </div>
          <div className="customerCreateColumn">
            <section className="panel">
              <div className="sectionLabel">Personal Information</div>
              <div className="formGrid">
                <label>
                  Owner Name
                  <input
                    value={form.ownerName}
                    onChange={(e) => change("ownerName", e.target.value)}
                  />
                </label>
                <label>
                  Owner Mobile
                  <input
                    value={form.ownerMobile}
                    onChange={(e) => change("ownerMobile", e.target.value)}
                  />
                </label>
                <label>
                  Owner Pincode
                  <input
                    value={form.ownerPincode}
                    onChange={(e) => lookupPincode("owner", e.target.value)}
                    maxLength={6}
                  />
                </label>
                <label className="span2">
                  Owner Address
                  <textarea
                    value={form.ownerAddress}
                    onChange={(e) => change("ownerAddress", e.target.value)}
                  />
                </label>
              </div>
            </section>
            <section className="panel">
              <div className="sectionLabel">Commercial & Other Information</div>
              <div className="formGrid">
                <label>
                  Payment Type
                  <select
                    value={form.paymentType}
                    onChange={(e) => change("paymentType", e.target.value)}
                  >
                    <option>CASH</option>
                    <option>CREDIT</option>
                  </select>
                </label>
                {form.paymentType === "CREDIT" && (
                  <>
                    <label>
                      Credit Period (Days)
                      <input
                        type="number"
                        value={form.creditDays}
                        onChange={(e) => change("creditDays", e.target.value)}
                      />
                    </label>
                    <label>
                      Credit Limit
                      <input
                        type="number"
                        value={form.creditLimit}
                        onChange={(e) => change("creditLimit", e.target.value)}
                      />
                    </label>
                    <label>
                      Grace Days
                      <input
                        type="number"
                        value={form.graceDays}
                        onChange={(e) => change("graceDays", e.target.value)}
                      />
                    </label>
                  </>
                )}
                {String(form.partyType || "").toUpperCase() !== "CREDITOR" && (
                  <div className="span2">
                    <div className="transportLookupLabel">
                      <span>
                        <Truck size={13} /> Auto-Mapped Transporters {transporterBusy && <small>Matching...</small>}
                      </span>
                      <div className="transportDestinationHint">
                        Customer: {[form.pincode, form.city].filter(Boolean).join(" • ") || "Enter pincode"}
                      </div>
                      {!transporterBusy && transporterMatches.length > 0 && (
                        <div className="resultBanner good" style={{ marginTop: 8 }}>
                          <b>{transporterMatches.length} transporter{transporterMatches.length === 1 ? "" : "s"} mapped automatically</b>
                          <div style={{ marginTop: 6 }}>
                            {transporterMatches.map((t) => (
                              <div key={t.transporterId || t.globalTransporterId}>
                                {t.name} • {transporterMatchType === "PINCODE" ? `EXACT PINCODE ${form.pincode}` : `CITY ${form.city}`}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {!transporterBusy && !transporterMatches.length && (form.pincode || form.city) && (
                        <div className="resultBanner" style={{ marginTop: 8 }}>
                          No transporter is currently mapped. The system first checks the exact service pincode and, only if none is found, checks the city.
                          {" You can save the customer now. A serving transporter is required when creating a transport sales invoice."}
                        </div>
                      )}
                      <small className="fieldHint">
                        Automatic rule: exact service pincode first; city fallback only when there is no exact-pincode transporter. All matches are mapped to the customer.
                      </small>
                    </div>
                  </div>
                )}
                <label>
                  Customer Grade
                  <div className="lookupSelectRow">
                    <select
                      value={form.gradeCode}
                      onChange={(e) => {
                        const g = grades.find((x) => x.code === e.target.value);
                        setForm((f) => ({
                          ...f,
                          gradeCode: e.target.value,
                          gradeDiscountPct: Number(g?.discountPct || 0),
                        }));
                      }}
                    >
                      <option value="">No Grade</option>
                      {grades.map((g) => (
                        <option key={g._id} value={g.code}>
                          {g.code} — {g.name}
                        </option>
                      ))}
                    </select>
                    <CreateLookupButton
                      to="/dms/customer-grades"
                      label="Create"
                      resource="grade"
                      selectedValue={
                        grades.find((g) => g.code === form.gradeCode)?._id || ""
                      }
                      onReturn={() =>
                        api("/catalog/grades?limit=200&status=ACTIVE")
                          .then((d) => setGrades(Array.isArray(d?.items) ? d.items : []))
                          .catch(() => {})
                      }
                    />
                  </div>
                </label>
                <label
                  className="geoIconField"
                  title="Geotag customer location"
                >
                  <span className="geoOnlyLabel">
                    <MapPin size={15} />
                  </span>
                  <div className="gstInputRow">
                    <input
                      value={form.geotagging}
                      readOnly
                      placeholder="Latitude, Longitude"
                    />
                    <button
                      type="button"
                      className="gstLookupButton iconOnlyAction"
                      onClick={captureGeo}
                      title="Capture geotag"
                      aria-label="Capture geotag"
                    >
                      <MapPin size={16} />
                    </button>
                  </div>
                </label>
                <label>
                  {edit ? "New Customer Password" : "Customer Password"}
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => change("password", e.target.value)}
                  />
                </label>
              </div>
            </section>
            <section className="panel">
              <div className="sectionLabel">Opening Balance / Accounting</div>
              <div className="formGrid">
                <label>
                  Account Head
                  <input
                    disabled
                    value={
                      form.partyType === "CREDITOR"
                        ? "Sundry Creditors"
                        : "Sundry Debtors"
                    }
                  />
                </label>
                <label>
                  Opening Balance
                  <input
                    type="number"
                    value={form.openingBalance}
                    onChange={(e) => change("openingBalance", e.target.value)}
                  />
                </label>
                <label>
                  Balance Type
                  <select
                    value={form.openingBalanceType}
                    onChange={(e) =>
                      change("openingBalanceType", e.target.value)
                    }
                  >
                    <option>DR</option>
                    <option>CR</option>
                  </select>
                </label>
                <label>
                  Opening Financial Year
                  <input
                    value={form.financialYear}
                    onChange={(e) => change("financialYear", e.target.value)}
                  />
                </label>
              </div>
            </section>
          </div>
        </div>

  </>;
}

function CustomerBulkFillAll({busy,count,onApplyAll}) {
  const [field,setField] = useState("");
  const [value,setValue] = useState("");
  const [message,setMessage] = useState("");
  const [failed,setFailed] = useState(false);
  const [applying,setApplying] = useState(false);
  const selected = customerFillFields.find(item => item.key === field);
  const apply = async event => {
    event.preventDefault();
    if (!field || value === "" || busy || applying) return;
    setMessage("");setFailed(false);setApplying(true);
    try {setMessage(await onApplyAll(field,value));}
    catch (error) {setFailed(true);setMessage(error.message);}
    finally {setApplying(false);}
  };
  return <div style={{marginBottom:12}}>
    <form className="toolbar" onSubmit={apply} style={{display:"flex",alignItems:"flex-end",gap:10,flexWrap:"wrap"}}>
      <label style={{display:"grid",gap:5,minWidth:220}}>Fill one field for all customers
        <select aria-label="Customer field to fill for all" disabled={busy || applying} value={field} onChange={event => {setField(event.target.value);setValue("");setMessage("");}}>
          <option value="">Select a Create Customer field</option>
          {customerFillFields.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
      </label>
      <label style={{display:"grid",gap:5,flex:"1 1 240px"}}>Value
        <input aria-label="Value for all customers" type={selected?.type === "password" ? "password" : "text"} value={value} disabled={!field || busy || applying} onChange={event => setValue(event.target.value)} placeholder={selected?.options ? selected.options.join(" / ") : selected ? `Enter ${selected.label}` : "Select a field first"}/>
      </label>
      <button type="submit" className="btn primary" disabled={!field || value === "" || busy || applying}>{applying ? "Applying..." : "Enter"}</button>
      <span className="tableSubText">Applies to all {count} customers in this upload.</span>
    </form>
    {message && <div className={`resultBanner ${failed ? "bad" : "good"}`} role={failed ? "alert" : "status"}>{message}</div>}
  </div>;
}
