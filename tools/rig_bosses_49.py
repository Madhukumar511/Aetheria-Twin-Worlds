#!/usr/bin/env python3
"""Pure-Python glTF 2.0 49-bone auto-rigger for Aetheria's A-pose bosses.
Reads static float32 GLBs, embeds a real 49-joint humanoid/wyvern skin
(JOINTS_0, WEIGHTS_0, inverseBindMatrices), and writes clean valid GLBs.
"""
import json, math, os, struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_glb(path):
    with open(path, 'rb') as f:
        magic, ver, length = struct.unpack('<4sII', f.read(12))
        assert magic == b'glTF' and ver == 2, f'Bad GLB: {path}'
        clen, ctype = struct.unpack('<II', f.read(8))
        assert ctype == 0x4E4F534A
        gltf = json.loads(f.read(clen).decode('utf-8'))
        blen, btype = struct.unpack('<II', f.read(8))
        assert btype == 0x004E4942
        blob = bytearray(f.read(blen))
    return gltf, blob


def write_glb(path, gltf, blob):
    jbytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    jpad = (4 - (len(jbytes) % 4)) % 4
    jbytes += b' ' * jpad
    bpad = (4 - (len(blob) % 4)) % 4
    blob = bytes(blob) + b'\x00' * bpad
    total = 12 + 8 + len(jbytes) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<II', len(jbytes), 0x4E4F534A))
        f.write(jbytes)
        f.write(struct.pack('<II', len(blob), 0x004E4942))
        f.write(blob)


def read_vec3(gltf, blob, acc_idx):
    acc = gltf['accessors'][acc_idx]
    bv = gltf['bufferViews'][acc['bufferView']]
    off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    stride = bv.get('byteStride', 12)
    cnt = acc['count']
    out = []
    for i in range(cnt):
        out.append(struct.unpack_from('<3f', blob, off + i * stride))
    return out


def pad4(blob):
    p = (4 - (len(blob) % 4)) % 4
    if p:
        blob.extend(b'\x00' * p)


def build_49_bones(kind, mn, mx):
    """Returns list of 49 tuples: (name, parent_idx, (x,y,z))."""
    cx = 0.5 * (mn[0] + mx[0])
    cy0 = mn[1]
    cz = 0.5 * (mn[2] + mx[2])
    h = max(0.01, mx[1] - mn[1])
    w = max(0.01, mx[0] - mn[0])
    d = max(0.01, mx[2] - mn[2])

    # Emberfall Giant is oriented facing +X (arms span Z instead of X)
    z_arms = (kind == 'giant')
    span = d if z_arms else w
    def pt(lat, yn, fwd=0.0):
        y = cy0 + yn * h
        if z_arms:
            return (cx + fwd * w, y, cz + lat * span)
        return (cx + lat * span, y, cz + fwd * d)

    is_wyv = (kind == 'wyvern')
    # Hand height matches actual A-pose monsters (fists hang to ~0.32..0.38)
    hand_y = 0.86 if is_wyv else (0.34 if kind in ('golem', 'brute') else 0.42)
    elbow_y = 0.78 if is_wyv else (0.54 if kind in ('golem', 'brute') else 0.58)
    hand_x = 0.44 if is_wyv else (0.43 if kind == 'golem' else 0.42)
    # 49 named bones matching standard humanoid/creature hierarchy
    bones = [
        ('Hips',           -1, pt(0.00, 0.46 if not is_wyv else 0.40)),
        ('Spine',           0, pt(0.00, 0.55)),
        ('Spine1',          1, pt(0.00, 0.65)),
        ('Spine2',          2, pt(0.00, 0.75)),
        ('Neck',            3, pt(0.00, 0.83)),
        ('Head',            4, pt(0.00, 0.91, 0.04 if is_wyv else 0.0)),
        ('Jaw',             5, pt(0.00, 0.88, 0.14)),
        ('Crest',           5, pt(0.00, 0.98, -0.02)),
        # Left arm / wing (8..19 = 12 bones)
        ('LeftShoulder',    3, pt(-0.11, 0.77)),
        ('LeftArm',         8, pt(-0.22, 0.74 if not is_wyv else 0.68)),
        ('LeftForeArm',     9, pt(-0.33, elbow_y)),
        ('LeftHand',       10, pt(-hand_x, hand_y)),
        ('LeftDigit1A',    11, pt(-hand_x - 0.02, hand_y - 0.04 if not is_wyv else 0.90)),
        ('LeftDigit1B',    12, pt(-hand_x - 0.03, hand_y - 0.07 if not is_wyv else 0.93)),
        ('LeftDigit2A',    11, pt(-hand_x - 0.01, hand_y - 0.05 if not is_wyv else 0.88)),
        ('LeftDigit2B',    14, pt(-hand_x - 0.02, hand_y - 0.08 if not is_wyv else 0.91)),
        ('LeftDigit3A',    11, pt(-hand_x + 0.01, hand_y - 0.05 if not is_wyv else 0.82)),
        ('LeftDigit3B',    16, pt(-hand_x + 0.00, hand_y - 0.08 if not is_wyv else 0.78)),
        ('LeftDigit4A',    11, pt(-hand_x + 0.02, hand_y - 0.04 if not is_wyv else 0.74)),
        ('LeftDigit4B',    18, pt(-hand_x + 0.01, hand_y - 0.07 if not is_wyv else 0.68)),
        # Right arm / wing (20..31 = 12 bones)
        ('RightShoulder',   3, pt(0.11, 0.77)),
        ('RightArm',       20, pt(0.22, 0.74 if not is_wyv else 0.68)),
        ('RightForeArm',   21, pt(0.33, elbow_y)),
        ('RightHand',      22, pt(hand_x, hand_y)),
        ('RightDigit1A',   23, pt(hand_x + 0.02, hand_y - 0.04 if not is_wyv else 0.90)),
        ('RightDigit1B',   24, pt(hand_x + 0.03, hand_y - 0.07 if not is_wyv else 0.93)),
        ('RightDigit2A',   23, pt(hand_x + 0.01, hand_y - 0.05 if not is_wyv else 0.88)),
        ('RightDigit2B',   26, pt(hand_x + 0.02, hand_y - 0.08 if not is_wyv else 0.91)),
        ('RightDigit3A',   23, pt(hand_x - 0.01, hand_y - 0.05 if not is_wyv else 0.82)),
        ('RightDigit3B',   28, pt(hand_x - 0.00, hand_y - 0.08 if not is_wyv else 0.78)),
        ('RightDigit4A',   23, pt(hand_x - 0.02, hand_y - 0.04 if not is_wyv else 0.74)),
        ('RightDigit4B',   30, pt(hand_x - 0.01, hand_y - 0.07 if not is_wyv else 0.68)),
        # Left leg (32..36 = 5 bones)
        ('LeftUpLeg',       0, pt(-0.13, 0.43)),
        ('LeftLeg',        32, pt(-0.14, 0.24)),
        ('LeftFoot',       33, pt(-0.14, 0.08)),
        ('LeftToeBase',    34, pt(-0.14, 0.02, 0.10)),
        ('LeftClaw',       35, pt(-0.14, 0.01, 0.16)),
        # Right leg (37..41 = 5 bones)
        ('RightUpLeg',      0, pt(0.13, 0.43)),
        ('RightLeg',       37, pt(0.14, 0.24)),
        ('RightFoot',      38, pt(0.14, 0.08)),
        ('RightToeBase',   39, pt(0.14, 0.02, 0.10)),
        ('RightClaw',      40, pt(0.14, 0.01, 0.16)),
        # Tail / Waist armor / Shoulder plates (42..48 = 7 bones -> total 49!)
        ('Tail1',           0, pt(0.00, 0.38, -0.14)),
        ('Tail2',          42, pt(0.00, 0.28, -0.24)),
        ('Tail3',          43, pt(0.00, 0.19, -0.32)),
        ('TailTip',        44, pt(0.00, 0.12, -0.40)),
        ('LeftArmor',       3, pt(-0.22, 0.78, 0.02)),
        ('RightArmor',      3, pt(0.22, 0.78, 0.02)),
        ('CoreNode',        2, pt(0.00, 0.66, 0.06)),
    ]
    assert len(bones) == 49, len(bones)
    return bones


def dist2_seg(p, a, b):
    abx, aby, abz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    apx, apy, apz = p[0] - a[0], p[1] - a[1], p[2] - a[2]
    ab2 = abx * abx + aby * aby + abz * abz
    t = 0.0 if ab2 < 1e-12 else max(0.0, min(1.0, (apx * abx + apy * aby + apz * abz) / ab2))
    dx = apx - abx * t
    dy = apy - aby * t
    dz = apz - abz * t
    return dx * dx + dy * dy + dz * dz


def rig_glb(src, dst, kind):
    gltf, blob = read_glb(src)
    prim = gltf['meshes'][0]['primitives'][0]
    pos_idx = prim['attributes']['POSITION']
    verts = read_vec3(gltf, blob, pos_idx)
    xs = [v[0] for v in verts]
    ys = [v[1] for v in verts]
    zs = [v[2] for v in verts]
    mn = (min(xs), min(ys), min(zs))
    mx = (max(xs), max(ys), max(zs))
    h = max(0.01, mx[1] - mn[1])
    w = max(0.01, mx[0] - mn[0])
    d = max(0.01, mx[2] - mn[2])
    z_arms = (kind == 'giant')
    span = d if z_arms else w
    cx, cz = 0.5 * (mn[0] + mx[0]), 0.5 * (mn[2] + mx[2])

    bones = build_49_bones(kind, mn, mx)
    segs = []
    for i, (nm, par, pos) in enumerate(bones):
        if par >= 0:
            segs.append((i, bones[par][2], pos))
        else:
            segs.append((i, pos, pos))

    # Smooth distance-based weights across anatomical bone groups with NO hard cliffs
    # Only deform bones appropriate for each anatomy (humanoids never bind to Tail/Armor/Core)
    is_wyv = (kind == 'wyvern')
    j_buf = bytearray(len(verts) * 4)
    w_buf = bytearray(len(verts) * 16)
    inv_sigma2 = 1.0 / ((0.085 * h) ** 2)

    ARM_L = (9, 10, 11)
    ARM_R = (21, 22, 23)
    WING_L = (9, 10, 11, 12, 14, 16, 18)
    WING_R = (21, 22, 23, 24, 26, 28, 30)
    LEG_L = (32, 33, 34, 35)
    LEG_R = (37, 38, 39, 40)
    TORSO = (0, 1, 2, 3, 4, 5, 8, 20)
    TAIL = (42, 43, 44, 45)

    raw_weights = []
    for vi, v in enumerate(verts):
        yn = (v[1] - mn[1]) / h
        lat = (v[2] - cz) / span if z_arms else (v[0] - cx) / span
        fwd = (v[0] - cx) / w if z_arms else (v[2] - cz) / d

        if is_wyv:
            if yn > 0.50 and abs(lat) > 0.14:
                cands = WING_L if lat < 0 else WING_R
            elif yn < 0.42 and fwd < -0.18:
                cands = (0,) + TAIL
            elif yn < 0.46:
                cands = (0,) + (LEG_L if lat <= 0 else LEG_R)
            else:
                cands = TORSO + (WING_L if lat < -0.05 else (WING_R if lat > 0.05 else ()))
        else:
            # Strict anatomical separation: feet/ankles (yn < 0.25) NEVER bind to arms;
            # wide hanging fists (|lat| > 0.22 and yn >= 0.25) NEVER bind to legs!
            if yn < 0.25:
                cands = LEG_L if lat <= 0 else LEG_R
            elif abs(lat) > 0.22 and yn <= 0.86:
                cands = ARM_L if lat < 0 else ARM_R
            elif yn < 0.42:
                cands = (0,) + (LEG_L if lat <= 0 else LEG_R)
            elif yn > 0.80 and abs(lat) < 0.18:
                cands = (3, 4, 5)
            else:
                side_arm = (8, 9, 10) if lat < 0 else (20, 21, 22)
                cands = TORSO + (side_arm if abs(lat) > 0.08 else ())

        scored = []
        for bi in cands:
            _, a, b = segs[bi]
            d2 = dist2_seg(v, a, b)
            scored.append((math.exp(-d2 * inv_sigma2) + 1e-8, bi))
        scored.sort(reverse=True)
        top = scored[:4]
        s = sum(x[0] for x in top) or 1.0
        raw_weights.append({bi: w_val / s for w_val, bi in top})

    # 3-pass mesh-edge Laplacian weight smoothing (kills single-triangle spikes!)
    if 'indices' in prim:
        idx_acc = gltf['accessors'][prim['indices']]
        idx_bv = gltf['bufferViews'][idx_acc['bufferView']]
        idx_off = idx_bv.get('byteOffset', 0) + idx_acc.get('byteOffset', 0)
        ic = idx_acc['count']
        fmt = '<I' if idx_acc['componentType'] == 5125 else '<H'
        isz = 4 if idx_acc['componentType'] == 5125 else 2
        adj = [set() for _ in range(len(verts))]
        for t in range(0, ic, 3):
            a = struct.unpack_from(fmt, blob, idx_off + t * isz)[0]
            b = struct.unpack_from(fmt, blob, idx_off + (t + 1) * isz)[0]
            c = struct.unpack_from(fmt, blob, idx_off + (t + 2) * isz)[0]
            adj[a].add(b); adj[a].add(c)
            adj[b].add(a); adj[b].add(c)
            adj[c].add(a); adj[c].add(b)
        for _ in range(3):
            nxt = []
            for vi in range(len(verts)):
                nbrs = adj[vi]
                if not nbrs:
                    nxt.append(raw_weights[vi])
                    continue
                acc_d = {}
                for bi, wv in raw_weights[vi].items():
                    acc_d[bi] = acc_d.get(bi, 0.0) + wv * 0.50
                inv_n = 0.50 / len(nbrs)
                for nb in nbrs:
                    for bi, wv in raw_weights[nb].items():
                        acc_d[bi] = acc_d.get(bi, 0.0) + wv * inv_n
                top4 = sorted(acc_d.items(), key=lambda kv: -kv[1])[:4]
                st = sum(wv for _, wv in top4) or 1.0
                nxt.append({bi: wv / st for bi, wv in top4})
            raw_weights = nxt

    for vi, wd in enumerate(raw_weights):
        top = sorted(wd.items(), key=lambda kv: -kv[1])[:4]
        while len(top) < 4:
            top.append((top[0][0], 0.0))
        s = sum(x[1] for x in top) or 1.0
        j0, j1, j2, j3 = top[0][0], top[1][0], top[2][0], top[3][0]
        w0, w1, w2, w3 = top[0][1] / s, top[1][1] / s, top[2][1] / s, top[3][1] / s
        struct.pack_into('<4B', j_buf, vi * 4, j0, j1, j2, j3)
        struct.pack_into('<4f', w_buf, vi * 16, w0, w1, w2, w3)

    # Inverse bind matrices: column-major 4x4 translating bone world origin to 0
    ibm_buf = bytearray(49 * 64)
    for i, (_, _, (bx, by, bz)) in enumerate(bones):
        mat = [
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            -bx, -by, -bz, 1,
        ]
        struct.pack_into('<16f', ibm_buf, i * 64, *mat)

    def add_bv(data_bytes, target=None):
        pad4(blob)
        off = len(blob)
        blob.extend(data_bytes)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data_bytes)}
        if target is not None:
            bv['target'] = target
        gltf['bufferViews'].append(bv)
        return len(gltf['bufferViews']) - 1

    bv_j = add_bv(j_buf, 34962)
    bv_w = add_bv(w_buf, 34962)
    bv_ibm = add_bv(ibm_buf)

    gltf['accessors'].append({'bufferView': bv_j, 'componentType': 5121, 'count': len(verts), 'type': 'VEC4'})
    acc_j = len(gltf['accessors']) - 1
    gltf['accessors'].append({'bufferView': bv_w, 'componentType': 5126, 'count': len(verts), 'type': 'VEC4'})
    acc_w = len(gltf['accessors']) - 1
    gltf['accessors'].append({'bufferView': bv_ibm, 'componentType': 5126, 'count': 49, 'type': 'MAT4'})
    acc_ibm = len(gltf['accessors']) - 1

    prim['attributes']['JOINTS_0'] = acc_j
    prim['attributes']['WEIGHTS_0'] = acc_w

    # Create 49 joint nodes with local translations relative to parent
    base_node = len(gltf['nodes'])
    joint_indices = []
    for i, (nm, par, (bx, by, bz)) in enumerate(bones):
        if par >= 0:
            px, py, pz = bones[par][2]
            t = [bx - px, by - py, bz - pz]
        else:
            t = [bx, by, bz]
        nd = {'name': nm, 'translation': t}
        gltf['nodes'].append(nd)
        joint_indices.append(base_node + i)

    for i, (_, par, _) in enumerate(bones):
        if par >= 0:
            pnd = gltf['nodes'][base_node + par]
            pnd.setdefault('children', []).append(base_node + i)

    # Create skin and attach to the mesh node
    gltf.setdefault('skins', []).append({
        'name': f'{kind}_49bone_rig',
        'inverseBindMatrices': acc_ibm,
        'skeleton': joint_indices[0],
        'joints': joint_indices,
    })
    skin_idx = len(gltf['skins']) - 1

    mesh_node_idx = next(i for i, n in enumerate(gltf['nodes']) if 'mesh' in n)
    gltf['nodes'][mesh_node_idx]['skin'] = skin_idx
    gltf['scenes'][gltf.get('scene', 0)]['nodes'].append(joint_indices[0])

    pad4(blob)
    gltf['buffers'][0]['byteLength'] = len(blob)
    write_glb(dst, gltf, blob)
    print(f'RIGGED {dst}: 49 bones, {len(verts)} verts, {os.path.getsize(dst)/1048576:.2f} MB')


if __name__ == '__main__':
    os.makedirs(os.path.join(ROOT, 'assets/models'), exist_ok=True)
    rig_glb(os.path.join(ROOT, 'resources/apose-models/lava-golem-apose.glb'),
            os.path.join(ROOT, 'assets/models/lava-golem.glb'), 'golem')
    rig_glb(os.path.join(ROOT, 'resources/apose-models/frost-wyvern-apose.glb'),
            os.path.join(ROOT, 'assets/models/frost-wyvern.glb'), 'wyvern')
    rig_glb(os.path.join(ROOT, 'resources/apose-models/swamp-brute-apose.glb'),
            os.path.join(ROOT, 'assets/models/swamp-brute.glb'), 'brute')
    rig_glb(os.path.join(ROOT, 'assets/models/boss.glb'),
            os.path.join(ROOT, 'assets/models/boss-rigged.glb'), 'giant')
