/**
 * A4 calculation sheet in the Kewisk Engineering layout.
 * Latin text uses a Liberation Sans subset renamed Kewisk Sans.
 * The company name in Chinese uses a Noto Serif TC subset renamed Kewisk Song.
 */
import { PDFDocument, rgb, fontkit } from "./vendor/pdf-lib-fontkit.js";
import { hongKongStamp, sectionLetter } from "./format.js";

const PAGE_W = 595.2;
const PAGE_H = 841.68;
const BORDER = 16;
const INNER = 10;
const LEFT = BORDER + INNER;
const RIGHT = PAGE_W - BORDER - INNER;
const BOTTOM = BORDER + INNER + 4;
const CITE_W = 96;
const LABEL_W = 132;
const BODY_X = LEFT + LABEL_W;
const BODY_R = RIGHT - CITE_W - 4;

const BLACK = rgb(0, 0, 0);
const BLUE = rgb(0, 0, 0.78);
const TEAL = rgb(0, 0.42, 0.45);

const EXTRA = "°²³·×ΔΣαβγδεζηθικλμνξοπρστυφχψωΩΦΨ–—′″⁴⁶⁻−√≤≥≈≠•";
const SAFE = new Set();
for (let code = 0x20; code <= 0x7e; code += 1) SAFE.add(String.fromCharCode(code));
for (let code = 0xa0; code <= 0xff; code += 1) SAFE.add(String.fromCharCode(code));
for (let code = 0x391; code <= 0x3c9; code += 1) SAFE.add(String.fromCharCode(code));
for (let code = 0x2070; code <= 0x2079; code += 1) SAFE.add(String.fromCharCode(code));
for (const char of EXTRA) SAFE.add(char);
SAFE.add("¹");

const REPLACE = {
  "，": ", ",
  "。": ". ",
  "、": ", ",
  "；": "; ",
  "：": ": ",
  "（": "(",
  "）": ")",
  "【": "[",
  "】": "]",
  "　": " ",
};

function clean(value) {
  return [...String(value ?? "")].map((char) => {
    if (char === "\n" || char === "\r" || char === "\t") return " ";
    if (SAFE.has(char)) return char;
    if (REPLACE[char]) return REPLACE[char];
    return "";
  }).join("").replace(/[ ]{2,}/g, " ");
}

function wrap(font, text, size, width) {
  const words = clean(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(trial, size) <= width) {
      line = trial;
      continue;
    }
    if (line) lines.push(line);
    if (font.widthOfTextAtSize(word, size) <= width) {
      line = word;
      continue;
    }
    let piece = "";
    for (const char of word) {
      const next = piece + char;
      if (font.widthOfTextAtSize(next, size) <= width) piece = next;
      else {
        if (piece) lines.push(piece);
        piece = char;
      }
    }
    line = piece;
  }
  if (line) lines.push(line);
  return lines;
}

class Writer {
  constructor(pdf, fonts, sheet, stamp) {
    this.pdf = pdf;
    this.fonts = fonts;
    this.sheet = sheet;
    this.stamp = stamp;
    this.pageNo = 0;
    this.page = null;
    this.y = 0;
  }

  text(value, x, y, font, size, color) {
    const shown = clean(value);
    if (!shown) return 0;
    this.page.drawText(shown, { x, y, size, font, color });
    return font.widthOfTextAtSize(shown, size);
  }

  cite(value, y) {
    const shown = clean(value);
    if (!shown) return;
    let size = 7.5;
    let width = this.fonts.italic.widthOfTextAtSize(shown, size);
    while (width > CITE_W && size > 6) {
      size -= 0.25;
      width = this.fonts.italic.widthOfTextAtSize(shown, size);
    }
    this.text(shown, RIGHT - width, y, this.fonts.italic, size, TEAL);
  }

  fraction(x, baseline, size, numerator, denominator, color) {
    const small = size * 0.86;
    const top = clean(numerator);
    const bottom = clean(denominator);
    const topW = this.fonts.regular.widthOfTextAtSize(top, small);
    const bottomW = this.fonts.regular.widthOfTextAtSize(bottom, small);
    const width = Math.max(topW, bottomW, 8) + 3;
    this.text(top, x + (width - topW) / 2, baseline + small * 0.7, this.fonts.regular, small, color);
    this.page.drawLine({
      start: { x, y: baseline + 1.1 },
      end: { x: x + width, y: baseline + 1.1 },
      thickness: 0.45,
      color,
    });
    this.text(bottom, x + (width - bottomW) / 2, baseline - small * 0.95, this.fonts.regular, small, color);
    return width;
  }

  ensure(height) {
    if (this.y - height < BOTTOM) this.newPage();
  }

  newPage() {
    this.pageNo += 1;
    this.page = this.pdf.addPage([PAGE_W, PAGE_H]);
    this.page.drawRectangle({
      x: BORDER,
      y: BORDER,
      width: PAGE_W - 2 * BORDER,
      height: PAGE_H - 2 * BORDER,
      borderWidth: 0.7,
      borderColor: BLACK,
    });
    this.y = this.pageNo === 1 ? this.headerFirst() : this.headerNext();
  }

  company(x, y, emphasis, restSize) {
    const mark = this.text("Kewisk", x, y, this.fonts.bold, emphasis, BLACK);
    this.text(" Engineering & Consulting Co. Ltd.", x + mark, y, this.fonts.regular, restSize, BLACK);
    this.page.drawText("嘉藝工程及顧問有限公司", {
      x,
      y: y - 12,
      size: 8,
      font: this.fonts.song,
      color: BLACK,
    });
  }

  meta(y) {
    const lines = [`Page ${this.pageNo}`, `Date: ${this.stamp.date}`, `Time: ${this.stamp.time}`];
    let cursor = y;
    for (const line of lines) {
      const width = this.fonts.regular.widthOfTextAtSize(line, 8);
      this.text(line, RIGHT - width, cursor, this.fonts.regular, 8, BLACK);
      cursor -= 11;
    }
  }

  headerFirst() {
    const y = PAGE_H - BORDER - 24;
    this.company(LEFT, y, 11, 9);
    this.meta(y);
    const title = clean(this.sheet.title || "Design calculation");
    let size = 11;
    const max = RIGHT - LEFT;
    while (size > 8 && this.fonts.regular.widthOfTextAtSize(title, size) > max) size -= 0.5;
    const width = this.fonts.regular.widthOfTextAtSize(title, size);
    const x = LEFT + Math.max(0, (max - width) / 2);
    const titleY = y - 36;
    this.text(title, x, titleY, this.fonts.regular, size, BLUE);
    this.page.drawLine({
      start: { x, y: titleY - 2 },
      end: { x: x + width, y: titleY - 2 },
      thickness: 0.6,
      color: BLUE,
    });
    return titleY - 18;
  }

  headerNext() {
    const y = PAGE_H - BORDER - 20;
    this.company(LEFT, y, 9, 7.5);
    this.meta(y);
    const max = RIGHT - LEFT;
    let cursor = y - 28;
    const title = clean(this.sheet.title || "Design calculation");
    let size = 8;
    while (size > 6.5 && this.fonts.regular.widthOfTextAtSize(title, size) > max) size -= 0.25;
    const titleWidth = this.fonts.regular.widthOfTextAtSize(title, size);
    this.text(title, LEFT + Math.max(0, (max - titleWidth) / 2), cursor, this.fonts.regular, size, BLACK);
    cursor -= 12;
    if (this.sheet.memberMark) {
      const mark = clean(`Member mark: ${this.sheet.memberMark}`);
      const markWidth = this.fonts.regular.widthOfTextAtSize(mark, 7.5);
      this.text(mark, LEFT + Math.max(0, (max - markWidth) / 2), cursor, this.fonts.regular, 7.5, BLACK);
      cursor -= 12;
    }
    return cursor - 2;
  }

  heading(letter, title) {
    this.ensure(24);
    this.y -= 4;
    this.text(`${letter})  ${title}`, LEFT, this.y, this.fonts.bold, 10, BLACK);
    this.y -= 14;
  }

  drawField(block) {
    this.ensure(12);
    this.text(block.label, LEFT, this.y, this.fonts.regular, 8, BLACK);
    this.text(block.value, BODY_X, this.y, this.fonts.regular, 8, block.plain ? BLACK : BLUE);
    this.cite(block.cite, this.y);
    this.y -= 12;
  }

  drawEquation(block) {
    this.ensure(12);
    this.text(block.lhs, LEFT, this.y, this.fonts.italic, 8, BLUE);
    const equals = this.text("= ", BODY_X, this.y, this.fonts.regular, 8, BLACK);
    const valueWidth = this.text(block.rhs, BODY_X + equals, this.y, this.fonts.regular, 8, BLUE);
    if (block.unit) this.text(` ${block.unit}`, BODY_X + equals + valueWidth, this.y, this.fonts.regular, 8, BLACK);
    this.cite(block.cite, this.y);
    this.y -= 13;
  }

  drawRich(block) {
    const segments = block.segments || [];
    const fraction = segments.some((segment) => segment && segment.num != null);
    const height = fraction ? 18 : 12;
    this.ensure(height);
    const baseline = this.y - (fraction ? 3 : 0);
    if (block.label) this.text(block.label, LEFT, baseline, this.fonts.regular, 8, BLACK);
    let x = BODY_X;
    for (const segment of segments) {
      if (segment == null) continue;
      if (typeof segment === "string") {
        x += this.text(segment, x, baseline, this.fonts.regular, 8, BLACK);
      } else if (segment.num != null) {
        x += this.fraction(x, baseline, 8, segment.num, segment.den, segment.blue ? BLUE : BLACK);
      } else {
        const font = segment.italic ? this.fonts.italic : this.fonts.regular;
        x += this.text(segment.t ?? "", x, baseline, font, 8, segment.blue ? BLUE : BLACK);
      }
    }
    this.cite(block.cite, baseline);
    this.y -= height;
  }

  drawLines(text, x, width, size, font, color, lead) {
    const lines = wrap(font, text, size, width);
    for (const line of lines) {
      this.ensure(lead);
      this.text(line, x, this.y, font, size, color);
      this.y -= lead;
    }
    return lines;
  }

  drawDetail(block) {
    const width = BODY_R - BODY_X;
    this.y -= 1;
    this.drawLines(block.text, BODY_X, width, 7.5, this.fonts.regular, BLACK, 9.5);
    this.y -= 2;
  }

  drawNote(block) {
    this.drawLines(block.text, LEFT, RIGHT - LEFT, 8, this.fonts.italic, BLACK, 11);
    this.y -= 1;
  }

  drawParagraph(block) {
    const status = clean(block.status || "");
    const source = String(block.text || "").replace(/(class) (\d+)/gi, "$1\u00A0$2");
    const lines = wrap(this.fonts.regular, source, 8, Math.max(120, BODY_R - LEFT));
    const statusWidth = status ? this.fonts.italic.widthOfTextAtSize(status, 8) : 0;
    lines.forEach((line, index) => {
      this.ensure(12);
      this.text(line, LEFT, this.y, this.fonts.regular, 8, BLACK);
      if (index === 0) this.cite(block.cite, this.y);
      const last = index === lines.length - 1;
      if (last && status) {
        const used = this.fonts.regular.widthOfTextAtSize(line, 8);
        const statusX = BODY_R - statusWidth;
        if (LEFT + used + 10 <= statusX) {
          this.text(status, statusX, this.y, this.fonts.italic, 8, BLUE);
        } else {
          this.y -= 12;
          this.ensure(12);
          this.text(status, BODY_R - statusWidth, this.y, this.fonts.italic, 8, BLUE);
        }
      }
      this.y -= 11;
    });
    if (!lines.length) {
      if (status) this.text(status, BODY_R - statusWidth, this.y, this.fonts.italic, 8, BLUE);
      this.y -= 11;
    }
    this.y -= 2;
  }

  drawTerms(block) {
    const size = 8;
    const lineHeight = 16;
    this.ensure(lineHeight);
    let x = LEFT;
    let baseline = this.y - 3;
    const gap = () => {
      if (x > BODY_R - 8) {
        this.y -= lineHeight;
        this.ensure(lineHeight);
        baseline = this.y - 3;
        x = LEFT;
      }
    };
    (block.terms || []).forEach((term, index) => {
      if (index > 0) {
        gap();
        x += this.text(" + ", x, baseline, this.fonts.regular, size, BLACK);
      }
      if (term.plain != null) {
        gap();
        x += this.text(term.plain, x, baseline, this.fonts.regular, size, BLUE);
        return;
      }
      if (term.coeff) {
        gap();
        x += this.text(`${term.coeff} `, x, baseline, this.fonts.regular, size, BLACK);
      }
      gap();
      x += this.fraction(x, baseline, size, term.num, term.den, BLUE);
    });
    if (block.equals != null) {
      gap();
      x += this.text(` = ${block.equals}`, x, baseline, this.fonts.regular, size, BLUE);
    }
    this.cite(block.cite, baseline);
    this.y -= lineHeight;
    if (block.status) {
      this.drawCompare({ text: block.compare || "", status: block.status });
    }
  }

  drawCompare(block) {
    this.ensure(12);
    this.text(block.text, BODY_X, this.y, this.fonts.regular, 8, BLUE);
    if (block.status) {
      const width = this.fonts.italic.widthOfTextAtSize(clean(block.status), 8);
      this.text(block.status, BODY_R - width, this.y, this.fonts.italic, 8, BLUE);
    }
    this.cite(block.cite, this.y);
    this.y -= 13;
  }

  drawDiagram(right, top, diagram) {
    const shape = diagram?.shape || "rect";
    const ink = BLACK;
    const line = (x1, y1, x2, y2) => this.page.drawLine({
      start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.8, color: ink,
    });
    const label = (value, x, y) => this.text(value, x, y, this.fonts.italic, 6.5, BLUE);
    const x0 = right - 100;
    const y0 = top - 70;
    if (shape === "I" || shape === "H" || shape === "channel" || shape === "tee") {
      const flange = 44;
      const depth = 56;
      const tf = 5;
      const tw = 3.2;
      const ox = x0 + 22;
      const oy = y0 + 6;
      const topFlange = oy + depth;
      line(ox, topFlange - tf, ox + flange, topFlange - tf);
      line(ox, topFlange, ox + flange, topFlange);
      line(ox, topFlange - tf, ox, topFlange);
      line(ox + flange, topFlange - tf, ox + flange, topFlange);
      if (shape !== "tee") {
        line(ox, oy, ox + flange, oy);
        line(ox, oy + tf, ox + flange, oy + tf);
        line(ox, oy, ox, oy + tf);
        line(ox + flange, oy, ox + flange, oy + tf);
      }
      const webLeft = shape === "channel" ? ox : ox + flange / 2 - tw / 2;
      const webRight = shape === "channel" ? ox + tw : ox + flange / 2 + tw / 2;
      const webBottom = shape === "tee" ? oy + 10 : oy + tf;
      line(webLeft, webBottom, webLeft, topFlange - tf);
      line(webRight, webBottom, webRight, topFlange - tf);
      if (shape === "tee") line(webLeft, webBottom, webRight, webBottom);
      label("B", ox + flange + 3, topFlange - 8);
      label("D", ox - 9, oy + depth / 2);
      label("T", ox + flange + 3, topFlange - tf - 8);
      label("t", webRight + 2, oy + depth / 2 - 4);
      label("d", webLeft - 8, oy + depth / 2 - 10);
    } else if (shape === "box") {
      const ox = x0 + 28;
      const oy = y0 + 10;
      this.page.drawRectangle({ x: ox, y: oy, width: 42, height: 50, borderWidth: 0.8, borderColor: ink });
      this.page.drawRectangle({ x: ox + 5, y: oy + 5, width: 32, height: 40, borderWidth: 0.6, borderColor: ink });
      label("B", ox + 14, oy - 8);
      label("D", ox + 46, oy + 22);
      label("t", ox + 16, oy + 22);
    } else if (shape === "chs") {
      this.page.drawEllipse({ x: x0 + 52, y: y0 + 34, xScale: 22, yScale: 22, borderWidth: 0.8, borderColor: ink });
      this.page.drawEllipse({ x: x0 + 52, y: y0 + 34, xScale: 16, yScale: 16, borderWidth: 0.6, borderColor: ink });
      label("D", x0 + 76, y0 + 30);
      label("t", x0 + 54, y0 + 30);
    } else if (shape === "angle") {
      const ox = x0 + 30;
      const oy = y0 + 8;
      line(ox, oy, ox + 8, oy);
      line(ox + 8, oy, ox + 8, oy + 46);
      line(ox + 8, oy + 46, ox + 40, oy + 46);
      line(ox + 40, oy + 46, ox + 40, oy + 54);
      line(ox + 40, oy + 54, ox, oy + 54);
      line(ox, oy + 54, ox, oy);
      label("b", ox + 16, oy + 58);
      label("h", ox - 8, oy + 24);
      label("t", ox + 12, oy + 40);
    } else if (shape === "slab") {
      const ox = x0 + 18;
      const oy = y0 + 28;
      this.page.drawRectangle({ x: ox, y: oy, width: 64, height: 14, borderWidth: 0.8, borderColor: ink });
      label("h", ox + 68, oy + 3);
      label("lx", ox + 24, oy - 9);
    } else {
      const ox = x0 + 30;
      const oy = y0 + 8;
      this.page.drawRectangle({ x: ox, y: oy, width: 34, height: 52, borderWidth: 0.8, borderColor: ink });
      label("b", ox + 12, oy - 9);
      label("h", ox + 38, oy + 22);
    }
  }

  drawProps(block) {
    const columns = block.columns && block.columns.length
      ? block.columns
      : this.propertyColumns(block.items || [], Boolean(block.diagram));
    const diagram = Boolean(block.diagram);
    const diagramW = diagram ? 108 : 0;
    const avail = RIGHT - LEFT - diagramW;
    const colW = columns.length ? avail / columns.length : avail;
    const rows = Math.max(1, ...columns.map((column) => column.length));
    const rowH = 11;
    const height = Math.max(rows * rowH, diagram ? 76 : rowH) + 2;
    this.ensure(height);
    const top = this.y;
    if (diagram) this.drawDiagram(RIGHT, top + 2, block.diagram);
    columns.forEach((column, col) => {
      column.forEach((item, row) => {
        const x = LEFT + col * colW;
        const y = top - row * rowH;
        const symbol = clean(item.symbol);
        const symbolWidth = this.fonts.italic.widthOfTextAtSize(symbol, 7);
        const slot = Math.min(28, colW * 0.28);
        this.text(symbol, x + Math.max(0, slot - symbolWidth), y, this.fonts.italic, 7, BLUE);
        const equals = this.text("= ", x + slot, y, this.fonts.regular, 7, BLACK);
        const valueWidth = this.text(item.value, x + slot + equals, y, this.fonts.regular, 7, BLUE);
        if (item.unit) this.text(` ${item.unit}`, x + slot + equals + valueWidth, y, this.fonts.regular, 7, BLACK);
      });
    });
    this.y = top - height;
  }

  propertyColumns(items, diagram) {
    if (!items.length) return [];
    const cols = diagram ? 3 : (items.length > 6 ? 3 : 2);
    const rows = Math.ceil(items.length / cols);
    const columns = Array.from({ length: cols }, () => []);
    items.forEach((item, index) => {
      columns[Math.floor(index / rows)].push(item);
    });
    return columns.filter((column) => column.length);
  }

  drawBlock(block) {
    if (!block) return;
    if (block.type === "field") this.drawField(block);
    else if (block.type === "equation") this.drawEquation(block);
    else if (block.type === "rich") this.drawRich(block);
    else if (block.type === "detail") this.drawDetail(block);
    else if (block.type === "note") this.drawNote(block);
    else if (block.type === "paragraph") this.drawParagraph(block);
    else if (block.type === "compare") this.drawCompare(block);
    else if (block.type === "terms") this.drawTerms(block);
    else if (block.type === "props") this.drawProps(block);
    else if (block.type === "blank") this.y -= 6;
  }

  render() {
    this.newPage();
    const sections = (this.sheet.sections || [])
      .map((section) => ({ ...section, blocks: (section.blocks || []).filter(Boolean) }))
      .filter((section) => section.blocks.length);
    if (!sections.length) {
      this.drawParagraph({ text: "No calculation was returned.", status: "Incomplete" });
      return;
    }
    sections.forEach((section, index) => {
      const blocks = section.blocks;
      this.heading(sectionLetter(index), section.heading);
      for (const block of blocks) this.drawBlock(block);
    });
  }
}

export async function renderKewiskPdf(sheet, options) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const embedded = {
    regular: await pdf.embedFont(options.fonts.regular, { subset: true }),
    bold: await pdf.embedFont(options.fonts.bold, { subset: true }),
    italic: await pdf.embedFont(options.fonts.italic, { subset: true }),
    song: await pdf.embedFont(options.fonts.song, { subset: true }),
  };
  pdf.setTitle(clean(sheet.title || "Design calculation"));
  pdf.setAuthor("Kewisk Engineering & Consulting Co. Ltd.");
  pdf.setCreator("Structural calculation sheet");
  const writer = new Writer(pdf, embedded, sheet, hongKongStamp(options.now || new Date()));
  writer.render();
  return pdf.save();
}
