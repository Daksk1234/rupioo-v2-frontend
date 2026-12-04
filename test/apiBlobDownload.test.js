import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
});
after(() => server.close());
const { apiBlob } = await server.ssrLoadModule("/src/lib/api.js");

function mockSession(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: key => ({ rupioo_token: "test-token", rupioo_tenant_id: "test-company" })[key] || null },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "sessionStorage", descriptor);
    else delete globalThis.sessionStorage;
  });
}

test("customer Excel downloads send parsable JSON IDs and keep session headers", async t => {
  mockSession(t);
  const body = { ids: ["GC-1", "GC-2"], includeAssigned: false };
  const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const request = new Request(url, options);
    assert.equal(new URL(url).pathname.endsWith("/customers/assignment-list.xlsx"), true);
    assert.equal(request.method, "POST");
    assert.equal(request.headers.get("content-type"), "application/json");
    assert.equal(request.headers.get("authorization"), "Bearer test-token");
    assert.equal(request.headers.get("x-tenant-id"), "test-company");
    assert.deepEqual(await request.json(), body);
    return new Response(bytes, { headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="unassigned-customers.xlsx"',
    } });
  });
  const result = await apiBlob("/customers/assignment-list.xlsx", { method: "POST", body: JSON.stringify(body) });
  assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()), bytes);
  assert.match(result.contentType, /spreadsheetml/);
  assert.match(result.disposition, /unassigned-customers\.xlsx/);
});

test("download requests preserve explicit content types", async t => {
  mockSession(t);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const request = new Request(url, options);
    assert.equal(request.headers.get("content-type"), "text/plain");
    assert.equal(await request.text(), "plain text");
    return new Response("file");
  });
  await apiBlob("/export", { method: "POST", body: "plain text", headers: { "Content-Type": "text/plain" } });
});

test("multipart and GET downloads do not get a JSON content type", async t => {
  mockSession(t);
  const form = new FormData();
  form.append("ids", "GC-1");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const request = new Request(url, options);
    if (request.method === "POST") {
      assert.match(request.headers.get("content-type"), /^multipart\/form-data; boundary=/);
      assert.equal((await request.formData()).get("ids"), "GC-1");
    } else assert.equal(request.headers.get("content-type"), null);
    return new Response("file");
  });
  await apiBlob("/export", { method: "POST", body: form });
  await apiBlob("/export");
});
