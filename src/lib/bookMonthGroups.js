// Use the stored calendar day, not the browser timezone, for accounting months.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function bookMonthKey(value) {
  const iso = /^(\d{4})-(\d{2})-\d{2}(?:$|T|\s)/.exec(String(value ?? '').trim());
  if (iso && Number(iso[2]) >= 1 && Number(iso[2]) <= 12) return `${iso[1]}-${iso[2]}`;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 7);
  return 'unknown';
}

export function bookTotals(rows) {
  // Amounts are stored to two decimal places. Sum paise to avoid floating-point drift.
  let debit = 0, credit = 0;
  for (const row of rows) {
    debit += Math.round(Number(row.debit || 0) * 100);
    credit += Math.round(Number(row.credit || 0) * 100);
  }
  return { debit: debit / 100, credit: credit / 100 };
}

export function groupBookMonths(rows) {
  const groups = new Map();
  rows.forEach((row, index) => {
    const key = bookMonthKey(row.date);
    if (!groups.has(key)) groups.set(key, {
      key,
      label: key === 'unknown' ? 'Unknown date' : MONTHS[Number(key.slice(5, 7)) - 1],
      rows: [], indices: [],
    });
    const group = groups.get(key);
    group.rows.push(row);
    group.indices.push(index);
  });
  // The supplied rows already have the correct running-balance order within
  // each month. Sort month keys only, preserving that original row order.
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key))
    .map(group => ({ ...group, ...bookTotals(group.rows) }));
}
