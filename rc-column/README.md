# Rectangular RC column design

A static page for a rectangular reinforced-concrete column to the Code of Practice for Structural Use of Concrete 2013 (2020 Edition), including the February 2022, June 2023 and April 2024 amendments. It is the third calculator, after the slab and the beam. The live page is served from this repository:

https://yarinchuhk-a11y.github.io/42c-eta/rc-column/

The February 2022 amendment adds plain-concrete linings at clause 6.2.3 and is not used. The June 2023 amendment does not change clauses 6.2.1 or 9.5. The April 2024 amendment adds Figure 9.5(g), (h) and (i) for the arrangement of links. Hooks of at least 135° are required by clause 9.5.2.2. Those figures are not the source of the hook rule.

`h` is the dimension in the plane of `Mx`. `b` is the dimension in the plane of `My`. The inputs are the ultimate axial force and the end moments. There is no gravity-load build-up: clause 6.2.1 takes those actions as already known.

The clear height and the end conditions give `le = β lo` (equation 6.46, Tables 6.11 and 6.12). A column is short when both `lex/h` and `ley/b` are below 15 if braced in that plane, or below 10 if unbraced. The design moment is not taken below `emin N`, with `emin` equal to `0.05` times the side but not more than 20 mm. For biaxial bending that minimum is applied about one axis at a time.

For a slender axis that is actually bent, the additional moment is `N au` from equations 6.48 to 6.52. In the deflection factor, `b` is the smaller side unless bending is already significant about both axes, in which case clause 6.2.1.3(f) uses the dimension in that plane. A uniaxial column that is treated as biaxial only because `le/h` exceeds 20 or `h/b` is at least 3 keeps the smaller side in that factor, with no initial minor-axis moment and with the minor-axis additional moment included. Braced columns use equation 6.53 for the moment inside the height. Where both axes are bent, equations 6.57 and 6.58 turn the pair into one increased moment, with `β` from Table 6.14. `K` in equation 6.49 is taken for the arrangement being checked. Clause 6.2.1.3(a) still allows `K = 1`.

The section is then checked with the assumptions of clause 6.1.2.4(a), which clause 6.2.1.4(a) adopts. The concrete stress block is Figure 6.1: `0.45 fcu` over `0.9x` for `fcu` not above 45 N/mm², and over `0.8x` for the higher grades this page accepts. The compression strain is 0.0035, which clause 6.1.2.4(c) states for `fcu` not above 60 N/mm². This page stops at that grade. Shear is checked in both planes, `Vx` with `Mx` and `h`, and `Vy` with `My` and `b`. Where the clause 6.2.1.4(e)(ii) waiver does not apply and `v` exceeds `vc′`, links follow Table 6.2 with `vc` replaced by `vc′`, using the greater of `v − vc′` and `vr`. For `vc`, only bars in tension count as `As`.

Longitudinal bars are at least 12 mm, and at least 0.8% and not more than 6% for a vertically cast column. Lapping every bar at one section is limited to 40% of the breadth in that layer; if the arrangement exceeds it, the page warns to stagger the laps or use couplers, and it does not reject the section for that reason. Nominal cover is checked against the aggregate size, and cover to a main bar (nominal cover plus the link diameter) is checked against the bar diameter. Table 4.2 is noted as durability guidance and is not applied without an exposure class. The links follow clauses 9.5.2.1 and 9.5.2.2. End condition 4 is available only for an unbraced column.

Circular columns, plain columns and interaction charts are not included. The Code gives the section method above instead of a chart with tabulated coordinates.

```bash
node --test
```

Open `index.html` in a browser. No build step and no network connection are required.
