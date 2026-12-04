import { renderKewiskPdf } from "./kewisk-sheet.js";

const base = new URL(".", import.meta.url);

async function readFont(name) {
  const response = await fetch(new URL(name, base));
  if (!response.ok) throw new Error(`Could not load ${name}`);
  return new Uint8Array(await response.arrayBuffer());
}

let fontsPromise;
function loadFonts() {
  if (!fontsPromise) {
    fontsPromise = Promise.all([
      readFont("fonts/KewiskSans-Regular.ttf"),
      readFont("fonts/KewiskSans-Bold.ttf"),
      readFont("fonts/KewiskSans-Italic.ttf"),
      readFont("fonts/KewiskSong-Regular.ttf"),
    ]).then(([regular, bold, italic, song]) => ({ regular, bold, italic, song }));
  }
  return fontsPromise;
}

export async function downloadSheet(sheet) {
  const fonts = await loadFonts();
  const bytes = await renderKewiskPdf(sheet, { fonts, now: new Date() });
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sheet.filename || "calculation.pdf";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
