import React from 'react';
import {INVOICE_CHARGE_OPTIONS} from '../lib/invoiceChargeOptions.js';

export default function InvoiceChargeOptions({value, onChange}) {
  return <div className="invoiceChargeOptions" role="group" aria-label="Charges choices">
    {INVOICE_CHARGE_OPTIONS.map(([key, label]) => <label key={key}>
      <input type="checkbox" checked={value[key] === true} onChange={event => onChange({...value, [key]: event.target.checked})}/>
      <span>{label}</span>
    </label>)}
  </div>;
}
