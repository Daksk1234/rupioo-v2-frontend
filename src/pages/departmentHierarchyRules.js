export const roleId = value => String(value?._id || value || "");

export function hierarchyError(rows, allRoles = rows) {
  if (!rows.length) return "Select at least one role.";
  const codes = rows.map(role => String(role.code || "").toUpperCase());
  const salesperson = codes.indexOf("SALES_PERSON"), customer = codes.indexOf("CUSTOMER"), manager = codes.indexOf("SALES_MANAGER");
  const exists = code => allRoles.some(role => role.code === code && String(role.status || "ACTIVE").toUpperCase() === "ACTIVE");
  if (customer >= 0 && salesperson < 0) return "CUSTOMER requires SALES_PERSON in the same department.";
  if (salesperson >= 0 && exists("CUSTOMER") && customer < 0) return "Include CUSTOMER with SALES_PERSON.";
  if (salesperson >= 0 && exists("SALES_MANAGER") && manager < 0) return "Include SALES_MANAGER above SALES_PERSON.";
  if (customer >= 0 && customer !== salesperson + 1) return "CUSTOMER must remain immediately below SALES_PERSON.";
  if (manager >= 0 && salesperson >= 0 && manager >= salesperson) return "SALES_MANAGER must remain above SALES_PERSON.";
  return "";
}

export function moveRoleToRank(rows, id, rank) {
  const next = [...rows], index = next.findIndex(role => roleId(role) === id);
  if (index < 0 || rank < 1 || rank > next.length) return next;
  const [role] = next.splice(index, 1);
  if (role.code === "SALES_PERSON" && next[index]?.code === "CUSTOMER") {
    const [customer] = next.splice(index, 1);
    next.splice(Math.min(rank - 1, next.length), 0, role, customer);
  } else next.splice(rank - 1, 0, role);
  return next;
}
