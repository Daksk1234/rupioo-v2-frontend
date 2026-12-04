export function productEditorAccess(user, path) {
  const mode=path==="/dms/products/create"?"create":/^\/dms\/products\/[^/]+\/edit$/.test(path)?"edit":null;
  if(!mode)return null;
  const access=user?.pageAccess?.["/dms/products"];
  return access?.view===true&&access[mode]!==false;
}
