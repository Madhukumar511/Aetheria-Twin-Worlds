#!/usr/bin/env python3
"""Convert KHR_mesh_quantization tangent/attribute accessors to standard float32
so Godot 4's glTF 2.0 importer accepts boss.glb and horse.glb losslessly."""
import json
import struct
import sys


def dequantize_glb(path: str) -> None:
    with open(path, "rb") as f:
        data = f.read()
    magic, ver, _ = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67:
        raise ValueError(f"Not a GLB file: {path}")
    clen, _ = struct.unpack_from("<II", data, 12)
    j = json.loads(data[20 : 20 + clen].decode("utf-8"))
    bin_off = 20 + clen
    blen, _ = struct.unpack_from("<II", data, bin_off)
    bdata = bytearray(data[bin_off + 8 : bin_off + 8 + blen])

    changed = False
    for acc in j.get("accessors", []):
        comp = acc.get("componentType")
        if comp in (5120, 5121, 5122, 5123) and acc.get("normalized", False):
            bv = j["bufferViews"][acc["bufferView"]]
            off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            n_comp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
            total = acc["count"] * n_comp
            fmt_char, denom = {
                5120: ("b", 127.0),
                5121: ("B", 255.0),
                5122: ("h", 32767.0),
                5123: ("H", 65535.0),
            }[comp]
            raw_vals = struct.unpack_from(f"<{total}{fmt_char}", bdata, off)
            floats = [max(-1.0, v / denom) if comp in (5120, 5122) else v / denom for v in raw_vals]
            packed = struct.pack(f"<{total}f", *floats)

            pad = (4 - (len(bdata) % 4)) % 4
            if pad:
                bdata.extend(b"\x00" * pad)
            new_bv_idx = len(j["bufferViews"])
            j["bufferViews"].append({
                "buffer": 0,
                "byteOffset": len(bdata),
                "byteLength": len(packed),
            })
            bdata.extend(packed)
            acc["bufferView"] = new_bv_idx
            acc["byteOffset"] = 0
            acc["componentType"] = 5126
            acc.pop("normalized", None)
            changed = True

    if not changed and "KHR_mesh_quantization" not in (j.get("extensionsRequired") or []):
        print(f"SKIP (already standard): {path}")
        return

    for key in ("extensionsUsed", "extensionsRequired"):
        if key in j:
            j[key] = [e for e in j[key] if e != "KHR_mesh_quantization"]
            if not j[key]:
                del j[key]

    bpad = (4 - (len(bdata) % 4)) % 4
    if bpad:
        bdata.extend(b"\x00" * bpad)
    j["buffers"][0]["byteLength"] = len(bdata)

    j_bytes = json.dumps(j, separators=(",", ":")).encode("utf-8")
    jpad = (4 - (len(j_bytes) % 4)) % 4
    if jpad:
        j_bytes += b" " * jpad

    total_len = 12 + 8 + len(j_bytes) + 8 + len(bdata)
    out = (
        struct.pack("<III", 0x46546C67, 2, total_len)
        + struct.pack("<II", len(j_bytes), 0x4E4F534A)
        + j_bytes
        + struct.pack("<II", len(bdata), 0x004E4942)
        + bytes(bdata)
    )
    with open(path, "wb") as f:
        f.write(out)
    print(f"OK dequantized: {path} ({len(data)/1024:.0f}KB -> {len(out)/1024:.0f}KB)")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        dequantize_glb(p)
