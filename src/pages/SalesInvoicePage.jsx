import {salesPriceListDiscounts} from "../lib/salesPriceListDiscounts.js";
import YearlyProductRewards from "../components/YearlyProductRewards.jsx";
import {minimumBasicSalePrice,PROTECTED_PRICING_STYLE} from "../lib/protectedPriceSetup.js";
import {productGstRateOnDate} from "../lib/productGstRate.js";
import useInvoiceHsnRates from "../lib/useInvoiceHsnRates.js";
import {FormLayoutControls} from "../components/FormLayout.jsx";
import {fetchInvoiceAdjustmentMasters} from "../lib/invoiceAdjustmentMasters.js";
import { savedInvoiceBasicRate } from "../lib/invoiceMath.js";
import {productInvoiceBasicRate} from "../lib/invoiceGradePricing.js";
import {invoiceChargeOptions} from "../lib/invoiceChargeOptions.js";
import InvoiceChargeOptions from "../components/InvoiceChargeOptions.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Plus,
  Pencil,
  PackageCheck,
  FileText,
  Mail,
  UploadCloud,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Navigate, useSearchParams } from "react-router-dom";
import ChallanPage from "./ChallanPage.jsx";
import { usePerformaAccess } from "../components/PerformaAccess.jsx";
import SalesInvoiceLayout from "../components/SalesInvoiceLayout.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import CreateLookupButton from "../components/CreateLookupButton.jsx";
import { api, apiBlob, getUser } from "../lib/api.js";
import { fetchTransactionParties, partyOptionLabel, partyGstin } from "../lib/partyDirectory.js";
import { buildInvoiceTaxSummary, computeInvoiceAdjustments, calculateInvoiceLine, restoreInvoiceAdjustments } from "../lib/invoiceAdjustments.js";
import { isAdminUser } from "../lib/adminVisibility.js";
import { configuredFinancialYear, currentFinancialYear, financialYearFromDate, financialYearOptions, initialDateForFinancialYear, localToday } from "../lib/financialYear.js";
import { monthBounds } from "../lib/periodFilters.js";

const proformaDisplay = value => String(value || "").replace(/^Performa(?=\s+Invoice-|$)/i,"Proforma");
const round2 = (n) => Number((Number(n) || 0).toFixed(2));
const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cityKey = (v) => String(v || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ymd = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v).slice(0, 10) : d.toISOString().slice(0, 10);
};
const safeDownloadPart = (value, fallback = "file") => {
  const cleaned = String(value || fallback)
    .replace(/[\\/:*?"<>|\r\n]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .trim();
  return (cleaned || fallback).slice(0, 90);
};
const invoicePdfDownloadName = (invoice = {}) =>
  `${safeDownloadPart(invoice.customerNameSnapshot || "Customer", "Customer")}-${safeDownloadPart(proformaDisplay(invoice.invoiceNo || invoice._id || "Invoice"), "Invoice")}.pdf`;
const currentFY = currentFinancialYear;
const fyStart = (fy) => Number(String(fy || currentFY()).slice(0, 4)) || new Date().getFullYear();
const fyLabel = (fy) => `FY ${String(fy || "").replace(/^FY\s*/i, "")}`;
const buildFinancialYears = (count = 10) => financialYearOptions(getUser(), { count });
const basicFromSaleGST = (sale, gst) => Number(sale || 0) / (1 + Number(gst || 0) / 100);
const saleFromBasicGST = (basic, gst) => round2(Number(basic || 0) * (1 + Number(gst || 0) / 100));
const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fyMonthOrder = ["April", "May", "June", "July", "August", "September", "October", "November", "December", "January", "February", "March"];

const newRow = () => ({
  productId: "",
  productName: "",
  hsnCode: "",
  qty: 1,
  availableQty: 0,
  basicUnit: "PCS",
  packingUnit: "",
  qtyInBag: 1,
  grossQty: 1,
  mrp: 0,
  gradeDiscountPct: 0,
  saleRate: 0,
  basicRate: 0,
  gstRate: 0,
  taxable: 0,
  tax: 0,
  lineTotal: 0,
  landedCost: 0,
  profitPct: 0,
  health: "BLUE",
  qtyError: "",
  billingError: "",
});

const newAdjustment = (type, master = null) => ({
  id: `${type}-${Date.now()}-${Math.random()}`,
  masterId: master?.id || "",
  type,
  title: master?.title || "Charges",
  method: master?.method || "Amount",
  value: Number(master?.value || 0),
});

async function fetchAllPaged(path, limit = 100) {
  const separator = path.includes("?") ? "&" : "?";
  const first = await api(`${path}${separator}page=1&limit=${limit}`);
  const firstItems = Array.isArray(first?.items) ? first.items : [];
  const pages = Math.max(1, Number(first?.meta?.pages || 1));
  if (pages <= 1) return firstItems;

  const remaining = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) =>
      api(`${path}${separator}page=${i + 2}&limit=${limit}`),
    ),
  );
  return [
    ...firstItems,
    ...remaining.flatMap((result) =>
      Array.isArray(result?.items) ? result.items : [],
    ),
  ];
}

function classifyRegistration(row, customer) {
  const reg = String(
    row?.registrationType ||
      row?.customerRegistrationType ||
      row?.gstRegistrationType ||
      customer?.registrationType ||
      "",
  ).toLowerCase();
  const gst = String(
    row?.gstinSnapshot ||
      row?.customerGstinSnapshot ||
      row?.gstin ||
      row?.gstNumber ||
      customer?.gstin ||
      (String(customer?.displayIdentifier || "").length === 15
        ? customer.displayIdentifier
        : "") ||
      "",
  ).trim();
  if (reg.includes("unreg")) return "UNREGISTER";
  if (reg.includes("regular") || reg.includes("registered")) return "REGULAR";
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i.test(gst) ? "REGULAR" : "UNREGISTER";
}

function getInvoiceMonth(row) {
  const d = new Date(row?.date || row?.createdAt || 0);
  return Number.isNaN(d.getTime()) ? "Unknown" : monthNames[d.getMonth()];
}

function getInvoiceTaxable(row) {
  if (Number.isFinite(Number(row?.taxableTotal))) return Number(row.taxableTotal);
  if (Number.isFinite(Number(row?.taxable))) return Number(row.taxable);
  const items = Array.isArray(row?.items) ? row.items : [];
  return round2(items.reduce((s, x) => s + Number(x?.taxableAmount || x?.taxable || x?.basicAmount || 0), 0));
}

function getInvoiceTax(row) {
  if (Number.isFinite(Number(row?.gstTotal))) return Number(row.gstTotal);
  if (Number.isFinite(Number(row?.taxTotal))) return Number(row.taxTotal);
  const grand = Number(row?.grandTotal || 0);
  const taxable = getInvoiceTaxable(row);
  return round2(Math.max(0, grand - taxable));
}

function getInvoiceTaxSplit(row) {
  const items = Array.isArray(row?.items) ? row.items : [];
  let cgst = items.reduce((s,x)=>s+Number(x?.cgst||0),0);
  let sgst = items.reduce((s,x)=>s+Number(x?.sgst||0),0);
  let igst = items.reduce((s,x)=>s+Number(x?.igst||0),0);
  if (cgst || sgst || igst) return { cgst: round2(cgst), sgst: round2(sgst), igst: round2(igst) };
  const total = getInvoiceTax(row);
  if (String(row?.gstType||"").toUpperCase() === "IGST") return { cgst:0, sgst:0, igst:round2(total) };
  return { cgst:round2(total/2), sgst:round2(total/2), igst:0 };
}

export default function SalesInvoicePage(props = {}) {
  const gate = usePerformaAccess();
  const [params] = useSearchParams();
  const challanRoute = String(params.get("invoiceType") || "").toUpperCase() === "CHALLAN";
  if (!props.embedded && challanRoute) {
    if (!gate.unlocked) return <Navigate to="/dms/sales-invoices" replace />;
    return <ChallanPage closeChallan={gate.close} />;
  }
  return <SalesInvoiceContent {...props} performaUnlocked={!props.embedded && !props.orderMode} challanUnlocked={gate.unlocked && !props.embedded && !props.orderMode} />;
}

function SalesInvoiceContent({ orderMode = false, performaUnlocked = false, challanUnlocked = false, embedded = false, batchIndex = 1, batchKey = "", registerBatchSave: registerBatchSaveProp = null, onRemoveInvoice = null } = {}) {
  const admin = isAdminUser();
  const sessionUser = getUser();
  const companyGstin = String(sessionUser?.companyProfile?.gstin || "").trim().toUpperCase();
  const companyCity = String(sessionUser?.companyProfile?.city || "").trim();
  const [searchParams, setSearchParams] = useSearchParams();
  const editId = embedded ? "" : (searchParams.get("edit") || "");
  const sourceOrderId = embedded ? "" : (searchParams.get("orderId") || "");
  const deliverId = embedded ? "" : (searchParams.get("deliverId") || "");
  const createMode = embedded ? true : (searchParams.get("create") === "1" || Boolean(editId) || Boolean(sourceOrderId));
  const routeInvoiceType = sourceOrderId || !performaUnlocked
    ? "INVOICE"
    : String(searchParams.get("invoiceType") || "INVOICE").toUpperCase() === "PERFORMA"
      ? "PERFORMA"
      : "INVOICE";
  const requestedFinancialYear = searchParams.get("financialYear") || configuredFinancialYear(sessionUser);
  // New Sales Invoices always start from today's date/current FY. Editing (and
  // order-draft lookup) keeps the FY supplied in the URL so historical records
  // can still be opened correctly. Changing the invoice date below immediately
  // switches the posting FY and therefore the invoice-number series.
  const initialPageFinancialYear = (!editId && !sourceOrderId)
    ? currentFinancialYear()
    : requestedFinancialYear;

  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [rows, setRows] = useState([newRow()]);
  // Keep the raw Basic Total text separate while a user is editing it.
  // If we bind the input directly to the recalculated taxable amount, every
  // keystroke rewrites the DOM value and moves the caret to the end.
  const [basicTotalEdit, setBasicTotalEdit] = useState(null);
  const [adjustments, setAdjustments] = useState([]);
  const [chargeOptions, setChargeOptions] = useState(() => invoiceChargeOptions());
  const [targetLookup,setTargetLookup]=useState({key:"",data:{},error:""});
  const [targetRefresh,setTargetRefresh]=useState(0);
  const [showYearlyRewards,setShowYearlyRewards]=useState(false);
  const [adjustmentMasters, setAdjustmentMasters] = useState([]);
  const [selectedAdjustmentMaster, setSelectedAdjustmentMaster] = useState({ Charges: "" });

  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [fy, setFy] = useState(initialPageFinancialYear);
  const [listFy, setListFy] = useState(routeInvoiceType === "PERFORMA" ? "ALL" : deliverId ? requestedFinancialYear : currentFinancialYear());
  const [nextInvoiceNo, setNextInvoiceNo] = useState("");
  const [invoiceNumberSeries, setInvoiceNumberSeries] = useState(null);
  const invoiceNoManuallyEditedRef = useRef(false);
  const autoDeliveryOpenedRef = useRef("");
  const [seriesMsg, setSeriesMsg] = useState("");
  const [customerFinancial, setCustomerFinancial] = useState({});
  const [transporterOptions, setTransporterOptions] = useState([]);
  const [selectedTransporterId, setSelectedTransporterId] = useState("");
  const [transporterMatchType, setTransporterMatchType] = useState("NONE");
  const [transporterLoading, setTransporterLoading] = useState(false);
  const [editingOriginalGrand, setEditingOriginalGrand] = useState(0);
  const [deliveryTarget, setDeliveryTarget] = useState(null);
  const [deliveryForm, setDeliveryForm] = useState({ deliveredAt: "", transporterName: "", noOfPackages: "", cnDate: "", cnQty: "", cnNumber: "", vehicleNo: "", biltyNo: "", deliveryRemarks: "" });
  const [biltyCopy, setBiltyCopy] = useState(null);
  const [deliverySaving, setDeliverySaving] = useState(false);
  const [actionInvoice, setActionInvoice] = useState(null);
  const [linkedInvoiceLocked,setLinkedInvoiceLocked]=useState(false);
  const [deliveryCnImage, setDeliveryCnImage] = useState(null);
  const [emailSendingId, setEmailSendingId] = useState("");
  const [orderDraft, setOrderDraft] = useState(null);
  const [editingOrder,setEditingOrder]=useState(null);
  const orderLocked=orderMode&&editId&&(!editingOrder||!["ORDER_PLACED","CREDIT_HOLD","VERIFIED"].includes(editingOrder.workflowStatus)||["RESERVED","PARTIAL"].includes(editingOrder.reservation?.status)||editingOrder.customerOtpRequired||editingOrder.invoice?.invoiceId||(editingOrder.invoices||[]).length>0);
  const [invoiceQueue,setInvoiceQueue]=useState(searchParams.get("invoiceQueue")==="ORDER"?"ORDER":"FINAL");

  const [search, setSearch] = useState("");
  const [activeDocumentType, setActiveDocumentType] = useState(routeInvoiceType);
  const [activeBucket, setActiveBucket] = useState(routeInvoiceType === "PERFORMA" || searchParams.get("invoiceQueue")==="ORDER" ? "ALL" : "REGULAR");
  const [convertingId, setConvertingId] = useState("");
  const [periodType, setPeriodType] = useState(routeInvoiceType === "PERFORMA" ? "YEARLY" : "MONTHLY");
  const [selectedMonth, setSelectedMonth] = useState(fyMonthOrder[new Date().getMonth() >= 3 ? new Date().getMonth() - 3 : new Date().getMonth() + 9] || "April");
  const [selectedQuarter, setSelectedQuarter] = useState("Q1");
  const [selectedHalf, setSelectedHalf] = useState("H1");
  const [monthOpen, setMonthOpen] = useState({});
  useEffect(() => {
    if (!createMode && routeInvoiceType !== activeDocumentType) {
      setActiveDocumentType(routeInvoiceType);
      setActiveBucket(routeInvoiceType === "PERFORMA" ? "ALL" : "REGULAR");
      setListFy(routeInvoiceType === "PERFORMA" ? "ALL" : currentFinancialYear());
      setPeriodType(routeInvoiceType === "PERFORMA" ? "YEARLY" : "MONTHLY");
      setMonthOpen({}); setInvoices([]);
    }
  }, [routeInvoiceType, createMode]);
  const [batchOpen, setBatchOpen] = useState(true);
  const [extraInvoiceKeys, setExtraInvoiceKeys] = useState([]);
  const [batchSaving, setBatchSaving] = useState(false);
  const batchSaveRefs = useRef(new Map());
  const registerBatchSave = useCallback((key, fn) => {
    if (!key) return;
    if (typeof fn === "function") batchSaveRefs.current.set(key, fn);
    else batchSaveRefs.current.delete(key);
  }, []);
  const addMoreInvoice = useCallback(() => {
    if (embedded) return;
    setExtraInvoiceKeys((list) => [...list, `sales-batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`]);
  }, [embedded]);
  const removeExtraInvoice = useCallback((key) => {
    batchSaveRefs.current.delete(key);
    setExtraInvoiceKeys((list) => list.filter((item) => item !== key));
  }, []);

  const [header, setHeader] = useState({
    invoiceType: routeInvoiceType,
    invoiceNo: "",
    date: editId ? initialDateForFinancialYear(fy) : localToday(),
    orderNo: "",
    arn: "",
    noOfPackages: 0,
    deliveryBoy: "",
    gstType: "CGST_SGST",
    remarks: "",
    warehouseId: "",
    eInvoice: { status: "NOT_GENERATED", irn: "", ackNo: "", ackDate: "", signedQrPayload: "" },
  });


  const recalc = (row) => {
    const { taxable, tax } = calculateInvoiceLine({ qty: row.qty, rate: row.basicRate, gstRate: row.gstRate });
    const eff = Number(row.qty || 0) ? taxable / Number(row.qty || 1) : 0;
    const purchaseRate = Number(row.landedCost || 0);
    const billingError = row.productId && purchaseRate > 0 && eff + 0.005 < purchaseRate
      ? `Billing ₹${eff.toFixed(2)} below purchase ₹${purchaseRate.toFixed(2)}`
      : "";
    const available = Number(row.availableQty || 0);
    const qty = Number(row.qty || 0);
    return {
      ...row,
      grossQty: Number(row.qtyInBag || 0) > 0 ? round2(qty / Number(row.qtyInBag || 1)) : qty,
      taxable,
      tax,
      lineTotal: round2(taxable + tax),
      billingError,
      qtyError: row.productId && (qty <= 0 || (!orderMode && qty > available)) ? "Qty not available" : "",
    };
  };

  useInvoiceHsnRates({rows,date:header.date,setRows,recalc,onError:setMsg});

  const resetCreate = ({ resetToTodayFinancialYear = false, invoiceType = activeDocumentType } = {}) => {
    setCustomerId("");
    setTargetLookup({key:"",data:{},error:""});
    setTargetRefresh(x=>x+1);
    setChargeOptions(invoiceChargeOptions());
    setRows([newRow()]);
    setAdjustments([]);
    setCustomerFinancial({});
    setTransporterOptions([]);
    setSelectedTransporterId("");
    setTransporterMatchType("NONE");
    setEditingOriginalGrand(0);
    setInvoiceNumberSeries(null);
    setNextInvoiceNo("");
    invoiceNoManuallyEditedRef.current = false;
    const today = localToday();
    if (resetToTodayFinancialYear) {
      const todayFy = financialYearFromDate(today) || currentFinancialYear();
      if (todayFy !== fy) setFy(todayFy);
    }
    const nextInvoiceType = sourceOrderId || !performaUnlocked ? "INVOICE" : (invoiceType === "PERFORMA" ? "PERFORMA" : "INVOICE");
    setHeader({
      invoiceType: nextInvoiceType,
      invoiceNo: "",
      date: today,
      orderNo: "",
      arn: "",
      noOfPackages: 0,
      deliveryBoy: "",
      gstType: "CGST_SGST",
      remarks: "",
      warehouseId: "",
      eInvoice: { status: "NOT_GENERATED", irn: "", ackNo: "", ackDate: "", signedQrPayload: "" },
    });
  };

  const hydrateEdit = (invoice, productList) => {
    setChargeOptions(invoiceChargeOptions(invoice.appliedVariableDiscounts?.some(d=>["INVOICE","PRODUCT"].includes(d.scope)) ? invoice.chargeOptions : {...invoice.chargeOptions,cd:false,quantityDiscount:false,monthlyDiscount:false}));
    setCustomerId(invoice.customerGlobalId || "");
    setSelectedTransporterId(invoice.transportAssignment?.transporterId || "");
    const invoiceType = String(invoice.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
    setActiveDocumentType(invoiceType);
    setHeader({
      invoiceType,
      invoiceNo: invoice.invoiceNo || "",
      date: invoice.date ? ymd(invoice.date) : initialDateForFinancialYear(fy),
      orderNo: invoice.orderNo || "",
      arn: invoice.arn || "",
      noOfPackages: Number(invoice.noOfPackages || 0),
      deliveryBoy: invoice.deliveryBoy || "",
      gstType: invoice.gstType || "CGST_SGST",
      remarks: invoice.remarks || "",
      warehouseId: invoice.warehouseId || "",
      eInvoice: {
        status: invoice.eInvoice?.status || "NOT_GENERATED",
        irn: invoice.eInvoice?.irn || "",
        ackNo: invoice.eInvoice?.ackNo || "",
        ackDate: invoice.eInvoice?.ackDate ? ymd(invoice.eInvoice.ackDate) : "",
        signedQrPayload: invoice.eInvoice?.signedQrPayload || "",
      },
    });
    const hydrated = (invoice.items || []).map((item) => {
      const p = productList.find((product) => String(product._id) === String(item.productId));
      const basicRate = savedInvoiceBasicRate(item);
      return recalc({
        ...newRow(),
        productId: String(item.productId || ""),
        productName: p?.name || item.nameSnapshot || item.productNameSnapshot || "",
        hsnCode: p?.hsnCode || item.hsnSnapshot || item.hsnCodeSnapshot || "",
        qty: Number(item.qty || 0),
        availableQty: Number(p?.currentStock || 0) + (invoiceType === "INVOICE" ? Number(item.qty || 0) : 0),
        basicUnit: p?.basicUnit || item.unit || "PCS",
        packingUnit: p?.packingUnitName || p?.packingUnit || item.packingUnit || "",
        qtyInBag: Number(p?.qtyInBag || item.qtyInBag || 1),
        mrp: Number(item.mrpSnapshot || p?.mrp || 0),
        gradeDiscountPct: Number(item.gradeDiscountPct || 0),
        saleRate: Number(item.rate || 0),
        basicRate,
        gstRate: Number(item.gstRateSnapshot ?? p?.gstRate ?? 0),
        landedCost: Number(item.averagePurchasePriceSnapshot || item.landedCostSnapshot || p?.averagePurchaseRate || p?.averagePurchasePrice || 0),
      }, productList);
    });
    setRows(hydrated.length ? hydrated : [newRow()]);
    setAdjustments(restoreInvoiceAdjustments(invoice, 0).filter(row => row.type === "Charges"));
    setEditingOriginalGrand(Number(invoice.grandTotal || 0));
  };

  const hydrateOrderDraft = (draft, productList) => {
    setOrderDraft(draft);
    setChargeOptions(invoiceChargeOptions());
    // Each order starts with its own invoice charges.
    setAdjustments([]);
    setBasicTotalEdit(null);
    setCustomerId(draft.customerGlobalId || "");
    if(draft.chargeOptions)setChargeOptions(invoiceChargeOptions(draft.chargeOptions));
    if(draft.adjustments)setAdjustments(restoreInvoiceAdjustments(draft, 0).filter(row=>row.type==="Charges"));
    if(draft.transportAssignment?.transporterId)setSelectedTransporterId(draft.transportAssignment.transporterId);
    setHeader((old) => ({
      ...old,
      orderNo: draft.orderNo || "",
      warehouseId: draft.warehouseId || "",
      noOfPackages: Number(draft.packageCount || 0),
      arn: draft.arn || old.arn,
      remarks: draft.remarks || old.remarks || `Generated from sales order ${draft.orderNo || ""}`,
    }));
    const hydrated = (draft.items || []).map((item) => {
      const p = productList.find((product) => String(product._id) === String(item.productId));
      const basicRate = Number(item.basicRate ?? item.rate ?? 0);
      const gstRate = Number(item.gstRate ?? p?.gstRate ?? 0);
      return recalc({
        ...newRow(),
        productId: String(item.productId || ""),
        productName: p?.name || item.nameSnapshot || "",
        hsnCode: p?.hsnCode || item.hsnCode || item.hsnSnapshot || "",
        qty: Number(item.qty || 0),
        // This exact quantity is already packed/reserved for this order.
        availableQty: Number(item.qty || 0),
        basicUnit: p?.basicUnit || item.unit || "PCS",
        packingUnit: p?.packingUnitName || p?.packingUnit || item.packingUnit || "",
        qtyInBag: Number(p?.qtyInBag || item.qtyInBag || 1),
        mrp: Number(p?.mrp || 0),
        gradeDiscountPct: Number(item.gradeDiscountPct || 0),
        saleRate: saleFromBasicGST(basicRate, gstRate),
        basicRate,
        gstRate,
        landedCost: Number(p?.averagePurchaseRate || p?.averagePurchasePrice || p?.lastPurchasePrice || p?.openingRate || 0),
      });
    });
    setRows(hydrated.length ? hydrated : [newRow()]);
  };

  const loadGeneration = useRef(0);
  const load = async () => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    try {
      const invoiceYears = !createMode
        ? (listFy === "ALL" ? buildFinancialYears(10) : [listFy])
        : [fy];
      const invoicePromise = orderMode ? Promise.resolve([]) : Promise.all(
        invoiceYears.map((year) =>
          fetchAllPaged(`/transactions/sales-invoices?financialYear=${encodeURIComponent(year)}&invoiceType=${encodeURIComponent(!createMode ? activeDocumentType : (header.invoiceType || routeInvoiceType))}&invoiceQueue=${invoiceQueue}${!createMode && !deliverId && listFy !== "ALL" && periodType === "MONTHLY" ? `&fromDate=${monthBounds(listFy, selectedMonth).startDate}&toDate=${monthBounds(listFy, selectedMonth).endDate}` : ""}`, 100)
            .catch(() => []),
        ),
      ).then((groups) => groups.flat());
      const [customerList, productList, invoiceList] = await Promise.all([
        fetchTransactionParties(200),
        fetchAllPaged(
          `/catalog/old-dms-price-list/products?financialYear=${encodeURIComponent(fy)}`,
          200,
        ),
        invoicePromise,
      ]);
      if (generation !== loadGeneration.current) return;
      setCustomers(customerList);
      setProducts(productList);
      setInvoices(invoiceList);

      if (sourceOrderId && !editId) {
        const draft = await api(`/sales-app/order-flow/orders/${encodeURIComponent(sourceOrderId)}/invoice-draft?financialYear=${encodeURIComponent(fy)}`);
        if (generation !== loadGeneration.current) return;
        hydrateOrderDraft(draft, productList);
      } else if (!editId) {
        setOrderDraft(null);
      }

      if (editId) {
        const invoice = orderMode ? (await api(`/sales-app/order-flow/orders/${editId}?financialYear=${encodeURIComponent(fy)}`)).order : await api(`/transactions/sales-invoices/${editId}?financialYear=${encodeURIComponent(fy)}&invoiceType=${encodeURIComponent(routeInvoiceType)}`);
        if(orderMode){setEditingOrder(invoice);invoice.invoiceNo=invoice.orderNo;invoice.items=(invoice.items||[]).map(i=>({...i,basicRate:i.basicRate??i.rate,rate:i.saleRate??Number(i.rate||0)*(1+Number(i.gstRateSnapshot||0)/100)}));}
        if (generation !== loadGeneration.current) return;
        setLinkedInvoiceLocked(!orderMode && Boolean(invoice.sourceOrderId || invoice.billingMode==="ORDER"));
        hydrateEdit(invoice, productList);
        setNextInvoiceNo(invoice.invoiceNo || "");
        invoiceNoManuallyEditedRef.current = false;
        setSeriesMsg("");
      }
      // Do NOT request the next Sales Invoice number here. The dedicated effect
      // below is the single source of truth for numbering. Previously both load()
      // and the effect requested a number; an older FY request could finish late
      // and overwrite the correct number after the user changed the invoice date.
    } catch (e) {
      if (generation === loadGeneration.current) setMsg(e.message);
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    return () => { loadGeneration.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fy, listFy, editId, createMode, sourceOrderId, periodType, selectedMonth, activeDocumentType, routeInvoiceType, invoiceQueue, orderMode]);

  useEffect(() => {
    let active = true;
    if (!createMode || editId) return () => { active = false; };
    const isPerforma = String(header.invoiceType || "INVOICE").toUpperCase() === "PERFORMA";
    const customerQuery = !isPerforma && customerId ? `&customerGlobalId=${encodeURIComponent(customerId)}` : "";
    const invoiceTypeQuery = `&invoiceType=${encodeURIComponent(isPerforma ? "PERFORMA" : "INVOICE")}`;
    const invoiceNumberFy = financialYearFromDate(header.date) || fy;
    // Never show the previous party/FY series while the new series is loading.
    setInvoiceNumberSeries(null);
    api(orderMode ? `/sales-app/orders/next-number?financialYear=${encodeURIComponent(invoiceNumberFy)}` : `/transactions/sales-invoices/next-number?financialYear=${encodeURIComponent(invoiceNumberFy)}${invoiceTypeQuery}${customerQuery}`)
      .then((result) => {
        if (!active) return;
        // Never let a stale/misrouted response from another FY overwrite the
        // number for the date currently selected in the form.
        if (result?.financialYear && String(result.financialYear) !== String(invoiceNumberFy)) return;
        const autoInvoiceNo = String(orderMode ? result?.orderNo : (result?.serialText ?? result?.serial ?? result?.invoiceNo ?? "")).trim();
        setInvoiceNumberSeries({
          prefix: String(result?.prefix || "").trim(),
          suffix: String(result?.suffix || "").trim(),
          cashInvoice: Boolean(result?.cashInvoice),
          performaInvoice: Boolean(result?.performaInvoice),
          invoiceType: isPerforma ? "PERFORMA" : "INVOICE",
          customerGlobalId: isPerforma ? "" : customerId,
          financialYear: invoiceNumberFy,
        });
        setNextInvoiceNo(autoInvoiceNo);
        if (!invoiceNoManuallyEditedRef.current) {
          setHeader((current) => ({ ...current, invoiceNo: autoInvoiceNo }));
        }
        setSeriesMsg("");
      })
      .catch((error) => {
        if (!active) return;
        setNextInvoiceNo("");
        setInvoiceNumberSeries(null);
        if (!invoiceNoManuallyEditedRef.current) {
          setHeader((current) => ({ ...current, invoiceNo: "" }));
        }
        setSeriesMsg(error.message || "Could not generate invoice number");
      });
    return () => { active = false; };
  }, [customerId, fy, header.date, header.invoiceType, createMode, editId, orderMode]);

  // The editable input remains numeric, but its fixed prefix/C/suffix and
  // complete printed invoice number are visible before the user posts it.
  const currentInvoiceType = String(header.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
  const activeInvoiceSeries = !editId &&
    invoiceNumberSeries?.invoiceType === currentInvoiceType &&
    (currentInvoiceType === "PERFORMA" || invoiceNumberSeries?.customerGlobalId === customerId) &&
    invoiceNumberSeries?.financialYear === (financialYearFromDate(header.date) || fy)
      ? invoiceNumberSeries : null;
  const invoicePrefix = activeInvoiceSeries?.prefix
    ? (currentInvoiceType === "PERFORMA"
      ? activeInvoiceSeries.prefix
      : `${activeInvoiceSeries.prefix}${activeInvoiceSeries.cashInvoice ? "C" : "-"}`)
    : "";
  const invoiceSuffix = activeInvoiceSeries?.suffix
    ? `${activeInvoiceSeries.cashInvoice ? "" : "-"}${activeInvoiceSeries.suffix}` : "";
  const fullInvoiceNumberPreview = activeInvoiceSeries && /^\d+$/.test(String(header.invoiceNo || ""))
    ? `${invoicePrefix}${header.invoiceNo}${invoiceSuffix}` : "";

  const customer = customers.find((c) => c.globalCustomerId === customerId);
  const customerGstin = partyGstin(customer);
  const customerDeliveryAddress = customer?.addresses?.find((a) => String(a?.type || "BILLING").toUpperCase() === "BILLING") || customer?.addresses?.[0] || {};
  const customerDeliveryCity = String(customerDeliveryAddress?.city || "").trim();
  // The system-managed CASH customer is intentionally transporter-free.
  // Use the permanent system identity first; the name fallback is restricted
  // to system-managed records so a normal customer named "Cash" is unaffected.
  const isCashCustomer = Boolean(
    customer && [
      customer.systemKey,
      customer.customerCode,
      customer.displayIdentifier,
      customer.localName,
    ].some((value) => String(value || "").trim().toUpperCase() === "CASH")
  );
  const transportRequiredForCustomer = Boolean(
    !isCashCustomer &&
    cityKey(companyCity) &&
    cityKey(customerDeliveryCity) &&
    cityKey(companyCity) !== cityKey(customerDeliveryCity)
  );
  const companyGstStateCode = companyGstin.match(/^\d{2}/)?.[0] || "";
  const customerGstStateCode = customerGstin.match(/^\d{2}/)?.[0] || "";
  const autoGstType = companyGstStateCode && customerGstStateCode
    ? (companyGstStateCode === customerGstStateCode ? "CGST_SGST" : "IGST")
    : "";
  const customerMap = useMemo(
    () => new Map(customers.map((c) => [String(c.globalCustomerId || ""), c])),
    [customers],
  );
  const setH = (k, v) => {
    setHeader((h) => ({ ...h, [k]: v }));
    if (k === "date" && !editId) {
      const dateFy = financialYearFromDate(v);
      if (dateFy && dateFy !== fy) {
        // Crossing an FY boundary must switch to that FY's own invoice series.
        // Do not carry a manually typed/auto-filled serial from the old FY.
        invoiceNoManuallyEditedRef.current = false;
        setHeader((h) => ({ ...h, date: v, invoiceNo: "" }));
        setNextInvoiceNo("");
        setFy(dateFy);
      }
    }
  };
  const changeInvoiceType = (value) => {
    if (editId || sourceOrderId) return;
    const invoiceType = performaUnlocked && value === "PERFORMA" ? "PERFORMA" : "INVOICE";
    setActiveDocumentType(invoiceType);
    invoiceNoManuallyEditedRef.current = false;
    setNextInvoiceNo("");
    setInvoiceNumberSeries(null);
    setSeriesMsg("");
    setHeader((h) => ({
      ...h,
      invoiceType,
      invoiceNo: "",
      eInvoice: invoiceType === "PERFORMA"
        ? { status: "NOT_GENERATED", irn: "", ackNo: "", ackDate: "", signedQrPayload: "" }
        : (h.eInvoice || { status: "NOT_GENERATED", irn: "", ackNo: "", ackDate: "", signedQrPayload: "" }),
    }));
  };

  const setEInvoice = (k, v) => setHeader((h) => ({
    ...h,
    eInvoice: { ...(h.eInvoice || {}), [k]: v },
  }));

  useEffect(() => {
    if (autoGstType && createMode && !editId) setHeader((h) => h.gstType === autoGstType ? h : ({ ...h, gstType: autoGstType }));
  }, [autoGstType, createMode, editId]);

  useEffect(() => {
    let alive = true;
    if (!customerId || !customer || isCashCustomer) {
      setTransporterOptions([]);
      setTransporterMatchType("NONE");
      setTransporterLoading(false);
      if (!editId) setSelectedTransporterId("");
      return () => { alive = false; };
    }

    const pincode = String(customerDeliveryAddress?.pincode || "").replace(/\D/g, "").slice(0, 6);
    const city = String(customerDeliveryAddress?.city || "").trim();
    if (pincode.length !== 6 && !city) {
      setTransporterOptions([]);
      setTransporterMatchType("NONE");
      setTransporterLoading(false);
      if (!editId) setSelectedTransporterId("");
      return () => { alive = false; };
    }

    setTransporterLoading(true);
    const transporterUrl = editId
      ? `/operations/transporters/customer-match?pincode=${encodeURIComponent(pincode)}&city=${encodeURIComponent(city)}`
      : `/transactions/sales-invoices/transporter-options?customerGlobalId=${encodeURIComponent(customerId)}&financialYear=${encodeURIComponent(financialYearFromDate(header.date) || fy)}`;
    api(transporterUrl)
      .then((result) => {
        if (!alive) return;
        const items = Array.isArray(result?.items) ? result.items : [];
        const defaultTransporterId = String(result?.defaultTransporterId || "");
        setTransporterOptions(items);
        setTransporterMatchType(result?.matchType || "NONE");
        setSelectedTransporterId((current) => {
          if (current && items.some((row) => String(row.transporterId) === String(current))) return current;
          if (!editId && defaultTransporterId && items.some((row) => String(row.transporterId) === defaultTransporterId)) {
            return defaultTransporterId;
          }
          return items.length === 1 ? String(items[0].transporterId || "") : "";
        });
      })
      .catch(() => {
        if (!alive) return;
        setTransporterOptions([]);
        setTransporterMatchType("NONE");
        if (!editId) setSelectedTransporterId("");
      })
      .finally(() => { if (alive) setTransporterLoading(false); });

    return () => { alive = false; };
  }, [customerId, customer, customerDeliveryAddress?.pincode, customerDeliveryAddress?.city, isCashCustomer, editId, fy, header.date]);

  useEffect(() => {
    let alive = true;
    if (!customerId || !createMode) {
      setCustomerFinancial({});
      return () => {
        alive = false;
      };
    }
    api(
      `/customers/${encodeURIComponent(customerId)}/360?financialYear=${encodeURIComponent(fy)}`,
    )
      .then((result) => {
        if (alive) setCustomerFinancial(result?.financial || {});
      })
      .catch(() => {
        if (alive) setCustomerFinancial({});
      });
    return () => {
      alive = false;
    };
  }, [customerId, fy, createMode]);

  const selectProduct = (index, id) => {
    const product = products.find((x) => String(x._id) === String(id));
    const p = product ? {...product,gstRate:productGstRateOnDate(product,header.date)} : null;
    if (!p) return;
    const gradeDiscountPct = Number(customer?.gradeDiscountPct || 0);
    const basic = productInvoiceBasicRate(p, gradeDiscountPct);
    const saleRate = saleFromBasicGST(basic, p.gstRate || 0);
    setRows((rs) => rs.map((r, i) => i === index ? recalc({
      ...r,
      productId: id,
      productName: p.name || "",
      hsnCode: p.hsnCode || "",
      availableQty: Number(p.currentStock ?? p.openingStock ?? 0),
      basicUnit: p.basicUnit || p.unit || "PCS",
      packingUnit: p.packingUnitName || p.packingUnit || "",
      qtyInBag: Number(p.qtyInBag || 1),
      mrp: Number(p.mrp || 0),
      gradeDiscountPct,
      saleRate,
      basicRate: basic,
      gstRate: Number(p.gstRate || 0),
      landedCost: Number(p.averagePurchaseRate || p.averagePurchasePrice || p.lastPurchasePrice || p.openingRate || 0),
    }) : r));
  };

  const changeRow = (i, k, v) => setRows((rs) => rs.map((r, x) => x === i ? recalc({ ...r, [k]: v }) : r));
  const changeGrossQty = (i, gross) => setRows((rs) => rs.map((r, x) => x === i ? recalc({ ...r, qty: round2(Number(gross || 0) * Number(r.qtyInBag || 1)) }) : r));
  const changeSaleRate = (i, sale) => setRows((rs) => rs.map((r, x) => x === i ? recalc({ ...r, saleRate: sale, basicRate: basicFromSaleGST(sale, r.gstRate) }) : r));
  const changeBasicRate = (i, basic) => setRows((rs) => rs.map((r, x) => x === i ? recalc({ ...r, basicRate: basic, saleRate: saleFromBasicGST(basic, r.gstRate) }) : r));
  const changeBasicTotal = (i, total) => setRows((rs) => rs.map((r, x) => {
    if (x !== i) return r;
    const qty = Number(r.qty || 0);
    const targetTotal = Math.max(0, Number(total || 0));
    const preciseBasicRate = qty > 0 ? targetTotal / qty : 0;
    return recalc({
      ...r,
      basicRate: preciseBasicRate,
      saleRate: saleFromBasicGST(preciseBasicRate, r.gstRate),
    });
  }));
  const beginBasicTotalEdit = (i, value) => {
    setBasicTotalEdit({ index: i, value: String(value ?? "") });
  };
  const editBasicTotal = (i, value) => {
    // Text + inputMode keeps normal caret/selection behaviour and also lets
    // users temporarily type values such as "12." without React changing it.
    if (value !== "" && !/^\d*(?:\.\d*)?$/.test(value)) return;
    setBasicTotalEdit({ index: i, value });
    changeBasicTotal(i, value === "" || value === "." ? 0 : Number(value));
  };
  const finishBasicTotalEdit = (i) => {
    setBasicTotalEdit((current) => current?.index === i ? null : current);
  };

  useEffect(() => {
    let active = true;
    const refresh = () => fetchInvoiceAdjustmentMasters("SALES").then(items => {if(active)setAdjustmentMasters(items.filter(item=>item.type==="Charges"));}).catch(error=>{if(active)setMsg(error.message);});
    refresh();window.addEventListener("focus",refresh);
    return () => {active=false;window.removeEventListener("focus",refresh);};
  }, []);

  const mastersFor = (type) => adjustmentMasters.filter((x) => x.type === type && x.active !== false);
  const chooseAdjustmentMaster = (type, id) => {
    setSelectedAdjustmentMaster((old) => ({ ...old, [type]: id }));
    const master = adjustmentMasters.find((x) => String(x.id) === String(id));
    if (!master) return;
    setAdjustments((list) => {
      if (list.some((x) => String(x.masterId || "") === String(master.id))) return list;
      return [...list, newAdjustment(type, master)];
    });
  };
  const removeAdjustment = (row) => {
    setAdjustments((list) => list.filter((x) => x.id !== row.id));
    setSelectedAdjustmentMaster((selected) =>
      String(selected?.[row.type] || "") === String(row.masterId || "")
        ? { ...selected, [row.type]: "" }
        : selected,
    );
  };



  useEffect(() => {
    if (!customerId || !createMode || editId || sourceOrderId) return;
    const gradeDiscountPct = Number(customer?.gradeDiscountPct || 0);
    setRows(current => current.map(row => {
      const product = products.find(item => String(item._id) === String(row.productId));
      if (!product) return {...row, gradeDiscountPct};
      const basicRate = productInvoiceBasicRate({...product, gstRate: row.gstRate ?? product.gstRate}, gradeDiscountPct);
      return recalc({...row, gradeDiscountPct, basicRate, saleRate: saleFromBasicGST(basicRate, row.gstRate ?? product.gstRate)});
    }));
    // Only a change of buyer/grade resets initial pricing; manual rate edits stay editable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, customer?.gradeDiscountPct, createMode, editId, sourceOrderId]);

  const achievementKey=chargeOptions.monthlyDiscount&&customerId&&header.date?new URLSearchParams({customerGlobalId:customerId,financialYear:financialYearFromDate(header.date)||fy,date:header.date,excludeInvoiceId:editId||"",refresh:String(targetRefresh)}).toString():"";
  useEffect(()=>{
    setTargetLookup({key:"",data:{},error:""});
    if(!achievementKey)return;
    let active=true;
    api(`/discount-payments/product-achievement?${achievementKey}`,{cache:"no-store"}).then(result=>{if(active)setTargetLookup({key:achievementKey,data:result.achievements||{},error:""});}).catch(e=>{if(active)setTargetLookup({key:achievementKey,data:{},error:e.message});});
    return ()=>{active=false;};
  },[achievementKey]);
  const targetReady=!achievementKey||(targetLookup.key===achievementKey&&!targetLookup.error);
  const discounts=useMemo(()=>salesPriceListDiscounts(rows,products,chargeOptions,targetReady&&achievementKey?targetLookup.data:{}),[rows,products,chargeOptions,targetReady,achievementKey,targetLookup]);
  const discountRows=useMemo(()=>rows.map((r,i)=>({...r,priceListDiscountShare:discounts.lines[i]?.discount||0})),[rows,discounts]);
  const adjustmentCalc = useMemo(() => {
    const base = round2(rows.reduce((sum, row) => sum + Number(row.taxable || 0), 0));
    return {...computeInvoiceAdjustments(Math.max(0,round2(base-discounts.total)), adjustments.filter(row => row.type === "Charges")),base};
  }, [rows, adjustments, discounts.total]);

  const taxSummary = useMemo(
    () => buildInvoiceTaxSummary(
      discountRows,
      discounts.total,
      adjustmentCalc.chargesTotal,
      header.gstType,
    ),
    [discountRows, discounts.total, adjustmentCalc.chargesTotal, header.gstType],
  );

  const totals = useMemo(() => ({
    lineSubtotal: adjustmentCalc.base,
    chargesTotal: adjustmentCalc.chargesTotal,
    taxable: taxSummary.taxableTotal,
    tax: taxSummary.taxTotal,
    roundOff: taxSummary.roundOff,
    grand: taxSummary.grand,
  }), [adjustmentCalc, taxSummary]);

  const hsnSummary = taxSummary.rows;

  const billingErrors = useMemo(() => {
    return rows.map((row, index) => {
      if (!row.productId || Number(row.qty || 0) <= 0) return null;
      const purchaseRate = Number(row.landedCost || 0);
      const beforeBillRate = Number(row.qty || 0) ? (Number(row.taxable || 0)-Number(discounts.lines[index]?.discount||0)) / Number(row.qty || 1) : 0;
      const billingRate = round2(beforeBillRate);
      const product=products.find(item=>String(item._id)===String(row.productId));
      if(product?.priceListSettings?.pricingStyle===PROTECTED_PRICING_STYLE){
        const landed=Number(product.landedCost)>0?Number(product.landedCost):purchaseRate||Number(product.priceListSettings.landedCostSnapshot)||0;
        if(product.priceListSettings.commonDiscounts&&!(landed>0))return {index,message:"Set a landed cost before billing with common pricing."};
        const minimum=minimumBasicSalePrice(landed,Math.max(3,Number(product.minimumProfitPct??product.priceListSettings.minimumProfitPct)||3));
        if(beforeBillRate+1e-8<minimum)return {index,message:`Minimum basic is ${money(minimum)} (landed cost + minimum profit)`};
      }
      if (purchaseRate > 0 && billingRate + 0.005 < purchaseRate) {
        return { index, message: `Billing ${money(billingRate)} below purchase ${money(purchaseRate)}` };
      }
      return null;
    }).filter(Boolean);
  }, [rows, products, discounts]);
  const billingErrorMap = useMemo(() => new Map(billingErrors.map((x) => [x.index, x.message])), [billingErrors]);

  const credit = useMemo(() => {
    const sanctioned = Number(customer?.creditLimit || customer?.limit || 0);
    const ledgerOutstanding = Number(
      customerFinancial?.outstanding ??
        customer?.outstandingAmount ??
        customer?.ledgerBalance ??
        customer?.balance ??
        0,
    );
    const outstanding = round2(
      ledgerOutstanding - Number(editingOriginalGrand || 0),
    );
    const pending = Number(customer?.pendingSales ?? customer?.pendingAmount ?? 0);
    const balance = round2(sanctioned - outstanding - pending);
    const net = round2(balance - Number(totals.grand || 0));
    return { sanctioned, outstanding, pending, balance, net };
  }, [customer, customerFinancial, editingOriginalGrand, totals.grand]);

  const saveInvoice = async ({ stayOnCreate = embedded } = {}) => {
    setMsg("");
    if(editId&&linkedInvoiceLocked){setMsg("Use the order workflow to modify an order-linked invoice.");return false;}
    if(orderLocked){setMsg("Order can only be edited before warehouse release.");return false;}
    const documentType = String(header.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
    const isPerformaDocument = documentType === "PERFORMA";
    if (!String(header.invoiceNo || "").trim()) { setMsg(`${isPerformaDocument ? "Proforma" : "Invoice"} Number is required`); return false; }
    if (!orderMode && !editId && !/^\d+$/.test(String(header.invoiceNo || "").trim())) { setMsg(`${isPerformaDocument ? "Proforma" : "Invoice"} Number must contain numbers only`); return false; }
    if (!customerId) { setMsg("Select a buyer / party"); return false; }
    if(!targetReady){setMsg(targetLookup.error||"Wait for the monthly target achievement to load before saving.");return false;}
    if(discounts.invalid){setMsg("Combined discounts exceed a product basic total.");return false;}
    if (!orderMode && !editId && !activeInvoiceSeries) {
      setMsg(isPerformaDocument
        ? "Let the fixed Proforma Invoice series load before saving."
        : "Select the buyer and let the correct registered/C invoice series load before posting.");
      return false;
    }
    if (rows.some((r) => !r.productId || Number(r.qty || 0) <= 0)) { setMsg("Complete every product row"); return false; }
    if (!orderMode && rows.some((r) => r.qtyError)) { setMsg("One or more product rows have insufficient stock"); return false; }
    if (billingErrors.length) { setMsg(`${billingErrors[0].message}. Invoice cannot be posted below purchase price.`); return false; }
    if (!orderMode && !isPerformaDocument && totals.grand > 49999 && !String(header.arn || "").trim()) { setMsg("ARN / reference is required above ₹49,999"); return false; }
    if (!isCashCustomer && transporterOptions.length > 1 && !selectedTransporterId) { setMsg("Select a transporter for this customer"); return false; }
    if (!isCashCustomer && transportRequiredForCustomer && !transporterLoading && transporterOptions.length === 0) { setMsg(`No transporter serves ${customerDeliveryAddress?.pincode || customerDeliveryCity || "this customer"}. Update the Transporter service area first.`); return false; }
    if (!orderMode && !isPerformaDocument && String(header.eInvoice?.status || "").toUpperCase() === "GENERATED") {
      if (!String(header.eInvoice?.irn || "").trim()) { setMsg("GST e-Invoice IRN is required when status is GENERATED"); return false; }
      if (!String(header.eInvoice?.ackNo || "").trim()) { setMsg("GST e-Invoice Ack No. is required when status is GENERATED"); return false; }
      if (!String(header.eInvoice?.ackDate || "").trim()) { setMsg("GST e-Invoice Ack Date is required when status is GENERATED"); return false; }
    }
    setLoading(true);
    try {
      const postingFy = financialYearFromDate(header.date) || fy;
      const payload = {
        ...header,
        warehouseId: sourceOrderId ? (orderDraft?.warehouseId || orderDraft?.mainWarehouseId || "") : "",
        invoiceType: documentType,
        invoiceNo: String(header.invoiceNo || "").trim(),
        manualInvoiceNo: !editId && invoiceNoManuallyEditedRef.current,
        financialYear: postingFy,
        sourceFinancialYear: fy,
        sourceOrderId: isPerformaDocument ? "" : (sourceOrderId || ""),
        billingMode: sourceOrderId && !isPerformaDocument ? "ORDER" : "DIRECT",
        // The order lifecycle has already performed credit-control verification.
        // Direct invoices continue through the normal invoice credit checks.
        creditOverrideApproved: Boolean(sourceOrderId && !isPerformaDocument),
        customerGlobalId: customerId,
        transporterId: selectedTransporterId || "",
        chargeOptions,
        otherCharges: totals.chargesTotal,
        adjustments: adjustmentCalc.applied,
        expectedSubtotal: totals.lineSubtotal,
        expectedTaxableTotal: totals.taxable,
        expectedTaxTotal: totals.tax,
        expectedGrandTotal: totals.grand,
        items: rows.map((r) => ({
          productId: r.productId,
          qty: Number(r.qty),
          mrp: Number(r.mrp),
          saleRate: Number(r.saleRate),
          basicRate: Number(r.basicRate),
          gstRate: Number(r.gstRate),
        })),
      };
      if(orderMode){
        const order=await api(`/sales-app/orders${editId?`/${editId}`:""}?financialYear=${encodeURIComponent(editId?fy:postingFy)}`,{method:editId?"PUT":"POST",body:JSON.stringify({...payload,invoiceForm:true,orderChannel:"DMS_WEB",orderNo:header.invoiceNo,manualOrderNo:Boolean(editId)||invoiceNoManuallyEditedRef.current})});
        setSearchParams({financialYear:postingFy});return true;
      }
      const inv = await api(
        editId
          ? `/transactions/sales-invoices/${editId}?financialYear=${encodeURIComponent(fy)}&invoiceType=${encodeURIComponent(documentType)}`
          : "/transactions/sales-invoices",
        {
          method: editId ? "PUT" : "POST",
          body: JSON.stringify(payload),
        },
      );
      setActiveDocumentType(documentType);
      setMsg(`${isPerformaDocument ? "Proforma Invoice" : "Sales Invoice"} ${proformaDisplay(inv.invoiceNo)} ${editId ? "updated" : (isPerformaDocument ? "created" : "posted")}`);
      resetCreate({ resetToTodayFinancialYear: Boolean(stayOnCreate), invoiceType: documentType });
      await load();
      if (!stayOnCreate) { if(sourceOrderId){setInvoiceQueue("ORDER");setActiveBucket("ALL");} setSearchParams({ financialYear: postingFy, invoiceType: documentType, ...(sourceOrderId?{invoiceQueue:"ORDER"}:{}) }); }
      return true;
    } catch (e) {
      setMsg(e.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!embedded || !registerBatchSaveProp || !batchKey) return undefined;
    registerBatchSaveProp(batchKey, () => saveInvoice({ stayOnCreate: true }));
    return () => registerBatchSaveProp(batchKey, null);
  });

  const submitAllInvoices = async () => {
    if (embedded || editId) return;
    setBatchSaving(true);
    let success = 0;
    let failed = 0;
    const ownOk = await saveInvoice({ stayOnCreate: true });
    ownOk ? success++ : failed++;
    for (const key of extraInvoiceKeys) {
      const fn = batchSaveRefs.current.get(key);
      if (!fn) { failed++; continue; }
      const ok = await fn();
      ok ? success++ : failed++;
    }
    setBatchSaving(false);
    if (!failed) {
      setExtraInvoiceKeys([]);
      setMsg(`${success} Sales Invoices posted successfully`);
      setSearchParams({ financialYear: fy });
      await load();
    } else {
      setMsg(`${success} invoice(s) posted. ${failed} invoice(s) need correction. Open the invoice block showing an error.`);
    }
  };

  const deleteInvoice = async () => {
    if (!editId || linkedInvoiceLocked) return;
    const documentType = String(header.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
    const isPerformaDocument = documentType === "PERFORMA";
    if(orderMode){if(!window.confirm(`Permanently delete order ${header.invoiceNo}?`))return;setLoading(true);try{await api(`/sales-app/order-flow/orders/${editId}?financialYear=${encodeURIComponent(fy)}`,{method:"DELETE"});setSearchParams({financialYear:fy});}catch(e){setMsg(e.message);}finally{setLoading(false);}return;}
    const warning = isPerformaDocument
      ? `Permanently delete Proforma Invoice ${proformaDisplay(header.invoiceNo)}? This removes the Proforma document from the database and cannot be undone.`
      : `Permanently delete Sales Invoice ${header.invoiceNo}? The invoice document will be removed from the database. Stock will be restored and accounting will be reversed. This cannot be undone.`;
    if (!window.confirm(warning)) return;
    setLoading(true);
    setMsg("");
    try {
      await api(`/transactions/sales-invoices/${editId}?financialYear=${encodeURIComponent(fy)}&invoiceType=${encodeURIComponent(documentType)}`, { method: "DELETE" });
      setMsg(`${isPerformaDocument ? "Proforma Invoice" : "Sales Invoice"} ${proformaDisplay(header.invoiceNo)} permanently deleted`);
      setActiveDocumentType(documentType);
      setSearchParams({ financialYear: fy, invoiceType: documentType });
      resetCreate({ invoiceType: documentType });
      await load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setLoading(false);
    }
  };

  const switchListDocumentType = (value) => {
    setInvoiceQueue(value === "ORDER" ? "ORDER" : "FINAL");
    setActiveBucket(value === "ORDER" || value === "PERFORMA" ? "ALL" : "REGULAR");
    const documentType = performaUnlocked && value === "PERFORMA" ? "PERFORMA" : "INVOICE";
    setActiveDocumentType(documentType);
    setActionInvoice(null);
    if (documentType !== activeDocumentType) {
      setActiveBucket(documentType === "PERFORMA" || value === "ORDER" ? "ALL" : "REGULAR");
      setListFy(documentType === "PERFORMA" ? "ALL" : currentFinancialYear());
      setPeriodType(documentType === "PERFORMA" ? "YEARLY" : "MONTHLY");
      setMonthOpen({});
      setInvoices([]);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("invoiceType", documentType);
    nextParams.set("invoiceQueue",value==="ORDER"?"ORDER":"FINAL");
    setSearchParams(nextParams);
  };

  const openCreate = () => {
    const todayFy = currentFinancialYear();
    const documentType = sourceOrderId ? "INVOICE" : activeDocumentType;
    resetCreate({ resetToTodayFinancialYear: true, invoiceType: documentType });
    setFy(todayFy);
    setSearchParams({ create: "1", financialYear: todayFy, invoiceType: documentType });
  };
  const openInvoiceEdit = (row) => {
    const nextFy = row.financialYear || fy;
    const documentType = String(row.invoiceType || activeDocumentType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
    setActionInvoice(null);
    setActiveDocumentType(documentType);
    setFy(nextFy);
    setSearchParams({ edit: row._id, financialYear: nextFy, invoiceType: documentType,invoiceQueue });
  };
  const openInvoiceActions = (row) => {
    setActionInvoice(row);
    setMsg("");
  };
  const backToList = () => {
    if(orderMode){setSearchParams({financialYear:fy});return;}
    const documentType = String(header.invoiceType || activeDocumentType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
    setActiveDocumentType(documentType);
    setSearchParams({ financialYear: fy, invoiceType: documentType,invoiceQueue });
    resetCreate({ invoiceType: documentType });
  };

  const convertPerformaToInvoice = async (row) => {
    if (!row?._id || String(row.status || row.workflowStatus || "").toUpperCase() === "CONVERTED") return;
    const today = localToday();
    if (!window.confirm(`Convert ${proformaDisplay(row.invoiceNo)} to an actual Sales Invoice dated ${today}? The normal invoice number will be allocated now and stock/accounting will be posted.`)) return;
    setConvertingId(row._id);
    setMsg("");
    try {
      const invoice = await api(`/transactions/sales-invoices/${row._id}/convert-to-invoice`, {
        method: "POST",
        body: JSON.stringify({
          sourceFinancialYear: row.financialYear || listFy,
          invoiceDate: today,
        }),
      });
      setMsg(`${proformaDisplay(row.invoiceNo)} converted to Sales Invoice ${invoice.invoiceNo}.`);
      await load();
    } catch (error) {
      setMsg(error.message || "Could not convert Proforma to Invoice");
    } finally {
      setConvertingId("");
    }
  };

  const periodFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const startYear = listFy === "ALL" ? null : fyStart(listFy);
    return invoices.filter((r) => {
      if ((String(r.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE") !== activeDocumentType) return false;
      if (activeBucket !== "ALL" && classifyRegistration(r, customerMap.get(String(r.customerGlobalId || ""))) !== activeBucket) return false;
      const d = new Date(r.date || r.createdAt || 0);
      if (Number.isNaN(d.getTime())) return false;
      const m = d.getMonth();
      const y = d.getFullYear();
      const inFy = startYear === null || (m >= 3 && y === startYear) || (m <= 2 && y === startYear + 1);
      if (!inFy) return false;

      if (periodType === "MONTHLY" && monthNames[m] !== selectedMonth) return false;
      if (periodType === "QUARTERLY") {
        const qMap = { Q1: [3, 4, 5], Q2: [6, 7, 8], Q3: [9, 10, 11], Q4: [0, 1, 2] };
        if (!(qMap[selectedQuarter] || []).includes(m)) return false;
      }
      if (periodType === "HALF_YEARLY") {
        const hMap = { H1: [3, 4, 5, 6, 7, 8], H2: [9, 10, 11, 0, 1, 2] };
        if (!(hMap[selectedHalf] || []).includes(m)) return false;
      }

      if (!q) return true;
      return [r.invoiceNo, proformaDisplay(r.invoiceNo), r.partyNameDisplay || r.customerNameSnapshot, r.userNameDisplay || r.createdByNameSnapshot, r.status, r.remarks, r.orderNo]
        .map((x) => String(x || "").toLowerCase())
        .some((x) => x.includes(q));
    });
  }, [invoices, customerMap, activeDocumentType, activeBucket, periodType, selectedMonth, selectedQuarter, selectedHalf, search, listFy]);

  const groupedRows = useMemo(() => {
    const map = new Map();
    periodFiltered.forEach((r) => {
      const d = new Date(r.date || r.createdAt || 0);
      if (Number.isNaN(d.getTime())) return;
      const month = monthNames[d.getMonth()];
      const rowFy = r.financialYear || `${d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear()-1}-${String(((d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear()-1)+1)%100).padStart(2,"0")}`;
      const key = listFy === "ALL" ? `${rowFy}-${month}` : month;
      const label = listFy === "ALL" ? `${month} • FY ${rowFy}` : month;
      if (!map.has(key)) map.set(key, { key, month, label, rows: [] });
      map.get(key).rows.push(r);
    });
    return Array.from(map.values())
      .sort((a,b) => {
        const ay = Number(String(a.rows[0]?.financialYear||0).slice(0,4));
        const by = Number(String(b.rows[0]?.financialYear||0).slice(0,4));
        if (ay !== by) return by-ay;
        return fyMonthOrder.indexOf(a.month)-fyMonthOrder.indexOf(b.month);
      })
      .map((g) => ({ ...g, rows: g.rows.sort((a,b) => new Date(b.date||b.createdAt||0)-new Date(a.date||a.createdAt||0)) }));
  }, [periodFiltered, listFy]);

  useEffect(() => {
    if (groupedRows.length) {
      setMonthOpen((prev) => {
        const next = { ...prev };
        groupedRows.forEach((g) => { if (next[g.key] === undefined) next[g.key] = activeDocumentType === "PERFORMA" || periodType === "MONTHLY"; });
        return next;
      });
    }
  }, [groupedRows, periodType, activeDocumentType]);

  const listTotals = useMemo(() => periodFiltered.reduce((a, r) => {
    const t = getInvoiceTaxSplit(r);
    return {
      basic: a.basic + Number(r.subtotal ?? r.taxableTotal ?? 0),
      igst: a.igst + t.igst, cgst: a.cgst + t.cgst, sgst: a.sgst + t.sgst,
      roundOff: a.roundOff + Number(r.roundOff || 0),
      grand: a.grand + Number(r.grandTotal || 0),
      net: a.net + Number(r.netInvoiceAmount ?? (Number(r.grandTotal || 0) - Number(r.creditNoteAmount || 0))),
    };
  }, { basic:0, igst:0, cgst:0, sgst:0, roundOff:0, grand:0, net:0 }), [periodFiltered]);

  const sendInvoiceMail = async (invoice) => {
    if (!invoice?._id) return;
    setEmailSendingId(invoice._id);
    setMsg("");
    try {
      const result = await api(`/transactions/sales-invoices/${invoice._id}/email`, {
        method: "POST",
        body: JSON.stringify({ financialYear: invoice.financialYear || fy }),
      });
      setMsg(result?.status === "SENT"
        ? `Invoice ${invoice.invoiceNo} emailed to ${result.to}.`
        : `Invoice email status: ${result?.status || "not sent"}${result?.error ? ` - ${result.error}` : ""}`);
    } catch (error) {
      setMsg(error.message || "Could not email invoice");
    } finally {
      setEmailSendingId("");
    }
  };

  const openDelivery = (invoice) => {
    setDeliveryTarget(invoice);
    setBiltyCopy(null);
    setDeliveryCnImage(null);
    const savedCn = invoice?.consignmentNote || {};
    setDeliveryForm({
      deliveredAt: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
      transporterName: invoice?.delivery?.transporterName || invoice?.transportAssignment?.transporterNameSnapshot || "",
      noOfPackages: String(invoice?.delivery?.noOfPackages ?? invoice?.noOfPackages ?? ""),
      cnDate: ymd(savedCn.cnDate) || "",
      cnQty: savedCn.cnQty ?? "",
      cnNumber: invoice?.delivery?.cnNumber || savedCn.cnNumber || "",
      vehicleNo: invoice?.delivery?.vehicleNo || "",
      biltyNo: invoice?.delivery?.biltyNo || "",
      deliveryRemarks: invoice?.delivery?.remarks || "",
    });
  };

  useEffect(() => {
    if (!deliverId || autoDeliveryOpenedRef.current === deliverId || !invoices.length) return;
    const invoice = invoices.find((row) => String(row?._id || "") === String(deliverId));
    if (!invoice) return;
    autoDeliveryOpenedRef.current = deliverId;
    openDelivery(invoice);
  }, [deliverId, invoices]);

  const openSavedCnImage = async (invoice) => {
    const fileId = invoice?.consignmentNote?.imageFileId;
    if (!fileId) return;
    const viewer = window.open("", "_blank");
    try {
      if (viewer) viewer.document.body.innerHTML = "<div style='font-family:Arial;padding:24px'>Opening CN image…</div>";
      const { blob } = await apiBlob(`/files/${encodeURIComponent(fileId)}`);
      const url = URL.createObjectURL(blob);
      if (viewer) viewer.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (viewer && !viewer.closed) viewer.close();
      setMsg(error.message || "Could not open CN image");
    }
  };

  const deliveryCustomer = deliveryTarget ? customerMap.get(String(deliveryTarget.customerGlobalId || "")) : null;
  const deliveryNonLocal = Boolean(deliveryTarget) && String(deliveryTarget?.transportAssignment?.mode || deliveryCustomer?.regionType || "LOCAL").toUpperCase() !== "LOCAL";

  const markDelivered = async () => {
    if (!deliveryTarget) return;
    const packages = Number(deliveryForm.noOfPackages);
    if (!Number.isFinite(packages) || packages < 0) return setMsg("No. of Packages must be zero or more");
    const cnTouched = Boolean(
      String(deliveryForm.cnDate || "").trim() ||
      String(deliveryForm.cnQty || "").trim() ||
      String(deliveryForm.cnNumber || "").trim() ||
      deliveryCnImage ||
      deliveryTarget?.consignmentNote?.imageFileId
    );
    if (cnTouched) {
      if (!String(deliveryForm.cnDate || "").trim()) return setMsg("CN Date is required when CN details are added");
      if (!(Number(deliveryForm.cnQty) > 0)) return setMsg("CN Qty must be greater than zero");
      if (!String(deliveryForm.cnNumber || "").trim()) return setMsg("CN Number is required when CN details are added");
      if (!deliveryCnImage && !deliveryTarget?.consignmentNote?.imageFileId) return setMsg("CN Image/PDF is required when CN details are added");
    }
    if (deliveryNonLocal && !String(deliveryForm.biltyNo || "").trim()) return setMsg("Bilty / LR Number is required for a non-local customer");
    if (deliveryNonLocal && !biltyCopy) return setMsg("Bilty / LR copy is mandatory for a non-local customer");
    setDeliverySaving(true);
    try {
      const body = new FormData();
      body.append("financialYear", deliveryTarget.financialYear || fy);
      body.append("toStatus", "DELIVERED");
      Object.entries(deliveryForm).forEach(([key, value]) => body.append(key, value ?? ""));
      if (biltyCopy) body.append("biltyCopy", biltyCopy);
      if (deliveryCnImage) body.append("cnImage", deliveryCnImage);
      const updated = await api(`/transactions/sales-invoices/${deliveryTarget._id}/process`, { method: "POST", body });
      const emailStatus = updated?.delivery?.emailStatus;
      setMsg(emailStatus === "SENT"
        ? `Invoice ${deliveryTarget.invoiceNo} delivered and emailed to ${updated.delivery.emailTo}.`
        : `Invoice ${deliveryTarget.invoiceNo} delivered. Email status: ${emailStatus || "not sent"}${updated?.delivery?.emailError ? ` - ${updated.delivery.emailError}` : ""}`);
      setDeliveryTarget(null);
      setDeliveryCnImage(null);
      await load();
    } catch (error) {
      setMsg(error.message);
    } finally {
      setDeliverySaving(false);
    }
  };

  const fyOptions = useMemo(() => buildFinancialYears(10), []);

  const openInvoicePdf = async (invoice, download = false) => {
    if (!invoice?._id) return;
    const documentType = String(invoice.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "PERFORMA" : "INVOICE";
    const documentLabel = documentType === "PERFORMA" ? "Proforma Invoice" : "Invoice";
    const viewer = download ? null : window.open("", "_blank");
    try {
      setMsg("");
      if (viewer) {
        viewer.document.title = `${documentLabel} ${proformaDisplay(invoice.invoiceNo)}`;
        viewer.document.body.innerHTML = `<div style='font-family:Arial;padding:24px'>Generating ${documentLabel.toLowerCase()}…</div>`;
      }
      const pdfFy = invoice.financialYear || fy;
      const { blob } = await apiBlob(`/transactions/sales-invoices/${encodeURIComponent(invoice._id)}/pdf?financialYear=${encodeURIComponent(pdfFy)}&invoiceType=${encodeURIComponent(documentType)}${download ? "&download=1" : ""}`);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download = invoicePdfDownloadName(invoice);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (viewer) {
        viewer.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        window.location.href = url;
      }
    } catch (e) {
      if (viewer && !viewer.closed) viewer.close();
      setMsg(e.message || "Could not generate invoice PDF");
    }
  };

  const showPerformaConvert = activeDocumentType === "PERFORMA";
  const listColumnCount = (admin ? 16 : 15) + (showPerformaConvert ? 1 : 0);

  const downloadCsv = () => {
    const head = ["Invoice", "Date", "Party", "User", "Taxable", "GST", "Grand Total", "Status"];
    const lines = periodFiltered.map((r) => [
      proformaDisplay(r.invoiceNo),
      ymd(r.date || r.createdAt),
      r.partyNameDisplay || r.customerNameSnapshot || "",
      r.userNameDisplay || r.createdByNameSnapshot || "",
      getInvoiceTaxable(r).toFixed(2),
      getInvoiceTax(r).toFixed(2),
      Number(r.grandTotal || 0).toFixed(2),
      proformaDisplay(r.status),
    ]);
    const csv = [head, ...lines].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Sales_Invoices_${listFy}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!createMode) {
    return (
      <>
        <PageHeader onAdd={invoiceQueue === "ORDER" && activeDocumentType === "INVOICE" ? undefined : openCreate} addLabel={activeDocumentType === "PERFORMA" ? "CREATE PROFORMA INVOICE" : "CREATE SALES INVOICE"} actions />
        {msg && <div className={`resultBanner ${msg.includes("posted") || msg.includes("updated") || msg.includes("deleted") || msg.includes("created") || msg.includes("converted") ? "good" : "bad"}`}>{msg}</div>}

        <section className="panel oldDmsSalesList">
          <div className="oldDmsTabs" style={{ marginBottom: 10 }}>
            <button
              className={activeDocumentType === "INVOICE" && invoiceQueue === "FINAL" ? "active" : ""}
              onClick={() => switchListDocumentType("INVOICE")}
            >Invoice</button>
            <button className={activeDocumentType === "INVOICE" && invoiceQueue === "ORDER" ? "active" : ""} onClick={()=>switchListDocumentType("ORDER")}>Order Invoice</button>
            {performaUnlocked && <><button
              className={activeDocumentType === "PERFORMA" ? "active" : ""}
              onClick={() => switchListDocumentType("PERFORMA")}
            >Proforma</button></>}
            {challanUnlocked && <button type="button" onClick={() => setSearchParams({ invoiceType: "CHALLAN" })}>CHALLAN</button>}
          </div>
          <div className="oldDmsToolbar">
            <div className="oldDmsTabs">
              {(showPerformaConvert || invoiceQueue==="ORDER") && <button className={activeBucket === "ALL" ? "active" : ""} onClick={() => setActiveBucket("ALL")}>All Parties</button>}
              <button className={activeBucket === "REGULAR" ? "active" : ""} onClick={() => setActiveBucket("REGULAR")}>Registered</button>
              <button className={activeBucket === "UNREGISTER" ? "active" : ""} onClick={() => setActiveBucket("UNREGISTER")}>Unregistered</button>
            </div>

            <div className="oldDmsSearch"><Search size={15} /><input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>

            <label className="oldDmsField"><span>FY</span><select value={listFy} onChange={(e) => setListFy(e.target.value)}><option value="ALL">All Financial Years</option>{fyOptions.map((x) => <option key={x} value={x}>{fyLabel(x)}</option>)}</select></label>
            <label className="oldDmsField"><span>Period</span><select value={periodType} onChange={(e) => setPeriodType(e.target.value)}><option value="MONTHLY">Monthly</option><option value="QUARTERLY">Quarterly</option><option value="HALF_YEARLY">Half Yearly</option><option value="YEARLY">Yearly</option></select></label>
            {periodType === "MONTHLY" && <label className="oldDmsField"><span>Month</span><select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>{fyMonthOrder.map((m) => <option key={m}>{m}</option>)}</select></label>}
            {periodType === "QUARTERLY" && <label className="oldDmsField"><span>Quarter</span><select value={selectedQuarter} onChange={(e) => setSelectedQuarter(e.target.value)}><option value="Q1">Q1 (Apr-Jun)</option><option value="Q2">Q2 (Jul-Sep)</option><option value="Q3">Q3 (Oct-Dec)</option><option value="Q4">Q4 (Jan-Mar)</option></select></label>}
            {periodType === "HALF_YEARLY" && <label className="oldDmsField"><span>Half</span><select value={selectedHalf} onChange={(e) => setSelectedHalf(e.target.value)}><option value="H1">H1 (Apr-Sep)</option><option value="H2">H2 (Oct-Mar)</option></select></label>}

            <span className="oldDmsCount">{periodFiltered.length}</span>
            <button className="oldDmsIconBtn" onClick={load} title="Refresh"><RefreshCw size={15} /></button>
            <button className="oldDmsIconBtn" onClick={downloadCsv} title="Export"><Download size={15} /></button>
          </div>

          <div className="oldDmsTableWrap">
            <table className="oldDmsInvoiceListTable">
              <thead><tr><th>#</th><th>Status</th><th>{showPerformaConvert ? "Performa No." : "Invoice No."}</th><th>Date</th><th>Party Name / Actions</th><th>Party Limit</th><th>User Name</th><th>Basic Total</th><th>IGST</th><th>CGST</th><th>SGST</th><th>Round Off</th><th>Grand Total</th><th>CN Status</th><th>Net After CN</th>{admin&&<th>Margin</th>}{showPerformaConvert&&<th>Convert to Invoice</th>}</tr></thead>
              <tbody>
                {!groupedRows.length && <tr><td colSpan={listColumnCount} className="oldDmsEmpty">No {showPerformaConvert ? "proforma" : "sales invoice"} found for this period.</td></tr>}
                {groupedRows.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="oldDmsMonthRow" onClick={() => setMonthOpen((p) => ({ ...p, [group.key]: !p[group.key] }))}>
                      <td colSpan={listColumnCount}><span>{monthOpen[group.key] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<b>{group.label}</b><small>{group.rows.length} {showPerformaConvert ? "proforma" : "invoice"}{group.rows.length === 1 ? "" : "s"} • {money(group.rows.reduce((s, r) => s + Number(r.grandTotal || 0), 0))}</small></span></td>
                    </tr>
                    {monthOpen[group.key] && group.rows.map((r, idx) => (
                      <tr key={r._id}>
                        <td>{idx + 1}</td>
                        <td><StatusBadge value={proformaDisplay(r.workflowStatus || r.status || "POSTED")} /></td>
                        <td>{showPerformaConvert && String(r.status || r.workflowStatus || "").toUpperCase() === "CONVERTED"
                          ? <span title={`Converted to ${r.convertedInvoiceNo || "Invoice"}`}>{proformaDisplay(r.invoiceNo || "—")}</span>
                          : <button className="tableClickLink" onClick={() => openInvoiceEdit(r)} title={showPerformaConvert ? "Edit Proforma Invoice" : "Edit Sales Invoice"}>{String(r.invoiceNo || "—").replace(/^Performa(?=\s+Invoice-)/i,"Proforma")}</button>}</td>
                        <td>{ymd(r.date || r.createdAt)}</td>
                        <td><button className="tableClickLink" onClick={() => openInvoiceActions(r)} title="Open invoice actions">{r.partyNameDisplay || r.customerNameSnapshot || "—"}</button></td>
                        <td>{money(customerMap.get(String(r.customerGlobalId || ""))?.creditLimit || 0)}</td>
                        <td>{r.userNameDisplay || r.createdByNameSnapshot || "—"}</td>
                        <td>{money(r.subtotal ?? r.taxableTotal ?? 0)}</td>
                        <td>{money(getInvoiceTaxSplit(r).igst)}</td>
                        <td>{money(getInvoiceTaxSplit(r).cgst)}</td>
                        <td>{money(getInvoiceTaxSplit(r).sgst)}</td>
                        <td>{money(r.roundOff || 0)}</td>
                        <td><b>{money(r.grandTotal)}</b></td>
                        <td><StatusBadge value={r.creditNoteStatus || "NONE"} /></td>
                        <td><b>{money(r.netInvoiceAmount ?? (Number(r.grandTotal || 0) - Number(r.creditNoteAmount || 0)))}</b>{Number(r.creditNoteAmount || 0) > 0 && <small style={{display:"block"}}>CN {money(r.creditNoteAmount)}</small>}</td>
                        {admin&&<td>{Number(r.grossMarginPct || 0).toFixed(1)}%</td>}
                        {showPerformaConvert&&<td>
                          {String(r.status || r.workflowStatus || "").toUpperCase() === "CONVERTED"
                            ? <><StatusBadge value="CONVERTED" />{r.convertedInvoiceNo && <small style={{ display: "block", marginTop: 4 }}>{r.convertedInvoiceNo}</small>}</>
                            : <button className="btn ghost" type="button" disabled={convertingId === r._id} onClick={() => convertPerformaToInvoice(r)}>{convertingId === r._id ? "Converting..." : "Convert to Invoice"}</button>}
                        </td>}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot><tr><td colSpan="7">TOTAL</td><td>{money(listTotals.basic)}</td><td>{money(listTotals.igst)}</td><td>{money(listTotals.cgst)}</td><td>{money(listTotals.sgst)}</td><td>{money(listTotals.roundOff)}</td><td>{money(listTotals.grand)}</td><td></td><td>{money(listTotals.net)}</td>{admin&&<td />}{showPerformaConvert&&<td />}</tr></tfoot>
            </table>
          </div>
        </section>

        {actionInvoice && (
          <div className="modalOverlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setActionInvoice(null); }}>
            <section className="panel modalPanel" style={{ maxWidth: 620 }}>
              <div className="formTitle">
                <div>
                  <h3><FileText size={18}/> {String(actionInvoice.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "Proforma Actions" : "Invoice Actions"}</h3>
                  <span>{proformaDisplay(actionInvoice.invoiceNo)} • {actionInvoice.partyNameDisplay || actionInvoice.customerNameSnapshot || "Party"}</span>
                </div>
                <div className="formTitleActions"><button className="iconBtn" type="button" onClick={() => setActionInvoice(null)}><X/></button></div>
              </div>
              <div className="formGrid" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
                <button className="btn primary" type="button" onClick={() => { const row = actionInvoice; setActionInvoice(null); openInvoicePdf(row); }}><FileText size={15}/> View / Print {String(actionInvoice.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "Proforma" : "Invoice"}</button>
                <button className="btn ghost" type="button" onClick={() => { const row = actionInvoice; setActionInvoice(null); openInvoicePdf(row, true); }}><Download size={15}/> Download {String(actionInvoice.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" ? "Proforma" : "Invoice"}</button>
                {String(actionInvoice.invoiceType || "INVOICE").toUpperCase() !== "PERFORMA" && (<>
                  <button className="btn ghost" type="button" disabled={invoiceQueue==="ORDER" || emailSendingId === actionInvoice._id} onClick={() => sendInvoiceMail(actionInvoice)}><Mail size={15}/>{emailSendingId === actionInvoice._id ? " Sending..." : " Send Invoice Mail"}</button>
                  {!actionInvoice.sourceOrderId && actionInvoice.billingMode!=="ORDER" && String(actionInvoice.workflowStatus || "").toUpperCase() !== "DELIVERED" && (
                    <button className="btn ghost" type="button" onClick={() => { const row = actionInvoice; setActionInvoice(null); openDelivery(row); }}><PackageCheck size={15}/> Mark Delivered</button>
                  )}
                </>)}
                {String(actionInvoice.invoiceType || "INVOICE").toUpperCase() === "PERFORMA" && String(actionInvoice.status || actionInvoice.workflowStatus || "").toUpperCase() !== "CONVERTED" && (
                  <button className="btn ghost" type="button" disabled={convertingId === actionInvoice._id} onClick={() => { const row = actionInvoice; setActionInvoice(null); convertPerformaToInvoice(row); }}>{convertingId === actionInvoice._id ? "Converting..." : "Convert to Invoice"}</button>
                )}
              </div>
              {actionInvoice.consignmentNote?.cnNumber && (
                <div className="resultBanner good" style={{ marginTop: 12 }}>
                  CN: <b>{actionInvoice.consignmentNote.cnNumber}</b> • {ymd(actionInvoice.consignmentNote.cnDate)} • Qty {Number(actionInvoice.consignmentNote.cnQty || 0)}
                  {actionInvoice.consignmentNote.imageFileId && <button className="tableClickLink" type="button" onClick={() => openSavedCnImage(actionInvoice)} style={{ marginLeft: 10 }}>View CN Image</button>}
                </div>
              )}
            </section>
          </div>
        )}

        {deliveryTarget && (
          <div className="modalOverlay deliveryProofOverlay">
            <section className="panel modalPanel deliveryProofModal">
              <div className="formTitle">
                <div><h3><PackageCheck size={18}/> Deliver {deliveryTarget.invoiceNo}</h3><span>Saving Delivery automatically emails the invoice PDF to the customer.</span></div>
                <div className="formTitleActions"><button className="iconBtn" type="button" onClick={() => setDeliveryTarget(null)}><X/></button></div>
              </div>
              <div className="deliveryCustomerStrip">
                <strong>{deliveryTarget.customerNameSnapshot}</strong>
                <span>{deliveryNonLocal ? "NON-LOCAL DELIVERY • Bilty/LR number and copy required" : "LOCAL DELIVERY"}</span>
                {deliveryTarget.transportAssignment?.deliveryStationNameSnapshot && <small>Delivery: {deliveryTarget.transportAssignment.deliveryStationNameSnapshot}{deliveryTarget.transportAssignment?.deliveryStationPincodeSnapshot?` (${deliveryTarget.transportAssignment.deliveryStationPincodeSnapshot})`:""}</small>}
              </div>
              {deliveryTarget.consignmentNote?.cnNumber && (
                <div className="cnPreviewCard" style={{border:"1px solid var(--line,#d8e0ea)",borderRadius:12,padding:12,marginBottom:12,background:"var(--soft,#f7f9fc)"}}>
                  <div><strong>SAVED CN DETAILS</strong><span>Previously saved consignment note for this invoice</span></div>
                  <div className="cnPreviewGrid" style={{display:"flex",gap:16,alignItems:"center",flexWrap:"wrap",marginTop:8}}>
                    <span><small>CN NUMBER</small><b>{deliveryTarget.consignmentNote.cnNumber}</b></span>
                    <span><small>CN DATE</small><b>{ymd(deliveryTarget.consignmentNote.cnDate) || "-"}</b></span>
                    <span><small>CN QTY</small><b>{Number(deliveryTarget.consignmentNote.cnQty || 0)}</b></span>
                    {deliveryTarget.consignmentNote.imageFileId && <button className="tableClickLink" type="button" onClick={() => openSavedCnImage(deliveryTarget)}>Preview CN Image/PDF</button>}
                  </div>
                </div>
              )}
              <div className="formGrid deliveryFormGrid">
                <label>Delivered At<input type="datetime-local" value={deliveryForm.deliveredAt} onChange={(e)=>setDeliveryForm((f)=>({...f,deliveredAt:e.target.value}))}/></label>
                <label>Transporter Name<input value={deliveryForm.transporterName} onChange={(e)=>setDeliveryForm((f)=>({...f,transporterName:e.target.value}))} placeholder="Transporter / delivery service"/></label>
                <label>No. of Packages<input type="number" min="0" step="1" value={deliveryForm.noOfPackages} onChange={(e)=>setDeliveryForm((f)=>({...f,noOfPackages:e.target.value}))}/></label>
                <label>CN Date<input type="date" value={deliveryForm.cnDate} onChange={(e)=>setDeliveryForm((f)=>({...f,cnDate:e.target.value}))}/></label>
                <label>CN Qty<input type="number" min="0" step="1" value={deliveryForm.cnQty} onChange={(e)=>setDeliveryForm((f)=>({...f,cnQty:e.target.value}))}/></label>
                <label>CN Number<input value={deliveryForm.cnNumber} onChange={(e)=>setDeliveryForm((f)=>({...f,cnNumber:e.target.value}))} placeholder="Consignment note number"/></label>
                <label>Bilty / LR Number{deliveryNonLocal ? " *" : ""}<input value={deliveryForm.biltyNo} onChange={(e)=>setDeliveryForm((f)=>({...f,biltyNo:e.target.value}))}/></label>
                <label>Vehicle No.<input value={deliveryForm.vehicleNo} onChange={(e)=>setDeliveryForm((f)=>({...f,vehicleNo:e.target.value.toUpperCase()}))}/></label>
                <label className="wideField">Delivery Details / Remarks<textarea value={deliveryForm.deliveryRemarks} onChange={(e)=>setDeliveryForm((f)=>({...f,deliveryRemarks:e.target.value}))} placeholder="Optional dispatch or delivery remarks"/></label>
              </div>
              <div className="deliveryUploadGrid">
                <label className={deliveryCnImage ? "fileDrop ready" : "fileDrop"}><UploadCloud/><strong>CN Image / PDF</strong><span>{deliveryCnImage?.name || (deliveryTarget.consignmentNote?.imageFileId ? `Saved: ${deliveryTarget.consignmentNote.imageName || "CN file"} • choose to replace` : "Optional unless CN details are entered")}</span><input type="file" accept="image/*,.pdf,application/pdf" onChange={(e)=>setDeliveryCnImage(e.target.files?.[0]||null)}/></label>
                <label className={biltyCopy ? "fileDrop ready" : "fileDrop"}><UploadCloud/><strong>Bilty / LR Copy {deliveryNonLocal ? "*" : ""}</strong><span>{biltyCopy?.name || (deliveryNonLocal ? "Required for non-local customer" : "Optional")}</span><input type="file" accept="image/*,.pdf" onChange={(e)=>setBiltyCopy(e.target.files?.[0]||null)}/></label>
              </div>
              <div className="formActions"><button className="btn ghost" type="button" onClick={()=>setDeliveryTarget(null)}>Cancel</button><button className="btn primary" type="button" disabled={deliverySaving} onClick={markDelivered}>{deliverySaving ? "Saving..." : "Delivered + Send Mail"}</button></div>
            </section>
          </div>
        )}
      </>
    );
  }

  const batchMode = !embedded && !editId && extraInvoiceKeys.length > 0;
  const createForm = (
    <>
      <SalesInvoiceLayout>
      <section className="panel oldDmsInvoiceComposer salesInvoiceFullWidth">
      {msg && <div className={`resultBanner ${msg.includes("posted") || msg.includes("updated") || msg.includes("deleted") || msg.includes("created") || msg.includes("converted") ? "good" : "bad"}`}>{msg}</div>}
      {seriesMsg && !editId && <div className="resultBanner bad">{seriesMsg}</div>}

      <FormLayoutControls/>
        <div className="oldDmsCreateHead">
          <div><b>{orderMode ? `${editId?"EDIT ORDER":"CREATE ORDER"}${editId?` • ${header.invoiceNo}`:""}` : editId
            ? `${currentInvoiceType === "PERFORMA" ? "EDIT PROFORMA INVOICE" : "EDIT SALES INVOICE"} ${proformaDisplay(header.invoiceNo || "")}`
            : sourceOrderId
              ? `INVOICE • ${orderDraft?.orderNo || header.orderNo || ""}`
              : currentInvoiceType === "PERFORMA" ? "CREATE PROFORMA INVOICE" : "CREATE SALES INVOICE"}</b><small>{fyLabel(fy)}</small></div>
          <div>
            {editId && !linkedInvoiceLocked && <button className="oldDmsDeleteBtn" disabled={loading} onClick={deleteInvoice} title={orderMode ? "Delete Order" : currentInvoiceType === "PERFORMA" ? "Delete Proforma" : "Delete Invoice"}><Trash2 size={15} /></button>}
            {embedded ? (onRemoveInvoice && <button className="oldDmsCloseBtn" onClick={onRemoveInvoice} title="Remove this invoice"><X size={17} /></button>) : <button className="oldDmsCloseBtn" onClick={backToList} title="Back to Sales Invoice List"><X size={17} /></button>}
          </div>
        </div>

        {orderLocked && <div className="resultBanner">Order already in workflow. Details are read-only; return to the order list for status actions.</div>}
        {editId&&linkedInvoiceLocked&&<div className="resultBanner">Order-linked invoice. Use the order workflow for cancellation and delivery.</div>}
        <fieldset disabled={Boolean(orderLocked||editId&&linkedInvoiceLocked)} style={{display:"contents",border:0,padding:0,margin:0,minWidth:0}}>
        <div className="oldDmsTopLine" data-layout-box="partyBox">
          {!orderMode && !sourceOrderId && <label data-invoice-field="invoiceType"><span>Invoice Type *</span><select value={currentInvoiceType} disabled={Boolean(editId) || batchMode} onChange={(e) => changeInvoiceType(e.target.value)}><option value="INVOICE">Invoice</option>{performaUnlocked && <option value="PERFORMA">Proforma</option>}</select></label>}
          <label data-invoice-field="buyer" className="od-wide"><span>Buyer / Party *</span><div className="lookupSelectRow"><select value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">Select Buyer / Party</option>{customers.map((c) => <option key={c.globalCustomerId} value={c.globalCustomerId}>{partyOptionLabel(c)}</option>)}</select><CreateLookupButton to="/dms/customers" label="Create" resource="customer" selectedValue={customerId} onReturn={load} /></div></label>
          <label data-invoice-field="date"><span>{orderMode?"Order Date":"Invoice Date"} *</span><input type="date" value={header.date} onChange={(e) => setH("date", e.target.value)} /></label>
          <label data-invoice-field="invoice" className="od-wide">
            <span>{orderMode ? "Order Number" : currentInvoiceType === "PERFORMA" ? "Proforma Number" : "Invoice Number"} *{!editId && currentInvoiceType === "INVOICE" && activeInvoiceSeries?.cashInvoice ? " • UNREGISTERED / CASH (C)" : ""}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%" }}>
              {!orderMode && !editId && invoicePrefix && <strong style={{ whiteSpace: "nowrap", fontSize: "inherit" }}>{invoicePrefix}</strong>}
              <input
                style={{ flex: "1 1 90px", minWidth: 60, width: "100%" }}
                value={editId && currentInvoiceType === "PERFORMA" ? proformaDisplay(header.invoiceNo) : header.invoiceNo}
                inputMode={orderMode || editId ? undefined : "numeric"}
                readOnly={currentInvoiceType === "PERFORMA"}
                onChange={(e) => {
                  if (currentInvoiceType === "PERFORMA") return;
                  const value = orderMode || editId ? e.target.value : e.target.value.replace(/\D/g, "");
                  if (!editId) invoiceNoManuallyEditedRef.current = true;
                  setH("invoiceNo", value);
                }}
                placeholder={nextInvoiceNo || (editId ? (currentInvoiceType === "PERFORMA" ? "Proforma Number" : "Invoice Number") : "Number only")}
                autoComplete="off"
              />
              {!orderMode && !editId && invoiceSuffix && <strong style={{ whiteSpace: "nowrap", fontSize: "inherit" }}>{invoiceSuffix}</strong>}
            </div>
            {!orderMode && !editId && fullInvoiceNumberPreview && <small>Full printed {currentInvoiceType === "PERFORMA" ? "proforma" : "invoice"} number: <b>{fullInvoiceNumberPreview}</b></small>}
            {!orderMode && !editId && !activeInvoiceSeries && (currentInvoiceType === "PERFORMA" || customerId) && <small>Loading the {currentInvoiceType === "PERFORMA" ? "fixed Proforma" : "selected party's invoice"} series...</small>}
          </label>
          {!orderMode && currentInvoiceType === "INVOICE" && totals.grand > 49999 && <label data-invoice-field="arn"><span>ARN Number *</span><input value={header.arn} onChange={(e) => setH("arn", e.target.value)} /></label>}


          {customer && <label data-invoice-field="customerGrade"><span>Assigned customer grade</span><input readOnly value={`${customer.gradeCode || "No grade"}${customer.gradeName ? ` - ${customer.gradeName}` : ""} (${Number(customer.gradeDiscountPct || 0)}%)`} /><small>Included once in the initial Basic price</small></label>}
          {customer && credit.sanctioned > 0 ? (
            <>
              <label data-invoice-field="sanction"><span>Sanction Amount</span><input readOnly value={credit.sanctioned.toFixed(2)} /><small>Ledger B: {credit.outstanding.toFixed(2)}</small></label>
              <label data-invoice-field="pending"><span>Pending Amount</span><input readOnly value={credit.pending.toFixed(2)} /><small>Pending Sales</small></label>
              <label data-invoice-field="balance"><span>Balance Amount</span><input readOnly value={credit.balance.toFixed(2)} /></label>
              <label data-invoice-field="net" className={credit.net < 0 ? "od-net bad" : "od-net good"}><span>Net Balance</span><input readOnly value={credit.net.toFixed(2)} /></label>
            </>
          ) : customer ? <label data-invoice-field="payment"><span>Payment Mode *</span><input readOnly value={customer.paymentType || "CASH"} /></label> : null}
          {customer && !isCashCustomer && (transporterOptions.length > 0 || transportRequiredForCustomer) && (
            <label data-invoice-field="transport" className="od-wide">
              <span>Transporter {transporterOptions.length > 1 ? "*" : ""}</span>
              <select
                value={selectedTransporterId}
                onChange={(e) => setSelectedTransporterId(e.target.value)}
                disabled={transporterLoading || transporterOptions.length === 0}
              >
                {transporterOptions.length > 1 && <option value="">Select Transporter</option>}
                {transporterOptions.length === 0 && <option value="">No Assigned Transporter</option>}
                {transporterOptions.map((t) => (
                  <option key={t.transporterId} value={t.transporterId}>
                    {t.name}
                  </option>
                ))}
              </select>
              <small>
                {transporterLoading
                  ? "Loading assigned transporters..."
                  : transporterOptions.length
                    ? `${transporterMatchType === "PINCODE" ? `EXACT PINCODE ${customerDeliveryAddress?.pincode || ""}` : transporterMatchType === "CITY" ? `CITY ${customerDeliveryCity || ""}` : "CUSTOMER ASSIGNMENT"} • ${transporterOptions.length} available • assigned transporter auto-selected when available`
                    : `No transporter is assigned/mapped for ${customerDeliveryAddress?.pincode || customerDeliveryCity || "this customer"}`}
              </small>
            </label>
          )}
        </div>

        <div className="oldDmsProductArea" data-layout-box="productBox">
          {rows.map((r, i) => (
            <div className={`oldDmsProductRow ${billingErrorMap.has(i) ? "od-row-error" : ""}`} key={i}>
              <label data-invoice-field="product" className="od-product"><span>Product *</span><div className="lookupSelectRow"><select value={r.productId} onChange={(e) => selectProduct(i, e.target.value)}><option value="">Select Product</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select><CreateLookupButton to="/dms/products" label="Create" resource="product" selectedValue={r.productId} onReturn={load} /></div></label>
              <label data-invoice-field="hsn"><span>HSN</span><input readOnly value={r.hsnCode || ""} /></label>
              <label data-invoice-field="grossUnit"><span>Gross Unit</span><input readOnly value={r.packingUnit || r.basicUnit || ""} /></label>
              <label data-invoice-field="grossQty"><span>Gross Qty</span><input type="number" step="any" value={r.grossQty || 0} onChange={(e) => changeGrossQty(i, Number(e.target.value))} /></label>
              <label data-invoice-field="available" className={r.qtyError ? "od-error" : ""}><span>Avail *</span><input readOnly value={r.availableQty || 0} />{r.qtyError && <small>{r.qtyError}</small>}</label>
              <label data-invoice-field="netQty" className={r.qtyError ? "od-error" : ""}><span>Net Qty *</span><input type="number" min="0" value={r.qty} onChange={(e) => changeRow(i, "qty", Number(e.target.value))} /></label>
              <label data-invoice-field="unit"><span>Unit</span><input readOnly value={r.basicUnit || ""} /></label>
              <label data-invoice-field="mrp"><span>MRP</span><input readOnly value={Number(r.mrp || 0).toFixed(3)} /></label>
              <label data-invoice-field="grade"><span>Initial grade discount %</span><input readOnly value={r.gradeDiscountPct || 0} /><small>Already included in Basic</small></label>
              <label data-invoice-field="sale"><span>Sale ₹ incl GST</span><input type="number" step="0.01" value={r.saleRate || 0} onChange={(e) => changeSaleRate(i, Number(e.target.value))} /></label>
              <label data-invoice-field="basic" className={billingErrorMap.has(i) ? "od-error" : ""}><span>Basic ₹ ex GST</span><input type="number" step="0.01" value={r.basicRate || 0} onChange={(e) => changeBasicRate(i, Number(e.target.value))} />{billingErrorMap.has(i) && <small>{billingErrorMap.get(i)}</small>}</label>
              <label data-invoice-field="gst"><span>GST %</span><input readOnly value={r.gstRate || 0} /></label>
              <label data-invoice-field="total"><span>Basic Total</span><input type="text" inputMode="decimal" value={basicTotalEdit?.index === i ? basicTotalEdit.value : String(r.taxable ?? "")} onFocus={(e) => beginBasicTotalEdit(i, e.currentTarget.value)} onChange={(e) => editBasicTotal(i, e.target.value)} onBlur={() => finishBasicTotalEdit(i)} aria-label="Basic Total" /></label>
              {chargeOptions.monthlyDiscount&&<label data-invoice-field="monthlyTargetPct"><span>Monthly target %</span><input readOnly value={discounts.lines[i]?.monthlyPct||0}/><small>Configured: {discounts.lines[i]?.configuredMonthlyPct||0}% · </small><small>{!targetReady?"Checking target…":discounts.lines[i]?.targetAchieved?"TARGET ACHIEVED":discounts.lines[i]?.targetQty>0?`${discounts.lines[i].achievedQty} / ${discounts.lines[i].targetQty} ${discounts.lines[i].targetUnit||r.basicUnit||""}${discounts.lines[i].eligible?" · ACHIEVED WITH THIS INVOICE":""}`:"NO MONTHLY TARGET"}</small></label>}
              {chargeOptions.monthlyDiscount&&<label data-invoice-field="monthlyDiscountAmount"><span>Monthly discount ₹</span><input readOnly value={money(discounts.lines[i]?.monthly||0)}/></label>}
              <button className="oldDmsRemoveBtn" disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((_, x) => x !== i))} title="Remove Product"><Trash2 size={14} /></button>
            </div>
          ))}
          <button className="oldDmsAddRowBtn" onClick={() => setRows((rs) => [...rs, newRow()])} title="Add Product"><Plus size={16} /></button>
        </div>

        <div className="oldDmsAdjustHead oldDmsAdjustMasterHead oldDmsAdjustmentOneRow invoiceChargesBox" data-layout-box="adjustBox">
          <b className="oldDmsAdjustTitle">Charges</b>
          <InvoiceChargeOptions value={chargeOptions} onChange={setChargeOptions}/>
          {chargeOptions.monthlyDiscount&&!targetReady&&<small role="status">{targetLookup.key===achievementKey&&targetLookup.error?targetLookup.error:"Checking monthly product target…"}</small>}
          {admin&&customerId&&<button type="button" className="btn ghost" onClick={()=>setShowYearlyRewards(true)}>Yearly target rewards</button>}
          {showYearlyRewards&&customerId&&<YearlyProductRewards customerId={customerId} onClose={()=>setShowYearlyRewards(false)}/>}
          {["Charges"].map((type) => {
            const selectedId = selectedAdjustmentMaster[type] || "";
            return <div className={`oldDmsAdjustmentInline oldDmsAdjustmentInline${type}`} key={type}>
              <span className="oldDmsAdjustmentInlineLabel">{type}</span>
              <select value={selectedId} onChange={(e) => chooseAdjustmentMaster(type, e.target.value)} aria-label={`Select ${type}`}>
                <option value="">Select {type}</option>
                {mastersFor(type).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select>
            </div>;
          })}
          {adjustmentCalc.applied.length > 0 && <div className="invoiceChargeItems" aria-label="Applied charges">
            {adjustmentCalc.applied.map(charge => <span key={charge.id}>
              <b>{charge.title}</b><span>{money(charge.applied)}</span>
              <button type="button" className="oldDmsRemoveBtn" onClick={() => removeAdjustment(charge)} aria-label={`Remove ${charge.title}`}><X size={13}/></button>
            </span>)}
          </div>}
        </div>

        <div className="oldDmsInvoiceFoot">
          <div className="oldDmsHsnBlock" data-layout-box="detailsBox">
            <div className="oldDmsMiniFields">
              <label data-invoice-field="gstType"><span>GST Type</span>{autoGstType?<><input readOnly value={header.gstType==="IGST"?"IGST":"CGST + SGST"}/><small>Auto from GST state code</small></>:<select value={header.gstType} onChange={(e) => setH("gstType", e.target.value)}><option value="CGST_SGST">CGST + SGST</option><option value="IGST">IGST</option></select>}</label>
              {!orderMode&&<label data-invoice-field="order"><span>Order No.</span><input value={header.orderNo} readOnly={Boolean(sourceOrderId)} onChange={(e) => setH("orderNo", e.target.value)} /></label>}
              <label data-invoice-field="packages"><span>Packages</span><input type="number" value={header.noOfPackages} onChange={(e) => setH("noOfPackages", Number(e.target.value))} /></label>
              <label data-invoice-field="delivery"><span>Delivery Boy</span><input value={header.deliveryBoy} onChange={(e) => setH("deliveryBoy", e.target.value)} /></label>
              <label data-invoice-field="remarks" className="od-remarks"><span>Remarks</span><input value={header.remarks} onChange={(e) => setH("remarks", e.target.value)} /></label>
            </div>

            {!orderMode&&<div className="oldDmsMiniFields oldDmsEinvoiceFields">
              <label data-invoice-field="eStatus"><span>GST e-Invoice Status</span><select disabled={currentInvoiceType === "PERFORMA"} value={header.eInvoice?.status || "NOT_GENERATED"} onChange={(e) => setEInvoice("status", e.target.value)}><option value="NOT_GENERATED">Not Generated</option><option value="PENDING">Pending</option><option value="GENERATED">Generated</option><option value="CANCELLED">Cancelled</option></select></label>
              <label data-invoice-field="irn" className="od-wide"><span>IRN</span><input disabled={currentInvoiceType === "PERFORMA"} value={header.eInvoice?.irn || ""} onChange={(e) => setEInvoice("irn", e.target.value)} placeholder="64-character Invoice Reference Number" /></label>
              <label data-invoice-field="ack"><span>Ack No.</span><input disabled={currentInvoiceType === "PERFORMA"} value={header.eInvoice?.ackNo || ""} onChange={(e) => setEInvoice("ackNo", e.target.value)} /></label>
              <label data-invoice-field="ackDate"><span>Ack Date</span><input disabled={currentInvoiceType === "PERFORMA"} type="date" value={header.eInvoice?.ackDate || ""} onChange={(e) => setEInvoice("ackDate", e.target.value)} /></label>
              <label data-invoice-field="qr" className="od-wide"><span>Signed QR Payload</span><textarea disabled={currentInvoiceType === "PERFORMA"} rows="2" value={header.eInvoice?.signedQrPayload || ""} onChange={(e) => setEInvoice("signedQrPayload", e.target.value)} placeholder={currentInvoiceType === "PERFORMA" ? "Proforma does not generate GST e-Invoice data" : "Paste IRP signed QR payload; later GST API will auto-fill this"} /></label>
            </div>}

            {!!hsnSummary.length && <div className="oldDmsHsnWrap"><table><thead><tr><th>HSN</th><th>Taxable Value</th><th>Rate</th>{header.gstType === "IGST" ? <th>IGST</th> : <><th>CGST</th><th>SGST</th></>}<th>Total</th></tr></thead><tbody>{hsnSummary.map((h) => <tr key={`${h.hsn}-${h.rate}`}><td>{h.hsn}</td><td>{money(h.taxable)}</td><td>{h.rate}%</td>{header.gstType === "IGST" ? <td>{money(h.igst)}</td> : <><td>{money(h.cgst)}</td><td>{money(h.sgst)}</td></>}<td>{money(h.total)}</td></tr>)}<tr className="od-hsn-total"><td>TOTAL (Pre-Round)</td><td>{money(totals.taxable)}</td><td></td>{header.gstType === "IGST" ? <td>{money(totals.tax)}</td> : <><td>{money(taxSummary.cgstTotal)}</td><td>{money(taxSummary.sgstTotal)}</td></>}<td>{money(totals.taxable + totals.tax)}</td></tr><tr><td colSpan={header.gstType === "IGST" ? 4 : 5}>ROUND OFF</td><td>{money(totals.roundOff)}</td></tr><tr className="od-hsn-grand"><td colSpan={header.gstType === "IGST" ? 4 : 5}>GRAND TOTAL</td><td>{money(totals.grand)}</td></tr></tbody></table></div>}
          </div>

          <div className="oldDmsTotals" data-layout-box="totalsBox">
            <div><span>Basic Total</span><b>{money(totals.lineSubtotal)}</b></div>
            {chargeOptions.cd&&<div><span>Cash Discount</span><b>-{money(discounts.cash)}</b></div>}
            {chargeOptions.quantityDiscount&&<div><span>Quantity Discount {discounts.lines.find(l=>l.quantitySlab)?.quantitySlab?`(${discounts.lines.find(l=>l.quantitySlab).quantityPct}% · ₹${money(discounts.lines.find(l=>l.quantitySlab).quantitySlab.min)}–${discounts.lines.find(l=>l.quantitySlab).quantitySlab.max==null?'UNLIMITED':`₹${money(discounts.lines.find(l=>l.quantitySlab).quantitySlab.max)}`})`:'(NO MATCHING SLAB)'}</span><b>-{money(discounts.quantity)}</b></div>}
            {chargeOptions.monthlyDiscount&&<div><span>Monthly Target Discount</span><b>-{money(discounts.monthly)}</b></div>}
            <div><span>Charges Total</span><b>{money(totals.chargesTotal)}</b></div>
            <div><span>Taxable Value</span><b>{money(totals.taxable)}</b></div>
            {header.gstType === "IGST" ? <div><span>IGST</span><b>{money(totals.tax)}</b></div> : <><div><span>CGST</span><b>{money(taxSummary.cgstTotal)}</b></div><div><span>SGST</span><b>{money(taxSummary.sgstTotal)}</b></div></>}
            <div><span>Round Off</span><b>{money(totals.roundOff)}</b></div>
            <div className="grand"><span>Grand Total</span><b>{money(totals.grand)}</b></div>
            {!(embedded || batchMode) && <button className="oldDmsSubmitBtn" disabled={loading || orderLocked || Boolean(editId&&linkedInvoiceLocked) || !customerId || !String(header.invoiceNo || "").trim()} onClick={() => saveInvoice()}>{loading ? "Saving..." : orderMode ? (editId ? "Update Order" : "Create Order") : editId ? (currentInvoiceType === "PERFORMA" ? "Update Proforma Invoice" : "Update Sales Invoice") : (currentInvoiceType === "PERFORMA" ? "Create Proforma Invoice" : "Create Sales Invoice")}</button>}
            {(embedded || batchMode) && <div className="oldDmsEmpty">This invoice will be posted with <b>Submit All Invoices</b>.</div>}
          </div>
        </div>
        </fieldset>
      </section>
      </SalesInvoiceLayout>
    </>
  );

  if (embedded) {
    return (
      <div className="oldDmsMonthGroup">
        <button type="button" className="oldDmsMonthHead" onClick={() => setBatchOpen((open) => !open)}>
          {batchOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
          <b>Sales Invoice {batchIndex}</b>
          <span>{customer?.localName || customer?.displayName || customer?.companyName || "New invoice"}</span>
          <strong>{money(totals.grand)}</strong>
          {onRemoveInvoice && <span className="oldDmsTableActions" onClick={(e) => e.stopPropagation()}><button type="button" className="oldDmsTableActionBtn danger" title="Remove Invoice" onClick={onRemoveInvoice}><Trash2 size={13}/></button></span>}
        </button>
        {batchOpen && createForm}
      </div>
    );
  }

  return (
    <>
      {batchMode && <div className="oldDmsMonthGroup"><button type="button" className="oldDmsMonthHead" onClick={() => setBatchOpen((open) => !open)}>{batchOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}<b>Sales Invoice 1</b><span>{customer?.localName || customer?.displayName || customer?.companyName || "New invoice"}</span><strong>{money(totals.grand)}</strong></button></div>}
      {(!batchMode || batchOpen) && createForm}
      {!editId && extraInvoiceKeys.map((key, index) => (
        <SalesInvoicePage
          key={key}
          embedded
          batchIndex={index + 2}
          batchKey={key}
          registerBatchSave={registerBatchSave}
          onRemoveInvoice={() => removeExtraInvoice(key)}
        />
      ))}
      {!orderMode && !editId && currentInvoiceType !== "PERFORMA" && <div className="formActions" style={{ justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
        <button type="button" className="btn ghost" onClick={addMoreInvoice}><Plus size={15}/> Add More Invoices</button>
        {batchMode && <button type="button" className="btn primary" disabled={batchSaving} onClick={submitAllInvoices}>{batchSaving ? "Submitting..." : `Submit All Invoices (${extraInvoiceKeys.length + 1})`}</button>}
      </div>}
    </>
  );
}
