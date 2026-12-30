#!/usr/bin/env python3
"""AETHERIA GT supercar -> assets/models/supercar-gt.glb

Procedural coachwork, no external model: the body and glass canopy are
lofted through authored cross-section stations (smooth-shaded, like a
clay model), then dressed with panel gaps, intakes, LED lights, a
carbon splitter/diffuser/spoiler, lathe-profile tyres, split-spoke
rims, drilled brake discs with calipers, mirrors and a visible
interior (seats, dash, wheel, console) under tinted glass.

Conventions match the game (assets/js/models.js / car.js):
  nose +Z, ground Y=0, real scale (4.91 m long, 2.01 m wide,
  wheelbase 3.07 m). Moving parts are separate nodes with pivots
  BEFORE detail (OnMars3D-style workflow, see assets/CAR.md):
  wheelXX_suspension (y travel) > wheelXX_steer (rotation.y) >
  wheelXX_spin (rotation.x), doorL/doorR (front-hinge rotation.y),
  hood (rear-hinge rotation.x), interior (LOD-toggleable).
  Materials named Paint, Glass, TailLight, HeadLight so the engine
  can light them and adjust paint/dust/wear at runtime.
Paint uses KHR_materials_clearcoat (three.js GLTFLoader -> physical).

Run:  python3 assets/tools/make_supercar_gt.py
"""
import io, json, math, os, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "..", "models", "supercar-gt.glb")

# ---------------------------------------------------------------- mesh kit
class Part:
    """One material's geometry: shared verts => smooth, split => flat."""
    def __init__(self):
        self.pos, self.uv, self.idx = [], [], []
    def v(self, p, uv=(0.0, 0.0)):
        self.pos.append([float(p[0]), float(p[1]), float(p[2])])
        self.uv.append([float(uv[0]), float(uv[1])])
        return len(self.pos) - 1
    def tri(self, a, b, c):
        self.idx += [a, b, c]
    def quad(self, a, b, c, d):
        self.tri(a, b, c); self.tri(a, c, d)
    def finish(self):
        pos = np.array(self.pos, dtype=np.float64)
        idx = np.array(self.idx, dtype=np.uint32).reshape(-1, 3)
        nrm = np.zeros_like(pos)
        a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
        fn = np.cross(b - a, c - a)
        for k in range(3):
            np.add.at(nrm, idx[:, k], fn)
        ln = np.linalg.norm(nrm, axis=1, keepdims=True)
        nrm = nrm / np.maximum(ln, 1e-12)
        return pos.astype(np.float32), nrm.astype(np.float32), \
            np.array(self.uv, dtype=np.float32), idx.reshape(-1)

def rot_m(rx=0.0, ry=0.0, rz=0.0):
    cx, sx, cy, sy, cz, sz = (math.cos(rx), math.sin(rx), math.cos(ry),
                              math.sin(ry), math.cos(rz), math.sin(rz))
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Ry @ Rx @ Rz

def xf(p, center, R):
    q = R @ np.array(p, dtype=np.float64)
    return (q[0] + center[0], q[1] + center[1], q[2] + center[2])

def box(part, center, size, rx=0.0, ry=0.0, rz=0.0, uv_scale=1.0):
    R = rot_m(rx, ry, rz); hx, hy, hz = [s / 2 for s in size]
    faces = [  # (normal axis sign, 4 corners CCW seen from outside)
        (( hx, -hy,  hz), ( hx, -hy, -hz), ( hx,  hy, -hz), ( hx,  hy,  hz)),
        ((-hx, -hy, -hz), (-hx, -hy,  hz), (-hx,  hy,  hz), (-hx,  hy, -hz)),
        ((-hx,  hy,  hz), ( hx,  hy,  hz), ( hx,  hy, -hz), (-hx,  hy, -hz)),
        ((-hx, -hy, -hz), ( hx, -hy, -hz), ( hx, -hy,  hz), (-hx, -hy,  hz)),
        ((-hx, -hy,  hz), ( hx, -hy,  hz), ( hx,  hy,  hz), (-hx,  hy,  hz)),
        (( hx, -hy, -hz), (-hx, -hy, -hz), (-hx,  hy, -hz), ( hx,  hy, -hz)),
    ]
    for f in faces:
        ids = [part.v(xf(p, center, R),
                      ((p[0] + p[2]) * uv_scale, (p[1] + p[2]) * uv_scale))
               for p in f]
        part.quad(*ids)

def cylinder(part, center, r0, r1, length, axis="z", seg=20,
             rx=0.0, ry=0.0, rz=0.0, cap=True, uv_rep=4.0):
    R = rot_m(rx, ry, rz)
    def pt(r, a, t):
        if axis == "z":   p = (r * math.cos(a), r * math.sin(a), t)
        elif axis == "x": p = (t, r * math.cos(a), r * math.sin(a))
        else:             p = (r * math.cos(a), t, r * math.sin(a))
        return xf(p, center, R)
    rings = []
    for (r, t) in ((r0, -length / 2), (r1, length / 2)):
        rings.append([part.v(pt(r, i / seg * 2 * math.pi, t),
                             (i / seg * uv_rep, t)) for i in range(seg + 1)])
    for i in range(seg):
        part.quad(rings[0][i], rings[0][i + 1], rings[1][i + 1], rings[1][i])
    if cap:
        for ri, (r, t) in enumerate(((r0, -length / 2), (r1, length / 2))):
            c = part.v(xf((0, 0, t) if axis == "z" else
                          ((t, 0, 0) if axis == "x" else (0, t, 0)), center, R),
                       (0.5, 0.5))
            for i in range(seg):
                if ri == 0: part.tri(c, rings[ri][i + 1], rings[ri][i])
                else:       part.tri(c, rings[ri][i], rings[ri][i + 1])

def ellipsoid(part, center, radii, rx=0.0, ry=0.0, rz=0.0, seg=18, rings=12):
    R = rot_m(rx, ry, rz); grid = []
    for j in range(rings + 1):
        phi = j / rings * math.pi
        row = []
        for i in range(seg + 1):
            th = i / seg * 2 * math.pi
            p = (radii[0] * math.sin(phi) * math.cos(th),
                 radii[1] * math.cos(phi),
                 radii[2] * math.sin(phi) * math.sin(th))
            row.append(part.v(xf(p, center, R), (i / seg * 2, j / rings)))
        grid.append(row)
    for j in range(rings):
        for i in range(seg):
            part.quad(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])

def torus(part, center, R0, tube, rx=0.0, ry=0.0, rz=0.0, seg=28, tseg=10,
          arc=(0.0, 2 * math.pi), flat_x=1.0):
    """Torus in the YZ plane (axis X) before rotation."""
    R = rot_m(rx, ry, rz); grid = []
    for j in range(seg + 1):
        a = arc[0] + (arc[1] - arc[0]) * j / seg
        cy, cz = R0 * math.cos(a), R0 * math.sin(a)
        row = []
        for i in range(tseg + 1):
            b = i / tseg * 2 * math.pi
            p = (tube * math.cos(b) * flat_x,
                 cy + tube * math.sin(b) * math.cos(a),
                 cz + tube * math.sin(b) * math.sin(a))
            row.append(part.v(xf(p, center, R), (j / seg * 6, i / tseg)))
        grid.append(row)
    for j in range(seg):
        for i in range(tseg):
            part.quad(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])

def tube(part, points, r, seg=10):
    """Swept tube along a polyline (struts, stalks)."""
    pts = [np.array(p, dtype=np.float64) for p in points]
    rings = []
    for k, p in enumerate(pts):
        d = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)])
        d = d / max(np.linalg.norm(d), 1e-9)
        u = np.cross(d, [1, 0, 0])
        if np.linalg.norm(u) < 0.1: u = np.cross(d, [0, 0, 1])
        u /= np.linalg.norm(u); w = np.cross(d, u)
        rings.append([part.v(tuple(p + r * (math.cos(i / seg * 2 * math.pi) * u +
                                            math.sin(i / seg * 2 * math.pi) * w)),
                             (i / seg * 2, k)) for i in range(seg + 1)])
    for k in range(len(rings) - 1):
        for i in range(seg):
            part.quad(rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i])

def catmull(points, samples):
    """Smooth-sample a 2D profile polyline."""
    pts = [points[0]] + list(points) + [points[-1]]
    out = []
    for s in range(samples):
        t = s / (samples - 1) * (len(points) - 1)
        i = min(int(t), len(points) - 2); f = t - i
        p0, p1, p2, p3 = pts[i], pts[i + 1], pts[i + 2], pts[i + 3]
        out.append(tuple(
            0.5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * f +
                   (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * f * f +
                   (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * f ** 3)
            for d in (0, 1)))
    return out

def loft(part, stations, profile, ring_pts=30, cap_start=True, cap_end=True,
         uv_u=4.0, arch_z=()):
    # arch_z: wheel centres; lower flank pinches in there so the tyre
    # sits in a real recess instead of behind a flat body panel
    """stations: (z, half_width, y_bottom, y_top). profile: half-section
    (x_factor, y_factor) from bottom-centre to top-centre."""
    half = catmull(profile, ring_pts // 2 + 1)
    ring_def = half + [(-x, y) for (x, y) in reversed(half[1:-1])]
    rings = []
    for (z, w, yb, yt) in stations:
        row = []
        for i, (xf_, yf) in enumerate(ring_def):
            pinch = 1.0
            for wz in arch_z:
                inf = math.exp(-(((z - wz) / 0.36) ** 2))
                low = max(0.0, min(1.0, (0.62 - yf) / 0.38))
                pinch = min(pinch, 1.0 - 0.25 * inf * low)
            row.append(part.v((xf_ * w * pinch, yb + yf * (yt - yb), z),
                              (i / len(ring_def) * uv_u, z * 0.5)))
        rings.append(row)
    n = len(ring_def)
    for k in range(len(rings) - 1):
        for i in range(n):
            part.quad(rings[k][i], rings[k][(i + 1) % n],
                      rings[k + 1][(i + 1) % n], rings[k + 1][i])
    for cap, k, flip in ((cap_start, 0, True), (cap_end, len(rings) - 1, False)):
        if not cap: continue
        z, w, yb, yt = stations[k]
        c = part.v((0, (yb + yt) / 2, z), (0.5, z * 0.5))
        for i in range(n):
            if flip: part.tri(c, rings[k][(i + 1) % n], rings[k][i])
            else:    part.tri(c, rings[k][i], rings[k][(i + 1) % n])

def ribbon(part, rows):
    """rows: list of point rows (same length) -> smooth sheet."""
    grid = [[part.v(p, (i * 0.4, k * 0.4)) for i, p in enumerate(row)]
            for k, row in enumerate(rows)]
    for k in range(len(rows) - 1):
        for i in range(len(rows[0]) - 1):
            part.quad(grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i])

def disc(part, center, r, axis_x=True, seg=28, arc=None):
    c = part.v(center, (0.5, 0.5))
    a0, a1 = arc if arc else (0.0, 2 * math.pi)
    ring = [part.v((center[0], center[1] + r * math.cos(a0 + (a1 - a0) * i / seg),
                    center[2] + r * math.sin(a0 + (a1 - a0) * i / seg)),
                   (0.5 + 0.5 * math.cos(a0 + (a1 - a0) * i / seg),
                    0.5 + 0.5 * math.sin(a0 + (a1 - a0) * i / seg)))
            for i in range(seg + 1)]
    for i in range(seg):
        part.tri(c, ring[i], ring[i + 1])
        part.tri(c, ring[i + 1], ring[i])  # double-sided arch backing

# ---------------------------------------------------------------- textures
def png(img):
    buf = io.BytesIO(); img.save(buf, "PNG"); return buf.getvalue()

def jpg(img):
    buf = io.BytesIO(); img.save(buf, "JPEG", quality=84); return buf.getvalue()

def tex_carbon():
    S = 256; img = Image.new("RGB", (S, S), (16, 17, 20)); d = ImageDraw.Draw(img)
    cell = 16
    for y in range(S // cell):
        for x in range(S // cell):
            horiz = (x + y) % 2 == 0
            for k in range(cell):
                t = k / cell
                v = int(28 + 46 * math.sin(t * math.pi))
                if horiz: d.line([(x * cell, y * cell + k), (x * cell + cell, y * cell + k)], fill=(v, v + 2, v + 6))
                else:     d.line([(x * cell + k, y * cell), (x * cell + k, y * cell + cell)], fill=(v, v + 2, v + 6))
    return jpg(img)

def tex_tread():
    W, H = 256, 128; img = Image.new("RGB", (W, H), (24, 24, 26)); d = ImageDraw.Draw(img)
    for x in range(0, W, 32):
        d.polygon([(x, 8), (x + 20, H // 2), (x, H - 8), (x + 10, H - 8),
                   (x + 30, H // 2), (x + 10, 8)], fill=(44, 44, 48))
    for y in (10, H // 2, H - 13):
        d.rectangle([0, y, W, y + 4], fill=(10, 10, 11))
    return jpg(img)

def tex_mesh():
    S = 256; img = Image.new("RGB", (S, S), (8, 9, 11)); d = ImageDraw.Draw(img)
    for y in range(0, S, 16):
        for x in range(0, S, 16):
            d.ellipse([x + 2, y + 2, x + 14, y + 14], outline=(52, 56, 62), width=3)
    return jpg(img)

def tex_plate():
    img = Image.new("RGB", (512, 128), (238, 240, 236)); d = ImageDraw.Draw(img)
    d.rectangle([4, 4, 507, 123], outline=(30, 60, 140), width=6)
    try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 58)
    except Exception: font = ImageFont.load_default()
    d.text((256, 64), "AETHERIA GT", fill=(18, 24, 60), font=font, anchor="mm")
    return png(img)

def tex_leather():
    S = 256; rng = np.random.default_rng(7)
    base = np.zeros((S, S, 3), dtype=np.uint8)
    noise = rng.integers(-9, 10, (S, S, 1))
    base[:] = (38, 34, 36)
    img = Image.fromarray(np.clip(base.astype(int) + noise, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    for i in range(0, S, 32):
        d.line([(i, 0), (i, S)], fill=(52, 46, 48), width=2)
    return jpg(img)

def tex_disc():
    S = 256; img = Image.new("RGB", (S, S), (150, 154, 160)); d = ImageDraw.Draw(img)
    for r in (118, 96, 74):
        d.ellipse([S/2 - r, S/2 - r, S/2 + r, S/2 + r], outline=(105, 109, 116), width=5)
    for k in range(24):
        a = k / 24 * 2 * math.pi
        x, y = S/2 + 104 * math.cos(a), S/2 + 104 * math.sin(a)
        d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(70, 73, 79))
    d.ellipse([S/2 - 46, S/2 - 46, S/2 + 46, S/2 + 46], fill=(58, 60, 66))
    return jpg(img)

TEXTURES = {"carbon": tex_carbon, "tread": tex_tread, "mesh": tex_mesh,
            "plate": tex_plate, "leather": tex_leather, "disc": tex_disc}

# ---------------------------------------------------------------- materials
# name: (baseColor RGBA linear-ish sRGB factors, metallic, roughness, extras)
MATERIALS = {
    "Paint":      dict(color=(0.62, 0.045, 0.06, 1), metallic=0.85, roughness=0.34,
                       clearcoat=1.0, clearcoat_roughness=0.06, double=True),
    "Glass":      dict(color=(0.035, 0.06, 0.09, 0.82), metallic=0.9, roughness=0.06,
                       clearcoat=1.0, clearcoat_roughness=0.03, blend=True, double=True),
    "Carbon":     dict(color=(1, 1, 1, 1), metallic=0.55, roughness=0.42,
                       texture="carbon", clearcoat=0.7, clearcoat_roughness=0.18, double=True),
    "TrimBlack":  dict(color=(0.02, 0.02, 0.025, 1), metallic=0.3, roughness=0.62, double=True),
    "GrilleDark": dict(color=(1, 1, 1, 1), metallic=0.4, roughness=0.7, texture="mesh"),
    "Chrome":     dict(color=(0.85, 0.88, 0.92, 1), metallic=1.0, roughness=0.12),
    "MirrorGlass":dict(color=(0.55, 0.65, 0.75, 1), metallic=1.0, roughness=0.03),
    "HeadLight":  dict(color=(0.85, 0.93, 1.0, 1), metallic=0.2, roughness=0.15,
                       emissive=(0.65, 0.82, 1.0), emissive_strength=2.2),
    "TailLight":  dict(color=(0.35, 0.01, 0.02, 1), metallic=0.2, roughness=0.25,
                       emissive=(1.0, 0.05, 0.09), emissive_strength=3.0),
    "Tire":       dict(color=(1, 1, 1, 1), metallic=0.0, roughness=0.94, texture="tread"),
    "RimDark":    dict(color=(0.10, 0.105, 0.12, 1), metallic=0.95, roughness=0.28),
    "BrakeDisc":  dict(color=(1, 1, 1, 1), metallic=0.9, roughness=0.38, texture="disc", double=True),
    "Caliper":    dict(color=(0.75, 0.06, 0.05, 1), metallic=0.35, roughness=0.35),
    "Interior":   dict(color=(0.045, 0.045, 0.055, 1), metallic=0.05, roughness=0.85),
    "SeatLeather":dict(color=(1, 1, 1, 1), metallic=0.0, roughness=0.78, texture="leather"),
    "SeatAccent": dict(color=(0.55, 0.05, 0.06, 1), metallic=0.0, roughness=0.7),
    "ScreenGlow": dict(color=(0.02, 0.10, 0.13, 1), metallic=0.1, roughness=0.3,
                       emissive=(0.1, 0.75, 0.85), emissive_strength=1.4),
    "Plate":      dict(color=(1, 1, 1, 1), metallic=0.1, roughness=0.5, texture="plate"),
    "ExhaustDark":dict(color=(0.015, 0.015, 0.02, 1), metallic=0.6, roughness=0.6),
}

class Node:
    def __init__(self, name, translation=(0, 0, 0)):
        self.name, self.translation = name, translation
        self.parts, self.children = {}, []
    def part(self, mat):
        return self.parts.setdefault(mat, Part())
    def add(self, child):
        self.children.append(child); return child

# ---------------------------------------------------------------- coachwork
BODY_PROFILE = [(0, 0), (0.52, 0.0), (0.82, 0.03), (0.97, 0.14), (1.0, 0.34),
                (0.995, 0.55), (0.95, 0.76), (0.84, 0.90), (0.60, 0.985), (0, 1.0)]
BODY_STATIONS = [  # z, half-width, y-bottom, y-top(shoulder/hood/deck)
    (-2.44, 0.80, 0.34, 0.84), (-2.34, 0.93, 0.24, 0.89), (-2.08, 0.985, 0.19, 0.92),
    (-1.82, 1.00, 0.17, 0.905), (-1.55, 1.005, 0.17, 0.89), (-1.24, 0.975, 0.17, 0.865),
    (-0.85, 0.935, 0.17, 0.845), (-0.30, 0.925, 0.17, 0.835), (0.30, 0.935, 0.17, 0.845),
    (0.85, 0.965, 0.17, 0.865), (1.24, 0.995, 0.17, 0.845), (1.52, 1.005, 0.17, 0.815),
    (1.86, 0.975, 0.18, 0.745), (2.16, 0.925, 0.21, 0.665), (2.38, 0.845, 0.27, 0.59),
    (2.47, 0.70, 0.35, 0.545),
]
CANOPY_PROFILE = [(0, 0), (0.58, 0.01), (0.90, 0.08), (1.0, 0.28), (0.96, 0.52),
                  (0.82, 0.76), (0.55, 0.93), (0, 1.0)]
CANOPY_STATIONS = [  # base sunk into the body so glass emerges from the deck
    (-1.34, 0.46, 0.66, 0.97), (-1.08, 0.71, 0.62, 1.13), (-0.66, 0.785, 0.62, 1.255),
    (-0.16, 0.80, 0.62, 1.295), (0.34, 0.79, 0.62, 1.275), (0.74, 0.745, 0.62, 1.185),
    (1.08, 0.58, 0.64, 1.005), (1.34, 0.38, 0.68, 0.885),
]

def canopy_top(z):
    st = CANOPY_STATIONS
    for k in range(len(st) - 1):
        if st[k][0] <= z <= st[k + 1][0]:
            t = (z - st[k][0]) / (st[k + 1][0] - st[k][0])
            return st[k][3] + t * (st[k + 1][3] - st[k][3])
    return st[-1][3]

def build_body(root):
    paint, carbon, trim = root.part("Paint"), root.part("Carbon"), root.part("TrimBlack")
    loft(paint, BODY_STATIONS, BODY_PROFILE, ring_pts=34, arch_z=(1.52, -1.55))
    loft(root.part("Glass"), CANOPY_STATIONS, CANOPY_PROFILE, ring_pts=30)
    # engine cover behind the glass, with louvres
    loft(paint, [(-2.10, 0.60, 0.78, 0.925), (-1.78, 0.70, 0.78, 0.955),
                 (-1.42, 0.72, 0.78, 0.985), (-1.16, 0.64, 0.78, 1.00)],
         CANOPY_PROFILE, ring_pts=24)
    for i in range(5):
        z = -1.98 + i * 0.17
        box(carbon, (0, 0.945 + i * 0.012, z), (0.86 - i * 0.03, 0.022, 0.085), rx=-0.10)
    # painted roof panel over the glasshouse
    rows = []
    for z in (-1.02, -0.66, -0.16, 0.34, 0.62):
        top = canopy_top(z) + 0.022
        rows.append([(x, top - (x * x) * 0.22, z) for x in
                     (-0.46, -0.34, -0.18, 0.0, 0.18, 0.34, 0.46)])
    ribbon(paint, rows)
    # shark-fin antenna + wiper
    ellipsoid(paint, (0, canopy_top(-0.88) + 0.045, -0.88), (0.022, 0.075, 0.14), rx=0.25)
    box(trim, (0.18, 0.94, 1.13), (0.035, 0.016, 0.62), rx=0.62, rz=0.10)

    for s in (-1, 1):
        # wheel-arch trim + dark inner arch (front z=1.52, rear z=-1.55)
        for (wz, wr) in ((1.52, 0.455), (-1.55, 0.465)):
            torus(carbon, (s * 0.985, 0.37, wz), wr, 0.048, seg=26, tseg=10,
                  arc=(-(math.pi/2 + 0.38), math.pi/2 + 0.38), flat_x=0.55)
            disc(trim, (s * 0.795, 0.37, wz), wr + 0.02, arc=(-1.95, 1.95))
        # side skirt, door shut-lines, handle, side intake scoop
        box(carbon, (s * 0.925, 0.205, -0.02), (0.11, 0.15, 2.24))
        box(trim, (s * 0.938, 0.56, 0.62), (0.016, 0.52, 0.022))
        box(trim, (s * 0.945, 0.56, -0.62), (0.016, 0.52, 0.022))
        box(trim, (s * 0.942, 0.335, 0.0), (0.016, 0.022, 1.24))
        box(root.part("Chrome"), (s * 0.952, 0.755, -0.42), (0.028, 0.032, 0.26))
        box(trim, (s * 0.945, 0.58, -0.95), (0.07, 0.30, 0.55), rx=0.06)
        box(paint, (s * 0.955, 0.745, -0.95), (0.06, 0.05, 0.58), rx=0.06)
        # mirrors on stalks
        tube(paint, [(s * 0.86, 0.90, 0.80), (s * 0.99, 0.97, 0.83),
                     (s * 1.04, 1.00, 0.84)], 0.026, seg=8)
        ellipsoid(paint, (s * 1.06, 1.015, 0.84), (0.075, 0.062, 0.115))
        box(root.part("MirrorGlass"), (s * 1.06, 1.015, 0.728), (0.115, 0.095, 0.014))
        # hood vents + front corner intakes + canards
        box(carbon, (s * 0.36, 0.752, 1.78), (0.28, 0.022, 0.44), rx=0.16)
        box(root.part("GrilleDark"), (s * 0.72, 0.40, 2.34), (0.40, 0.26, 0.12),
            ry=s * -0.30)
        box(carbon, (s * 0.93, 0.30, 2.30), (0.16, 0.022, 0.34), ry=s * 0.18, rz=s * -0.10)
        # headlights: housing, LED blade, three projector lenses
        box(trim, (s * 0.56, 0.615, 2.335), (0.56, 0.13, 0.10), ry=s * 0.30, rz=s * -0.07)
        box(root.part("HeadLight"), (s * 0.56, 0.645, 2.375), (0.52, 0.038, 0.045),
            ry=s * 0.30, rz=s * -0.07)
        for li in range(3):
            lx = s * (0.40 + li * 0.155)
            cylinder(root.part("Chrome"), (lx, 0.575, 2.385 - abs(li - 1) * 0.012),
                     0.042, 0.046, 0.05, axis="z", seg=14)
            cylinder(root.part("HeadLight"), (lx, 0.575, 2.412 - abs(li - 1) * 0.012),
                     0.030, 0.030, 0.012, axis="z", seg=14)
    # nose: intake, splitter, badge
    box(root.part("GrilleDark"), (0, 0.385, 2.435), (1.18, 0.25, 0.10), rx=0.10)
    box(carbon, (0, 0.145, 2.34), (1.90, 0.065, 0.58))
    box(carbon, (0, 0.185, 2.58), (1.70, 0.028, 0.10))
    cylinder(root.part("Chrome"), (0, 0.545, 2.475), 0.052, 0.052, 0.025, axis="z", seg=18)
    # tail: black panel, full-width light bar, plate, diffuser, exhausts
    box(trim, (0, 0.63, -2.415), (1.72, 0.36, 0.09))
    box(root.part("TailLight"), (0, 0.79, -2.472), (1.68, 0.072, 0.05))
    for s in (-1, 1):
        box(root.part("TailLight"), (s * 0.90, 0.79, -2.375), (0.30, 0.072, 0.05),
            ry=s * -0.62)
        for ex in (0.40, 0.60):
            cylinder(root.part("Chrome"), (s * ex, 0.335, -2.47), 0.047, 0.050, 0.20,
                     axis="z", seg=16, cap=False)
            cylinder(root.part("ExhaustDark"), (s * ex, 0.335, -2.565), 0.040, 0.040,
                     0.015, axis="z", seg=16)
    box(root.part("Plate"), (0, 0.565, -2.478), (0.56, 0.145, 0.025))
    box(carbon, (0, 0.26, -2.36), (1.82, 0.22, 0.36), rx=-0.08)
    for i in range(5):
        box(carbon, (-0.64 + i * 0.32, 0.235, -2.44), (0.04, 0.26, 0.30), rx=-0.08)
    cylinder(root.part("Chrome"), (0.965, 0.72, -1.28), 0.062, 0.062, 0.025,
             axis="x", seg=16)  # fuel cap
    # rear wing: airfoil loft across X, endplates, swan-neck struts
    wing = carbon
    airfoil = [(0.20, 0.0), (0.12, 0.028), (-0.02, 0.038), (-0.16, 0.026),
               (-0.21, 0.004), (-0.16, -0.018), (0.0, -0.026), (0.14, -0.016)]
    stations = [(-0.97, 0.82, 1.175, -2.06), (-0.55, 0.97, 1.205, -2.10),
                (0.0, 1.0, 1.22, -2.12), (0.55, 0.97, 1.205, -2.10),
                (0.97, 0.82, 1.175, -2.06)]
    rings = []
    for (x, chord, y, zc) in stations:
        rings.append([wing.v((x, y + py, zc + pz * chord), (x, pz))
                      for (pz, py) in airfoil])
    n = len(airfoil)
    for k in range(len(rings) - 1):
        for i in range(n):
            wing.quad(rings[k][i], rings[k][(i + 1) % n],
                      rings[k + 1][(i + 1) % n], rings[k + 1][i])
    for s in (-1, 1):
        box(carbon, (s * 0.985, 1.15, -2.07), (0.03, 0.20, 0.46), rx=0.10)
        tube(carbon, [(s * 0.44, 0.94, -1.92), (s * 0.44, 1.06, -2.02),
                      (s * 0.44, 1.19, -2.13)], 0.034, seg=10)

def build_interior(root):
    interior, leather = root.part("Interior"), root.part("SeatLeather")
    accent = root.part("SeatAccent")
    box(interior, (0, 0.93, 0.80), (1.46, 0.24, 0.42), rx=-0.14)       # dash
    box(interior, (0, 0.855, 0.02), (0.32, 0.17, 0.92))                  # console
    box(root.part("ScreenGlow"), (0, 1.035, 0.60), (0.38, 0.22, 0.025), rx=-0.22)
    torus(interior, (-0.39, 0.985, 0.50), 0.165, 0.023, ry=math.pi / 2, rx=0.32,
          seg=26, tseg=10)                                               # wheel
    box(interior, (-0.39, 0.975, 0.50), (0.30, 0.045, 0.035), rx=0.32)
    cylinder(interior, (-0.39, 0.985, 0.50), 0.055, 0.055, 0.07, axis="z", seg=14)
    cylinder(root.part("Chrome"), (0, 0.97, 0.18), 0.018, 0.018, 0.10, axis="y", seg=10)
    ellipsoid(interior, (0, 1.035, 0.18), (0.035, 0.045, 0.035))         # shifter
    for s in (-1, 1):
        x = s * 0.39
        ellipsoid(leather, (x, 0.815, -0.02), (0.275, 0.095, 0.31))      # cushion
        ellipsoid(leather, (x, 0.98, -0.36), (0.275, 0.27, 0.105), rx=-0.26)  # back
        ellipsoid(leather, (x, 1.165, -0.465), (0.155, 0.085, 0.075), rx=-0.26)
        for b in (-1, 1):
            ellipsoid(leather, (x + b * 0.24, 0.96, -0.33), (0.075, 0.24, 0.13),
                      rx=-0.26)                                          # bolsters
        box(accent, (x, 0.99, -0.262), (0.10, 0.42, 0.03), rx=-0.26)     # stripe

# ---------------------------------------------------------------- wheels
def lathe_x(part, profile, seg=40, uv_rep=14.0):
    rings = []
    for (x, r) in profile:
        rings.append([part.v((x, r * math.cos(i / seg * 2 * math.pi),
                              r * math.sin(i / seg * 2 * math.pi)),
                             (i / seg * uv_rep, x * 3)) for i in range(seg + 1)])
    for k in range(len(rings) - 1):
        for i in range(seg):
            part.quad(rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i])

def build_wheel(name, x, z, radius, width):
    s = 1 if x > 0 else -1
    # suspension node: runtime drives .y travel per wheel
    susp = Node(name + "_suspension", (x, radius, z))
    cylinder(susp.part("TrimBlack"), (-s * 0.16, 0.30, 0), 0.034, 0.034,
             0.58, axis="y", seg=10, rz=s * 0.48)          # damper strut
    for k in range(4):                                     # coil spring
        torus(susp.part("Caliper"), (-s * (0.10 + k * 0.045),
              0.16 + k * 0.11, 0), 0.062, 0.013, seg=18, tseg=6)
    steer = susp.add(Node(name + "_steer"))
    spin = steer.add(Node(name + "_spin"))
    hw = width / 2
    # tyre: lathe profile, rounded shoulders, flat tread band
    prof = [(-hw, radius * 0.66), (-hw, radius * 0.86), (-hw * 0.92, radius * 0.965),
            (-hw * 0.55, radius), (hw * 0.55, radius), (hw * 0.92, radius * 0.965),
            (hw, radius * 0.86), (hw, radius * 0.66)]
    lathe_x(spin.part("Tire"), prof, seg=44)
    torus(spin.part("Tire"), (s * (hw - 0.004), 0, 0), radius * 0.80, 0.012,
          seg=40, tseg=8, flat_x=0.5)                                    # sidewall ring
    rim, chrome = spin.part("RimDark"), spin.part("Chrome")
    cylinder(rim, (0, 0, 0), radius * 0.645, radius * 0.645, width * 0.82,
             axis="x", seg=32, cap=False)                                # barrel
    torus(rim, (s * hw * 0.86, 0, 0), radius * 0.645, 0.030, seg=40, tseg=10)
    torus(chrome, (s * hw * 0.92, 0, 0), radius * 0.645, 0.011, seg=40, tseg=8)
    for k in range(5):                                                   # split spokes
        for off in (-0.11, 0.11):
            a = k / 5 * 2 * math.pi + off
            cy, cz = math.cos(a) * radius * 0.36, math.sin(a) * radius * 0.36
            box(rim, (s * hw * 0.72, cy, cz), (0.055, radius * 0.62, 0.052), rx=a)
    cylinder(rim, (s * hw * 0.72, 0, 0), 0.062, 0.062, 0.07, axis="x", seg=18)
    cylinder(chrome, (s * hw * 0.80, 0, 0), 0.034, 0.034, 0.03, axis="x", seg=14)
    for k in range(5):                                                   # lug nuts
        a = k / 5 * 2 * math.pi + 0.3
        cylinder(chrome, (s * hw * 0.79, math.cos(a) * 0.048, math.sin(a) * 0.048),
                 0.011, 0.011, 0.025, axis="x", seg=8)
    disc(spin.part("TrimBlack"), (s * hw * 0.05, 0, 0), radius * 0.645, seg=32)
    # drilled brake disc (spins) + caliper (fixed to steer node)
    disc(spin.part("BrakeDisc"), (s * hw * 0.30, 0, 0), radius * 0.50, seg=36)
    cylinder(spin.part("BrakeDisc"), (0, 0, 0), radius * 0.50, radius * 0.50,
             width * 0.34, axis="x", seg=36, cap=False)
    box(steer.part("Caliper"), (s * hw * 0.34, radius * 0.30, -radius * 0.34),
        (0.10, 0.20, 0.13), rx=0.7)
    return susp

def build_doors_hood(root):
    # doors: pivot on the FRONT hinge line, panel extends rearward.
    # Dark gap frame sits 12 mm inboard and 30 mm proud all round so
    # the shut-line reads at close inspection (panel-gap check).
    for s, nm in ((-1, "doorL"), (1, "doorR")):
        door = root.add(Node(nm, (s * 0.925, 0.62, 0.44)))
        box(door.part("TrimBlack"), (-s * 0.012, -0.02, -0.62),
            (0.020, 0.57, 1.26))                            # gap frame
        box(door.part("Paint"), (s * 0.014, -0.02, -0.62),
            (0.034, 0.52, 1.18), rz=s * 0.03)               # door skin
        box(door.part("Paint"), (s * 0.010, 0.30, -0.55),
            (0.030, 0.10, 1.02))                            # shoulder crease
        box(door.part("Chrome"), (s * 0.040, 0.16, -1.02),
            (0.028, 0.032, 0.24))                           # handle
        box(door.part("Carbon"), (s * 0.030, -0.24, -0.62),
            (0.030, 0.07, 1.10))                            # lower blade
        box(door.part("Paint"), (s * 0.10, 0.46, -0.02),
            (0.20, 0.035, 0.05))                            # mirror arm
        box(door.part("Paint"), (s * 0.20, 0.48, -0.02),
            (0.09, 0.13, 0.24))                             # mirror cap
        box(door.part("MirrorGlass"), (s * 0.20, 0.48, -0.145),
            (0.075, 0.11, 0.012))
    # hood: pivot on the REAR hinge line, panel slopes to the nose
    hood = root.add(Node("hood", (0, 0.875, 0.82)))
    box(hood.part("TrimBlack"), (0, -0.028, 0.62), (1.30, 0.020, 1.30),
        rx=0.105)                                           # gap frame
    box(hood.part("Paint"), (0, -0.008, 0.62), (1.24, 0.034, 1.24),
        rx=0.105)                                           # hood skin
    for s in (-1, 1):
        box(hood.part("Carbon"), (s * 0.34, 0.022, 0.78),
            (0.30, 0.022, 0.52), rx=0.105)                  # vents
        box(hood.part("TrimBlack"), (s * 0.58, 0.012, 0.62),
            (0.022, 0.020, 1.18), rx=0.105)                 # shut-lines
    box(hood.part("Chrome"), (0, 0.030, 0.30), (0.10, 0.018, 0.10),
        rx=0.105)                                           # badge

def build_car():
    root = Node("supercar-gt")
    build_body(root)
    build_doors_hood(root)
    interior = root.add(Node("interior"))   # LOD: hidden at distance
    build_interior(interior)
    root.add(build_wheel("wheelFL", -0.855, 1.52, 0.365, 0.30))
    root.add(build_wheel("wheelFR", 0.855, 1.52, 0.365, 0.30))
    root.add(build_wheel("wheelRL", -0.845, -1.55, 0.378, 0.345))
    root.add(build_wheel("wheelRR", 0.845, -1.55, 0.378, 0.345))
    return root

# ---------------------------------------------------------------- GLB writer
def write_glb(root, path):
    blob = bytearray(); views, accessors, meshes, nodes = [], [], [], []
    images, textures, materials = [], [], []
    tex_index = {}
    def add_view(data, target=None):
        while len(blob) % 4: blob.append(0)
        off = len(blob); blob.extend(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target: v["target"] = target
        views.append(v); return len(views) - 1
    def add_accessor(data, comp, typ, count, minmax=None):
        a = {"bufferView": add_view(data, 34962 if typ != "SCALAR" else 34963),
             "componentType": comp, "type": typ, "count": count}
        if minmax: a["min"], a["max"] = minmax
        accessors.append(a); return len(accessors) - 1
    def texture_id(name):
        if name not in tex_index:
            data = TEXTURES[name]()
            images.append({"bufferView": add_view(data),
                           "mimeType": "image/png" if name == "plate" else "image/jpeg",
                           "name": name})
            textures.append({"source": len(images) - 1, "sampler": 0})
            tex_index[name] = len(textures) - 1
        return tex_index[name]
    mat_index = {}
    def material_id(name):
        if name in mat_index: return mat_index[name]
        d = MATERIALS[name]
        pbr = {"baseColorFactor": list(d["color"]), "metallicFactor": d["metallic"],
               "roughnessFactor": d["roughness"]}
        if d.get("texture"):
            tid = texture_id(d["texture"])
            pbr["baseColorTexture"] = {"index": tid}
        m = {"name": name, "pbrMetallicRoughness": pbr}
        if d.get("emissive"):
            m["emissiveFactor"] = list(d["emissive"])
            if d.get("emissive_strength", 1) != 1:
                m.setdefault("extensions", {})["KHR_materials_emissive_strength"] = \
                    {"emissiveStrength": d["emissive_strength"]}
        if d.get("clearcoat"):
            m.setdefault("extensions", {})["KHR_materials_clearcoat"] = {
                "clearcoatFactor": d["clearcoat"],
                "clearcoatRoughnessFactor": d.get("clearcoat_roughness", 0.1)}
        if d.get("blend"): m["alphaMode"] = "BLEND"
        if d.get("double"): m["doubleSided"] = True
        materials.append(m); mat_index[name] = len(materials) - 1
        return mat_index[name]
    total_tris = 0
    def emit(node):
        nonlocal total_tris
        prims = []
        for mat_name, part in node.parts.items():
            if not part.idx: continue
            pos, nrm, uv, idx = part.finish()
            total_tris += len(idx) // 3
            prims.append({
                "attributes": {
                    "POSITION": add_accessor(pos.tobytes(), 5126, "VEC3", len(pos),
                        (pos.min(axis=0).tolist(), pos.max(axis=0).tolist())),
                    "NORMAL": add_accessor(nrm.tobytes(), 5126, "VEC3", len(nrm)),
                    "TEXCOORD_0": add_accessor(uv.tobytes(), 5126, "VEC2", len(uv)),
                },
                "indices": add_accessor(
                    idx.astype(np.uint16 if len(pos) < 65536 else np.uint32).tobytes(),
                    5123 if len(pos) < 65536 else 5125, "SCALAR", len(idx)),
                "material": material_id(mat_name),
            })
        entry = {"name": node.name}
        if any(node.translation): entry["translation"] = list(node.translation)
        if prims:
            meshes.append({"name": node.name, "primitives": prims})
            entry["mesh"] = len(meshes) - 1
        nodes.append(entry); my = len(nodes) - 1
        kids = [emit(c) for c in node.children]
        if kids: entry["children"] = kids
        return my
    root_id = emit(root)
    gltf = {
        "asset": {"version": "2.0", "generator": "Aetheria make_supercar_gt.py"},
        "scene": 0, "scenes": [{"name": "supercar-gt", "nodes": [root_id]}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "textures": textures, "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987,
                      "wrapS": 10497, "wrapT": 10497}],
        "accessors": accessors, "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
        "extensionsUsed": ["KHR_materials_clearcoat",
                           "KHR_materials_emissive_strength"],
    }
    js = json.dumps(gltf).encode()
    while len(js) % 4: js += b" "
    while len(blob) % 4: blob.append(0)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(blob), 0x004E4942)); f.write(blob)
    return total_tris, len(blob) + len(js) + 28

if __name__ == "__main__":
    root = build_car()
    tris, size = write_glb(root, os.path.normpath(OUT))
    print(f"supercar-gt.glb: {tris} tris, {size/1024:.0f} KB -> {os.path.normpath(OUT)}")
