import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { bookTotals, groupBookMonths } from '../lib/bookMonthGroups.js';
import '../book-month-rows.css';

// Like the Sales Invoice yearly view, populated months start collapsed.
// All data stays in the parent page; toggles never make network requests.
export function useBookMonthRows(rows, scope) {
  const [expansion, setExpansion] = useState({ scope, open: {} });
  const open = expansion.scope === scope ? expansion.open : {};
  const groups = useMemo(() => groupBookMonths(rows), [rows]);
  const totals = useMemo(() => bookTotals(rows), [rows]);
  const toggle = key => setExpansion(previous => {
    const current = previous.scope === scope ? previous.open : {};
    return { scope, open: { ...current, [key]: !current[key] } };
  });
  return { groups, totals, isOpen: key => Boolean(open[key]), toggle };
}

export function BookMonthRow({ group, expanded, onToggle, colSpan, money }) {
  return <tr className="oldDmsMonthRow bookInlineMonthRow" onClick={onToggle}>
    <td colSpan={colSpan}>
      <button type="button" className="bookInlineMonthToggle" aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.label}`}
        onClick={event => { event.stopPropagation(); onToggle(); }}>
        {expanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
        <b>{group.label}</b>
        <small>{group.rows.length} {group.rows.length === 1 ? 'transaction' : 'transactions'} · Debit {money(group.debit)} · Credit {money(group.credit)}</small>
      </button>
    </td>
  </tr>;
}
