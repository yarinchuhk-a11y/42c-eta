# Rectangular RC Beam Design

Flexural and shear reinforcement for a **rectangular** reinforced concrete beam, to the Hong Kong Buildings Department Code of Practice for Structural Use of Concrete 2013 (2020 Edition, amended to April 2024). The calculation runs in the browser. It needs no server and no API key.

This is a calculation aid. It does not replace design review by a qualified engineer.

The solid-slab calculator is at `../rc-slab/`. The column calculator is at `../rc-column/`.

One form takes the section, the ultimate moment, shear and torsion, an optional service moment, and the span. The results are the flexural and shear reinforcement, torsion links and longitudinal bars where clause 6.3 requires them, the calculated surface crack width, and the span/effective-depth deflection check.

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

`js/cop2013.test.js` records independently worked values and the clauses they come from: singly reinforced, doubly reinforced (compression steel at and below 0.87 fy), compression steel required only after redistribution, minimum links, links above the minimum, and failures of the shear-stress limit, the 4% reinforcement limit and the deep-beam limit. `js/torsion-sls.test.js` records equation 6.65, Table 6.17, equations 6.67 and 6.68, equations 7.1 and 7.2 with Table 7.1, and the span/effective-depth check in clause 7.3.4.

A mobile-width screenshot of the calculator is in `docs/screenshots/calculator.png`.

## Scope of this version

Rectangular section, with the ultimate moment M, ultimate shear V and ultimate torsion T. Crack width uses the service moment when it is entered, and otherwise the service-stress estimate in Table 7.4 note 2. Deflection is the span/effective-depth check in clause 7.3.4. Flanged beams, biaxial bending, combined axial force and moment, prestress, strut-and-tie, a curvature calculation under clause 7.3.5, and columns are not in this version. The notes at the bottom of the page list the clauses that are not checked.
