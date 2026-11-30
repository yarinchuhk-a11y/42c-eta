# Solid RC Slab Design

One-way and two-way **solid** slabs to the Hong Kong Buildings Department Code of Practice for Structural Use of Concrete 2013 (2020 Edition, amended to April 2024). The calculation runs in the browser.

This is a calculation aid. It does not replace design review by a qualified engineer.

This is the first page of the three calculators. The beam is at `../rc-beam/` and the column is at `../rc-column/`.

The design load is 1.4 Gk + 1.6 Qk (Table 2.1, combination 1). Gk is the slab self-weight, 24.5 kN/m³ times the thickness, plus the finishing load. Qk is the live load. Clause 2.3.1.1 takes those characteristic loads from the Code of Practice for Dead and Imposed Loads.

## Open

Paths are relative. On the project site the page is `/rc-slab/`. An empty `.nojekyll` is included.

Open `index.html`, or from this directory run:

```bash
python3 -m http.server 43124
```

Then open `http://127.0.0.1:43124`.

## What it designs

Per metre width, for a solid slab on beams or walls:

- One-way spans: the static simple-span moment, Table 6.4, and a projecting cantilever under clause 9.4
- Two-way spans: equations 6.24 to 6.27, or equations 6.28 and 6.29 with Table 6.6
- Flexural resistance by the rectangular-section method in clause 6.1.2.4
- Shear by equation 6.35 and Table 6.8
- Punching by clause 6.1.5.7 when a concentrated load is entered
- Surface crack width by equations 7.1 and 7.2
- Span/effective depth by clause 7.3.4 and the slab column of Table 7.3

Ribbed slabs (clause 6.1.4) and flat slabs (clause 6.1.5) are not included. Nominal cover is typed; it is not taken from an exposure class.

## Tests

```bash
node --test
```

`js/slab2013.test.js` records the Table 6.5 equations, Table 6.4, Table 6.6, a worked one-way slab, clause 9.4.1, and the punching perimeters.

Mobile-width screenshots are in `docs/screenshots/`: `slab.png` (the form and results) and `slab-steps.png` (the calculation steps).
