import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));

export function loadNodeFonts() {
  return {
    regular: readFileSync(join(dir, "fonts/KewiskSans-Regular.ttf")),
    bold: readFileSync(join(dir, "fonts/KewiskSans-Bold.ttf")),
    italic: readFileSync(join(dir, "fonts/KewiskSans-Italic.ttf")),
    song: readFileSync(join(dir, "fonts/KewiskSong-Regular.ttf")),
  };
}
