// csvExport.js — Generic client-side CSV building and download helpers.
// Extracted so any view that needs a client-side CSV export (no backend call,
// data already in memory) can reuse the same escaping/download logic instead
// of duplicating it — first consumer is Inbox.jsx's bulk "Exportar" action
// (UX-APP-08), which builds a CSV from conversations already loaded in state.

// Per RFC 4180, a CRLF line break keeps the file readable by both
// spreadsheet apps and plain text editors on any OS.
const CSV_LINE_BREAK = '\r\n';

// Wraps a value in double quotes and escapes internal quotes when the value
// contains a comma, quote, or newline — per RFC 4180. Null/undefined become
// an empty string rather than the literal text "null"/"undefined".
export const escapeCsvValue = (value) => {
  const stringValue = value === null || value === undefined ? '' : String(value);
  const needsQuoting = /[",\r\n]/.test(stringValue);
  if (!needsQuoting) return stringValue;
  return `"${stringValue.replace(/"/g, '""')}"`;
};

// Builds a full CSV string (header + data rows) from an ordered list of
// column names and an array of row objects keyed by those same names.
export const buildCsvContent = (columns, rows) => {
  const headerLine = columns.map(escapeCsvValue).join(',');
  const dataLines = rows.map((row) =>
    columns.map((column) => escapeCsvValue(row[column])).join(',')
  );
  return [headerLine, ...dataLines].join(CSV_LINE_BREAK);
};

// Triggers a browser download of the given CSV content as a file, via a
// temporary Blob + <a download> element — no backend call, no new tab.
export const downloadCsv = (filename, csvContent) => {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
