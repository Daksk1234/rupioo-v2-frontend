export const roleId = value => String(value?._id || value || "");

export function hierarchyError(rows) {
  if (!rows.length) return "Select at least one role.";
  const codes = rows.map(role => String(role.code || "").toUpperCase());
  if (codes.includes("CUSTOMER")) return "Customers are not department roles. Remove CUSTOMER from the hierarchy.";
  const salesperson = codes.indexOf("SALES_PERSON");
  if (salesperson >= 0 && salesperson !== rows.length - 1) return "SALES_PERSON must be the last department role.";
  return "";
}

export function moveRoleToRank(rows, id, rank) {
  const next = [...rows], index = next.findIndex(role => roleId(role) === id);
  if (index < 0 || rank < 1 || rank > next.length) return next;
  const [role] = next.splice(index, 1);
  next.splice(rank - 1, 0, role);
  return next;
}
