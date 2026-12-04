import { loadNodeFonts } from "./load-fonts-node.js";
import { renderKewiskPdf } from "./kewisk-sheet.js";
import { extractPdfText } from "./pdf-text.js";

const fonts = loadNodeFonts();

export const SAMPLE_NOW = new Date("2026-11-04T02:11:00Z");

export async function pdfText(sheet, now = SAMPLE_NOW) {
  const bytes = await renderKewiskPdf(sheet, { fonts, now });
  return extractPdfText(bytes);
}
