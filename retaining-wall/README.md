# Retaining wall design

A static page for the external stability of a mass-concrete gravity wall, or of an L-shaped or inverted-T reinforced-concrete cantilever, to Geoguide 1 (GEO, 2020), the continuously updated e-version released on 1 June 2020.

The page is not published until this folder is on the default branch. The intended address is:

https://yarinchuhk-a11y.github.io/42c-eta/retaining-wall/

Partial factors are Tables 6 and 7. With those factors applied, a check passes when the ratio of resistance to action is at least 1. That is the 2020 method, not the single factors of safety in the 1982 edition.

Sliding, overturning and bearing follow Figure 39. Serviceability uses the middle-third rule in §9.2.4. Where that rule is met, overturning is not required. Bearing uses Figure A2 for a level or sloping foundation with φ′ greater than zero. Active pressure on an RC wall is Rankine theory on the virtual back (Figure 15). A gravity wall uses Coulomb theory on the back face (Figure 17). A usual back batter, base wider than the top, is a negative α in that equation.

Reinforcement is not calculated. Sections 4.3.5 and 10.2 leave it to the structural code. The page reports unfactored stem and base actions. Compaction follows Figure 27 when a line load Q1 is entered. Overall stability (§9.2.3(1)) and hydraulic failure (§8.6) are not calculated. Crib walls, gabion walls, counterfort and buttressed walls, reinforced fill (Geoguide 6) and embedded cantilevered walls (Chapter 11) are outside this page. Shear-key mechanisms in Figure 42 are not checked.

The illustrative values use the lower end of Table 8 for compacted fill, and the Table 8 note 6 lower bound of φcv′ for completely decomposed granite as a selected δb. They are not a site assessment. No worked numerical example is printed in Geoguide 1. The tests repeat Figure 15, Figure 17, Figure 27, Figure A2 and an independent Figure 39 equilibrium.

```bash
node --test
```

Open `index.html` in a browser. No build step and no network connection are required.
