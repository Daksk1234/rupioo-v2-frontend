import {assertGstinMatch} from "./customerGstin.js";
const digits = value => String(value || "").replace(/\D/g, "");
const geoValue = value => value == null || value === "" ? "" : String(value);
const gstTypeFromApi = value => {
  const type = String(value || "").toUpperCase();
  return type.includes("COMPOS") ? "COMPOSITION" : type.includes("UNREG") ? "UNREGISTERED" : type.includes("REGULAR") ? "REGULAR" : "UNKNOWN";
};
export const normalizeCustomerGstin = value => String(value || "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0,15);
export const customerFillFields = [
  {key:"gstin",label:"GSTIN"},
  {key:"legalName",label:"Customer / Business Name"},
  {key:"partyType",label:"Party Type",options:["DEBITOR","CREDITOR","ECOMMERCE"]},
  {key:"registrationType",label:"GST Type",options:["UNKNOWN","REGULAR","UNREGISTERED","COMPOSITION"]},
  {key:"businessType",label:"Business Type"}, {key:"firmType",label:"Firm Type"},
  {key:"pan",label:"Company PAN"}, {key:"email",label:"Email"},
  {key:"dealsInProducts",label:"Deals in Products"}, {key:"annualTurnover",label:"Annual Turnover",type:"number"},
  {key:"companyContactNumber",label:"Contact Number"}, {key:"shopSize",label:"Shop Size"},
  {key:"pincode",label:"Pincode"}, {key:"address",label:"Business Address"}, {key:"address2",label:"Additional Address"},
  {key:"salespersonId",label:"Assigned Sales Person"},
  {key:"bankDetails.ifsc",label:"IFSC Code (first bank account)"},
  {key:"bankDetails.accountNumber",label:"Account Number (first bank account)"},
  {key:"bankDetails.accountName",label:"Account Name (first bank account)"},
  {key:"ownerName",label:"Owner Name"}, {key:"ownerMobile",label:"Owner Mobile"},
  {key:"ownerPincode",label:"Owner Pincode"}, {key:"ownerAddress",label:"Owner Address"},
  {key:"paymentType",label:"Payment Type",options:["CASH","CREDIT"]},
  {key:"creditDays",label:"Credit Period (Days)",type:"number"},
  {key:"creditLimit",label:"Credit Limit",type:"number"}, {key:"graceDays",label:"Grace Days",type:"number"},
  {key:"gradeCode",label:"Customer Grade"}, {key:"password",label:"Customer Password",type:"password"},
  {key:"openingBalance",label:"Opening Balance",type:"number"},
  {key:"openingBalanceType",label:"Balance Type",options:["DR","CR"]},
  {key:"financialYear",label:"Opening Financial Year"},
];

export function customerFillValue(key, rawValue, {grades = [], salesUsers = []} = {}) {
  const field = customerFillFields.find(item => item.key === key);
  if (!field) throw new Error("Select a field from the Create Customer form.");
  let value = String(rawValue ?? "");
  if (field.type === "number") {
    if (!value.trim() || !Number.isFinite(Number(value))) throw new Error(`Enter a valid number for ${field.label}.`);
    return Number(value);
  }
  if (field.options) {
    value = value.trim().toUpperCase();
    if (!field.options.includes(value)) throw new Error(`${field.label} must be ${field.options.join(", ")}.`);
  }
  if (key === "gstin") {
    value = normalizeCustomerGstin(value);
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) throw new Error("Enter a valid 15-character GSTIN.");
  }
  if (["pincode","ownerPincode"].includes(key)) {
    value = digits(value);
    if (value.length !== 6) throw new Error("Pincode must contain six digits.");
  }
  if (key === "ownerAadhaar") {
    value = digits(value);
    if (value.length !== 12) throw new Error("Aadhaar must contain twelve digits.");
  }
  if (["pan","ownerPan","bankDetails.ifsc"].includes(key)) value = value.trim().toUpperCase();
  if (key === "bankDetails.ifsc" && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(value)) throw new Error("Enter a valid 11-character IFSC code.");
  if (key === "gradeCode") {
    const grade = grades.find(item => [item.code,item.name].some(text => String(text || "").toUpperCase() === value.trim().toUpperCase()));
    if (!grade) throw new Error("Enter an existing customer grade code or name.");
    value = grade.code;
  }
  if (key === "salespersonId") {
    const matches = salesUsers.filter(item => [item._id,item.name].some(text => String(text || "").toLowerCase() === value.trim().toLowerCase()));
    if (matches.length !== 1) throw new Error("Enter a unique salesperson name or ID.");
    value = String(matches[0]._id);
  }
  return value;
}

export function applyCustomerFill(row, key, value, {grades = [], bankFields = {}} = {}) {
  if (!customerFillFields.some(field => field.key === key)) throw new Error("Unknown customer form field.");
  const next = {...row};
  delete next._serverError;
  if (key.startsWith("bankDetails.")) {
    const parsed = Array.isArray(row.bankDetails) ? row.bankDetails : (() => {try {return JSON.parse(row.bankDetails || "[]");} catch {return [];}})();
    const banks = Array.isArray(parsed) ? parsed : [];
    next.bankDetails = [{...(banks[0] || {}),...bankFields,[key.split(".")[1]]:value},...banks.slice(1)];
  } else next[key] = value;
  if (key === "legalName") next.tradeName = value;
  if (key === "gstin") {next.gstApiVerified = false; delete next._gstLookupDone;}
  if (key === "gradeCode") next.gradeDiscountPct = Number(grades.find(grade => grade.code === value)?.discountPct || 0);
  if (["creditDays","creditLimit","graceDays"].includes(key)) next.paymentType = "CREDIT";
  if (String(next.partyType).toUpperCase() === "CREDITOR") next.salespersonId = "";
  return next;
}
export function customerFormFromGst(f, r, gstin) {
  const selectedGstin = assertGstinMatch(gstin || f.gstin, r.gstin);
  // A freshly saved provider snapshot replaces old public GST details,
  // including fields the provider has now cleared. Keep local commercial data.
  if (r.registrySaved === true) f = {...f,...Object.fromEntries([
    "legalName","tradeName","ownerName","pan","businessType","firmType","gstStatus","gstRange","eInvoiceStatus","filingFrequency",
    "address","address2","pincode","area","city","district","state",
  ].map(key => [key, ""])),registrationType:"UNKNOWN"};
  const principal = r.principalAddressRaw || {};
  const additional = r.additionalAddressRaw || {};
  const p = digits(principal.pncd || f.pincode).slice(0,6);
  return {
        ...f,
        gstin: selectedGstin,
        gstApiVerified: r.source === "GLOBAL_CUSTOMER_REGISTRY" ? r.verified === true : true,
        partyType: r.partyType || f.partyType,
        pan: r.pan || f.pan || "",
        ownerName: r.ownerName || r.legalName || f.ownerName,
        tradeName: r.businessName || r.tradeName || f.tradeName,
        legalName:
          r.businessName ||
          r.tradeName ||
          r.legalName ||
          f.legalName,
        registrationType: r.taxpayerType ? gstTypeFromApi(r.taxpayerType) : f.registrationType,
        businessType:
          r.businessType ||
          (Array.isArray(r.natureOfBusiness)
            ? r.natureOfBusiness.join(", ")
            : f.businessType),
        firmType: r.constitution || f.firmType,
        gstStatus: r.status || f.gstStatus,
        gstRange: r.jurisdictionCentre || f.gstRange,
        eInvoiceStatus: r.eInvoiceStatus || f.eInvoiceStatus,
        filingFrequency: r.filingFrequency == null ? f.filingFrequency : String(r.filingFrequency),
        address: r.principalAddress || f.address,
        address2: r.additionalAddress || f.address2,
        pincode: p || f.pincode,
        area: principal.locality || f.area,
        city: principal.loc || f.city,
        district: principal.dst || f.district,
        state: principal.stcd || f.state,
        businessLatitude: geoValue(
          r.businessLatitude ??
            r.principalGeo?.latitude ??
            principal.lt ??
            principal.lat ??
            principal.latitude,
        ),
        businessLongitude: geoValue(
          r.businessLongitude ??
            r.principalGeo?.longitude ??
            principal.lg ??
            principal.lng ??
            principal.lon ??
            principal.longitude,
        ),
        additionalLatitude: geoValue(
          r.additionalLatitude ??
            r.additionalGeo?.latitude ??
            additional.lt ??
            additional.lat ??
            additional.latitude,
        ),
        additionalLongitude: geoValue(
          r.additionalLongitude ??
            r.additionalGeo?.longitude ??
            additional.lg ??
            additional.lng ??
            additional.lon ??
            additional.longitude,
        ),
        additionalPincode: digits(additional.pncd).slice(0, 6),
        additionalArea: additional.locality || "",
        additionalCity: additional.loc || "",
        additionalDistrict: additional.dst || "",
        additionalState: additional.stcd || "",
      
  };
}
