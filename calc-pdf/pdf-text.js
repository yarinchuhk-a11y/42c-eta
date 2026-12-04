/**
 * Extract shown text from the PDFs this package writes.
 * pdf-lib subsets fonts, so the page text is glyph codes plus a ToUnicode map.
 * Node's zlib is used only by the tests.
 */
import zlib from "node:zlib";

function latin1(buffer) {
  return Buffer.from(buffer).toString("latin1");
}

function parseDictionary(text, start) {
  let depth = 0;
  for (let i = start; i < text.length - 1; i += 1) {
    if (text[i] === "<" && text[i + 1] === "<") {
      depth += 1;
      i += 1;
      continue;
    }
    if (text[i] === ">" && text[i + 1] === ">") {
      depth -= 1;
      i += 1;
      if (depth === 0) return { dict: text.slice(start, i + 1), end: i + 1 };
    }
  }
  throw new Error("Unclosed PDF dictionary");
}

function parseObjects(buffer) {
  const text = latin1(buffer);
  const objects = new Map();
  let i = 0;
  while (i < text.length) {
    const rel = text.slice(i).search(/\d+\s+0\s+obj/);
    if (rel < 0) break;
    const match = /(\d+)\s+0\s+obj/.exec(text.slice(i + rel));
    const id = Number(match[1]);
    let cursor = i + rel + match[0].length;
    while (text[cursor] === "\n" || text[cursor] === "\r" || text[cursor] === " ") cursor += 1;
    if (!text.startsWith("<<", cursor)) {
      i = cursor + 1;
      continue;
    }
    const parsed = parseDictionary(text, cursor);
    cursor = parsed.end;
    while (text[cursor] === "\n" || text[cursor] === "\r" || text[cursor] === " ") cursor += 1;
    let raw = null;
    if (text.startsWith("stream", cursor)) {
      cursor += 6;
      if (text[cursor] === "\r") cursor += 1;
      if (text[cursor] === "\n") cursor += 1;
      const length = Number(/\/Length\s+(\d+)/.exec(parsed.dict)?.[1] || 0);
      raw = Buffer.from(text.slice(cursor, cursor + length), "latin1");
      cursor += length;
    }
    objects.set(id, { dict: parsed.dict, raw });
    const end = text.indexOf("endobj", cursor);
    i = end >= 0 ? end + 6 : cursor + 1;
  }
  return objects;
}

function decoded(object) {
  if (!object?.raw) return "";
  if (!object.dict.includes("/FlateDecode")) return latin1(object.raw);
  return zlib.inflateSync(object.raw).toString("latin1");
}

function absorbObjectStream(objects, object) {
  if (!object.dict.includes("/ObjStm")) return;
  const body = decoded(object);
  const count = Number(/\/N\s+(\d+)/.exec(object.dict)[1]);
  const first = Number(/\/First\s+(\d+)/.exec(object.dict)[1]);
  const pairs = body.slice(0, first).trim().split(/\s+/).map(Number);
  for (let index = 0; index < count; index += 1) {
    const id = pairs[index * 2];
    const offset = pairs[index * 2 + 1];
    const start = first + offset;
    const end = index + 1 < count ? first + pairs[(index + 1) * 2 + 1] : body.length;
    objects.set(id, { dict: body.slice(start, end), raw: null, inner: true });
  }
}

function utf16(hex) {
  let text = "";
  for (let i = 0; i + 4 <= hex.length; i += 4) {
    text += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  }
  return text;
}

function parseCMap(source) {
  const map = new Map();
  const charRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
  const rangeBlock = /beginbfrange([\s\S]*?)endbfrange/g;
  const charBlock = /beginbfchar([\s\S]*?)endbfchar/g;
  let block = charBlock.exec(source);
  while (block) {
    let item = charRe.exec(block[1]);
    const local = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    item = local.exec(block[1]);
    while (item) {
      map.set(parseInt(item[1], 16), utf16(item[2]));
      item = local.exec(block[1]);
    }
    block = charBlock.exec(source);
  }
  let ranges = rangeBlock.exec(source);
  while (ranges) {
    const arrayRange = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([\s\S]*?)\]/g;
    let item = arrayRange.exec(ranges[1]);
    while (item) {
      const codes = [...item[3].matchAll(/<([0-9A-Fa-f]+)>/g)].map((match) => utf16(match[1]));
      let code = parseInt(item[1], 16);
      for (const value of codes) {
        map.set(code, value);
        code += 1;
      }
      item = arrayRange.exec(ranges[1]);
    }
    const simple = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    item = simple.exec(ranges[1]);
    while (item) {
      const from = parseInt(item[1], 16);
      const to = parseInt(item[2], 16);
      let value = parseInt(item[3], 16);
      for (let code = from; code <= to; code += 1) {
        map.set(code, String.fromCharCode(value));
        value += 1;
      }
      item = simple.exec(ranges[1]);
    }
    ranges = rangeBlock.exec(source);
  }
  return map;
}

function decodeHex(hex, map) {
  let text = "";
  const width = hex.length % 4 === 0 ? 4 : 2;
  for (let i = 0; i + width <= hex.length; i += width) {
    const code = parseInt(hex.slice(i, i + width), 16);
    text += map.get(code) || "";
  }
  return text;
}

function pageText(content, maps) {
  let current = new Map();
  let text = "";
  const pattern = /\/([A-Za-z0-9_.+-]+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f]+)>\s*Tj|\((?:\\.|[^)\\])*\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
  let match = pattern.exec(content);
  while (match) {
    if (match[1]) current = maps.get(match[1]) || new Map();
    else if (match[2]) text += `${decodeHex(match[2], current)}\n`;
    else if (match[0].startsWith("(")) {
      text += `${match[0].slice(1, match[0].lastIndexOf(")")).replace(/\\([()\\])/g, "$1")}\n`;
    } else if (match[3]) {
      const pieces = [...match[3].matchAll(/<([0-9A-Fa-f]+)>/g)];
      text += `${pieces.map((piece) => decodeHex(piece[1], current)).join("")}\n`;
    }
    match = pattern.exec(content);
  }
  return text;
}

export function extractPdfText(bytes) {
  const objects = parseObjects(bytes);
  for (const object of [...objects.values()]) absorbObjectStream(objects, object);
  const cmaps = new Map();
  for (const [id, object] of objects) {
    const body = object.raw ? decoded(object) : "";
    if (body.includes("beginbfchar") || body.includes("beginbfrange")) cmaps.set(id, parseCMap(body));
  }
  const fontToUnicode = new Map();
  for (const [id, object] of objects) {
    const link = /\/ToUnicode\s+(\d+)\s+0\s+R/.exec(object.dict || "");
    if (link && /\/Type\s*\/Font/.test(object.dict)) fontToUnicode.set(id, Number(link[1]));
  }
  const resourceMaps = new Map();
  for (const object of objects.values()) {
    const block = /\/Font\s*<<([\s\S]*?)>>/.exec(object.dict || "");
    if (!block) continue;
    const names = [...block[1].matchAll(/\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+0\s+R/g)];
    for (const name of names) {
      const unicodeId = fontToUnicode.get(Number(name[2]));
      if (unicodeId != null && cmaps.has(unicodeId)) resourceMaps.set(name[1], cmaps.get(unicodeId));
    }
  }
  const pageIds = [];
  for (const object of objects.values()) {
    if (!/\/Type\s*\/Page\b/.test(object.dict || "") || /\/Type\s*\/Pages\b/.test(object.dict || "")) continue;
    const contents = /\/Contents\s*\[([^\]]+)\]|\/Contents\s+(\d+)\s+0\s+R/.exec(object.dict);
    if (!contents) continue;
    const ids = contents[1]
      ? [...contents[1].matchAll(/(\d+)\s+0\s+R/g)].map((item) => Number(item[1]))
      : [Number(contents[2])];
    pageIds.push(...ids);
  }
  const pages = pageIds.map((id) => pageText(decoded(objects.get(id)), resourceMaps));
  return pages.join("\n");
}
