const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const normalize = value => String(value || "").trim().toUpperCase();

export function assertGstinMatch(requested, returned) {
  const expected = normalize(requested), actual = normalize(returned);
  if (actual && expected && actual !== expected) throw new Error(`GST details returned for ${actual} instead of ${expected}. The selected GSTIN was kept unchanged. Please fetch again.`);
  return expected || actual;
}

export function customerGstin(customer = {}, global = customer.global || {}) {
  const source = customer.migration?.sourceData || {};
  const sourceValues = Object.entries(source).filter(([key]) => ["gstin","gstno","gstnumber","customergstin"].includes(key.toLowerCase().replace(/[^a-z0-9]/g,""))).map(([,value]) => value);
  for (const raw of [customer.gstin,customer.gstNumber,customer.gstinSnapshot,customer.displayIdentifier,...sourceValues]) {
    const value = normalize(raw);
    if (GSTIN_RE.test(value)) return value;
  }
  const registrations = (global.gstins || []).filter(row => GSTIN_RE.test(normalize(row.value)));
  return registrations.length === 1 ? normalize(registrations[0].value) : "";
}

export function customerGstRecord(customer, global = customer.global || {}) {
  const value = customerGstin(customer, global);
  return (global.gstins || []).find(row => normalize(row.value) === value) || {value};
}
