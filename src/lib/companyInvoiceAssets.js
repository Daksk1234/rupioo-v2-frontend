export function profileEditPayload(form) {
  const {logoFileId,signatureFileId,...editable} = form;
  return editable;
}

export function withInvoiceAsset(company,field,saved) {
  return {...company,[field]:saved[field] || ""};
}
