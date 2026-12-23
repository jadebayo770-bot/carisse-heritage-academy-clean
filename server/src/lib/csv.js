/**
 * Minimal RFC-4180-style CSV parser and writer.
 * Supports quoted fields, escaped quotes ("") and CRLF or LF line endings.
 */
export function parseCsv(text) {
  if (typeof text !== "string" || !text.trim()) {
    return { headers: [], rows: [] };
  }
  const clean = text.replace(/^\uFEFF/, "");
  const records = [];
  let field = "";
  let record = [];
  let inQuotes = false;

  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (inQuotes) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      record.push(field);
      field = "";
    } else if (char === "\n") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else if (char === "\r") {
      // ignore, handled by \n
    } else {
      field += char;
    }
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    records.push(record);
  }

  const nonEmpty = records.filter((row) => row.some((cell) => String(cell).trim() !== ""));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };
  const headers = nonEmpty[0].map((header) => header.trim());
  const rows = nonEmpty.slice(1).map((row, index) => {
    const data = {};
    headers.forEach((header, columnIndex) => {
      data[header] = (row[columnIndex] ?? "").trim();
    });
    return { rowNumber: index + 2, data };
  });
  return { headers, rows };
}

function escapeCell(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers, rows) {
  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => escapeCell(row[header])).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

/** Reads a value from a CSV row using a case-insensitive, space/underscore-insensitive key. */
export function cell(row, key) {
  if (!row) return "";
  const normalise = (value) => String(value).toLowerCase().replace(/[\s_-]+/g, "");
  const wanted = normalise(key);
  const found = Object.keys(row).find((header) => normalise(header) === wanted);
  return found ? String(row[found] ?? "").trim() : "";
}
