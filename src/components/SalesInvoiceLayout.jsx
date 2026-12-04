import React from "react";
import FormLayout from "./FormLayout.jsx";
import {getUser} from "../lib/api.js";
import {LAYOUT_GROUPS, layoutStorageKey} from "../lib/salesInvoiceLayout.js";
export default function SalesInvoiceLayout({children}) {
  return <FormLayout formId="sales-invoice" title="Sales Invoice" groups={LAYOUT_GROUPS} legacyKey={layoutStorageKey(getUser())}>{children}</FormLayout>;
}
