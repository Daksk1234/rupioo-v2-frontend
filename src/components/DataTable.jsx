import React, { memo, useMemo } from "react";
import StatusBadge from "./StatusBadge.jsx";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const EMPTY_ROWS = [];
const EMPTY_COLUMNS = [];
const EMPTY_SELECTION = [];

function DataTable({
  columns = EMPTY_COLUMNS,
  rows = EMPTY_ROWS,
  empty = "No records yet",
  selectable = false,
  selectedIds = EMPTY_SELECTION,
  onToggle,
  onToggleAll,
  rowId,
  mobileCards = false,
  stickyFirstColumn = false,
  className = "",
  rowClassName,
}) {
  const selected = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const idOf = (row, index) => String(rowId ? rowId(row) : row._id || row.id || index);
  const all = rows.length > 0 && rows.every((row, index) => selected.has(idOf(row, index)));

  const smartColumns = useMemo(() => columns.map((column) => {
    if (column.width) return { ...column, smartWidth: column.width };
    const labelLength = String(column.label || "").length;
    const hasRenderedContent = Boolean(column.render);
    let maxLength = Math.max(labelLength, 6);
    if (!hasRenderedContent) {
      for (let index = 0; index < Math.min(rows.length, 80); index += 1) {
        const value = rows[index]?.[column.key];
        maxLength = Math.max(maxLength, value == null ? 0 : String(value).length);
        if (maxLength * 7 + 26 >= 340) break;
      }
    }
    const width = clamp((hasRenderedContent ? Math.max(labelLength, 12) : maxLength) * 7 + 26, 72, 340);
    return { ...column, smartWidth: width };
  }), [columns, rows]);

  const wrapClass=[
    "tableWrap",
    "smartTableWrap",
    mobileCards?"smartMobileCards":"",
    stickyFirstColumn?"smartStickyFirst":"",
    className,
  ].filter(Boolean).join(" ");

  return (
    <div className={wrapClass}>
      <table className="smartDataTable">
        <colgroup>
          {selectable && <col style={{ width: 38 }} />}
          {smartColumns.map((column) => (
            <col key={column.key} style={{ width: column.smartWidth }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {selectable && (
              <th className="checkCol">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(event) => onToggleAll?.(event.target.checked, rows.map(idOf))}
                  aria-label="Select all rows"
                />
              </th>
            )}
            {smartColumns.map((column, columnIndex) => (
              <th
                key={column.key}
                title={typeof column.label === "string" ? column.label : undefined}
                className={`${column.className || ""} ${stickyFirstColumn && columnIndex===0?"stickyPrimaryCell":""}`.trim()}
              >{column.headerContent ?? column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, index) => {
            const id = idOf(row, index);
            return (
              <tr key={id} className={`${selected.has(id) ? "selectedRow" : ""} ${typeof rowClassName === "function" ? rowClassName(row, index) || "" : ""}`.trim()}>
                {selectable && (
                  <td className="checkCol" data-label="Select">
                    <input
                      type="checkbox"
                      checked={selected.has(id)}
                      onChange={() => onToggle?.(id)}
                      aria-label="Select row"
                    />
                  </td>
                )}
                {smartColumns.map((column, columnIndex) => {
                  const raw = row?.[column.key];
                  const text = raw == null ? "—" : String(raw);
                  const content = column.render
                    ? column.render(row)
                    : column.status
                      ? <StatusBadge value={raw} />
                      : text;
                  const numeric = typeof raw === "number" || /^[-+]?₹?[\d,.]+%?$/.test(text.trim());
                  return (
                    <td
                      key={column.key}
                      data-label={column.label || "Details"}
                      className={`${numeric ? "numericCell" : ""} ${column.className || ""} ${stickyFirstColumn && columnIndex===0?"stickyPrimaryCell":""}`.trim()}
                      title={!column.render && text.length > 24 ? text : undefined}
                    >
                      {content}
                    </td>
                  );
                })}
              </tr>
            );
          }) : (
            <tr>
              <td colSpan={columns.length + (selectable ? 1 : 0)}>
                <div className="empty">{empty}</div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default memo(DataTable);
