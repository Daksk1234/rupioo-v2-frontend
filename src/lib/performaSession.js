// Intentionally memory-only: no password or unlock token in browser storage.
let grant = null;
export function setPerformaGrant(accessToken, expiresAt, loginToken) {
  grant = { accessToken, expiresAt: Date.parse(expiresAt), loginToken };
}
export function getPerformaGrant(loginToken) {
  return grant && grant.loginToken === loginToken && grant.expiresAt > Date.now() ? grant.accessToken : "";
}
export function clearPerformaGrant(notify = false) {
  const old = grant;
  grant = null;
  if (notify && typeof window !== "undefined") window.dispatchEvent(new Event("performa:locked"));
  return old;
}
