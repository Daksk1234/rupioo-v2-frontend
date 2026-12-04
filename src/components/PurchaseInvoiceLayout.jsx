import React from "react";
import FormLayout from "./FormLayout.jsx";
import {getUser} from "../lib/api.js";
import {PURCHASE_LAYOUT_GROUPS, purchaseLayoutStorageKey} from "../lib/purchaseInvoiceLayout.js";
export default function PurchaseInvoiceLayout({children}) {
  return <FormLayout formId="purchase-invoice" title="Purchase Invoice" groups={PURCHASE_LAYOUT_GROUPS} legacyKey={purchaseLayoutStorageKey(getUser())}>{children}</FormLayout>;
}
