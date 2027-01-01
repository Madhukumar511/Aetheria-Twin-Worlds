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
    # 49 named bones matching standard humanoid/creature hierarchy
    bones = [
        ('Hips',           -1, pt(0.00, 0.44 if not is_wyv else 0.40)),
        ('Spine',           0, pt(0.00, 0.54)),
        ('Spine1',          1, pt(0.00, 0.64)),
        ('Spine2',          2, pt(0.00, 0.74)),
        ('Neck',            3, pt(0.00, 0.82)),
        ('Head',            4, pt(0.00, 0.90, 0.04 if is_wyv else 0.0)),
        ('Jaw',             5, pt(0.00, 0.87, 0.14)),
        ('Crest',           5, pt(0.00, 0.98, -0.02)),
        # Left arm / wing (8..19 = 12 bones)
        ('LeftShoulder',    3, pt(-0.10, 0.76)),
        ('LeftArm',         8, pt(-0.20, 0.74 if not is_wyv else 0.68)),
        ('LeftForeArm',     9, pt(-0.33, 0.60 if not is_wyv else 0.78)),
        ('LeftHand',       10, pt(-0.44, 0.48 if not is_wyv else 0.86)),
        ('LeftDigit1A',    11, pt(-0.46, 0.44 if not is_wyv else 0.90)),
        ('LeftDigit1B',    12, pt(-0.48, 0.41 if not is_wyv else 0.93)),
        ('LeftDigit2A',    11, pt(-0.47, 0.43 if not is_wyv else 0.88)),
        ('LeftDigit2B',    14, pt(-0.49, 0.39 if not is_wyv else 0.91)),
        ('LeftDigit3A',    11, pt(-0.46, 0.42 if not is_wyv else 0.82)),
        ('LeftDigit3B',    16, pt(-0.48, 0.38 if not is_wyv else 0.78)),
        ('LeftDigit4A',    11, pt(-0.44, 0.42 if not is_wyv else 0.74)),
        ('LeftDigit4B',    18, pt(-0.46, 0.38 if not is_wyv else 0.68)),
        # Right arm / wing (20..31 = 12 bones)
        ('RightShoulder',   3, pt(0.10, 0.76)),
        ('RightArm',       20, pt(0.20, 0.74 if not is_wyv else 0.68)),
        ('RightForeArm',   21, pt(0.33, 0.60 if not is_wyv else 0.78)),
        ('RightHand',      22, pt(0.44, 0.48 if not is_wyv else 0.86)),
        ('RightDigit1A',   23, pt(0.46, 0.44 if not is_wyv else 0.90)),
        ('RightDigit1B',   24, pt(0.48, 0.41 if not is_wyv else 0.93)),
        ('RightDigit2A',   23, pt(0.47, 0.43 if not is_wyv else 0.88)),
        ('RightDigit2B',   26, pt(0.49, 0.39 if not is_wyv else 0.91)),
        ('RightDigit3A',   23, pt(0.46, 0.42 if not is_wyv else 0.82)),
        ('RightDigit3B',   28, pt(0.48, 0.38 if not is_wyv else 0.78)),
        ('RightDigit4A',   23, pt(0.44, 0.42 if not is_wyv else 0.74)),
        ('RightDigit4B',   30, pt(0.46, 0.38 if not is_wyv else 0.68)),
        # Left leg (32..36 = 5 bones)
        ('LeftUpLeg',       0, pt(-0.14, 0.41)),
        ('LeftLeg',        32, pt(-0.15, 0.23)),
        ('LeftFoot',       33, pt(-0.15, 0.08)),
        ('LeftToeBase',    34, pt(-0.15, 0.02, 0.10)),
        ('LeftClaw',       35, pt(-0.15, 0.01, 0.16)),
        # Right leg (37..41 = 5 bones)
        ('RightUpLeg',      0, pt(0.14, 0.41)),
        ('RightLeg',       37, pt(0.15, 0.23)),
        ('RightFoot',      38, pt(0.15, 0.08)),
        ('RightToeBase',   39, pt(0.15, 0.02, 0.10)),
        ('RightClaw',      40, pt(0.15, 0.01, 0.16)),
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
    # Precompute bone segments (parent->child) for clean smooth distance skinning
    segs = []
    for i, (nm, par, pos) in enumerate(bones):
        if par >= 0:
            segs.append((i, bones[par][2], pos))
        else:
            segs.append((i, pos, pos))

    # Candidate bone subsets keep limbs cleanly separated (no coat/arm tearing)
    is_wyv = (kind == 'wyvern')
    j_buf = bytearray(len(verts) * 4)
    w_buf = bytearray(len(verts) * 16)
    arm_cut_x = 0.16 * span
    inv_sigma2 = 1.0 / ((0.14 * h) ** 2)

    for vi, v in enumerate(verts):
        yn = (v[1] - mn[1]) / h
        lat = (v[2] - cz) / span if z_arms else (v[0] - cx) / span
        fwd = (v[0] - cx) / w if z_arms else (v[2] - cz) / d

        if is_wyv and yn > 0.52 and abs(lat) > 0.16:
            cands = (8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19) if lat < 0 else (20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31)
        elif abs(lat) > 0.18 and yn > 0.36 and yn < 0.84:
            cands = (8, 9, 10, 11, 12, 14, 16, 18) if lat < 0 else (20, 21, 22, 23, 24, 26, 28, 30)
        elif yn < 0.42:
            if is_wyv and fwd < -0.18:
                cands = (0, 42, 43, 44, 45)
            else:
                cands = (0, 32, 33, 34, 35, 36) if lat <= 0 else (0, 37, 38, 39, 40, 41)
        elif yn > 0.80:
            cands = (3, 4, 5, 6, 7)
        else:
            cands = (0, 1, 2, 3, 4, 46, 47, 48)

        scored = []
        for bi in cands:
            _, a, b = segs[bi]
            d2 = dist2_seg(v, a, b)
            scored.append((math.exp(-d2 * inv_sigma2) + 1e-6, bi))
        scored.sort(reverse=True)
        top = scored[:4]
        while len(top) < 4:
            top.append((0.0, top[0][1]))
        s = sum(x[0] for x in top) or 1.0
        j0, j1, j2, j3 = top[0][1], top[1][1], top[2][1], top[3][1]
        w0, w1, w2, w3 = top[0][0] / s, top[1][0] / s, top[2][0] / s, top[3][0] / s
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
