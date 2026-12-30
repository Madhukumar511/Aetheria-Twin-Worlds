/* AETHERIA — Twin Worlds · assets/js/wade-worker.js
   Off-main-thread GLB extraction for Wade (the Play gate model).
   Parses the GLB container and slices out the single mesh's
   attribute buffers + embedded texture bytes, transferring them
   back zero-copy. The main thread only wraps them in THREE
   objects and decodes textures (createImageBitmap, also
   off-thread). Any mismatch posts an error and loader.js falls
   back to THREE.GLTFLoader on the original bytes — the exact
   same model either way, never a substitute. */
'use strict';
self.onmessage = function (e) {
  try {
    var buf = e.data;
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not GLB');
    var jsonLen = dv.getUint32(12, true);
    var json = JSON.parse(new TextDecoder().decode(
      new Uint8Array(buf, 20, jsonLen)));
    var binOff = 20 + jsonLen + 8;
    var prim = json.meshes[0].primitives[0];
    function slice(accessorIdx) {
      var a = json.accessors[accessorIdx];
      var bv = json.bufferViews[a.bufferView];
      var start = binOff + (bv.byteOffset || 0) + (a.byteOffset || 0);
      return {
        buf: buf.slice(start, start + bv.byteLength),
        count: a.count,
        componentType: a.componentType,
        normalized: !!a.normalized,
        min: a.min || null,
        max: a.max || null
      };
    }
    var attrs = prim.attributes;
    var out = {
      position: slice(attrs.POSITION),
      normal: slice(attrs.NORMAL),
      tangent: attrs.TANGENT != null ? slice(attrs.TANGENT) : null,
      uv: slice(attrs.TEXCOORD_0),
      index: slice(prim.indices),
      images: json.images.map(function (im) {
        var bv = json.bufferViews[im.bufferView];
        var start = binOff + (bv.byteOffset || 0);
        return { buf: buf.slice(start, start + bv.byteLength),
          mime: im.mimeType || 'image/jpeg' };
      }),
      material: json.materials && json.materials[0] || null
    };
    var transfer = [out.position.buf, out.normal.buf, out.uv.buf,
      out.index.buf];
    if (out.tangent) transfer.push(out.tangent.buf);
    out.images.forEach(function (im) { transfer.push(im.buf); });
    self.postMessage({ ok: true, data: out }, transfer);
  } catch (err) {
    self.postMessage({ ok: false,
      error: String(err && err.message || err) });
  }
};
