// Run after npm run build with a local headless Chrome listening on port 9225:
// node test/frontendPerformance.browser.mjs [optional-baseline-dist]
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectChrome } from "./helpers/chrome.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const frames = `new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`;
const results = [];

async function serve(directory) {
  const server = createServer(async (request, response) => {
    try {
      let file = path.resolve(directory, "." + new URL(request.url, "http://localhost").pathname);
      if (!file.startsWith(path.resolve(directory) + path.sep) && file !== path.resolve(directory)) throw new Error("Invalid path");
      if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
      const extension = path.extname(file);
      response.setHeader("Content-Type", ({ ".js": "text/javascript", ".css": "text/css", ".html": "text/html" })[extension] || "application/octet-stream");
      response.end(await readFile(file));
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

async function check(directory, label) {
  const { server, url } = await serve(directory);
  const browser = await connectChrome(Number(process.env.CHROME_DEBUG_PORT || 9225));
  try {
    await browser.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await browser.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: `
      sessionStorage.setItem('rupioo_token', 'performance-test');
      sessionStorage.setItem('rupioo_user', JSON.stringify({role:'MASTER',name:'Performance Test',tenantKey:'PERFORMANCE',id:'test',apps:['master']}));
      const rows = Array.from({length:500}, (_,i)=>({_id:String(i),code:String(1000+i),description:'Performance product '+i,gstRate:18,cessRate:0,status:'ACTIVE'}));
      window.fetch = async () => new Response(JSON.stringify({items:rows,meta:{page:1,pages:1,total:rows.length}}), {headers:{'Content-Type':'application/json'}});
      window.__work = {tableScans:0,fullRowScans:0,displayWrites:0};
      const queryAll = Element.prototype.querySelectorAll;
      Element.prototype.querySelectorAll = function(selector) {
        if (selector === 'table') window.__work.tableScans++;
        if (selector === ':scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr') window.__work.fullRowScans++;
        return queryAll.call(this, selector);
      };
      Object.defineProperty(CSSStyleDeclaration.prototype,'display',{configurable:true,get(){return this.getPropertyValue('display');},set(value){window.__work.displayWrites++;this.setProperty('display',value);}});
    ` });
    await browser.send("Page.navigate", { url: `${url}/#/master/hsn` });
    await browser.until(`document.querySelectorAll('.smartDataTable tbody tr').length === 500 && !!document.querySelector('.v2ColumnTrigger')`);
    await browser.evaluate(frames);

    const initial = await browser.evaluate(`({scripts:performance.getEntriesByType('resource').filter(r=>r.initiatorType==='script'||r.name.endsWith('.js')).reduce((sum,r)=>sum+r.decodedBodySize,0), ...window.__work})`);
    await browser.evaluate(`document.querySelector('.v2ColumnTrigger').click()`);
    await browser.until(`!!document.querySelector('.v2ColumnOptions input')`);
    await browser.evaluate(`document.querySelectorAll('.v2ColumnOptions input')[2].click()`);
    await browser.evaluate(frames);
    assert.equal(await browser.evaluate(`document.querySelector('.smartDataTable tbody tr').children[2].style.display`), "none", `${label}: column hides`);

    await browser.evaluate(`window.__work={tableScans:0,fullRowScans:0,displayWrites:0};window.__start=performance.now();`);
    // Mimic ordinary form/status updates outside the table, one commit per frame.
    await browser.evaluate(`(async()=>{const host=document.querySelector('.content');const status=document.createElement('div');host.prepend(status);for(let i=0;i<20;i++){status.textContent='Draft '+i;await new Promise(requestAnimationFrame);}status.remove();})()`);
    await browser.evaluate(frames);
    const unrelated = await browser.evaluate(`({...window.__work,elapsed:performance.now()-window.__start})`);
    if (label === "optimized") {
      assert.equal(unrelated.fullRowScans, 0, "ordinary UI updates do not revisit table rows");
      assert.equal(unrelated.displayWrites, 0, "ordinary UI updates do not rewrite cell styles");
    }

    await browser.send("Performance.enable");
    await browser.evaluate(`document.querySelector('.animatedAiButton').getAnimations({subtree:true}).forEach(animation=>animation.currentTime=2850)`);
    const beforeAnimation = await browser.send("Performance.getMetrics");
    await browser.evaluate(`new Promise(resolve=>setTimeout(resolve,750))`);
    const afterAnimation = await browser.send("Performance.getMetrics");
    const metric = (report, name) => report.metrics.find(item => item.name === name)?.value || 0;
    const animationLayouts = metric(afterAnimation, "LayoutCount") - metric(beforeAnimation, "LayoutCount");
    if (label === "optimized") assert.equal(animationLayouts, 0, "shine animation does not run layout on every frame");

    await browser.evaluate(`window.__work={tableScans:0,fullRowScans:0,displayWrites:0};const table=document.querySelector('.smartDataTable');const row=table.tBodies[0].rows[0].cloneNode(true);for(const cell of row.children)cell.style.display='';row.dataset.performanceAdded='true';table.tBodies[0].append(row);`);
    await browser.evaluate(frames);
    assert.equal(await browser.evaluate(`document.querySelector('[data-performance-added]').children[2].style.display`), "none", `${label}: new rows inherit hidden columns`);
    const addedRow = await browser.evaluate(`({...window.__work})`);
    if (label === "optimized") assert.equal(addedRow.fullRowScans, 0, "one new row does not revisit existing rows");

    await browser.evaluate(`document.querySelector('[aria-label="Close column studio"]').click();document.querySelector('[data-performance-added]').remove()`);
    await browser.evaluate(frames);
    await browser.send("Page.captureScreenshot", { format: "png" }).then(async result => {
      await mkdir(path.join(root, "tmp/performance"), { recursive: true });
      await writeFile(path.join(root, `tmp/performance/${label}.png`), Buffer.from(result.data, "base64"));
    });

    await browser.evaluate(`document.documentElement.dataset.reloading='true';location.reload()`);
    await browser.until(`!!document.documentElement && !document.documentElement.dataset.reloading && document.querySelectorAll('.smartDataTable tbody tr').length === 500 && document.querySelectorAll('.v2ColumnTrigger').length === 1 && document.querySelector('.smartDataTable tbody tr').children[2].style.display==='none'`);
    assert.equal(await browser.evaluate(`document.querySelectorAll('.v2ColumnTrigger').length`), 1, `${label}: preferences restore without duplicate controls`);
    await browser.evaluate(`document.querySelector('.v2ColumnTrigger').click()`);
    await browser.until(`!!document.querySelector('.v2ColumnActions')`);
    await browser.evaluate(`document.querySelector('.v2ColumnActions button').click()`);
    await browser.evaluate(frames);
    assert.equal(await browser.evaluate(`document.querySelector('.smartDataTable tbody tr').children[2].style.display`), "", `${label}: all columns can be restored`);
    await browser.evaluate(`document.querySelector('[aria-label="Close column studio"]').click();location.hash='#/master/units'`);
    await browser.until(`!!document.querySelector('.smartDataTable') && document.querySelector('.smartDataTable thead').textContent.includes('Unit Name')`);
    await browser.evaluate(frames);
    const navigationControls = await browser.evaluate(`document.querySelectorAll('.v2ColumnTrigger').length`);
    if (label === "optimized") assert.equal(navigationControls, 1, "navigation cleans up old controls");
    if (label === "optimized") {
      await browser.evaluate(`document.querySelector('.smartDataTable tbody input[type="checkbox"]').click()`);
      await browser.evaluate(frames);
      assert.equal(await browser.evaluate(`document.querySelectorAll('.selectedRow').length`), 1, "row selection still updates");
      await browser.evaluate(`document.querySelector('[aria-label="Select all rows"]').click()`);
      await browser.evaluate(frames);
      assert.equal(await browser.evaluate(`document.querySelectorAll('.selectedRow').length`), 500, "select all still updates every row");

      await browser.evaluate(`const fixture=document.createElement('section');fixture.id='table-fixture';fixture.innerHTML='<table><thead><tr><th>One</th><th>Two</th><th>Three</th></tr></thead><tbody><tr><td>A</td><td>B</td><td>C</td></tr><tr><td colspan="3">Summary</td></tr></tbody></table>';document.querySelector('.content').append(fixture);`);
      await browser.until(`document.querySelectorAll('.v2ColumnTrigger').length===2`);
      await browser.evaluate(`document.querySelector('#table-fixture .v2ColumnTrigger').click()`);
      await browser.until(`document.querySelectorAll('.v2ColumnOptions input').length===3`);
      await browser.evaluate(`document.querySelectorAll('.v2ColumnOptions input')[1].click()`);
      await browser.evaluate(frames);
      assert.equal(await browser.evaluate(`document.querySelector('#table-fixture tbody tr').children[1].style.display`), "none", "dynamically added tables support columns");
      assert.equal(await browser.evaluate(`document.querySelector('#table-fixture [colspan]').style.display`), "", "merged summary cells remain visible");
      await browser.evaluate(`document.querySelector('[aria-label="Close column studio"]').click();document.querySelector('#table-fixture th:last-child').textContent='Updated header';`);
      await browser.until(`document.querySelectorAll('#table-fixture .v2ColumnTrigger').length===1`);
      await browser.evaluate(frames);
      assert.equal(await browser.evaluate(`document.querySelectorAll('#table-fixture .v2ColumnTrigger').length`), 1, "header changes replace their toolbar");
      await browser.evaluate(`document.querySelector('#table-fixture').remove()`);
      await browser.evaluate(frames);
      assert.equal(await browser.evaluate(`document.querySelectorAll('.v2ColumnTrigger').length`), 1, "removed tables release controls");
    }
    assert.equal(browser.exceptions.length, 0, `${label}: no browser exceptions: ${JSON.stringify(browser.exceptions)}`);
    results.push({ label, initial, unrelated, addedRow, animationLayouts, navigationControls });
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

if (process.argv[2]) await check(path.resolve(process.argv[2]), "baseline");
await check(path.join(root, "dist"), "optimized");
console.log(JSON.stringify(results, null, 2));
