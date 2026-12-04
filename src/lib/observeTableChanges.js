// Watch table structure, not every text change in the workspace. Batch React's
// mutation bursts into one frame, and keep body updates local to the added rows.
export function observeTableChanges(host, { onTable, onRows, onFlush }, scheduler = window) {
  const tables = new Set();
  const rows = new Map();
  let frame = null;
  let stopped = false;

  const flush = () => {
    frame = null;
    for (const table of tables) if (host.contains(table)) onTable(table);
    for (const [table, changedRows] of rows) {
      if (!tables.has(table) && host.contains(table)) onRows(table, changedRows);
    }
    tables.clear();
    rows.clear();
    onFlush?.();
  };
  const schedule = () => {
    if (!stopped && frame === null) frame = scheduler.requestAnimationFrame(flush);
  };
  const discover = (node) => {
    if (node.nodeType !== 1 || node.closest(".v2ColumnStudioSlot")) return false;
    if (node.matches("table")) tables.add(node);
    for (const table of node.querySelectorAll("table")) tables.add(table);
    return tables.size > 0;
  };
  const addRows = (table, node) => {
    if (node.nodeType !== 1) return;
    const changedRows = rows.get(table) || new Set();
    if (node.matches("tr") && node.closest("table") === table) changedRows.add(node);
    for (const row of node.querySelectorAll("tr")) {
      if (row.closest("table") === table) changedRows.add(row);
    }
    if (changedRows.size) rows.set(table, changedRows);
  };

  const observer = new MutationObserver((records) => {
    let relevant = false;
    for (const record of records) {
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (!target || target.closest(".v2ColumnStudioSlot")) continue;
      const table = target.closest("table");
      if (table) {
        if (target.closest("thead, colgroup") || target === table) {
          tables.add(table);
          relevant = true;
        } else if (record.type === "childList") {
          // Text edits inside a cell cannot change its column visibility.
          if (target.matches("tr")) addRows(table, target);
          for (const node of record.addedNodes) {
            addRows(table, node);
            discover(node);
          }
          relevant ||= rows.size > 0 || tables.size > 0;
        }
      } else if (record.type === "childList") {
        for (const node of record.addedNodes) relevant = discover(node) || relevant;
      }
      // Removed tables need their React controls and retained references released.
      for (const node of record.removedNodes || []) {
        if (node.nodeType === 1 && (node.matches("table") || node.querySelector("table"))) relevant = true;
      }
    }
    if (relevant) schedule();
  });

  for (const table of host.querySelectorAll("table")) onTable(table);
  observer.observe(host, { childList: true, characterData: true, subtree: true });
  return () => {
    stopped = true;
    observer.disconnect();
    if (frame !== null) scheduler.cancelAnimationFrame(frame);
    tables.clear();
    rows.clear();
  };
}
