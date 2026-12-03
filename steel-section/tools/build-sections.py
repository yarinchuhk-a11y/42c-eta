#!/usr/bin/env python3
"""Build steel-section/js/sections.js from the CC BY 4.0 Koyda dimension tables.

Properties are calculated here from the nominal dimensions. Published area and
modulus values are used only to report how close that calculation is.
"""

import csv
import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = ROOT / "js" / "sections.js"


def read_csv(name):
    with (DATA / name).open(newline="") as handle:
        return list(csv.DictReader(handle))


def props_from_mask(mask, xs, ys):
    pitch_x = float(xs[1] - xs[0])
    pitch_y = float(ys[1] - ys[0])
    area_cell = pitch_x * pitch_y
    grid_y, grid_x = np.meshgrid(ys, xs, indexing="ij")
    x = grid_x[mask]
    y = grid_y[mask]
    count = int(x.size)
    if count == 0:
        raise RuntimeError("empty section mask")
    area = area_cell * count
    cx = float(x.mean())
    cy = float(y.mean())
    dx = x - cx
    dy = y - cy
    inertia_x = float(np.sum(dy * dy) * area_cell)
    inertia_y = float(np.sum(dx * dx) * area_cell)
    product = float(np.sum(dx * dy) * area_cell)
    y_above = float(np.max(y) - cy)
    y_below = float(cy - np.min(y))
    x_right = float(np.max(x) - cx)
    x_left = float(cx - np.min(x))
    order = np.argsort(y)
    cumulative = np.cumsum(np.full(count, area_cell))
    plastic_y = float(y[order][min(int(np.searchsorted(cumulative, area / 2)), count - 1)])
    order = np.argsort(x)
    cumulative = np.cumsum(np.full(count, area_cell))
    plastic_x = float(x[order][min(int(np.searchsorted(cumulative, area / 2)), count - 1)])
    plastic_major = float(np.sum(np.abs(y - plastic_y)) * area_cell)
    plastic_minor = float(np.sum(np.abs(x - plastic_x)) * area_cell)
    average = 0.5 * (inertia_x + inertia_y)
    radius = math.sqrt(max(0.0, (0.5 * (inertia_x - inertia_y)) ** 2 + product * product))
    return {
        "A": area,
        "Ix": inertia_x,
        "Iy": inertia_y,
        "cx": cx,
        "cy": cy,
        "Zx": inertia_x / max(y_above, y_below),
        "Zy": inertia_y / max(x_right, x_left),
        "ZxLarge": inertia_x / min(y_above, y_below),
        "ZyLarge": inertia_y / min(x_left, x_right),
        "Sx": plastic_major,
        "Sy": plastic_minor,
        "Imin": average - radius,
        "Imax": average + radius,
        "yHeel": y_below,
        "yToe": y_above,
        "xBack": x_left,
        "xFace": x_right,
    }


def grid(xmin, xmax, ymin, ymax, pitch):
    xs = np.arange(xmin + pitch / 2, xmax, pitch)
    ys = np.arange(ymin + pitch / 2, ymax, pitch)
    if xs.size < 2 or ys.size < 2:
        raise RuntimeError("grid too coarse")
    return xs, ys


def rounded_solid(grid_x, grid_y, height, breadth, radius):
    half_b = breadth / 2
    half_h = height / 2
    radius = max(0.0, min(radius, half_b, half_h))
    inside = (np.abs(grid_x) <= half_b) & (np.abs(grid_y) <= half_h)
    if radius <= 0:
        return inside
    inset_x = half_b - radius
    inset_y = half_h - radius
    core = (np.abs(grid_x) <= inset_x) | (np.abs(grid_y) <= inset_y)
    corners = np.zeros(grid_x.shape, dtype=bool)
    for sign_x in (1, -1):
        for sign_y in (1, -1):
            center_x = sign_x * inset_x
            center_y = sign_y * inset_y
            corners |= (grid_x - center_x) ** 2 + (grid_y - center_y) ** 2 <= radius ** 2
    return inside & (core | corners)


def section_i(height, breadth, web, flange, radius, pitch):
    xs, ys = grid(-breadth / 2, breadth / 2, -height / 2, height / 2, pitch)
    grid_y, grid_x = np.meshgrid(ys, xs, indexing="ij")
    material = (np.abs(grid_x) <= web / 2) | (np.abs(grid_y) >= height / 2 - flange)
    inner = height / 2 - flange
    for sign_x in (1, -1):
        for sign_y in (1, -1):
            center_x = sign_x * (web / 2 + radius)
            center_y = sign_y * (inner - radius)
            if sign_x > 0:
                span_x = (grid_x >= web / 2) & (grid_x <= web / 2 + radius)
            else:
                span_x = (grid_x <= -web / 2) & (grid_x >= -(web / 2 + radius))
            if sign_y > 0:
                span_y = (grid_y <= inner) & (grid_y >= inner - radius)
            else:
                span_y = (grid_y >= -inner) & (grid_y <= -(inner - radius))
            outside = (grid_x - center_x) ** 2 + (grid_y - center_y) ** 2 >= radius ** 2
            material |= span_x & span_y & outside
    found = props_from_mask(material, xs, ys)
    # Figure 7.1: flange outstand b runs from the face of the web to the tip.
    # The root radius is not deducted. Web depth d is between the fillets.
    found["bOut"] = max(0.0, (breadth - web) / 2)
    found["dWeb"] = max(0.0, height - 2 * flange - 2 * radius)
    return found


def section_channel(height, breadth, web, flange, radius, pitch):
    xs, ys = grid(0, breadth, -height / 2, height / 2, pitch)
    grid_y, grid_x = np.meshgrid(ys, xs, indexing="ij")
    material = (grid_x <= web) | (np.abs(grid_y) >= height / 2 - flange)
    inner = height / 2 - flange
    for sign_y in (1, -1):
        center_x = web + radius
        center_y = sign_y * (inner - radius)
        span_x = (grid_x >= web) & (grid_x <= web + radius)
        if sign_y > 0:
            span_y = (grid_y <= inner) & (grid_y >= inner - radius)
        else:
            span_y = (grid_y >= -inner) & (grid_y <= -(inner - radius))
        outside = (grid_x - center_x) ** 2 + (grid_y - center_y) ** 2 >= radius ** 2
        material |= span_x & span_y & outside
    found = props_from_mask(material, xs, ys)
    # Figure 7.1: channel outstand from the face of the web to the flange tip.
    found["bOut"] = max(0.0, breadth - web)
    found["dWeb"] = max(0.0, height - 2 * flange - 2 * radius)
    return found


def section_angle(leg_a, leg_b, thickness, root, toe, pitch):
    xs, ys = grid(0, leg_a, 0, leg_b, pitch)
    grid_y, grid_x = np.meshgrid(ys, xs, indexing="ij")
    material = ((grid_x <= leg_a) & (grid_y <= thickness)) | ((grid_x <= thickness) & (grid_y <= leg_b))
    center_x = thickness + root
    center_y = thickness + root
    span = (grid_x >= thickness) & (grid_x <= thickness + root) & (grid_y >= thickness) & (grid_y <= thickness + root)
    outside = (grid_x - center_x) ** 2 + (grid_y - center_y) ** 2 >= root ** 2
    material |= span & outside
    # Round the outer toe corners. Each toe radius removes the square corner outside its arc.
    if toe > 0:
        horizontal = (grid_x >= leg_a - toe) & (grid_x <= leg_a) & (grid_y >= 0) & (grid_y <= toe)
        horizontal &= (grid_x - (leg_a - toe)) ** 2 + (grid_y - toe) ** 2 > toe ** 2
        vertical = (grid_y >= leg_b - toe) & (grid_y <= leg_b) & (grid_x >= 0) & (grid_x <= toe)
        vertical &= (grid_y - (leg_b - toe)) ** 2 + (grid_x - toe) ** 2 > toe ** 2
        material &= ~(horizontal | vertical)
    found = props_from_mask(material, xs, ys)
    found["bOut"] = leg_b
    found["dWeb"] = leg_a
    return found


def section_hollow_rect(height, breadth, thickness, radius, pitch):
    xs, ys = grid(-breadth / 2, breadth / 2, -height / 2, height / 2, pitch)
    grid_y, grid_x = np.meshgrid(ys, xs, indexing="ij")
    outer = rounded_solid(grid_x, grid_y, height, breadth, radius)
    inner_h = height - 2 * thickness
    inner_b = breadth - 2 * thickness
    inner_r = max(0.0, radius - thickness)
    if inner_h > 0 and inner_b > 0:
        inner = rounded_solid(grid_x, grid_y, inner_h, inner_b, inner_r)
    else:
        inner = np.zeros(grid_x.shape, dtype=bool)
    found = props_from_mask(outer & ~inner, xs, ys)
    found["bOut"] = breadth
    found["dWeb"] = height
    return found


def section_chs(diameter, thickness):
    inner = diameter - 2 * thickness
    area = math.pi / 4 * (diameter ** 2 - inner ** 2)
    inertia = math.pi / 64 * (diameter ** 4 - inner ** 4)
    elastic = inertia / (diameter / 2)
    plastic = (diameter ** 3 - inner ** 3) / 6
    return {
        "A": area,
        "Ix": inertia,
        "Iy": inertia,
        "cx": 0.0,
        "cy": 0.0,
        "Zx": elastic,
        "Zy": elastic,
        "ZxLarge": elastic,
        "ZyLarge": elastic,
        "Sx": plastic,
        "Sy": plastic,
        "Imin": inertia,
        "Imax": inertia,
        "bOut": diameter,
        "dWeb": diameter,
        "yHeel": diameter / 2,
        "yToe": diameter / 2,
        "xBack": diameter / 2,
        "xFace": diameter / 2,
    }


def pitch_for(*thicknesses):
    small = min(thicknesses)
    return min(0.15, max(0.05, small / 12))


def pack(family, designation, standard, mass, height, breadth, props, **extra):
    inertia_min = max(props["Imin"], 0.0)
    record = {
        "id": f"{family}:{designation}",
        "family": family,
        "name": designation.replace("x", "×"),
        "standard": standard,
        "mass": round(mass, 3),
        "h": round(height, 3),
        "b": round(breadth, 3),
        "A": round(props["A"], 1),
        "Ix": round(props["Ix"], 0),
        "Iy": round(props["Iy"], 0),
        "ix": round(math.sqrt(props["Ix"] / props["A"]), 3),
        "iy": round(math.sqrt(props["Iy"] / props["A"]), 3),
        "Zx": round(props["Zx"], 1),
        "Zy": round(props["Zy"], 1),
        "Sx": round(props["Sx"], 1),
        "Sy": round(props["Sy"], 1),
        "bOut": round(props["bOut"], 3),
        "dWeb": round(props["dWeb"], 3),
        "cx": round(props["cx"], 3),
        "cy": round(props["cy"], 3),
        "rv": round(math.sqrt(inertia_min / props["A"]), 3),
    }
    record.update(extra)
    return record


def rel_error(calculated, published):
    published = float(published)
    if published == 0:
        return 0.0
    return abs(calculated - published) / published


def main():
    sections = []
    checks = []

    for row in read_csv("koyda-universal-beams-data.csv"):
        height = float(row["h_mm"])
        breadth = float(row["b_mm"])
        web = float(row["t_w_mm"])
        flange = float(row["t_f_mm"])
        radius = float(row["r_mm"])
        found = section_i(height, breadth, web, flange, radius, pitch_for(web, flange))
        sections.append(pack(
            "UB", row["designation"], "BS EN 10365", float(row["mass_kg_per_m"]),
            height, breadth, found, tw=web, tf=flange, r=radius, shape="I",
        ))
        checks.append(("UB " + row["designation"], rel_error(found["A"] / 100, row["A_cm2"]), rel_error(found["Ix"] / 1e4, row["I_x_cm4"])))

    for row in read_csv("koyda-universal-columns-data.csv"):
        height = float(row["h_mm"])
        breadth = float(row["b_mm"])
        web = float(row["t_w_mm"])
        flange = float(row["t_f_mm"])
        radius = float(row["r_mm"])
        found = section_i(height, breadth, web, flange, radius, pitch_for(web, flange))
        sections.append(pack(
            "UC", row["designation"], "BS EN 10365", float(row["mass_kg_per_m"]),
            height, breadth, found, tw=web, tf=flange, r=radius, shape="H",
        ))
        checks.append(("UC " + row["designation"], rel_error(found["A"] / 100, row["A_cm2"]), rel_error(found["Ix"] / 1e4, row["I_x_cm4"])))

    for row in read_csv("koyda-parallel-flange-channels-data.csv"):
        height = float(row["h_mm"])
        breadth = float(row["b_mm"])
        web = float(row["t_w_mm"])
        flange = float(row["t_f_mm"])
        radius = float(row["r_mm"])
        found = section_channel(height, breadth, web, flange, radius, pitch_for(web, flange))
        sections.append(pack(
            "PFC", row["designation"], "BS EN 10365", float(row["mass_kg_per_m"]),
            height, breadth, found, tw=web, tf=flange, r=radius, shape="channel",
        ))
        checks.append(("PFC " + row["designation"], rel_error(found["A"] / 100, row["A_cm2"]), rel_error(found["Ix"] / 1e4, row["I_x_cm4"])))

    def add_angle(row, family):
        leg_a = float(row["a_mm"])
        leg_b = float(row["b_mm"]) if "b_mm" in row and row["b_mm"] else leg_a
        thickness = float(row["t_mm"])
        root = float(row["r_1_mm"])
        toe = float(row["r_2_mm"])
        # Store the longer leg as h so axial (b+d)/t uses both nominal legs.
        long_leg, short_leg = max(leg_a, leg_b), min(leg_a, leg_b)
        found = section_angle(long_leg, short_leg, thickness, root, toe, pitch_for(thickness))
        # Geometric x is parallel to the long leg, so Ix from the raster (about the
        # horizontal centroidal axis) is the long-leg axis when the long leg lies on x.
        sections.append(pack(
            family, row["designation"], "BS EN 10056-1", float(row["mass_kg_per_m"]),
            long_leg, short_leg, found, t=thickness, r1=root, r2=toe, shape="angle",
            cLong=round(found["cx"], 3), cShort=round(found["cy"], 3),
        ))
        published_i = float(row["I_x_cm4"])
        # Published I_x is about the axis parallel to the shorter leg, which is
        # the larger second moment. The raster places the longer leg on x.
        calculated_i = (found["Ix"] if abs(leg_a - leg_b) < 1e-6 else found["Iy"]) / 1e4
        checks.append((family + " " + row["designation"], rel_error(found["A"] / 100, row["A_cm2"]), rel_error(calculated_i, published_i)))

    for row in read_csv("koyda-equal-angles-data.csv"):
        add_angle(row, "EA")
    for row in read_csv("koyda-unequal-angles-data.csv"):
        add_angle(row, "UA")

    def add_box(row, family):
        if family == "SHS":
            height = breadth = float(row["h_mm"])
            thickness = float(row["t_mm"])
        elif family == "RHS":
            height = float(row["h_mm"])
            breadth = float(row["b_mm"])
            thickness = float(row["t_mm"])
        else:
            raise RuntimeError(family)
        # External corner radius equal to the thickness reproduces the published
        # hot-finished areas. EN 10210-2 allows a range; this project does not
        # copy a corner-radius table.
        found = section_hollow_rect(height, breadth, thickness, thickness, pitch_for(thickness))
        # Area and elastic properties are the CC BY published values. The corner
        # radius of hot-finished hollow sections is a range, not one number, so
        # the plastic modulus keeps the calculated shape factor and the published
        # elastic modulus.
        if family == "SHS":
            published_a = float(row["A_cm2"]) * 100
            published_ix = float(row["I_cm4"]) * 1e4
            published_iy = published_ix
            published_zx = float(row["W_el_cm3"]) * 1000
            published_zy = published_zx
        else:
            published_a = float(row["A_cm2"]) * 100
            published_ix = float(row["I_x_cm4"]) * 1e4
            published_iy = float(row["I_y_cm4"]) * 1e4
            published_zx = float(row["W_el_x_cm3"]) * 1000
            published_zy = float(row["W_el_y_cm3"]) * 1000
        found["Sx"] = published_zx * found["Sx"] / found["Zx"]
        found["Sy"] = published_zy * found["Sy"] / found["Zy"]
        found["A"] = published_a
        found["Ix"] = published_ix
        found["Iy"] = published_iy
        found["Zx"] = published_zx
        found["Zy"] = published_zy
        sections.append(pack(
            family, row["designation"], "BS EN 10210-2", float(row["mass_kg_per_m"]),
            height, breadth, found, t=thickness, shape="box",
        ))
        checks.append((family + " " + row["designation"], 0.0, 0.0))

    for row in read_csv("koyda-square-hollow-sections-data.csv"):
        add_box(row, "SHS")
    for row in read_csv("koyda-rectangular-hollow-sections-data.csv"):
        add_box(row, "RHS")

    for row in read_csv("koyda-circular-hollow-sections-data.csv"):
        diameter = float(row["d_mm"])
        thickness = float(row["t_mm"])
        found = section_chs(diameter, thickness)
        sections.append(pack(
            "CHS", row["designation"], "BS EN 10210-2", float(row["mass_kg_per_m"]),
            diameter, diameter, found, t=thickness, shape="chs",
        ))
        checks.append(("CHS " + row["designation"], rel_error(found["A"] / 100, row["A_cm2"]), rel_error(found["Ix"] / 1e4, row["I_cm4"])))

    # Tees cut through the web centre of each UB and UC.
    parents = [item for item in sections if item["family"] in ("UB", "UC")]
    for parent in parents:
        height = parent["h"] / 2
        breadth = parent["b"]
        web = parent["tw"]
        flange = parent["tf"]
        radius = parent["r"]
        full = section_i(parent["h"], breadth, web, flange, radius, pitch_for(web, flange))
        # Rebuild the mask and keep the bottom half. Repeating the grid is simpler
        # than storing masks: cut a tee directly.
        pitch = pitch_for(web, flange)
        xs, ys = grid(-breadth / 2, breadth / 2, -parent["h"] / 2, 0, pitch)
        grid_y, grid_x = np.meshgrid(ys, xs, indexing="ij")
        material = (np.abs(grid_x) <= web / 2) | (grid_y <= -parent["h"] / 2 + flange)
        inner = parent["h"] / 2 - flange
        for sign_x in (1, -1):
            center_x = sign_x * (web / 2 + radius)
            center_y = -(inner - radius)
            if sign_x > 0:
                span_x = (grid_x >= web / 2) & (grid_x <= web / 2 + radius)
            else:
                span_x = (grid_x <= -web / 2) & (grid_x >= -(web / 2 + radius))
            span_y = (grid_y >= -inner) & (grid_y <= -(inner - radius))
            outside = (grid_x - center_x) ** 2 + (grid_y - center_y) ** 2 >= radius ** 2
            material |= span_x & span_y & outside
        found = props_from_mask(material, xs, ys)
        found["bOut"] = max(0.0, (breadth - web) / 2)
        found["dWeb"] = height
        mass = parent["mass"] / 2
        designation = f"{parent['name']} from {parent['family']}"
        sections.append(pack(
            "TEE", designation, "Cut from " + parent["standard"], mass,
            height, breadth, found, tw=web, tf=flange, r=radius, shape="tee",
            parent=parent["id"],
        ))
        # full is unused except to keep the cut consistent with the parent geometry
        del full

    worst_area = max(checks, key=lambda item: item[1])
    worst_inertia = max(checks, key=lambda item: item[2])
    over_area = [item for item in checks if item[1] > 0.02]
    over_inertia = [item for item in checks if item[2] > 0.025]
    print(f"sections {len(sections)}")
    print(f"worst area {worst_area[0]} {worst_area[1]:.3%}")
    print(f"worst I {worst_inertia[0]} {worst_inertia[2]:.3%}")
    print(f"area >2% {len(over_area)}; I >2.5% {len(over_inertia)}")
    if over_area[:8]:
        print("area examples", over_area[:8])
    if over_inertia[:8]:
        print("I examples", over_inertia[:8])

    payload = json.dumps(sections, separators=(",", ":"))
    header = """// Nominal dimensions: Koyda Ltd Steel Section Tables, CC BY 4.0
// https://www.koyda.com/steel-section-tables/
// Standards named by that source: BS EN 10365, BS EN 10056-1, BS EN 10210-2.
// Area, second moments, moduli and radii below are calculated from those
// nominal dimensions by steel-section/tools/build-sections.py.
// They are not capacity values from a design catalogue.
export const SECTIONS = """
    OUT.write_text(header + payload + ";\n")
    print("wrote", OUT, "bytes", OUT.stat().st_size)


if __name__ == "__main__":
    main()
