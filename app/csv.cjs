"use strict";
const fs = require("node:fs");
const { textLimits, kindOf } = require("./vault.cjs");
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_ROWS = 5000;
const aliases = {
  title: ["name", "title", "account", "accountname", "itemname", "loginname"],
  username: ["username", "user", "email", "loginusername"],
  password: ["password", "pass", "loginpassword"],
  website: ["url", "website", "origin", "loginuri", "uri", "hostname"],
  notes: ["notes", "note", "comment", "comments"],
};
const normalize = (value) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
function parseCSV(source) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  const finishField = () => {
    row.push(field);
    if (row.length > 60)
      throw new Error("CSV files may have up to 60 columns.");
    field = "";
    closed = false;
  };
  const finishRow = () => {
    finishField();
    if (row.length > 1 || row[0]) rows.push(row);
    if (rows.length > MAX_ROWS + 1)
      throw new Error("Import up to 5,000 rows per file.");
    row = [];
  };
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char !== '"') field += char;
      else if (source[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === ",") finishField();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index++;
      finishRow();
    } else if (closed || (char === '"' && field)) {
      throw new Error(
        "This CSV has a misplaced quote. Check row " + (rows.length + 1) + ".",
      );
    } else if (char === '"') quoted = true;
    else field += char;
  }
  if (quoted) throw new Error("This CSV has an unclosed quoted field.");
  if (row.length || field || closed) finishRow();
  return rows;
}
function readCSV(file) {
  const fd = fs.openSync(file, "r");
  const buffer = Buffer.alloc(MAX_BYTES + 1);
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error("Choose a CSV file.");
    let length = 0;
    while (length < buffer.length) {
      const count = fs.readSync(
        fd,
        buffer,
        length,
        buffer.length - length,
        null,
      );
      if (!count) break;
      length += count;
    }
    if (length > MAX_BYTES) throw new Error("Choose a CSV file under 4 MB.");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(
        buffer.subarray(0, length),
      );
    } catch {
      throw new Error("Save the CSV using UTF-8 and try again.");
    }
    const [headers, ...rows] = parseCSV(text);
    if (!headers || !rows.length)
      throw new Error("Include a header row and at least one login.");
    const known = headers.map(normalize);
    const mapping = Object.fromEntries(
      Object.entries(aliases).map(([field, names]) => [
        field,
        known.findIndex((name) => names.includes(name)),
      ]),
    );
    // Only show names of recognized credential columns. Unknown headers may contain pasted secrets.
    const labels = known.map((name, index) => {
      const match = Object.keys(aliases).find((field) =>
        aliases[field].includes(name),
      );
      return "Column " + (index + 1) + (match ? " · " + match : "");
    });
    return { rows, labels, mapping };
  } finally {
    buffer.fill(0);
    fs.closeSync(fd);
  }
}
function analyzeCSV(table, mapping, vaultId, items) {
  const columns = Object.keys(aliases).map((key) => mapping?.[key]);
  if (
    !columns.every(
      (i) => Number.isInteger(i) && i >= -1 && i < table.labels.length,
    ) ||
    mapping.password < 0 ||
    (mapping.title < 0 && mapping.website < 0)
  )
    throw new Error("Map a password and either a title or a website.");
  const chosen = columns.filter((i) => i >= 0);
  if (new Set(chosen).size !== chosen.length)
    throw new Error("Map each CSV column only once.");
  const duplicateKey = (item) =>
    JSON.stringify(
      [item.title, item.username, item.website].map((value) =>
        value.trim().toLowerCase(),
      ),
    );
  const seen = new Set(
    items
      .filter(
        (item) =>
          item.vaultId === vaultId &&
          ["Login", "Gaming account"].includes(kindOf(item)),
      )
      .map(duplicateKey),
  );
  let valid = 0,
    duplicates = 0,
    invalid = 0;
  const preview = [],
    accepted = [];
  table.rows.forEach((row, index) => {
    const entry = Object.fromEntries(
      Object.keys(aliases).map((field) => [field, row[mapping[field]] || ""]),
    );
    entry.title = entry.title.trim() || entry.website.trim();
    const key = duplicateKey(entry);
    let status;
    if (
      row.length !== table.labels.length ||
      !entry.title ||
      !entry.password.trim() ||
      Object.entries(entry).some(
        ([field, value]) => value.length > textLimits[field],
      )
    ) {
      invalid++;
      status = "Invalid";
    } else {
      const duplicate = seen.has(key);
      if (duplicate) duplicates++;
      else valid++;
      status = duplicate ? "Duplicate" : "Ready";
      seen.add(key);
      accepted.push({ entry, duplicate });
    }
    if (preview.length < 40) preview.push({ row: index + 2, status });
  });
  return { valid, duplicates, invalid, preview, accepted };
}
module.exports = { parseCSV, readCSV, analyzeCSV };
