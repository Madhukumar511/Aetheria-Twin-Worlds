#!/usr/bin/env python3
"""Generate real enterable multi-material GLB buildings (exterior + open doorway + interior furniture)."""
import json
import os
import struct

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets", "models")


def box_geom(cx, cy, cz, sx, sy, sz):
    hx, hy, hz = sx / 2.0, sy / 2.0, sz / 2.0
    # 24 vertices (4 per face for crisp flat normals)
    faces = [
        # +Z front
        ((-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz), (0, 0, 1)),
        # -Z back
        ((hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz), (0, 0, -1)),
        # +X right
        ((hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz), (1, 0, 0)),
        # -X left
        ((-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz), (-1, 0, 0)),
        # +Y top
        ((-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz), (0, 1, 0)),
        # -Y bottom
        ((-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz), (0, -1, 0)),
    ]
    pos, nrm, idx = [], [], []
    for fi, (a, b, c, d, n) in enumerate(faces):
        base = fi * 4
        for v in (a, b, c, d):
            pos.extend((v[0] + cx, v[1] + cy, v[2] + cz))
            nrm.extend(n)
        idx.extend((base, base + 1, base + 2, base, base + 2, base + 3))
    return pos, nrm, idx


def write_glb(path, materials, parts):
    """materials: list of (name, [r,g,b,a], metallic, roughness, [er,eg,eb])
       parts: list of (mat_index, pos_list, nrm_list, idx_list)
    """
    buf = bytearray()
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []

    def push_bytes(raw, target):
        while len(buf) % 4 != 0:
            buf.append(0)
        offset = len(buf)
        buf.extend(raw)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw), "target": target}
        buffer_views.append(bv)
        return len(buffer_views) - 1

    # Group parts by material
    grouped = {}
    for mi, p, n, idx in parts:
        gp, gn, gi = grouped.setdefault(mi, ([], [], []))
        base = len(gp) // 3
        gp.extend(p)
        gn.extend(n)
        gi.extend(i + base for i in idx)

    primitives = []
    for mi in sorted(grouped.keys()):
        p, n, idx = grouped[mi]
        p_raw = struct.pack("<" + "f" * len(p), *p)
        n_raw = struct.pack("<" + "f" * len(n), *n)
        i_raw = struct.pack("<" + "I" * len(idx), *idx)

        bv_p = push_bytes(p_raw, 34962)
        bv_n = push_bytes(n_raw, 34962)
        bv_i = push_bytes(i_raw, 34963)

        xs = p[0::3]
        ys = p[1::3]
        zs = p[2::3]
        acc_p = len(accessors)
        accessors.append({
            "bufferView": bv_p, "componentType": 5126, "count": len(p) // 3, "type": "VEC3",
            "min": [min(xs), min(ys), min(zs)], "max": [max(xs), max(ys), max(zs)],
        })
        acc_n = len(accessors)
        accessors.append({
            "bufferView": bv_n, "componentType": 5126, "count": len(n) // 3, "type": "VEC3",
        })
        acc_i = len(accessors)
        accessors.append({
            "bufferView": bv_i, "componentType": 5125, "count": len(idx), "type": "SCALAR",
        })
        primitives.append({
            "attributes": {"POSITION": acc_p, "NORMAL": acc_n},
            "indices": acc_i,
            "material": mi,
        })

    meshes.append({"name": os.path.splitext(os.path.basename(path))[0], "primitives": primitives})
    nodes.append({"name": "BuildingRoot", "mesh": 0})

    gltf_mats = []
    for name, rgba, met, rough, em in materials:
        m = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": rgba,
                "metallicFactor": met,
                "roughnessFactor": rough,
            },
        }
        if em:
            m["emissiveFactor"] = em
        gltf_mats.append(m)

    gltf = {
        "asset": {"version": "2.0", "generator": "aetheria-build-enterable-glbs"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": gltf_mats,
        "buffers": [{"byteLength": len(buf)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    while len(buf) % 4 != 0:
        buf.append(0)

    total_len = 12 + 8 + len(json_bytes) + 8 + len(buf)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(buf), 0x004E4942))
        f.write(buf)
    print(f"Wrote {path} ({total_len} bytes, {len(primitives)} materials)")


def build_enterable_house(filename, W, D, H, door_w, door_h, ext_col, trim_col, roof_col, style):
    # Materials:
    # 0 exterior wood, 1 interior floor/wood, 2 dark trim/beams, 3 roof shingle, 4 warm lantern glow, 5 stone/cloth
    mats = [
        ("ExteriorWood", ext_col, 0.04, 0.86, None),
        ("InteriorWood", [0.42, 0.28, 0.16, 1.0], 0.02, 0.88, None),
        ("DarkTrim", trim_col, 0.08, 0.78, None),
        ("RoofShingle", roof_col, 0.05, 0.90, None),
        ("WarmLantern", [1.0, 0.88, 0.62, 1.0], 0.0, 0.35, [1.0, 0.72, 0.32]),
        ("StoneHearth", [0.46, 0.44, 0.41, 1.0], 0.04, 0.92, None),
    ]
    parts = []
    wt = 0.28  # wall thickness

    def add(mi, cx, cy, cz, sx, sy, sz):
        p, n, idx = box_geom(cx, cy, cz, sx, sy, sz)
        parts.append((mi, p, n, idx))

    # Ground foundation / interior plank floor (slight skirt to ground on slopes)
    add(5, 0, -0.45, 0, W + 0.6, 0.95, D + 0.6)
    add(1, 0, 0.08, 0, W - 0.1, 0.16, D - 0.1)

    # Back wall (-Z) solid
    add(0, 0, H / 2, -D / 2 + wt / 2, W, H, wt)
    # Left wall (-X) solid
    add(0, -W / 2 + wt / 2, H / 2, 0, wt, H, D)
    # Right wall (+X) solid
    add(0, W / 2 - wt / 2, H / 2, 0, wt, H, D)

    # Front wall (+Z) split around real open doorway!
    seg_w = (W - door_w) / 2.0
    add(0, -W / 2 + seg_w / 2, H / 2, D / 2 - wt / 2, seg_w, H, wt)
    add(0, W / 2 - seg_w / 2, H / 2, D / 2 - wt / 2, seg_w, H, wt)
    # Header lintel above doorway
    lint_h = H - door_h
    if lint_h > 0.05:
        add(0, 0, door_h + lint_h / 2, D / 2 - wt / 2, door_w, lint_h, wt)

    # Door frame trim
    add(2, -door_w / 2 - 0.08, door_h / 2, D / 2 + 0.05, 0.16, door_h, 0.34)
    add(2, door_w / 2 + 0.08, door_h / 2, D / 2 + 0.05, 0.16, door_h, 0.34)
    add(2, 0, door_h + 0.09, D / 2 + 0.05, door_w + 0.32, 0.18, 0.36)

    # Exterior glowing windows on front flanks + sides
    for sx in (-1, 1):
        wx = sx * (W / 2 - seg_w / 2)
        add(4, wx, 2.0, D / 2 + 0.03, min(1.3, seg_w * 0.55), 1.1, 0.08)
        add(2, wx, 2.0, D / 2 + 0.06, min(1.45, seg_w * 0.62), 0.12, 0.12)
        add(4, sx * (W / 2 + 0.03), 2.1, -0.5, 0.08, 1.15, 1.5)

    # Front porch deck + posts + awning roof
    porch_d = 2.2
    add(1, 0, 0.04, D / 2 + porch_d / 2, W + 0.3, 0.18, porch_d)
    for sx in (-W / 2 + 0.2, -door_w / 2 - 0.35, door_w / 2 + 0.35, W / 2 - 0.2):
        add(2, sx, 1.65, D / 2 + porch_d - 0.18, 0.18, 3.15, 0.18)
    add(3, 0, 3.35, D / 2 + porch_d / 2, W + 0.7, 0.22, porch_d + 0.4)

    # Ceiling + pitched layered roof
    add(2, 0, H + 0.12, 0, W + 0.8, 0.26, D + 0.8)
    for step in range(4):
        frac = step / 4.0
        add(3, 0, H + 0.38 + step * 0.34, 0, W + 0.9 - frac * 2.2, 0.36, D + 0.9 - frac * 1.4)

    # Cozy interior furniture & glowing lantern (different per building!)
    if style == "saloon":
        # Long bar counter + shelf + stools + overhead warm chandelier
        add(2, 0, 0.58, -D / 2 + 1.8, W * 0.68, 1.05, 0.85)
        add(1, 0, 1.12, -D / 2 + 1.8, W * 0.72, 0.12, 0.98)
        for sx in (-2.4, -0.8, 0.8, 2.4):
            add(2, sx, 0.42, -D / 2 + 2.85, 0.42, 0.76, 0.42)
        add(4, 0, H - 0.85, 0.2, 0.9, 0.35, 0.9)
        add(2, 0, H - 0.38, 0.2, 0.08, 0.72, 0.08)
        # Side wooden table
        add(1, -W / 2 + 1.7, 0.46, 0.9, 1.4, 0.78, 1.0)
        add(4, 0, door_h + 0.48, D / 2 + 0.55, 0.26, 0.34, 0.26)
    else:
        # Safehouse: stone fireplace hearth, bed, table & hanging lantern
        add(5, -W / 2 + 0.75, 1.35, -D / 2 + 1.3, 1.15, 2.6, 1.8)
        add(4, -W / 2 + 1.35, 0.55, -D / 2 + 1.3, 0.2, 0.55, 0.65)
        # Bed in far right corner
        add(2, W / 2 - 1.55, 0.35, -D / 2 + 1.45, 2.1, 0.45, 1.35)
        add(5, W / 2 - 1.55, 0.68, -D / 2 + 1.45, 2.0, 0.28, 1.25)
        # Craft table + warm hanging lantern
        add(1, W / 2 - 1.5, 0.52, 1.1, 1.45, 0.82, 0.9)
        add(4, 0, H - 0.75, 0.0, 0.45, 0.42, 0.45)
        add(2, 0, H - 0.28, 0.0, 0.06, 0.55, 0.06)
        add(4, -door_w / 2 - 0.5, door_h - 0.15, D / 2 + 0.35, 0.24, 0.32, 0.24)

    write_glb(os.path.join(OUT_DIR, filename), mats, parts)


if __name__ == "__main__":
    build_enterable_house(
        "saloon-enterable.glb",
        W=11.0, D=9.0, H=4.4, door_w=2.4, door_h=2.85,
        ext_col=[0.46, 0.27, 0.14, 1.0],
        trim_col=[0.20, 0.12, 0.07, 1.0],
        roof_col=[0.24, 0.16, 0.11, 1.0],
        style="saloon",
    )
    build_enterable_house(
        "safehouse-enterable.glb",
        W=8.6, D=7.6, H=4.0, door_w=2.2, door_h=2.75,
        ext_col=[0.38, 0.26, 0.16, 1.0],
        trim_col=[0.18, 0.12, 0.08, 1.0],
        roof_col=[0.21, 0.23, 0.19, 1.0],
        style="safehouse",
    )
