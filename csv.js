// Reads and writes CSV, the format that Excel and Google Sheets can open.
import { BadRequest, COLUMNS, checkVideo } from "./videos.js";

// Spreadsheets run a cell that starts with one of these as a formula. A leading ' keeps it as text.
const FORMULA = /^[=+\-@]/;

export function toCsv(videos) {
  const cell = (value) => {
    let text = String(value ?? "");
    if (FORMULA.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const rows = videos.map((video) => COLUMNS.map((name) => cell(video[name])).join(","));
  // The first character tells Excel that the file is UTF-8, which Tamil text needs.
  return "\uFEFF" + [COLUMNS.join(","), ...rows].join("\r\n") + "\r\n";
}

function parseRows(text) {
  const rows = [];
  let row = [], value = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const letter = text[i];
    if (quoted) {
      if (letter !== '"') value += letter;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (letter === '"' && value === "") quoted = true;
    else if (letter === ",") { row.push(value); value = ""; }
    else if (letter === "\n") { rows.push([...row, value]); row = []; value = ""; }
    else if (letter !== "\r") value += letter;
  }
  if (quoted) throw new BadRequest("A quote in the CSV file is never closed");
  if (value || row.length) rows.push([...row, value]);
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

export function fromCsv(text) {
  const [header = [], ...rows] = parseRows(text.replace(/^\uFEFF/, ""));
  const names = header.map((name) => name.trim().toLowerCase());
  if (!names.includes("title")) throw new BadRequest("The first row must name the columns, including title");
  if (rows.length === 0) throw new BadRequest("The CSV file has no videos");
  return rows.map((cells, index) => {
    const input = {};
    names.forEach((name, i) => {
      const cell = (cells[i] ?? "").trim();
      if (COLUMNS.includes(name) && cell) input[name] = /^'[=+\-@]/.test(cell) ? cell.slice(1) : cell;
    });
    try {
      return checkVideo(input);
    } catch (error) {
      if (error instanceof BadRequest) throw new BadRequest(`Video ${index + 1}: ${error.message}`);
      throw error;
    }
  });
}
