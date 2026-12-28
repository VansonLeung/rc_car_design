"""Planar steering geometry. Angles increase counterclockwise from forward (+Y)."""
from math import ceil, floor, acos, atan2, cos, degrees, hypot, pi, remainder, sin

import numpy as np
import shapely as geo

from .model import Layout

EPS = 1e-9
SIDES = ("Left", "Right")


def samples(g: Layout) -> list[float]:
    # Add the exact five bench positions even for asymmetric, fractional limits.
    points = {i / 10 for i in range(ceil(g.low * 10), floor(g.high * 10) + 1)}
    return sorted(points | {g.low, g.low / 2, 0.0, g.high / 2, g.high})


def arm_angles(g: Layout, x: float, r: float) -> list[float]:
    """Clamping gives the closest alignment when the two circles cannot meet."""
    if r <= EPS:
        return [0.0, 0.0]
    theta = atan2(x, -g.rackY)
    cosine = (g.arm**2 + r**2 - g.rod**2) / (2*g.arm*r)
    delta = acos(max(-1, min(1, cosine)))
    return [remainder(theta + sign * delta, 2*pi) for sign in (-1, 1)]


def headings(g: Layout, side: int, travel: list[float]) -> dict:
    """Choose the nearer-to-straight intersection once, then keep its orientation."""
    base = side * (g.rack - g.pivot)
    inner, outer = abs(g.arm - g.rod), g.arm + g.rod

    def solutions(x):
        r = hypot(x, g.rackY)
        if r < inner - EPS or r > outer + EPS:
            return "Unreachable"
        if r <= EPS:
            return "Ambiguous"
        if r - inner <= EPS or outer - r <= EPS:
            return "Singular"
        return arm_angles(g, x, r)

    centre = solutions(base)
    if isinstance(centre, str):
        return dict.fromkeys(travel, centre + " at centre")
    if abs(abs(centre[0]) - abs(centre[1])) < EPS:
        return dict.fromkeys(travel, "Ambiguous at centre")
    branch = int(abs(centre[1]) < abs(centre[0]))
    result = {0: centre[branch]}
    for direction in (-1, 1):
        prev_x, prev_angle = base, centre[branch]
        blocked = False
        for d in sorted((p for p in travel if p * direction > 0), key=abs):
            x = base + d
            pair = solutions(x)
            # A segment can cross the inner forbidden circle between two samples.
            if x * prev_x <= 0 and abs(g.rackY) <= inner + EPS:
                blocked = True
            if isinstance(pair, str):
                result[d] = pair
                blocked = True
            elif blocked:
                result[d] = "Disconnected from centre"
            else:
                prev_angle += remainder(pair[branch] - prev_angle, 2*pi)
                result[d] = prev_angle
            prev_x = x
    return result


def wheel_geometry(g: Layout, side: int, angle: float) -> dict:
    c, u = cos(angle), sin(angle)
    x = side * g.pivot
    cx, cy = x + side*g.offset*c, side*g.offset*u
    outline = [[cx + i*g.width*c/2 - j*g.diameter*u/2,
                cy + i*g.width*u/2 + j*g.diameter*c/2]
               for i, j in ((-1,-1), (1,-1), (1,1), (-1,1))]
    return dict(angle=degrees(angle), centre=[cx, cy],
                hole=[x + g.arm*u, -g.arm*c], outline=outline)


def preview_wheel(g: Layout, side: int, d: float, angle: float | str) -> dict:
    """Keep the rod attached to the rack, leaving any mismatch at the arm."""
    if not isinstance(angle, str):
        return wheel_geometry(g, side, angle)
    rack_x = side * g.rack + d
    x = rack_x - side * g.pivot
    pair = arm_angles(g, x, hypot(x, g.rackY))
    # A local pose may still exist without a continuous path from centre.
    t = min(pair, key=lambda a: (abs(a), side * a))
    wheel = wheel_geometry(g, side, t)
    dx, dy = wheel["hole"][0] - rack_x, wheel["hole"][1] - g.rackY
    distance = hypot(dx, dy)
    if abs(distance - g.rod) > EPS:
        ux, uy = (dx / distance, dy / distance) if distance else (side, 0)
        wheel["rodEnd"] = [rack_x + g.rod * ux, g.rackY + g.rod * uy]
    return wheel


def sweep(g: Layout, at: float | None = None) -> list[dict]:
    """For interactive edits, follow the same branch but only build the requested pose."""
    travel = samples(g)
    if at is not None:
        if not g.low <= at <= g.high:
            raise ValueError("Rack travel outside the configured limits")
        travel = [d for d in travel if min(0, at) <= d <= max(0, at)]
        if at not in travel:
            travel.append(at)
    angles = [headings(g, side, travel) for side in (-1, 1)]
    rows, valid, outlines = [], [], []
    for d in (travel if at is None else [at]):
        row = {"d": d}
        rows.append(row)
        errors = [f"{SIDES[i]} · {a[d]}" for i, a in enumerate(angles)
                  if isinstance(a[d], str)]
        if errors:
            row["error"] = " / ".join(errors)
            row["preview"] = [preview_wheel(g, s, d, a[d])
                              for s, a in zip((-1, 1), angles)]
            continue
        valid.append(row)
        row["wheels"] = [wheel_geometry(g, s, a[d]) for s, a in zip((-1, 1), angles)]
        outlines.extend(w["outline"] for w in row["wheels"])
    if not valid:
        return rows

    # Test all four pairs, including finite rail ends and the opposite rail.
    rails = [geo.box(x, g.railMin, x + g.railWidth, g.railMax) for x in (g.leftX, g.rightX)]
    tyres = geo.polygons(outlines).reshape(-1, 2, 1)
    gaps = geo.distance(tyres, rails).reshape(-1, 4)
    overlaps = geo.area(geo.intersection(tyres, rails)).reshape(-1, 4) > EPS
    pairs = np.argmin(np.where(overlaps, -1, gaps), axis=1)
    for i, row in enumerate(valid):
        pair = int(pairs[i])
        w, r = divmod(pair, 2)
        gap = float(gaps[i, pair])
        status = "Overlap" if overlaps[i, pair] else "Touching" if gap <= EPS else "Clear"
        row.update(gap=gap if status == "Clear" else 0, status=status, tyre=w, rail=r)
        if status == "Clear":
            row["line"] = list(geo.shortest_line(tyres[i, w, 0], rails[r]).coords)
    return rows
