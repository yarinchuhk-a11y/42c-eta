# Rectangular RC Beam Design

Flexural and shear reinforcement for a **rectangular** reinforced concrete beam, to the Hong Kong Buildings Department Code of Practice for Structural Use of Concrete 2013 (2020 Edition, amended to April 2024). The calculation runs in the browser. It needs no server and no API key.

This is a calculation aid. It does not replace design review by a qualified engineer.

The page shows three examples together — an office beam, the same beam with compression reinforcement, and a beam whose shear stress is above the limit — so they can be compared by scrolling. A calculator below takes other numbers.

## Open

Paths are relative, so the page also opens when this folder is a subdirectory of a GitHub Pages project site (for example `/rc-beam/`). An empty `.nojekyll` is included so Pages does not run these files through Jekyll.

Open `index.html` in a browser, or from this directory run:

```bash
python3 -m http.server 43123
```

Then open `http://127.0.0.1:43123`. On iPhone, Safari can add it to the Home Screen (`manifest.webmanifest` and the apple-mobile-web-app tags are included).

## Tests

```bash
node --test
```

`js/cop2013.test.js` records independently worked values and the clauses they come from: singly reinforced, doubly reinforced (compression steel at and below 0.87 fy), compression steel required only after redistribution, minimum links, links above the minimum, and failures of the shear-stress limit, the 4% reinforcement limit and the deep-beam limit.

Mobile-width screenshots are in `docs/screenshots/`: `examples.png` (the three examples on one page), `office-beam.png` (office beam in the calculator), `office-steps.png` (calculation steps), `shear-limit.png` (shear stress above the limit).

## Scope of this version

Rectangular section, with the ultimate moment M and ultimate shear V known. Flanged beams, torsion, biaxial bending, combined axial force and moment, prestress, strut-and-tie, direct calculation of deflection and crack width, and columns are not in this version. The notes at the bottom of the page list the clauses that are not checked.
