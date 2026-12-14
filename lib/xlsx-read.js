// Reads an .xlsx file (Excel, Google Sheets download, LibreOffice) into plain rows, with no library.
// Works in the browser (Staff panel) and in Node 18+ (tests): both have DecompressionStream.
//
//   const book = await readXlsx(arrayBuffer);
//   book.sheets            → ["Questions", "Test", ...]
//   book.rows("Questions") → [{ __row: 2, "Q ID": "...", Exam: "JEE Main", ... }, ...]  (row 1 is the header)
//   book.cells("Test")     → [["Title", "JEE Main Mock 1"], ["Duration (min)", 180], ...]

const td = new TextDecoder();

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Minimal zip reader: finds every entry through the central directory.
async function unzip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("This doesn't look like an Excel (.xlsx) file.");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("The Excel file is damaged.");
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = td.decode(b.subarray(p + 46, p + 46 + nameLen));
    const dataStart = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = b.subarray(dataStart, dataStart + size);
    files[name] = { method, raw };
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    has: (name) => !!files[name],
    text: async (name) => {
      const f = files[name];
      if (!f) return null;
      return td.decode(f.method === 0 ? f.raw : await inflateRaw(f.raw));
    },
  };
}

const unescapeXml = (s) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k === "lt") return "<"; if (k === "gt") return ">"; if (k === "quot") return '"'; if (k === "apos") return "'"; if (k === "amp") return "&";
  return String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
});
// All the text inside <t> elements (rich text has several runs).
const textOf = (xml) => {
  let out = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) out += m[1] ? unescapeXml(m[1]) : "";
  return out;
};
const colIndex = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? unescapeXml(m[1]) : null; };

function parseSheet(xml, strings) {
  const grid = [];
  for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
    const rowTag = rm[1] || rm[3] || "";
    const r = Number(attr(" " + rowTag, "r")) || grid.length + 1;
    const row = [];
    for (const cm of (rm[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = " " + cm[1], body = cm[2] || "";
      const ref = attr(tag, "r"), type = attr(tag, "t");
      const vm = body.match(/<v>([\s\S]*?)<\/v>/);
      let val = null;
      if (type === "s") val = vm ? strings[Number(vm[1])] ?? "" : "";
      else if (type === "inlineStr") val = textOf(body);
      else if (type === "str" || type === "e") val = vm ? unescapeXml(vm[1]) : "";
      else if (type === "b") val = vm ? vm[1] === "1" : null;
      else if (vm) { const n = Number(vm[1]); val = Number.isFinite(n) ? n : unescapeXml(vm[1]); }
      row[ref ? colIndex(ref) : row.length] = val;
    }
    grid[r - 1] = row;
  }
  return grid;
}

const clean = (v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : v);

export async function readXlsx(arrayBuffer) {
  const zip = await unzip(arrayBuffer);
  const wb = await zip.text("xl/workbook.xml");
  if (!wb) throw new Error("This doesn't look like an Excel (.xlsx) file.");
  const rels = (await zip.text("xl/_rels/workbook.xml.rels")) || "";
  const target = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(" " + m[1], "Id"), t = attr(" " + m[1], "Target");
    if (id && t) target[id] = t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//, "");
  }
  const sheetPaths = {};
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const tag = " " + m[1];
    const name = attr(tag, "name"), rid = attr(tag, "r:id");
    if (name && rid && target[rid]) sheetPaths[name] = target[rid];
  }
  const ssXml = (await zip.text("xl/sharedStrings.xml")) || "";
  const strings = [...ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  const cache = {};
  const grid = async (name) => {
    const key = Object.keys(sheetPaths).find((n) => n.trim().toLowerCase() === String(name).trim().toLowerCase());
    if (!key) return null;
    if (!cache[key]) cache[key] = parseSheet((await zip.text(sheetPaths[key])) || "", strings);
    return cache[key];
  };
  return {
    sheets: Object.keys(sheetPaths),
    async cells(name) {
      const g = await grid(name);
      return g ? g.map((r) => (r || []).map(clean)) : null;
    },
    // Rows as objects keyed by the header row; empty rows are skipped; __row is the Excel row number.
    async rows(name) {
      const g = await grid(name);
      if (!g || !g.length) return null;
      const header = (g[0] || []).map((h) => (h === null || h === undefined ? "" : String(h).trim()));
      const out = [];
      for (let i = 1; i < g.length; i++) {
        const r = g[i] || [];
        if (!r.some((c) => c !== null && c !== undefined && String(c).trim() !== "")) continue;
        const o = { __row: i + 1 };
        header.forEach((h, j) => { if (h) o[h] = clean(r[j] ?? null); });
        out.push(o);
      }
      return out;
    },
  };
}
