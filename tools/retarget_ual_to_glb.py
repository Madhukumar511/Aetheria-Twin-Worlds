#!/usr/bin/env python3
"""
Pure-Python world-space quaternion animation retargeter.
Retargets real CC0 Quaternius Universal Animation Library (UAL1 & UAL2) clips
onto:
  - assets/models/wade-rigged.glb (58-bone Wade, preserves exact mesh/PBR/skeleton)
  - assets/models/boss.glb        (49-bone Emberfall Giant, arms span Z, faces +X)
  - assets/models/lava-golem.glb  (49-bone Lava Golem, A-pose, faces +Z)
  - assets/models/swamp-brute.glb (49-bone Swamp Brute, A-pose, faces +Z)

Handles:
  1. Different root/facing conventions (auto yaw rebase: UAL +Z -> target forward).
  2. Different arm rest poses (T-pose -> I-pose/A-pose) via shortest-arc
     virtual rest pose alignment on upperarm/lowerarm so idle arms hang cleanly
     at the sides and swings go forward/across the body with zero clipping.
  3. Inverted local bone axes (e.g. Wade's 180-deg X-flipped LeftUpLeg/RightUpLeg
     and 90-deg rotated RightArm) via exact parent-world-rest inversion.
  4. Root-motion stripping (hips X/Z locked in place; vertical bounce preserved
     and proportionally scaled by leg/hip height ratio).
  5. Idempotent execution: strips any previously baked animations before writing.

Usage:
  python3 tools/retarget_ual_to_glb.py --ual-dir /path/to/scratch
"""
import argparse
import json
import math
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ---------- Quaternion & vector math (x, y, z, w) ----------
def qnorm(q):
    x, y, z, w = q
    n = math.sqrt(x * x + y * y + z * z + w * w)
    if n < 1e-12:
        return (0.0, 0.0, 0.0, 1.0)
    return (x / n, y / n, z / n, w / n)


def qinv(q):
    x, y, z, w = qnorm(q)
    return (-x, -y, -z, w)


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def qrot(q, v):
    x, y, z = v
    qx, qy, qz, qw = q
    ix = qw * x + qy * z - qz * y
    iy = qw * y + qz * x - qx * z
    iz = qw * z + qx * y - qy * x
    iw = -qx * x - qy * y - qz * z
    return (
        ix * qw + iw * -qx + iy * -qz - iz * -qy,
        iy * qw + iw * -qy + iz * -qx - ix * -qz,
        iz * qw + iw * -qz + ix * -qy - iy * -qx,
    )


def qslerp(a, b, t):
    ax, ay, az, aw = qnorm(a)
    bx, by, bz, bw = qnorm(b)
    dot = ax * bx + ay * by + az * bz + aw * bw
    if dot < 0.0:
        bx, by, bz, bw = -bx, -by, -bz, -bw
        dot = -dot
    if dot > 0.9995:
        return qnorm((
            ax + (bx - ax) * t,
            ay + (by - ay) * t,
            az + (bz - az) * t,
            aw + (bw - aw) * t,
        ))
    theta0 = math.acos(max(-1.0, min(1.0, dot)))
    theta = theta0 * t
    st0 = math.sin(theta0)
    s0 = math.cos(theta) - dot * math.sin(theta) / st0
    s1 = math.sin(theta) / st0
    return qnorm((
        ax * s0 + bx * s1,
        ay * s0 + by * s1,
        az * s0 + bz * s1,
        aw * s0 + bw * s1,
    ))


def qaxis_angle(axis, angle):
    x, y, z = axis
    n = math.sqrt(x * x + y * y + z * z)
    if n < 1e-12:
        return (0.0, 0.0, 0.0, 1.0)
    s = math.sin(angle * 0.5) / n
    return (x * s, y * s, z * s, math.cos(angle * 0.5))


def vnorm(v):
    x, y, z = v
    n = math.sqrt(x * x + y * y + z * z)
    if n < 1e-12:
        return (0.0, -1.0, 0.0)
    return (x / n, y / n, z / n)


def vdot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vcross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vsub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vadd(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def q_from_two_vecs(u, v):
    u = vnorm(u)
    v = vnorm(v)
    d = vdot(u, v)
    if d > 0.999999:
        return (0.0, 0.0, 0.0, 1.0)
    if d < -0.999999:
        ax = vcross((1.0, 0.0, 0.0), u)
        if vdot(ax, ax) < 1e-6:
            ax = vcross((0.0, 0.0, 1.0), u)
        return qaxis_angle(ax, math.pi)
    c = vcross(u, v)
    return qnorm((c[0], c[1], c[2], 1.0 + d))


def q_angle_deg(a, b):
    dot = abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])
    dot = max(-1.0, min(1.0, dot))
    return math.degrees(2.0 * math.acos(dot))


# ---------- GLB I/O ----------
COMP_FMT = {
    5120: ('b', 1),
    5121: ('B', 1),
    5122: ('h', 2),
    5123: ('H', 2),
    5125: ('I', 4),
    5126: ('f', 4),
}
TYPE_CNT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    magic, ver, length = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67, f'Not a GLB: {path}'
    jlen, jtype = struct.unpack_from('<II', data, 12)
    assert jtype == 0x4E4F534A
    gltf = json.loads(data[20:20 + jlen].decode('utf-8'))
    off = 20 + jlen
    blen, btype = struct.unpack_from('<II', data, off)
    assert btype == 0x004E4942
    bin_data = bytearray(data[off + 8:off + 8 + blen])
    return gltf, bin_data


def write_glb(path, gltf, bin_data):
    while len(bin_data) % 4 != 0:
        bin_data.append(0)
    gltf['buffers'][0]['byteLength'] = len(bin_data)
    jbytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    pad = (4 - (len(jbytes) % 4)) % 4
    jbytes += b' ' * pad
    total = 12 + 8 + len(jbytes) + 8 + len(bin_data)
    out = bytearray(total)
    struct.pack_into('<III', out, 0, 0x46546C67, 2, total)
    struct.pack_into('<II', out, 12, len(jbytes), 0x4E4F534A)
    out[20:20 + len(jbytes)] = jbytes
    boff = 20 + len(jbytes)
    struct.pack_into('<II', out, boff, len(bin_data), 0x004E4942)
    out[boff + 8:boff + 8 + len(bin_data)] = bin_data
    with open(path, 'wb') as f:
        f.write(out)


def read_accessor(gltf, bin_data, acc_idx):
    acc = gltf['accessors'][acc_idx]
    bv = gltf['bufferViews'][acc['bufferView']]
    fmt_c, sz = COMP_FMT[acc['componentType']]
    cnt = TYPE_CNT[acc['type']]
    stride = bv.get('byteStride', cnt * sz)
    base = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    n = acc['count']
    out = []
    if cnt == 1:
        for i in range(n):
            out.append(struct.unpack_from('<' + fmt_c, bin_data, base + i * stride)[0])
    else:
        fs = '<' + fmt_c * cnt
        for i in range(n):
            out.append(struct.unpack_from(fs, bin_data, base + i * stride))
    return out


def append_accessor(gltf, bin_data, values, acc_type, comp_type=5126, write_minmax=False):
    while len(bin_data) % 4 != 0:
        bin_data.append(0)
    off = len(bin_data)
    cnt = TYPE_CNT[acc_type]
    if cnt == 1:
        buf = struct.pack('<' + 'f' * len(values), *values)
    else:
        flat = [c for v in values for c in v]
        buf = struct.pack('<' + 'f' * len(flat), *flat)
    bin_data.extend(buf)
    bv_idx = len(gltf['bufferViews'])
    gltf['bufferViews'].append({
        'buffer': 0,
        'byteOffset': off,
        'byteLength': len(buf),
    })
    acc = {
        'bufferView': bv_idx,
        'componentType': comp_type,
        'count': len(values),
        'type': acc_type,
    }
    if write_minmax and cnt == 1 and values:
        acc['min'] = [float(min(values))]
        acc['max'] = [float(max(values))]
    acc_idx = len(gltf['accessors'])
    gltf['accessors'].append(acc)
    return acc_idx


# ---------- Skeleton FK helpers ----------
def build_parent_map(gltf):
    pm = {}
    for i, nd in enumerate(gltf['nodes']):
        for c in nd.get('children', []):
            pm[c] = i
    return pm


def name_to_idx(gltf):
    out = {}
    for i, nd in enumerate(gltf['nodes']):
        nm = nd.get('name')
        if nm and nm not in out:
            out[nm] = i
    return out


def compute_world_pose(gltf, parent_map, local_t=None, local_r=None):
    nodes = gltf['nodes']
    wp = {}
    wr = {}

    def solve(i):
        if i in wp:
            return
        nd = nodes[i]
        lt = local_t[i] if (local_t and i in local_t) else tuple(nd.get('translation', (0.0, 0.0, 0.0)))
        lr = local_r[i] if (local_r and i in local_r) else qnorm(tuple(nd.get('rotation', (0.0, 0.0, 0.0, 1.0))))
        if i in parent_map:
            p = parent_map[i]
            solve(p)
            rp = qrot(wr[p], lt)
            wp[i] = vadd(wp[p], rp)
            wr[i] = qnorm(qmul(wr[p], lr))
        else:
            wp[i] = lt
            wr[i] = lr

    for i in range(len(nodes)):
        solve(i)
    return wp, wr


# ---------- UAL clip sampling ----------
def sample_track(times, vals, t, is_quat=False):
    if t <= times[0]:
        return vals[0]
    if t >= times[-1]:
        return vals[-1]
    lo, hi = 0, len(times) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if times[mid] <= t:
            lo = mid
        else:
            hi = mid
    span = times[hi] - times[lo]
    u = 0.0 if span < 1e-8 else (t - times[lo]) / span
    if is_quat:
        return qslerp(vals[lo], vals[hi], u)
    a, b = vals[lo], vals[hi]
    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u)


class UALSource:
    def __init__(self, glb_path):
        self.gltf, self.bin = read_glb(glb_path)
        self.pm = build_parent_map(self.gltf)
        self.n2i = name_to_idx(self.gltf)
        self.rest_wp, self.rest_wr = compute_world_pose(self.gltf, self.pm)
        self.anims = {a['name']: a for a in self.gltf.get('animations', [])}
        self._cache = {}

    def get_clip_tracks(self, clip_name):
        if clip_name in self._cache:
            return self._cache[clip_name]
        anim = self.anims[clip_name]
        dur = 0.0
        t_tracks = {}
        r_tracks = {}
        for ch in anim['channels']:
            tgt = ch['target']
            ni = tgt['node']
            path = tgt['path']
            if path not in ('translation', 'rotation'):
                continue
            samp = anim['samplers'][ch['sampler']]
            times = read_accessor(self.gltf, self.bin, samp['input'])
            vals = read_accessor(self.gltf, self.bin, samp['output'])
            if times and times[-1] > dur:
                dur = times[-1]
            if path == 'rotation':
                r_tracks[ni] = (times, [qnorm(v) for v in vals])
            else:
                t_tracks[ni] = (times, vals)
        res = (dur, t_tracks, r_tracks)
        self._cache[clip_name] = res
        return res

    def sample_world_pose(self, clip_name, t):
        dur, t_tracks, r_tracks = self.get_clip_tracks(clip_name)
        lt = {}
        lr = {}
        for ni, (times, vals) in t_tracks.items():
            lt[ni] = sample_track(times, vals, t, is_quat=False)
        for ni, (times, vals) in r_tracks.items():
            lr[ni] = sample_track(times, vals, t, is_quat=True)
        return compute_world_pose(self.gltf, self.pm, lt, lr)


# ---------- Retargeting Bone Map (UAL -> Mixamo/Aetheria) ----------
BONE_MAP = [
    # (target_name, ual_name, child_for_align_tgt, child_for_align_ual, align_limb)
    ('Hips',          'pelvis',     None,           None,          False),
    ('Spine',         'spine_01',   None,           None,          False),
    ('Spine1',        'spine_02',   None,           None,          False),
    ('Spine2',        'spine_03',   None,           None,          False),
    ('Neck',          'neck_01',    None,           None,          False),
    ('Head',          'Head',       None,           None,          False),
    ('LeftShoulder',  'clavicle_l', None,           None,          False),
    ('LeftArm',       'upperarm_l', 'LeftForeArm',  'lowerarm_l',  True),
    ('LeftForeArm',   'lowerarm_l', 'LeftHand',     'hand_l',      True),
    ('LeftHand',      'hand_l',     None,           None,          False),
    ('RightShoulder', 'clavicle_r', None,           None,          False),
    ('RightArm',      'upperarm_r', 'RightForeArm', 'lowerarm_r',  True),
    ('RightForeArm',  'lowerarm_r', 'RightHand',    'hand_r',      True),
    ('RightHand',     'hand_r',     None,           None,          False),
    ('LeftUpLeg',     'thigh_l',    'LeftLeg',      'calf_l',      True),
    ('LeftLeg',       'calf_l',     'LeftFoot',     'foot_l',      True),
    ('LeftFoot',      'foot_l',     None,           None,          False),
    ('LeftToeBase',   'ball_l',     None,           None,          False),
    ('RightUpLeg',    'thigh_r',    'RightLeg',     'calf_r',      True),
    ('RightLeg',      'calf_r',     'RightFoot',    'foot_r',      True),
    ('RightFoot',     'foot_r',     None,           None,          False),
    ('RightToeBase',  'ball_r',     None,           None,          False),
]

# Natural finger curl for sword/fist grip on Wade if fingers exist
WADE_FINGERS = [
    ('LeftHandIndex1', 'index_01_l'), ('LeftHandIndex2', 'index_02_l'),
    ('LeftHandMiddle1', 'middle_01_l'), ('LeftHandMiddle2', 'middle_02_l'),
    ('LeftHandRing1', 'ring_01_l'), ('LeftHandRing2', 'ring_02_l'),
    ('LeftHandPinky1', 'pinky_01_l'), ('LeftHandPinky2', 'pinky_02_l'),
    ('LeftHandThumb1', 'thumb_01_l'), ('LeftHandThumb2', 'thumb_02_l'),
    ('RightHandIndex1', 'index_01_r'), ('RightHandIndex2', 'index_02_r'),
    ('RightHandMiddle1', 'middle_01_r'), ('RightHandMiddle2', 'middle_02_r'),
    ('RightHandRing1', 'ring_01_r'), ('RightHandRing2', 'ring_02_r'),
    ('RightHandPinky1', 'pinky_01_r'), ('RightHandPinky2', 'pinky_02_r'),
    ('RightHandThumb1', 'thumb_01_r'), ('RightHandThumb2', 'thumb_02_r'),
]


def retarget_clips(
    target_path,
    ual1,
    ual2,
    clip_specs,
    yaw_deg,
    hip_scale_mult=1.0,
    include_fingers=False,
    hip_y_damp=1.0,
    strip_old_anims=True,
    fps=20.0,
    check_coat=False,
):
    """
    clip_specs: list of (out_name, ual_obj, src_clip_name, speed_scale, max_dur_or_None)
    """
    gltf, bin_data = read_glb(target_path)
    if strip_old_anims:
        # Remove old animations & keep original geometry/skins/textures intact
        gltf['animations'] = []

    pm_t = build_parent_map(gltf)
    n2i_t = name_to_idx(gltf)
    rest_wp_t, rest_wr_t = compute_world_pose(gltf, pm_t)

    # Yaw rotation taking UAL (+Z forward) -> target forward
    # Note: world-space delta delta_T = q_yaw * delta_S * inv(q_yaw)
    q_yaw = qaxis_angle((0.0, 1.0, 0.0), math.radians(yaw_deg))
    q_yaw_inv = qinv(q_yaw)

    bone_list = list(BONE_MAP)
    if include_fingers:
        for tn, un in WADE_FINGERS:
            bone_list.append((tn, un, None, None, False))

    # Precompute active mappings and virtual arm alignment corrections
    # For any limb whose rest direction differs between UAL (T-pose) and target (I/A-pose),
    # align source rest direction (in target space) to target rest direction.
    # Remember: R_tgt_desired_world(t) = delta_T(t) * R_tgt_rest_world
    # For a T-pose -> I-pose upperarm, UAL's Idle already rotates the arm DOWN by ~82 deg.
    # Because R_src_rest is horizontal, delta_T(t) is ~82 deg DOWN, so multiplying it onto
    # an already-downward R_tgt_rest_world would double-drop the arm!
    # Fix: compare against the UAL *neutral* rotated direction:
    #   virtual_src_world_rest = q_yaw_inv * q_align * q_yaw * src_rest_world
    # Then delta_S(t) = src_world(t) * inv(virtual_src_world_rest)!
    # When UAL arm drops down to Idle, src_world(t) ≈ virtual_src_world_rest => delta ≈ identity!
    active = []
    for tn, un, tc, uc, do_align in bone_list:
        if tn not in n2i_t or un not in ual1.n2i:
            continue
        ti = n2i_t[tn]
        ui = ual1.n2i[un]
        q_align_src = (0.0, 0.0, 0.0, 1.0)
        if do_align and tc in n2i_t and uc in ual1.n2i:
            d_src = vnorm(vsub(ual1.rest_wp[ual1.n2i[uc]], ual1.rest_wp[ui]))
            d_src_t = qrot(q_yaw, d_src)
            d_tgt_t = vnorm(vsub(rest_wp_t[n2i_t[tc]], rest_wp_t[ti]))
            # Shortest arc in target space taking source limb dir -> target limb dir
            q_al_t = q_from_two_vecs(d_src_t, d_tgt_t)
            # Only apply large arm/leg rest-pose delta (ignore tiny <8 deg diffs)
            if q_angle_deg(q_al_t, (0.0, 0.0, 0.0, 1.0)) > 6.0:
                # Convert back into source space
                q_align_src = qnorm(qmul(qmul(q_yaw_inv, q_al_t), q_yaw))
        active.append((tn, ti, un, ui, q_align_src))

    # Measure hip height ratio for vertical bounce scaling
    src_hip_h = max(0.05, abs(ual1.rest_wp[ual1.n2i['pelvis']][1]))
    tgt_hip_h = max(0.05, abs(rest_wp_t[n2i_t['Hips']][1]))
    hip_ratio = (tgt_hip_h / src_hip_h) * hip_scale_mult
    hips_idx_t = n2i_t['Hips']
    hips_rest_local_t = tuple(gltf['nodes'][hips_idx_t].get('translation', (0.0, 0.0, 0.0)))
    hips_parent_wr_inv = qinv(rest_wr_t[pm_t[hips_idx_t]]) if hips_idx_t in pm_t else (0.0, 0.0, 0.0, 1.0)

    # Coat bones (follow-through driven gently from hips/spine motion)
    coat_nodes = []
    if check_coat:
        for nm in [
            'CoatBackUpper', 'CoatBackLower',
            'CoatBackLeftUpper', 'CoatBackLeftLower',
            'CoatBackRightUpper', 'CoatBackRightLower',
            'CoatSideLeftUpper', 'CoatSideLeftLower',
            'CoatSideRightUpper', 'CoatSideRightLower',
        ]:
            if nm in n2i_t:
                ci = n2i_t[nm]
                coat_nodes.append((nm, ci, qnorm(tuple(gltf['nodes'][ci].get('rotation', (0, 0, 0, 1))))))

    # Sort active bones topologically so parent computed world rotations are exact
    depth_cache = {}
    def get_depth(ni):
        if ni in depth_cache:
            return depth_cache[ni]
        d = 0 if ni not in pm_t else 1 + get_depth(pm_t[ni])
        depth_cache[ni] = d
        return d
    active.sort(key=lambda item: get_depth(item[1]))

    print(f'\n=== Retargeting {os.path.basename(target_path)} (yaw={yaw_deg}°, hip_ratio={hip_ratio:.3f}, bones={len(active)}) ===')

    for out_name, ual, src_name, speed_scale, max_dur in clip_specs:
        if src_name not in ual.anims:
            print(f'  SKIP {out_name}: {src_name} not in source')
            continue
        dur, _, _ = ual.get_clip_tracks(src_name)
        eff_dur = min(dur, max_dur) if max_dur else dur
        n_frames = max(2, int(round(eff_dur * fps)) + 1)
        out_dur = eff_dur / speed_scale
        times = [round(i / (n_frames - 1) * out_dur, 5) for i in range(n_frames)]

        # Also check source rest pose (use ual.rest_wr for exactness)
        rot_out = {ti: [] for _, ti, _, _, _ in active}
        hip_trans_out = []
        coat_out = {ci: [] for _, ci, _ in coat_nodes}

        # Track diagnostics
        hip_ys = []
        arm_angles = []
        leg_angles = []

        for fi in range(n_frames):
            st = (fi / (n_frames - 1)) * eff_dur
            src_wp, src_wr = ual.sample_world_pose(src_name, st)

            # Maintain target's computed world rotations as we walk top-down
            tgt_wr_cur = dict(rest_wr_t)

            for tn, ti, un, ui, q_align_src in active:
                # Virtual source rest world rotation (aligns T-pose arms to target's rest pose)
                v_src_rest_wr = qnorm(qmul(q_align_src, ual.rest_wr[ui]))
                # World-space rotation delta in source frame
                delta_s = qnorm(qmul(src_wr[ui], qinv(v_src_rest_wr)))
                # Rebase delta into target world frame via q_yaw
                delta_t = qnorm(qmul(qmul(q_yaw, delta_s), q_yaw_inv))
                # Desired target world rotation
                des_wr_t = qnorm(qmul(delta_t, rest_wr_t[ti]))

                # Convert desired world rotation into target parent's CURRENT animated local rotation
                if ti in pm_t:
                    p_wr = tgt_wr_cur[pm_t[ti]]
                    loc_q = qnorm(qmul(qinv(p_wr), des_wr_t))
                else:
                    loc_q = des_wr_t

                # Ensure shortest-path hemisphere continuity across frames to prevent slerp flips
                if rot_out[ti]:
                    prev = rot_out[ti][-1]
                    if prev[0]*loc_q[0] + prev[1]*loc_q[1] + prev[2]*loc_q[2] + prev[3]*loc_q[3] < 0.0:
                        loc_q = (-loc_q[0], -loc_q[1], -loc_q[2], -loc_q[3])

                rot_out[ti].append(loc_q)
                tgt_wr_cur[ti] = des_wr_t

                if tn == 'RightArm':
                    arm_angles.append(q_angle_deg(des_wr_t, rest_wr_t[ti]))
                elif tn == 'LeftUpLeg':
                    leg_angles.append(q_angle_deg(des_wr_t, rest_wr_t[ti]))

            # Hips vertical bounce (strip X/Z root motion so entity layer drives movement cleanly)
            src_pelv_dy = (src_wp[ual.n2i['pelvis']][1] - ual.rest_wp[ual.n2i['pelvis']][1]) * hip_y_damp
            delta_w = (0.0, src_pelv_dy * hip_ratio, 0.0)
            delta_loc = qrot(hips_parent_wr_inv, delta_w)
            ht = (
                hips_rest_local_t[0] + delta_loc[0],
                hips_rest_local_t[1] + delta_loc[1],
                hips_rest_local_t[2] + delta_loc[2],
            )
            hip_trans_out.append(ht)
            hip_ys.append(src_pelv_dy)

            # Subtle coat sway synced to leg/action energy (keeps Wade's trenchcoat alive!)
            if coat_nodes:
                phase = (fi / max(1, n_frames - 1)) * 2.0 * math.pi
                sw_f = 0.24 if out_name in ('Run', 'Sprint', 'Sword_Dash', 'Dodge_Roll') else (
                    0.12 if out_name in ('Walk', 'Sword_Light_A', 'Sword_Light_B', 'Sword_Light_C', 'Sword_Light_D', 'Sword_Heavy') else 0.04
                )
                for nm, ci, base_q in coat_nodes:
                    mult = 1.35 if 'Lower' in nm else 0.85
                    if 'Back' in nm:
                        dq = qaxis_angle((1, 0, 0), sw_f * mult + 0.06 * math.sin(phase * 2.0))
                    elif 'SideLeft' in nm:
                        dq = qaxis_angle((0, 0, 1), sw_f * 0.7 * mult + 0.04 * math.sin(phase + 1.0))
                    else:
                        dq = qaxis_angle((0, 0, 1), -sw_f * 0.7 * mult - 0.04 * math.sin(phase + 1.0))
                    coat_out[ci].append(qnorm(qmul(base_q, dq)))

        # Write glTF animation object
        t_acc = append_accessor(gltf, bin_data, times, 'SCALAR', write_minmax=True)
        samplers = []
        channels = []

        # Hips translation channel
        ht_acc = append_accessor(gltf, bin_data, hip_trans_out, 'VEC3')
        s_idx = len(samplers)
        samplers.append({'input': t_acc, 'interpolation': 'LINEAR', 'output': ht_acc})
        channels.append({'sampler': s_idx, 'target': {'node': hips_idx_t, 'path': 'translation'}})

        # Bone rotation channels
        for _, ti, _, _, _ in active:
            r_acc = append_accessor(gltf, bin_data, rot_out[ti], 'VEC4')
            s_idx = len(samplers)
            samplers.append({'input': t_acc, 'interpolation': 'LINEAR', 'output': r_acc})
            channels.append({'sampler': s_idx, 'target': {'node': ti, 'path': 'rotation'}})

        # Coat follow-through channels
        for _, ci, _ in coat_nodes:
            r_acc = append_accessor(gltf, bin_data, coat_out[ci], 'VEC4')
            s_idx = len(samplers)
            samplers.append({'input': t_acc, 'interpolation': 'LINEAR', 'output': r_acc})
            channels.append({'sampler': s_idx, 'target': {'node': ci, 'path': 'rotation'}})

        gltf['animations'].append({
            'name': out_name,
            'samplers': samplers,
            'channels': channels,
        })
        print(
            f'  + {out_name:15s} <- {src_name:20s} '
            f'frames={n_frames:2d} dur={out_dur:.2f}s '
            f'RArmMax={max(arm_angles or [0]):5.1f}° LLegMax={max(leg_angles or [0]):5.1f}° '
            f'hipDY=[{min(hip_ys):+.2f},{max(hip_ys):+.2f}]'
        )

    write_glb(target_path, gltf, bin_data)
    sz_mb = os.path.getsize(target_path) / (1024 * 1024)
    print(f'  SAVED {target_path} ({sz_mb:.2f} MB, {len(gltf["animations"])} clips)')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ual-dir', required=True)
    args = ap.parse_args()

    ual1 = UALSource(os.path.join(args.ual_dir, 'UAL1.glb'))
    ual2 = UALSource(os.path.join(args.ual_dir, 'UAL2.glb'))

    # 1. WADE (58 bones, faces -Z in glTF, UAL faces +Z => yaw = 180 deg)
    wade_clips = [
        ('Idle',          ual1, 'Idle_Loop',         1.0,  2.5),
        ('Walk',          ual1, 'Walk_Loop',         1.0,  None),
        ('Run',           ual1, 'Jog_Fwd_Loop',      1.05, None),
        ('Sprint',        ual1, 'Sprint_Loop',       1.08, None),
        ('Sword_Idle',    ual1, 'Sword_Idle',        1.0,  2.4),
        ('Sword_Light_A', ual2, 'Sword_Regular_A',   1.35, None),
        ('Sword_Light_B', ual2, 'Sword_Regular_B',   1.35, None),
        ('Sword_Light_C', ual2, 'Sword_Regular_C',   1.30, None),
        ('Sword_Light_D', ual2, 'Sword_Light_D',     1.30, None),
        ('Sword_Heavy',   ual2, 'Sword_Heavy_A',     1.18, None),
        ('Sword_Aerial',  ual2, 'Sword_GroundPound', 1.25, None),
        ('Sword_Block',   ual2, 'Sword_Block',       1.0,  None),
        ('Dodge_Roll',    ual1, 'Roll',              1.35, None),
        ('Jump_Start',    ual1, 'Jump_Start',        1.25, None),
        ('Jump_Loop',     ual1, 'Jump_Loop',         1.0,  None),
        ('Jump_Land',     ual1, 'Jump_Land',         1.20, None),
        ('Hit',           ual1, 'Hit_Chest',         1.25, None),
        ('Death',         ual1, 'Death01',           1.0,  None),
        ('Emote',         ual1, 'Counter_Show',      1.0,  2.4),
        ('Driving',       ual1, 'Driving_Loop',      1.0,  2.0),
        ('Pistol_Idle',   ual1, 'Pistol_Idle_Loop',  1.0,  2.0),
        ('Pistol_Shoot',  ual1, 'Pistol_Shoot',      1.3,  None),
    ]
    retarget_clips(
        os.path.join(ROOT, 'assets/models/wade-rigged.glb'),
        ual1, ual2, wade_clips,
        yaw_deg=180.0, include_fingers=True, hip_y_damp=1.0, fps=20.0, check_coat=True,
    )

    # 2. Humanoid 49-bone bosses
    boss_clips = [
        ('Idle',      ual2, 'Zombie_Idle_Loop',     0.85, 2.6),
        ('Walk',      ual2, 'Zombie_Walk_Fwd_Loop', 0.85, None),
        ('Run',       ual2, 'Zombie_Run_Fwd_Loop',  0.90, None),
        ('Attack',    ual2, 'Melee_Hook',           1.00, None),
        ('HeavySlam', ual2, 'Sword_GroundPound',    0.92, None),
        ('Hit',       ual1, 'Hit_Chest',            1.05, None),
        ('Roar',      ual2, 'Zombie_Spawn',         0.95, 2.4),
        ('Death',     ual1, 'Death01',              0.85, None),
    ]
    # Emberfall Giant: faces +X in GLB -> UAL (+Z) rotated +90 deg around Y maps +Z -> +X
    retarget_clips(
        os.path.join(ROOT, 'assets/models/boss.glb'),
        ual1, ual2, boss_clips,
        yaw_deg=90.0, hip_y_damp=0.75, fps=16.0,
    )
    # Lava Golem & Swamp Brute: verified visually to face -Z in GLB -> yaw = 180 deg
    for fn in ('lava-golem.glb', 'swamp-brute.glb'):
        retarget_clips(
            os.path.join(ROOT, 'assets/models', fn),
            ual1, ual2, boss_clips,
            yaw_deg=180.0, hip_y_damp=0.75, fps=16.0,
        )


if __name__ == '__main__':
    main()
