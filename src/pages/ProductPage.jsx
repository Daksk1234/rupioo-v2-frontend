import {useLocation,useNavigate,useParams} from "react-router-dom";
import FormLayout,{FormLayoutControls} from "../components/FormLayout.jsx";
import "../product-studio.css";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Trash2,
  Search,
  RefreshCw,
  X,
  PackagePlus,
  Upload,
  Download,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  FileText,
  ImagePlus,
} from "lucide-react";
import ProductSubcategoryGroups from '../components/ProductSubcategoryGroups.jsx';
import {groupProductsBySubcategory,loadProductListRows} from '../lib/productSubcategories.js';
import StatusBadge from "../components/StatusBadge.jsx";
import EditMasterLink from "../components/EditMasterLink.jsx";
import BulkTools from "../components/BulkTools.jsx";
import ScanAndFill from "../components/ScanAndFill.jsx";
import CreateLookupButton, {
  getLookupEditId,
  isLookupCreate,
  notifyLookupCreated,
} from "../components/CreateLookupButton.jsx";
import { api, apiBlob, getUser } from "../lib/api.js";
import {currentFinancialYear,financialYearOptions} from "../lib/financialYear.js";
import { isAdminUser } from "../lib/adminVisibility.js";

const PRODUCT_LAYOUT_GROUPS=[{title:"Product fields",unit:"px",min:100,max:1200,fields:[["category", "1. Category"], ["subCategory", "2. Sub Category"], ["warehouseId", "3. Warehouse"], ["name", "4. Product Name"], ["sku", "SKU"], ["barcode", "Barcode / GTIN"], ["status", "Status"], ["basicUnit", "Basic Unit"], ["packingUnit", "Packing Unit"], ["qtyInBag", "Quantity in Bag / Pack"], ["minStockAlert", "Min Stock Alert"], ["hsnCode", "HSN / SAC"], ["hsnDescription", "HSN Description"], ["gstRate", "GST Rate %"], ["openingStock", "Opening Stock"], ["currentStock", "Current Stock"], ["openingRate", "Opening Rate"], ["stockOpeningYear", "Financial Year for Stock Opening"], ["fyOpeningQuantity", "FY Opening Quantity"], ["fyOpeningRate", "FY Opening Rate"], ["lastPurchasePrice", "Last Purchase Price"], ["averagePurchasePrice", "Average Purchase Price"], ["landedCost", "Landed Cost"], ["mrp", "MRP"], ["salePrice", "Default Sale Price"], ["minimumProfitPct", "Minimum Profit %"]]}];

const blank = {
  sku: "",
  name: "",
  category: "",
  subCategory: "",
  warehouseId: "",
  hsnCode: "",
  hsnDescription: "",
  gstRate: 0,
  basicUnit: "PCS",
  packingUnit: "",
  qtyInBag: 1,
  openingStock: 0,
  openingStockByFY: {},
  openingRate: 0,
  averagePurchasePrice: 0,
  landedCost: 0,
  mrp: 0,
  salePrice: 0,
  minStockAlert: 0,
  purchaseAutomation: {
    enabled: true,
    trendOverride: "AUTO",
    targetStock: 0,
    safetyDays: 7,
    leadDays: 7,
    moq: 1,
    orderMultiple: 1,
    preferredSupplierGlobalId: "",
    preferredSupplierName: "",
  },
  minimumProfitPct: 3,
  barcode: "",
  barcodeSource: "",
  status: "ACTIVE",
};

const PRODUCT_MEDIA_MAX_BYTES = 2 * 1024 * 1024;
const PRODUCT_MEDIA_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.avif,.svg,.pdf,image/jpeg,image/png,image/webp,image/avif,image/svg+xml,application/pdf";
const PRODUCT_MEDIA_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
  ".svg",
  ".pdf",
]);
const PRODUCT_MEDIA_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/svg+xml",
  "application/pdf",
]);

const productMediaExt = (name = "") => {
  const match = String(name || "").toLowerCase().match(/\.[^.]+$/);
  return match ? match[0] : "";
};

const productMediaValid = (file) => {
  if (!file || !PRODUCT_MEDIA_EXTENSIONS.has(productMediaExt(file.name))) return false;
  const mime = String(file.type || "").toLowerCase();
  return !mime || mime === "application/octet-stream" || PRODUCT_MEDIA_MIMES.has(mime);
};

const productMediaSizeText = (size = 0) => {
  const bytes = Number(size || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const bulkFields = [
  { key: "sku", label: "SKU", example: "CUTLERY-SPOON-BIO-SPOON-160MM", noBulkEdit: true },
  { key: "name", label: "Product Name", example: "Bio Spoon 160mm", noBulkEdit: true },
  { key: "category", label: "Category", example: "Cutlery" },
  { key: "subCategory", label: "Sub Category", example: "Spoon" },
  { key: "hsnCode", label: "HSN / SAC", example: "39241090" },
  { key: "gstRate", label: "GST %", type: "number", example: "18" },
  { key: "basicUnit", label: "Basic Unit", example: "PCS" },
  { key: "packingUnit", label: "Packing Unit", example: "BAG" },
  { key: "qtyInBag", label: "Qty In Bag", type: "number", example: "100" },
  { key: "openingStock", label: "Opening Stock", type: "number", example: "1000" },
  { key: "openingRate", label: "Opening Rate", type: "number", example: "1.20" },
  {
    key: "averagePurchasePrice",
    label: "Average Purchase Price",
    type: "number",
    example: "1.20",
  },
  { key: "landedCost", label: "Landed Cost", type: "number", example: "1.30" },
  { key: "mrp", label: "MRP", type: "number", example: "2.00" },
  { key: "salePrice", label: "Default Sale Price", type: "number", example: "1.80" },
  { key: "minStockAlert", label: "Min Stock Alert", type: "number", example: "500" },
  {
    key: "minimumProfitPct",
    label: "Minimum Profit %",
    type: "number",
    example: "3",
  },
  { key: "barcode", label: "Barcode / GTIN", example: "8901234567890", noBulkEdit: true },
  {
    key: "status",
    label: "Status",
    type: "select",
    options: ["ACTIVE", "INACTIVE"],
    example: "ACTIVE",
  },
];

const uploadQuickFields = [
  { key: "name", label: "Product Name", example: "Bio Spoon 160mm" },
  { key: "category", label: "Category", example: "Cutlery" },
  { key: "subCategory", label: "Sub Cat", example: "Spoon" },
  { key: "warehouseId", label: "Warehouse", example: "Main Warehouse" },
  { key: "hsnCode", label: "HSN", example: "39241090" },
  { key: "gstRate", label: "GST%", type: "number", example: "18" },
  { key: "basicUnit", label: "Basic Unit", example: "PCS" },
  { key: "packingUnit", label: "Packing Unit", example: "BAG" },
  { key: "qtyInBag", label: "Qty in Bag", type: "number", example: "100" },
  { key: "openingStock", label: "Opening Stock", type: "number", example: "1000" },
  { key: "openingRate", label: "Opening Rate", type: "number", example: "1.20" },
  { key: "mrp", label: "MRP", type: "number", example: "2.00" },
  { key: "salePrice", label: "Sale Price", type: "number", example: "1.80" },
  { key: "status", label: "Status", example: "ACTIVE" },
  { key: "minStockAlert", label: "Min Stock Alert", type:"number", example:"500" },
  { key: "minimumProfitPct", label: "Minimum Profit%", type:"number", example:"3" },
];

const csvEsc = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
const saveCsvFile = (content, fileName) => {
  const blob = new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8" });
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
};

const normalizedHsn = (value) =>
  String(value || "")
    .replace(/[^0-9A-Za-z]/g, "")
    .toUpperCase().replace(/^0+(?=\d)/, "");

const EAN_L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
const EAN_G = ["0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0010111"];
const EAN_R = ["1110010","1100110","1101100","1000010","1011100","1001110","1010000","1000100","1001000","1110100"];
const EAN_PARITY = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];

function barcodeBits(rawValue) {
  const value = String(rawValue || "").replace(/\D/g, "");
  if (value.length === 13) {
    const first = Number(value[0]);
    const parity = EAN_PARITY[first];
    let bits = "101";
    for (let i = 1; i <= 6; i += 1) {
      const digit = Number(value[i]);
      bits += parity[i - 1] === "G" ? EAN_G[digit] : EAN_L[digit];
    }
    bits += "01010";
    for (let i = 7; i <= 12; i += 1) bits += EAN_R[Number(value[i])];
    return bits + "101";
  }

  // Compact fallback for internal/non EAN-13 identifiers. This is display-only.
  const text = String(rawValue || "");
  if (!text) return "";
  return `101${[...text].map((char) => Number(char.charCodeAt(0)).toString(2).padStart(8, "0")).join("0")}101`;
}

function MiniBarcode({ value }) {
  const text = String(value || "").trim();
  if (!text) return <span className="barcodeEmpty">—</span>;
  const bits = barcodeBits(text);
  const width = Math.max(bits.length, 1);
  return (
    <div className="productBarcodeCell" title={text}>
      <svg className="miniBarcodeSvg" viewBox={`0 0 ${width} 36`} preserveAspectRatio="none" role="img" aria-label={`Barcode ${text}`}>
        {bits.split("").map((bit, index) => bit === "1" ? (
          <rect key={index} x={index} y="0" width="1" height="30" rx="0.05" />
        ) : null)}
      </svg>
      <span>{text}</span>
    </div>
  );
}

function ProductMediaCard({ item, onRemove, disabled = false }) {
  const [previewUrl, setPreviewUrl] = useState("");
  const isImage = String(item?.mimeType || item?.file?.type || "").startsWith("image/");
  const isPdf = String(item?.mimeType || item?.file?.type || "") === "application/pdf";

  useEffect(() => {
    let active = true;
    let objectUrl = "";

    const load = async () => {
      try {
        if (item?.file) {
          objectUrl = URL.createObjectURL(item.file);
          if (active) setPreviewUrl(objectUrl);
          return;
        }
        if (item?.fileId) {
          const { blob } = await apiBlob(`/files/${item.fileId}`);
          if (!active) return;
          objectUrl = URL.createObjectURL(blob);
          setPreviewUrl(objectUrl);
        }
      } catch (_) {
        if (active) setPreviewUrl("");
      }
    };

    load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item?.file, item?.fileId]);

  const name = item?.originalName || item?.file?.name || "Product file";
  const size = item?.size ?? item?.file?.size ?? 0;

  return (
    <div
      style={{
        border: "1px solid var(--border,#e5e7eb)",
        borderRadius: 10,
        padding: 8,
        background: "var(--surface,#fff)",
        minWidth: 150,
        maxWidth: 190,
      }}
    >
      <div
        style={{
          height: 112,
          borderRadius: 8,
          overflow: "hidden",
          background: "#f8fafc",
          display: "grid",
          placeItems: "center",
          border: "1px solid #eef2f7",
        }}
      >
        {isImage && previewUrl ? (
          <img
            loading="lazy"
            decoding="async"
            src={previewUrl}
            alt={name}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        ) : isPdf ? (
          <div style={{ textAlign: "center", color: "#475569", fontWeight: 800, fontSize: 11 }}>
            <FileText size={34} style={{ marginBottom: 5 }} />
            <div>PDF</div>
          </div>
        ) : (
          <div style={{ textAlign: "center", color: "#64748b", fontSize: 11 }}>
            <ImagePlus size={30} style={{ marginBottom: 5 }} />
            <div>IMAGE</div>
          </div>
        )}
      </div>
      <div style={{ marginTop: 7, fontSize: 11, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={name}>
        {name}
      </div>
      <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
        {productMediaSizeText(size)}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
        {previewUrl && (
          <button
            type="button"
            className="btn ghost"
            style={{ padding: "5px 8px", fontSize: 10 }}
            onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")}
          >
            View
          </button>
        )}
        <button
          type="button"
          className="btn danger"
          style={{ padding: "5px 8px", fontSize: 10 }}
          disabled={disabled}
          onClick={onRemove}
        >
          Remove
        </button>
      </div>
    </div>
  );
}

export default function ProductPage() {
  const navigate=useNavigate(),location=useLocation(),routeParams=useParams();
  const routeCreate=location.pathname.endsWith("/products/create"),routeEditId=routeParams.productId||"";
  const closeEditor=()=>{if(bulkEditIndex!==null){setBulkEditIndex(null);setShow(false);setMsg("");return;}setShow(false);if(routeCreate||routeEditId)navigate("/dms/products");};
  const admin = isAdminUser();
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [show, setShow] = useState(routeCreate||Boolean(routeEditId));
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(blank);
  const [stockOpeningFY,setStockOpeningFY]=useState(currentFinancialYear());
  const stockYears=financialYearOptions(getUser(),{count:15});
  const [units, setUnits] = useState([]);
  const [categories, setCategories] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [hsnSuggestions, setHsnSuggestions] = useState([]);
  const [hsnSuggestOpen, setHsnSuggestOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [hsnMsg, setHsnMsg] = useState("");
  const [hsnLoading, setHsnLoading] = useState(false);
  const [identifierLoading, setIdentifierLoading] = useState(false);
  const [identifierMsg, setIdentifierMsg] = useState("");
  const [skuManual, setSkuManual] = useState(false);
  const [barcodeManual, setBarcodeManual] = useState(false);
  const [selected, setSelected] = useState([]);
  const [productListBusy,setProductListBusy]=useState(false),[appliedQuery,setAppliedQuery]=useState(''),[expandedGroups,setExpandedGroups]=useState({});
  const productListRequest=useRef(0);
  const subcategoryCount=useMemo(()=>groupProductsBySubcategory(rows).length,[rows]);
  const [productMedia, setProductMedia] = useState([]);
  const [pendingProductFiles, setPendingProductFiles] = useState([]);
  const [productMediaBusy, setProductMediaBusy] = useState(false);
  const [productListDownloading, setProductListDownloading] = useState(false);

  const [bulkEditIndex,setBulkEditIndex]=useState(null);
  const [bulkReviewOpen, setBulkReviewOpen] = useState(false);
  const [bulkStep, setBulkStep] = useState(1);
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [bulkSummary, setBulkSummary] = useState(null);
  const [bulkApplyField, setBulkApplyField] = useState("");
  const [bulkApplyValue, setBulkApplyValue] = useState("");

  const hsnLookupSeq = useRef(0);
  const bulkUploadInput = useRef(null);
  const identifierSeq = useRef(0);
  const skuManualRef = useRef(false);
  const barcodeManualRef = useRef(false);
  const productMediaInput = useRef(null);

  const load = async () => {
    const request=++productListRequest.current,search=q.trim();
    const isCurrent=()=>request===productListRequest.current;
    setProductListBusy(true);
    try {
      const items=await loadProductListRows(page=>api(`/products?q=${encodeURIComponent(search)}&page=${page}&limit=200`),isCurrent);
      if(!isCurrent()||!items)return;
      setRows(items);setAppliedQuery(search);
      const ids=new Set(items.map(item=>String(item._id)));
      setSelected(current=>current.filter(id=>ids.has(String(id))));
    } catch (error) {
      if(isCurrent())setMsg(error.message);
    }finally{if(isCurrent())setProductListBusy(false);}
  };

  const downloadProductListExcel = async () => {
    setProductListDownloading(true);
    setMsg("");
    try {
      const {blob} = await apiBlob(`/products/export-data.xlsx?q=${encodeURIComponent(q)}`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `products-data-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setMsg("Product list downloaded.");
    } catch (error) {
      setMsg(error.message || "Unable to download product list");
    } finally {
      setProductListDownloading(false);
    }
  };

  const allMasterRows=async(path)=>{let result=[],page=1,pages=1;do{const response=await api(`${path}${path.includes("?")?"&":"?"}limit=200&page=${page}`);result.push(...(Array.isArray(response)?response:response.items||[]));pages=response.meta?.pages||1;page++;}while(page<=pages);return {items:result};};
  const loadMasters = () =>
    Promise.all([
      allMasterRows("/catalog/units?status=ACTIVE"),
      allMasterRows("/catalog/categories"),
      allMasterRows("/modules/dms/warehouses?status=ACTIVE").catch(() => ({ items: [] })),
    ])
      .then(([unitData, categoryData, warehouseData]) => {
        setUnits(unitData.items || []);
        setCategories(categoryData.items || []);
        setWarehouses(Array.isArray(warehouseData) ? warehouseData : (warehouseData.items || []));
      })
      .catch(() => {});

  useEffect(() => {
    load();
    loadMasters();
    return()=>{productListRequest.current++;};
  }, []);
  useEffect(()=>{setExpandedGroups({});},[appliedQuery]);

  const currentCategory = useMemo(
    () =>
      categories.find(
        (item) => item.name === form.category,
      ),
    [categories, form.category],
  );

  const unitNameByCode = useMemo(
    () => new Map(units.map((unit) => [String(unit.code || "").toUpperCase(), unit.name || unit.code])),
    [units],
  );
  const unitByCode = useMemo(
    () => new Map(units.map((unit) => [String(unit.code || "").toUpperCase(), unit])),
    [units],
  );
  const visibleBulkFields = useMemo(
    () => admin ? bulkFields : bulkFields.filter((field) => field.key !== "minimumProfitPct"),
    [admin],
  );

  const open = (row) => {
    const editing = Boolean(row);
    setEdit(row || null);
    setForm(
      row
        ? {
            ...blank,
            ...row,
            purchaseAutomation: {
              ...blank.purchaseAutomation,
              ...(row.purchaseAutomation || {}),
            },
            basicUnit: row.basicUnit || row.unit || "PCS",
          }
        : { ...blank },
    );
    setProductMedia([]);
    setPendingProductFiles([]);
    if (row?._id) {
      api(`/products/${row._id}/images`)
        .then((data) => setProductMedia(data?.items || []))
        .catch((error) => setMsg(error.message || "Unable to load product images/files"));
    }
    setSkuManual(editing);
    setBarcodeManual(editing);
    skuManualRef.current = editing;
    barcodeManualRef.current = editing;
    setIdentifierMsg("");
    setHsnMsg("");
    setShow(true);
    if(!isLookupCreate()&&!getLookupEditId()) {
      const target=row?._id?`/dms/products/${row._id}/edit`:"/dms/products/create";
      if(location.pathname!==target)navigate(target);
    }
  };

  useEffect(() => {
    const lookupEditId = getLookupEditId();
    if (lookupEditId) {
      (async () => {
        try {
          let product = null;
          try {
            const direct = await api(`/products/${lookupEditId}`);
            product = direct?.item || direct?.product || direct;
          } catch {
            const list = await api(`/products?page=1&limit=500`);
            product = (list?.items || []).find((item) => String(item._id) === String(lookupEditId));
          }
          if (!product?._id) throw new Error("Selected product could not be loaded for editing");
          open(product);
        } catch (error) {
          setMsg(error.message);
        }
      })();
    } else if (isLookupCreate()) open(null);
  }, []);

  useEffect(()=>{
    let active=true;
    if(routeEditId){setShow(true);api(`/products/${encodeURIComponent(routeEditId)}`).then(row=>{if(active)open(row?.item||row?.product||row);}).catch(e=>{if(active)setMsg(e.message);});}
    else if(routeCreate){if(!show||edit)open(null);}
    else if(!isLookupCreate()&&!getLookupEditId())setShow(false);
    return()=>{active=false;};
  },[location.pathname]);

  const applyHsn = (hsn) => {
    if (!hsn) return;
    const code = normalizedHsn(hsn.code);
    setForm((current) => ({
      ...current,
      hsnCode: code,
      hsnDescription: String(hsn.description || "").trim(),
      gstRate: Number(hsn.gstRate || 0),
    }));
    setHsnSuggestions([]);
    setHsnSuggestOpen(false);
    setHsnMsg("HSN/SAC selected from MASTER. Full description and GST loaded.");
  };

  const searchHsn = async (rawValue) => {
    const q = normalizedHsn(rawValue);
    const seq = ++hsnLookupSeq.current;
    if (!q) {
      setHsnSuggestions([]);
      setHsnSuggestOpen(false);
      setHsnMsg("");
      return;
    }
    setHsnLoading(true);
    try {
      const rows = await api(`/reference/hsn?q=${encodeURIComponent(q)}&limit=40`);
      if (seq !== hsnLookupSeq.current) return;
      const list = Array.isArray(rows) ? rows : (rows?.items || []);
      setHsnSuggestions(list);
      setHsnSuggestOpen(true);
      setHsnMsg(list.length ? `${list.length} matching HSN/SAC description${list.length === 1 ? "" : "s"}` : "No matching HSN/SAC found");
    } catch (error) {
      if (seq !== hsnLookupSeq.current) return;
      setHsnSuggestions([]);
      setHsnSuggestOpen(false);
      setHsnMsg(error.message || "HSN/SAC search failed");
    } finally {
      if (seq === hsnLookupSeq.current) setHsnLoading(false);
    }
  };

  const lookupHsn = async (rawCode) => {
    const code = normalizedHsn(rawCode);
    if (!code) return;
    setHsnLoading(true);
    try {
      const hsn = await api(`/reference/hsn/${encodeURIComponent(code)}`);
      applyHsn(hsn);
    } catch (error) {
      setHsnMsg(error.message || "Select an HSN/SAC from the matching list");
    } finally {
      setHsnLoading(false);
    }
  };

  useEffect(() => {
    const q = normalizedHsn(form.hsnCode);
    if (!q) {
      setHsnSuggestions([]);
      setHsnSuggestOpen(false);
      return;
    }
    const exactSelected = hsnSuggestions.some((row) => normalizedHsn(row.code) === q && form.hsnDescription);
    if (exactSelected) return;
    const timer = setTimeout(() => searchHsn(q), 220);
    return () => clearTimeout(timer);
  }, [form.hsnCode]);

  const requestIdentifiers = async ({ forceSku = false, forceBarcode = false } = {}) => {
    const name = String(form.name || "").trim();
    if (!name) {
      setIdentifierMsg("Enter Product Name to auto-generate SKU and Barcode / GTIN");
      return;
    }

    const seq = ++identifierSeq.current;
    setIdentifierLoading(true);
    setIdentifierMsg("Generating SKU and Barcode / GTIN...");

    try {
      const params = new URLSearchParams({
        name,
        category: form.category || "",
        subCategory: form.subCategory || "",
        hsnCode: form.hsnCode || "",
      });
      if (edit?._id) params.set("excludeProductId", edit._id);

      const result = await api(`/products/suggest-identifiers?${params.toString()}`);
      if (seq !== identifierSeq.current) return;

      setForm((current) => ({
        ...current,
        ...(forceSku || !skuManualRef.current ? { sku: result?.sku || current.sku } : {}),
        ...(forceBarcode || !barcodeManualRef.current
          ? {
              barcode: result?.barcode || current.barcode,
              barcodeSource: result?.barcodeSource || "",
            }
          : {}),
      }));

      const source = result?.barcodeSource;
      setIdentifierMsg(
        source === "MASTER_GTIN"
          ? "SKU generated and an AVAILABLE MASTER GTIN selected."
          : source === "MASTER_BARCODE"
            ? "SKU generated and an AVAILABLE MASTER barcode selected."
            : "SKU generated. No MASTER GTIN was available, so an internal EAN-13 was generated.",
      );
    } catch (error) {
      if (seq !== identifierSeq.current) return;
      setIdentifierMsg(error.message || "Unable to generate product identifiers");
    } finally {
      if (seq === identifierSeq.current) setIdentifierLoading(false);
    }
  };

  useEffect(() => {
    if (edit || !String(form.name || "").trim()) return;
    if (skuManual && barcodeManual) return;

    const timer = setTimeout(() => requestIdentifiers(), 450);
    return () => clearTimeout(timer);
  }, [
    edit,
    form.category,
    form.subCategory,
    form.name,
    form.hsnCode,
    skuManual,
    barcodeManual,
  ]);

  const setField = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const addProductFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const accepted = [];
    for (const file of files) {
      if (!productMediaValid(file)) {
        setMsg(`${file.name}: only JPG, JPEG, PNG, WEBP, AVIF, SVG and PDF are allowed`);
        continue;
      }
      if (Number(file.size || 0) > PRODUCT_MEDIA_MAX_BYTES) {
        setMsg(`${file.name}: maximum size is 2 MB per file`);
        continue;
      }
      accepted.push(file);
    }

    if (accepted.length) {
      setPendingProductFiles((current) => [...current, ...accepted]);
      setMsg("");
    }
  };

  const removeSavedProductMedia = async (media) => {
    if (!edit?._id || !media?.fileId) return;
    if (!confirm(`Remove ${media.originalName || "this product file"} from the product?`)) return;
    setProductMediaBusy(true);
    try {
      await api(`/products/${edit._id}/images/${encodeURIComponent(media.fileId)}`, {
        method: "DELETE",
      });
      setProductMedia((current) => current.filter((item) => item.fileId !== media.fileId));
      setMsg("Product image/file removed");
      await load();
    } catch (error) {
      setMsg(error.message || "Unable to remove product image/file");
    } finally {
      setProductMediaBusy(false);
    }
  };

  const save = async () => {
    try {
      if (!String(form.category||"").trim() || !String(form.subCategory||"").trim()) throw new Error("Category and Sub Category are required");
      if (!form.warehouseId) throw new Error("Warehouse is required for Product");


      const body = {
        ...form,
        qtyInBag: Number(form.qtyInBag || 1),
        openingStock: Number(form.openingStock || 0),
        openingRate: Number(form.openingRate || 0),
        averagePurchasePrice: Number(
          form.averagePurchasePrice || form.openingRate || 0,
        ),
        landedCost: Number(form.landedCost || form.openingRate || 0),
        mrp: Number(form.mrp || 0),
        salePrice: Number(form.salePrice || form.mrp || 0),
        gstRate: Number(form.gstRate || 0),
        minStockAlert: Number(form.minStockAlert || 0),
        ...(admin ? { minimumProfitPct: Number(form.minimumProfitPct || 0) } : {}),
      };

      delete body.purchaseAutomation;
      if(bulkEditIndex!==null){setBulkRows(current=>current.map((row,index)=>index===bulkEditIndex?{...row,...body,error:"",_issues:[]}:row));closeEditor();return;}
      const wasEditing = Boolean(edit);
      const saved = await api(edit ? `/products/${edit._id}` : "/products", {
        method: edit ? "PUT" : "POST",
        body: JSON.stringify(body),
      });

      if (pendingProductFiles.length) {
        setProductMediaBusy(true);
        try {
          const fd = new FormData();
          pendingProductFiles.forEach((file) => fd.append("files", file));
          const uploaded = await api(`/products/${saved._id}/images`, {
            method: "POST",
            body: fd,
          });
          setProductMedia((current) => [...current, ...(uploaded?.items || [])]);
          setPendingProductFiles([]);
        } catch (uploadError) {
          // The product itself has already been saved. Switch into Edit mode so
          // retrying the image upload cannot accidentally create a duplicate product.
          setEdit(saved);
          setForm((current) => ({
            ...current,
            ...saved,
            purchaseAutomation: {
              ...blank.purchaseAutomation,
              ...(saved.purchaseAutomation || current.purchaseAutomation || {}),
            },
          }));
          setMsg(
            `Product ${wasEditing ? "updated" : "created"}, but image/file upload failed: ${uploadError.message}`,
          );
          await load();
          return;
        } finally {
          setProductMediaBusy(false);
        }
      }

      setMsg(wasEditing ? "Product updated" : "Product created");
      closeEditor();
      await load();

      if (isLookupCreate() || getLookupEditId()) {
        notifyLookupCreated("product", {
          id: saved?._id || edit?._id,
          name: saved?.name || form.name,
          sku: saved?.sku || form.sku,
        });
      }
    } catch (error) {
      setMsg(error.message);
    }
  };

  const applyProductScan = (values) => {
    const wh = warehouses.find((w) => String(w.name || w.warehouseName || "").trim().toLowerCase() === String(values.warehouseName || "").trim().toLowerCase());
    setForm((f) => ({...f,...Object.fromEntries(Object.entries(values).filter(([k])=>k!=="warehouseName"&&k!=="items")),warehouseId:wh?._id||f.warehouseId}));
  };

  const del = async (row, { closeEditor = false } = {}) => {
    if (!row?._id) return;
    if (!confirm(`Delete ${row.name}? This is allowed only when the product is not used in any transaction.`)) return;
    try {
      await api(`/products/${row._id}`, { method: "DELETE" });
      if (closeEditor) {setShow(false);navigate("/dms/products");}
      setMsg(`${row.name || "Product"} deleted`);
      await load();
    } catch (error) {
      setMsg(error.message);
    }
  };

  const toggle = (id) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );

  const toggleAll = (checked, ids) =>
    setSelected((current) =>
      checked
        ? [...new Set([...current, ...ids])]
        : current.filter((value) => !ids.includes(value)),
    );

  const closeBulkReview = () => {
    setBulkReviewOpen(false);
    setBulkStep(1);
    setBulkRows([]);
    setBulkError("");
    setBulkSummary(null);
    setBulkApplyField("");
    setBulkApplyValue("");
    if (bulkUploadInput.current) bulkUploadInput.current.value = "";
  };

  const downloadProductTemplate = () => {
    const fields = uploadQuickFields;
    const header = fields.map((field) => csvEsc(field.label)).join(",");
    const sample = fields.map((field) => csvEsc(field.example || "")).join(",");
    saveCsvFile(`${header}\n${sample}\n`, "dms-products-two-stage-template.csv");
  };

  const previewProductFile = async (file) => {
    if (!file) return;
    setBulkBusy(true);
    setBulkError("");
    setBulkSummary(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const data = await api("/products/bulk-preview", { method: "POST", body: fd });
      const unitCode=value=>units.find(u=>[u.code,u.name,u.uqc].some(x=>x&&String(x).trim().toLowerCase()===String(value||"").trim().toLowerCase()))?.code||value;
      const incoming = (data.rows || []).map((row, index) => ({
        ...blank,
        ...row,
        _clientKey: `${row._uploadRow || index + 2}-${Date.now()}-${index}`,
        basicUnit: unitCode(row.basicUnit)||"PCS",
        packingUnit: unitCode(row.packingUnit)||"",
        qtyInBag: row.qtyInBag ?? 1,
        minimumProfitPct: row.minimumProfitPct ?? 3,
        status: row.status || "ACTIVE",
      }));
      setBulkRows(incoming);
      setBulkStep(1);
      setBulkReviewOpen(true);
    } catch (error) {
      setBulkError(error.message || "Unable to preview product file");
      setBulkReviewOpen(true);
    } finally {
      setBulkBusy(false);
      if (bulkUploadInput.current) bulkUploadInput.current.value = "";
    }
  };

  const updateBulkRow = (index, key, value) => {
    setBulkRows((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      const next = { ...row, [key]: value, error: "" };
      if (key === "category" && value !== row.category) next.subCategory = "";
      if (key === "hsnCode") {
        next.hsnCode = normalizedHsn(value);
        next.hsnDescription = "";
      }
      if (key === "openingStock") next.currentStock = Number(value || 0);
      if (key === "openingRate") {
        const numeric = Number(value || 0);
        next.lastPurchasePrice = numeric;
        if (!Number(next.averagePurchasePrice || 0)) next.averagePurchasePrice = numeric;
        if (!Number(next.landedCost || 0)) next.landedCost = numeric;
      }
      return next;
    }));
  };

  const removeBulkRow = (index) => {
    setBulkRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  };

  const applyBulkValueToAll = () => {
    if (!bulkApplyField) return;
    const numericKeys = new Set([
      "gstRate", "qtyInBag", "openingStock", "openingRate", "averagePurchasePrice",
      "landedCost", "mrp", "salePrice", "minStockAlert", "minimumProfitPct",
    ]);
    const nextValue = numericKeys.has(bulkApplyField) && bulkApplyValue !== ""
      ? Number(bulkApplyValue)
      : bulkApplyValue;
    setBulkRows((current) => current.map((row) => ({ ...row, [bulkApplyField]: bulkApplyField==="hsnCode"?normalizedHsn(nextValue):nextValue, ...(bulkApplyField==="hsnCode"?{hsnDescription:""}:{}), ...(bulkApplyField==="openingStock"?{currentStock:Number(nextValue||0)}:{}), error: "" })));
  };

  const commitBulkProducts = async () => {
    if (!bulkRows.length) return;
    setBulkBusy(true);
    setBulkError("");
    setBulkSummary(null);
    try {
      const cleanRows = bulkRows.map(({ _clientKey, ...row }) => row);
      const data = await api("/products/bulk-commit", {
        method: "POST",
        body: JSON.stringify({ rows: cleanRows }),
      });
      setBulkSummary(data);
      await load();
      if (Array.isArray(data.rejectedRows) && data.rejectedRows.length) {
        const rejected = data.rejectedRows.map((row, index) => ({
          ...blank,
          ...row,
          _clientKey: `${row._uploadRow || index + 2}-rejected-${Date.now()}-${index}`,
        }));
        setBulkRows(rejected);
        setBulkStep(2);
        setBulkError(`${data.rejectedRows.length} product(s) still need correction. Successfully imported products were saved.`);
      } else {
        setMsg(`${data.inserted || 0} inserted • ${data.updated || 0} updated${data.unchanged ? ` • ${data.unchanged} unchanged` : ""}`);
        closeBulkReview();
      }
    } catch (error) {
      setBulkError(error.message || "Product import failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const productEditor=(<FormLayout formId="product" title="Product" groups={PRODUCT_LAYOUT_GROUPS} className="productFormLayout">
    <section className={`productStudio${bulkEditIndex!==null?" bulkProductEditor":""}`}>
      <header className="productStudioHeader"><div><span className="productEyebrow">PRODUCT MASTER</span><h1>{edit||routeEditId?"Edit product":"Create product"}</h1></div><div className="productStudioHeaderActions"><ScanAndFill documentType="PRODUCT" targetPath="/dms/products" onApply={applyProductScan}/><button className="btn ghost" type="button" onClick={closeEditor}>Back to products</button></div></header>
      <FormLayoutControls/>
      {msg&&<div className="resultBanner" role="status">{msg}</div>}
      {hsnMsg&&/failed|not found|invalid|unable/i.test(hsnMsg)&&<div className="resultBanner bad" role="alert">{hsnMsg}</div>}

<div className="productStages"><section className="productStage" id="product-stage-1"><div className="sectionLabel">1. Product details</div><div className="formGrid"><label data-invoice-field="category">
                1. Category *
                <div className="lookupSelectRow">
                  <select required
                    value={form.category}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        category: event.target.value,
                        subCategory: "",
                      }))
                    }
                  >
                    <option value="">Select Category</option>
                    {form.category&&!categories.some(c=>c.name===form.category)&&<option value={form.category}>{form.category}</option>}
                    {categories
                      .filter((category) => category.status !== "INACTIVE")
                      .map((category) => (
                        <option key={category._id} value={category.name}>
                          {category.name}
                        </option>
                      ))}
                  </select>
                  <CreateLookupButton
                    to="/dms/product-categories"
                    label="Create"
                    resource="category"
                    selectedValue={categories.find((category) => category.name === form.category)?._id || ""}
                    onReturn={loadMasters}
                  />
                </div>
              </label><label data-invoice-field="subCategory">
                2. Sub Category *
                <div className="lookupSelectRow">
                  <select required
                    value={form.subCategory}
                    onChange={(event) => setField("subCategory", event.target.value)}
                  >
                    <option value="">Select Sub Category</option>
                    {form.subCategory&&!(currentCategory?.subcategories||[]).some(c=>c.name===form.subCategory)&&<option value={form.subCategory}>{form.subCategory}</option>}
                    {(currentCategory?.subcategories || [])
                      .filter((subCategory) => subCategory.status !== "INACTIVE")
                      .map((subCategory, index) => (
                        <option key={index} value={subCategory.name}>
                          {subCategory.name}
                        </option>
                      ))}
                  </select>
                  <CreateLookupButton
                    to="/dms/product-categories"
                    label="Create"
                    resource="category"
                    selectedValue={currentCategory?._id || ""}
                    onReturn={loadMasters}
                    title="Create Category / Sub Category"
                  />
                </div>
              </label><label data-invoice-field="warehouseId">
                3. Warehouse *
                <select value={form.warehouseId || ""} onChange={(event) => setField("warehouseId", event.target.value)}>
                  <option value="">Select Warehouse</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse._id} value={warehouse._id}>
                      {warehouse.title || warehouse.reference || warehouse.name || "Warehouse"}
                    </option>
                  ))}
                </select>
                
              </label><label data-invoice-field="name">
                4. Product Name *
                <input value={form.name} onChange={(event) => setField("name", event.target.value)} />
              </label><label data-invoice-field="sku">
                SKU *
                <div className="lookupSelectRow">
                  <input
                    value={form.sku}
                    onChange={(event) => {
                      setSkuManual(true);
                      skuManualRef.current = true;
                      setField("sku", event.target.value.toUpperCase());
                    }}
                    placeholder="Auto: Category-SubCategory-Product Name"
                  />
                  <button
                    className="btn ghost"
                    type="button"
                    disabled={identifierLoading || !form.name}
                    onClick={() => {
                      setSkuManual(false);
                      skuManualRef.current = false;
                      requestIdentifiers({ forceSku: true });
                    }}
                  >
                    Auto
                  </button>
                </div>
                
              </label><label data-invoice-field="barcode">
                Barcode / GTIN
                <div className="lookupSelectRow">
                  <input
                    value={form.barcode || ""}
                    onChange={(event) => {
                      setBarcodeManual(true);
                      barcodeManualRef.current = true;
                      setForm((current) => ({
                        ...current,
                        barcode: event.target.value.trim(),
                        barcodeSource: "MANUAL",
                      }));
                    }}
                    placeholder="Auto-generated / allocated"
                  />
                  <button
                    className="btn ghost"
                    type="button"
                    disabled={identifierLoading || !form.name}
                    onClick={() => {
                      setBarcodeManual(false);
                      barcodeManualRef.current = false;
                      requestIdentifiers({ forceBarcode: true });
                    }}
                  >
                    Auto
                  </button>
                </div>
                
              </label><label data-invoice-field="status">
                Status
                <select value={form.status} onChange={(event) => setField("status", event.target.value)}>
                  <option>ACTIVE</option>
                  <option>INACTIVE</option>
                </select>
                
              </label></div>
            </section><section className="productStage" id="product-stage-2"><div className="sectionLabel">2. Unit & Packing</div>
            <div className="formGrid">
              <label data-invoice-field="basicUnit">
                Basic Unit *
                <div className="lookupSelectRow">
                  <select
                    value={form.basicUnit}
                    onChange={(event) => setField("basicUnit", event.target.value)}
                  >
                    {!units.some(u=>u.code==="PCS")&&<option value="PCS">PCS</option>}
                    {form.basicUnit&&form.basicUnit!=="PCS"&&!units.some(u=>u.code===form.basicUnit)&&<option value={form.basicUnit}>{form.basicUnit}</option>}
                    {units.map((unit) => (
                      <option key={unit._id} value={unit.code}>
                        {unit.name || unit.code}
                      </option>
                    ))}
                  </select>
                  <CreateLookupButton
                    to="/dms/units"
                    label="Create"
                    resource="unit"
                    selectedValue={units.find((unit) => String(unit.code) === String(form.basicUnit))?._id || ""}
                    onReturn={loadMasters}
                  />
                </div>
              </label>

              <label data-invoice-field="packingUnit">
                Packing Unit
                <div className="lookupSelectRow">
                  <select
                    value={form.packingUnit || ""}
                    onChange={(event) => setField("packingUnit", event.target.value)}
                  >
                    <option value="">None</option>
                    {form.packingUnit&&!units.some(u=>u.code===form.packingUnit)&&<option value={form.packingUnit}>{form.packingUnit}</option>}
                    {units.map((unit) => (
                      <option key={unit._id} value={unit.code}>
                        {unit.name || unit.code}
                      </option>
                    ))}
                  </select>
                  <CreateLookupButton
                    to="/dms/units"
                    label="Create"
                    resource="unit"
                    selectedValue={units.find((unit) => String(unit.code) === String(form.packingUnit))?._id || ""}
                    onReturn={loadMasters}
                  />
                </div>
              </label>

              <label data-invoice-field="qtyInBag">
                Quantity in Bag / Pack
                <input
                  type="number"
                  min="0"
                  value={form.qtyInBag}
                  onChange={(event) => setField("qtyInBag", Number(event.target.value))}
                />
                
              </label>

              <label data-invoice-field="minStockAlert">
                Min Stock Alert
                <input
                  type="number"
                  value={form.minStockAlert}
                  onChange={(event) => setField("minStockAlert", Number(event.target.value))}
                />
              </label>
            </div>

            </section><section className="productStage" id="product-stage-4"><div className="sectionLabel">3. Tax</div>
            <div className="formGrid">
              <label data-invoice-field="hsnCode" className="hsnSmartField">
                HSN / SAC
                <div className="hsnSmartInput">
                  <input
                    value={form.hsnCode || ""}
                    inputMode="numeric"
                    autoComplete="off"
                    onFocus={() => form.hsnCode && setHsnSuggestOpen(true)}
                    onChange={(event) => {
                      const code = normalizedHsn(event.target.value);
                      setForm((current) => ({ ...current, hsnCode: code, hsnDescription: "", gstRate: 0 }));
                    }}
                    placeholder="Type 44, 4411 or full HSN"
                  />
                  {hsnLoading && <span className="hsnMiniLoader">…</span>}
                </div>
                {hsnSuggestOpen && hsnSuggestions.length > 0 && (
                  <div className="hsnSuggestionList">
                    {hsnSuggestions.map((hsn) => (
                      <button key={`${hsn.code}-${hsn._id || ""}`} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyHsn(hsn)}>
                        <strong>{hsn.code}</strong>
                        <span>{hsn.description || "No description"}</span>
                        
                      </button>
                    ))}
                  </div>
                )}
                
              </label>

              <label data-invoice-field="hsnDescription" className="wideField">
                HSN Description
                <textarea
                  className="hsnDescriptionBox"
                  rows="3"
                  value={form.hsnDescription || ""}
                  readOnly
                  placeholder="Full HSN description will appear here"
                />
                
              </label>

              <label data-invoice-field="gstRate">
                GST Rate %
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={Number(form.gstRate || 0)}
                  onChange={(event) => setField("gstRate", Number(event.target.value))}
                />
                
              </label>
            </div>

            </section><section className="productStage" id="product-stage-5"><div className="sectionLabel">4. Stock & Purchase Cost</div>
            <div className="formGrid">
              <label data-invoice-field="openingStock">
                Opening Stock
                <input
                  type="number"
                  value={form.openingStock}
                  onChange={(event) => setField("openingStock", Number(event.target.value))}
                />
              </label>
              <label data-invoice-field="openingRate">
                Opening Rate
                <input
                  type="number"
                  step="0.01"
                  value={form.openingRate}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setForm((current) => ({
                      ...current,
                      openingRate: value,
                      ...(!edit && !current.averagePurchasePrice
                        ? { averagePurchasePrice: value }
                        : {}),
                      ...(!edit && !current.landedCost ? { landedCost: value } : {}),
                    }));
                  }}
                />
              </label>
              {admin && <>
                <label data-invoice-field="stockOpeningYear">Financial Year for Stock Opening
                  <select value={stockOpeningFY} onChange={event=>setStockOpeningFY(event.target.value)}>
                    {[...new Set([...stockYears,...Object.keys(form.openingStockByFY||{})])].sort().reverse().map(y=><option key={y} value={y}>{y}</option>)}
                  </select>
                  
                </label>
                <label data-invoice-field="fyOpeningQuantity">FY Opening Quantity
                  <input type="number" min="0" step="0.001"
                    value={form.openingStockByFY?.[stockOpeningFY]?.qty ?? (typeof form.openingStockByFY?.[stockOpeningFY]==='number' ? form.openingStockByFY[stockOpeningFY] : '')}
                    placeholder="Not set"
                    onChange={event=>setForm(prev=>{
                      const original=prev.openingStockByFY?.[stockOpeningFY];
                      const row=original&&typeof original==='object'?original:{qty:Number(original||0),rate:Number(prev.openingRate||0)};
                      return {...prev,openingStockByFY:{...(prev.openingStockByFY||{}),[stockOpeningFY]:{...row,qty:Number(event.target.value)}}};
                    })}/>
                </label>
                <label data-invoice-field="fyOpeningRate">FY Opening Rate
                  <input type="number" min="0" step="0.01"
                    value={form.openingStockByFY?.[stockOpeningFY]?.rate ?? ''}
                    placeholder="Not set"
                    onChange={event=>setForm(prev=>{
                      const original=prev.openingStockByFY?.[stockOpeningFY];
                      const row=original&&typeof original==='object'?original:{qty:Number(original||0)};
                      return {...prev,openingStockByFY:{...(prev.openingStockByFY||{}),[stockOpeningFY]:{...row,rate:Number(event.target.value)}}};
                    })}/>
                </label>
              </>}
              <label data-invoice-field="lastPurchasePrice">
                Last Purchase Price
                <input type="number" value={Number(form.lastPurchasePrice || 0)} readOnly />
              </label>
              <label data-invoice-field="averagePurchasePrice">
                Average Purchase Price
                <input
                  type="number"
                  value={Number(form.averagePurchasePrice || 0)}
                  readOnly={Boolean(edit)}
                  onChange={(event) =>
                    setField("averagePurchasePrice", Number(event.target.value))
                  }
                />
                
              </label>
              <label data-invoice-field="landedCost">
                Landed Cost
                <input
                  type="number"
                  step="0.01"
                  value={form.landedCost}
                  onChange={(event) => setField("landedCost", Number(event.target.value))}
                />
                
              </label>
              <label data-invoice-field="currentStock">
                Current Stock
                <input
                  type="number"
                  value={Number(
                    edit
                      ? Number(edit.currentStock ?? edit.openingStock ?? 0) +
                          (Number(form.openingStock || 0) - Number(edit.openingStock || 0))
                      : form.currentStock ?? form.openingStock ?? 0,
                  )}
                  readOnly
                />
                
              </label>
            </div>

            </section><section className="productStage" id="product-stage-6"><div className="sectionLabel">5. {admin ? "Selling & Profit" : "Selling"}</div>
            <div className="formGrid">
              <label data-invoice-field="mrp">
                MRP
                <input
                  type="number"
                  step="0.01"
                  value={form.mrp}
                  onChange={(event) => setField("mrp", Number(event.target.value))}
                />
              </label>
              <label data-invoice-field="salePrice">
                Default Sale Price
                <input
                  type="number"
                  step="0.01"
                  value={form.salePrice}
                  onChange={(event) => setField("salePrice", Number(event.target.value))}
                />
              </label>
              {admin && <label data-invoice-field="minimumProfitPct">
                Minimum Profit %
                <input
                  type="number"
                  value={form.minimumProfitPct}
                  onChange={(event) =>
                    setField("minimumProfitPct", Number(event.target.value))
                  }
                />
              </label>}
            </div>

            </section><section className="productStage" id="product-stage-7"><div className="sectionLabel">6. Product Images / Files</div>
            <div
              style={{
                border: "1px solid var(--border,#e5e7eb)",
                borderRadius: 10,
                padding: 12,
                marginBottom: 14,
                background: "var(--surface,#fff)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <div>
                  <strong>Multiple product images/files</strong>
                  <div className="tableSubText" style={{ marginTop: 3 }}>
                    JPG, JPEG, PNG, WEBP, AVIF, SVG or PDF • maximum 2 MB per file
                  </div>
                </div>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={productMediaBusy}
                  onClick={() => productMediaInput.current?.click()}
                >
                  <Upload size={15} /> Add Images / Files
                </button>
                <input
                  ref={productMediaInput}
                  hidden
                  type="file"
                  multiple
                  accept={PRODUCT_MEDIA_ACCEPT}
                  onChange={(event) => {
                    addProductFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>

              {(productMedia.length || pendingProductFiles.length) ? (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                  {productMedia.map((media) => (
                    <ProductMediaCard
                      key={media.fileId}
                      item={media}
                      disabled={productMediaBusy}
                      onRemove={() => removeSavedProductMedia(media)}
                    />
                  ))}
                  {pendingProductFiles.map((file, index) => (
                    <ProductMediaCard
                      key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                      item={{
                        file,
                        originalName: file.name,
                        mimeType: file.type,
                        size: file.size,
                      }}
                      disabled={productMediaBusy}
                      onRemove={() =>
                        setPendingProductFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))
                      }
                    />
                  ))}
                </div>
              ) : (
                <div style={{ marginTop: 12, padding: 16, textAlign: "center", border: "1px dashed #cbd5e1", borderRadius: 9, color: "#64748b", fontSize: 12 }}>
                  No product images/files added yet.
                </div>
              )}
            </div>

</section></div>
            <div className="formActions productEditorActions">
              {edit && (
                <button className="btn danger productDeleteBtn" type="button" onClick={() => del(edit, { closeEditor: true })}>
                  <Trash2 size={16} />
                  Delete Product
                </button>
              )}
              <div className="productEditorMainActions">
                <button className="btn ghost" onClick={closeEditor}>
                  Cancel
                </button>
                <button
                  className="btn primary"
                  disabled={
                    productMediaBusy ||
                    (!form.sku && bulkEditIndex===null) ||
                    !form.name ||
                    !form.category ||
                    !form.subCategory ||
                    !form.basicUnit ||
                    !form.warehouseId
                  }
                  onClick={save}
                >
                  {bulkEditIndex!==null?"Save Review":productMediaBusy ? "Uploading..." : edit ? "Update Product" : "Save Product"}
                </button>
              </div>
            </div>
    </section>
  </FormLayout>);
  if(show)return productEditor;

  return (
    <>
      {msg && <div className="resultBanner good">{msg}</div>}
      <input ref={bulkUploadInput} hidden type="file" accept=".xlsx,.xls,.csv" onChange={event=>previewProductFile(event.target.files?.[0])}/>
      {bulkReviewOpen && (
        <div className="modalOverlay">
          <section className="panel modalPanel extraWideModal" style={{ maxWidth: "96vw", width: "1500px", maxHeight: "94vh", overflow: "auto" }}>
            <div className="formTitle">
              <div>
                <h3><Upload size={19} /> Product Bulk Upload — Step {bulkStep} of 2</h3>

              </div>
              <button className="iconBtn" type="button" onClick={closeBulkReview}><X /></button>
            </div>

            {bulkError && <div className="resultBanner bad"><AlertTriangle size={16} />{bulkError}</div>}
            {bulkSummary && (
              <div className={`resultBanner ${bulkSummary.invalid ? "bad" : "good"}`}>
                <CheckCircle2 size={16} />
                {bulkSummary.inserted || 0} inserted • {bulkSummary.updated || 0} updated
                {bulkSummary.unchanged ? ` • ${bulkSummary.unchanged} unchanged` : ""}
                {bulkSummary.invalid ? ` • ${bulkSummary.invalid} need correction` : ""}
              </div>
            )}

            {bulkStep === 1 ? (
              <>
                <div className="sectionHeader" style={{ marginTop: 12 }}>
                  <div>
                    <h3>Step 1 — Quick Spreadsheet Preview</h3>
                    
                  </div>
                </div>

                <div className="panel" style={{ padding: 12, marginBottom: 12 }}>
                  <div className="formGrid" style={{ alignItems: "end" }}>
                    <label>
                      Apply Field To All Rows
                      <select value={bulkApplyField} onChange={(event) => { setBulkApplyField(event.target.value); setBulkApplyValue(""); }}>
                        <option value="">Select field</option>
                        {uploadQuickFields.filter((field) => !["sku", "name"].includes(field.key)).map((field) => (
                          <option key={field.key} value={field.key}>{field.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Value
                      {bulkApplyField === "warehouseId" ? (
                        <select value={bulkApplyValue} onChange={(event) => setBulkApplyValue(event.target.value)}>
                          <option value="">Select Warehouse</option>
                          {warehouses.map((warehouse) => <option key={warehouse._id} value={warehouse._id}>{warehouse.title || warehouse.reference || warehouse.name || "Warehouse"}</option>)}
                        </select>
                      ) : bulkApplyField === "status" ? (
                        <select value={bulkApplyValue} onChange={(event) => setBulkApplyValue(event.target.value)}>
                          <option value="">Select Status</option><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option>
                        </select>
                      ) : (
                        <input value={bulkApplyValue} onChange={(event) => setBulkApplyValue(event.target.value)} placeholder="Value for every uploaded product" />
                      )}
                    </label>
                    <button className="btn ghost" type="button" disabled={!bulkApplyField} onClick={applyBulkValueToAll}>Apply To All</button>
                  </div>
                </div>

                <div className="tableWrap" style={{ maxHeight: "58vh", overflow: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th style={{ position: "sticky", left: 0, zIndex: 3, background: "var(--panel,#fff)" }}>#</th>
                        {uploadQuickFields.map((field) => <th key={field.key} style={{ minWidth: field.key === "name" ? 220 : 135 }}>{field.label}</th>)}
                        <th>Review</th>
                        <th>Remove</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkRows.map((row, index) => (
                        <tr key={row._clientKey || index}>
                          <td style={{ position: "sticky", left: 0, zIndex: 2, background: "var(--panel,#fff)" }}>{index + 1}</td>
                          {uploadQuickFields.map((field) => (
                            <td key={field.key}>
                              {field.key === "warehouseId" ? (
                                <select value={row.warehouseId || ""} onChange={(event) => updateBulkRow(index, field.key, event.target.value)}>
                                  <option value="">—</option>
                                  {row.warehouseId && !warehouses.some((warehouse) => String(warehouse._id) === String(row.warehouseId)) && <option value={row.warehouseId}>{row.warehouseId}</option>}
                                  {warehouses.map((warehouse) => <option key={warehouse._id} value={warehouse._id}>{warehouse.title || warehouse.reference || warehouse.name || "Warehouse"}</option>)}
                                </select>
                              ) : field.key === "status" ? (
                                <select value={row.status || "ACTIVE"} onChange={(event) => updateBulkRow(index, field.key, event.target.value)}>
                                  <option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option>
                                </select>
                              ) : (
                                <input
                                  type={field.type === "number" ? "number" : "text"}
                                  value={row[field.key] ?? ""}
                                  onChange={(event) => updateBulkRow(index, field.key, field.type === "number" && event.target.value !== "" ? Number(event.target.value) : event.target.value)}
                                />
                              )}
                            </td>
                          ))}
                          <td>
                            <StatusBadge status={(row._issues?.length || row.error) ? "Incomplete — can continue" : "Ready"} />
                            {(row._issues?.length > 0 || row.error) && <small className="tableSubText">{row.error || row._issues?.join(" • ")}</small>}
                          </td>
                          <td><button className="iconBtn" type="button" onClick={() => removeBulkRow(index)} title="Remove from this import"><Trash2 size={15} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="formActions" style={{ marginTop: 14 }}>
                  <button className="btn ghost" type="button" onClick={closeBulkReview}>Cancel</button>
                  <button className="btn primary" type="button" disabled={!bulkRows.length} onClick={() => setBulkStep(2)}>
                    Continue To Full Product Forms ({bulkRows.length})
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="sectionHeader" style={{ marginTop: 12 }}>
                  <div>
                    <h3>Step 2 — Full Product Form Review</h3>
                    
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>


                  </div>
                </div>

                <div className="tableWrap"><table><thead><tr><th>Product Name</th><th>Category</th><th>Sub Category</th><th>HSN</th><th>Review</th></tr></thead><tbody>{bulkRows.map((row,index)=><tr key={row._clientKey}><td>{row.name||"Unnamed Product"}</td><td>{row.category}</td><td>{row.subCategory}</td><td>{row.hsnCode}</td><td><button type="button" className="btn ghost" onClick={()=>{setBulkEditIndex(index);setEdit(null);setForm({...blank,...row});setSkuManual(Boolean(row.sku));skuManualRef.current=Boolean(row.sku);setBarcodeManual(Boolean(row.barcode));barcodeManualRef.current=Boolean(row.barcode);setPendingProductFiles([]);setProductMedia([]);setMsg(row.error||"");setHsnMsg("");setHsnSuggestions([]);setHsnSuggestOpen(false);setShow(true);}}>Open Product Form</button> <button type="button" className="iconBtn" onClick={()=>removeBulkRow(index)}><Trash2 size={15}/></button>{row.error&&<small>{row.error}</small>}</td></tr>)}</tbody></table></div>
                <div className="formActions" style={{ marginTop: 14, position: "sticky", bottom: 0, background: "var(--panel,#fff)", paddingTop: 10 }}>
                  <button className="btn ghost" type="button" disabled={bulkBusy} onClick={() => setBulkStep(1)}>Back To Quick Preview</button>
                  <button className="btn primary" type="button" disabled={bulkBusy || !bulkRows.length} onClick={commitBulkProducts}>
                    {bulkBusy ? "Importing..." : `Final Import (${bulkRows.length} Product${bulkRows.length === 1 ? "" : "s"})`}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}


      <section className="panel">
        <div className="masterActionRow masterCompactActions">
          <div className="searchBox">
            <Search />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              onKeyDown={(event) =>
                event.key === "Enter" && !productListBusy && (setSelected([]), load())
              }
              placeholder="Search SKU, product, category, subcategory, HSN or barcode..."
            />
          </div>
          <BulkTools inline endpoint="/products" fields={visibleBulkFields} selectedIds={selected} onClear={()=>setSelected([])} onDone={()=>load()} allowEdit={false} onTemplate={downloadProductTemplate} onUpload={()=>bulkUploadInput.current?.click()} uploadBusy={bulkBusy} onAdd={()=>open(null)} actions={({canDownload})=><>{canDownload&&<button className="btn ghost" disabled={productListDownloading} onClick={downloadProductListExcel}><Download size={15}/>Download List</button>}<button className="btn ghost" disabled={productListBusy} onClick={()=>load()}><RefreshCw size={15}/>Refresh</button></>}/>
          <div className="recordCount">{productListBusy?'Loading...':`${rows.length} products / ${subcategoryCount} subcategories`}</div>
        </div>

        <ProductSubcategoryGroups
          selectedIds={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          expanded={expandedGroups}
          onExpandedChange={setExpandedGroups}
          query={appliedQuery}
          busy={productListBusy}
          columns={[
            { key: "name", label: "Product", render: (row) => <EditMasterLink onClick={() => open(row)}>{row.name || "—"}</EditMasterLink> },
            {
              key: "category",
              label: "Category",
              render: (row) => (
                <>
                  <strong>{row.category || "—"}</strong>
                  <small className="tableSubText">{row.subCategory || ""}</small>
                </>
              ),
            },
            {
              key: "hsn",
              label: "HSN / GST",
              render: (row) => (
                <div className="productHsnCell">
                  <strong>{row.hsnCode || "—"}</strong>
                  {row.hsnCode && <span>{Number(row.gstRate || 0)}%</span>}
                </div>
              ),
            },
            {
              key: "barcode",
              label: "Barcode / GTIN",
              render: (row) => <MiniBarcode value={row.barcode} />,
            },
            {
              key: "pack",
              label: "Pack",
              render: (row) => {
                const basicCode = String(row.basicUnit || row.unit || "").toUpperCase();
                const packCode = String(row.packingUnit || "").toUpperCase();
                const basicUnit = unitByCode.get(basicCode);
                const packUnit = unitByCode.get(packCode);
                return <span className="masterInlineLinks">
                  {row.packingUnit && <>{row.qtyInBag || 1}{" "}</>}
                  <EditMasterLink to="/dms/units" id={basicUnit?._id} resource="unit">{basicUnit?.name || row.basicUnit || row.unit || "—"}</EditMasterLink>
                  {row.packingUnit && <> / <EditMasterLink to="/dms/units" id={packUnit?._id} resource="unit">{packUnit?.name || unitNameByCode.get(packCode) || row.packingUnit}</EditMasterLink></>}
                </span>;
              },
            },
            {
              key: "stock",
              label: "Stock",
              render: (row) =>
                `${Number(row.currentStock ?? row.openingStock ?? 0).toLocaleString("en-IN")} ${row.basicUnit || row.unit}`,
            },
            {
              key: "avg",
              label: "Avg Purchase",
              render: (row) => `₹${Number(row.averagePurchasePrice || 0).toFixed(2)}`,
            },
            {
              key: "landedCost",
              label: "Landed",
              render: (row) => `₹${Number(row.landedCost || 0).toFixed(2)}`,
            },
            {
              key: "mrp",
              label: "MRP",
              render: (row) => `₹${Number(row.mrp || 0).toFixed(2)}`,
            },
            ...(admin ? [{
              key: "profit",
              label: "Profit Health",
              render: (row) => (
                <StatusBadge
                  value={`${row.pricing?.color || "BLUE"} ${Number(
                    row.pricing?.profitPct || 0,
                  ).toFixed(1)}%`}
                />
              ),
            }] : []),
          ]}
          rows={rows}
        />


      </section>
    </>
  );
}
