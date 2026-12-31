/* AETHERIA — Twin Worlds · assets/js/world.js — the 3D world builder.
   MAP vs WORLD, kept separate on purpose:
     assets/maps/land.json            authored map (hills, river,
                                      lake, road profiles, pads)
     assets/maps/land-*.json          baked height/biome/placement grids
     assets/js/land.js                map data: decode grids, sample
                                      heightAt/biomeAt/placementAt
     assets/js/world.js  (this file)  3D world: turns those grids into
                                      meshes — chunked terrain with
                                      LOD, water surface, mountain
                                      ring, clouds. It contains NO map
                                      shape of its own; every vertex
                                      height/colour comes from land.js,
                                      so collision (groundAt->heightAt),
                                      the mesh and the minimap can never
                                      disagree about where the ground is.
   Terrain streaming (big world): 160 m chunks pooled around the
   camera across the full 2,560 m world — only chunks within view
   radius exist, built nearest-first with a per-update budget so
   streaming never hitches a frame. LOD steps vertex spacing
   2.5/5/10/20 m with distance; a dropped skirt ring hides the
   T-junction gap where LODs differ. Every vertex samples the
   same heightAt() collision uses (baked core grid inside,
   seed-generated outer land beyond), so mesh and feet agree
   everywhere. Chunks under/near the player are always LOD0.
   Classic script, loaded after land.js + textures.js. */

/* ---------- terrain ---------- */
var colliders=[];   /* {x,z,r} circles */
var boxes=[];       /* {x,z,hw,hd,rot} */
var terrainChunks=[];
var __worldLOD={last:0,builds:0};
(function buildWorld(){
  var WORLD_EXT=window.WORLD_EXTENT||1280;
  var CHUNK=160, CH_MIN=-WORLD_EXT/CHUNK, CH_MAX=WORLD_EXT/CHUNK-1;
  var RVIEW=SOFTWARE_GL?450:(IS_DESKTOP?900:660);
  var RANGES=SOFTWARE_GL?[130,260,430]:IS_DESKTOP?[200,400,680]:[160,320,540];
  var TINT={G:[1,1,1],L:[0.84,1.03,0.78],D:[1.06,0.99,0.82],
    F:[0.96,0.96,0.9],R:[1.02,0.99,0.95],S:[1,1,1],B:[1,0.98,0.92],
    M:[0.99,0.95,0.89],C:[1.1,0.84,0.68],W:[0.5,0.48,0.42],
    P:[0.7,0.66,0.58]}; /* city ground warm grey, not blue */
  var wl=window.WATER_LEVEL!=null?window.WATER_LEVEL:-0.22;

  /* one chunk geometry at a LOD (vertex spacing 2.5/5/10/20 m) */
  function chunkGeo(cx,cz,lod){
    var n=IS_DESKTOP?[64,32,16,8][lod]:[48,24,12,8][lod], verts=n+1, stepM=CHUNK/n;
    var x0=cx*CHUNK, z0=cz*CHUNK;
    /* extended height field (one ring beyond) for seamless normals */
    var en=n+3, H=new Float32Array(en*en), wet=false;
    for(var j=0;j<en;j++)for(var i=0;i<en;i++){
      var h=heightAt(x0+(i-1)*stepM,z0+(j-1)*stepM);
      H[j*en+i]=h;
      if(h<wl+0.35)wet=true;
    }
    /* biome tint sampled at half resolution (splat carries detail) */
    var bn=(n>>1)+1, tints=new Array(bn*bn);
    for(var bj=0;bj<bn;bj++)for(var bi=0;bi<bn;bi++){
      var bx=x0+bi*stepM*2, bz=z0+bj*stepM*2;
      tints[bj*bn+bi]=TINT[biomeAtH(bx,bz,H[(bj*2+1)*en+(bi*2+1)])]||TINT.G;
    }
    var skirtDepth=1.8+lod*2.2;
    var border=[];
    for(var i2=0;i2<=n;i2++)border.push([i2,0]);
    for(var j2=1;j2<=n;j2++)border.push([n,j2]);
    for(var i3=n-1;i3>=0;i3--)border.push([i3,n]);
    for(var j3=n-1;j3>=1;j3--)border.push([0,j3]);
    var total=verts*verts+border.length;
    var pos=new Float32Array(total*3),nor=new Float32Array(total*3),
        col=new Float32Array(total*3),uv=new Float32Array(total*2);
    function put(idx,ii,jj,drop,shade){
      var x=x0+ii*stepM, z=z0+jj*stepM;
      var h=H[(jj+1)*en+(ii+1)];
      pos[idx*3]=x;pos[idx*3+1]=h-drop;pos[idx*3+2]=z;
      uv[idx*2]=x/12;uv[idx*2+1]=z/12; /* world-metre UVs for PBR maps */
      var dx=(H[(jj+1)*en+(ii+2)]-H[(jj+1)*en+ii])/(2*stepM);
      var dz=(H[(jj+2)*en+(ii+1)]-H[jj*en+(ii+1)])/(2*stepM);
      var il=1/Math.hypot(dx,1,dz);
      nor[idx*3]=-dx*il;nor[idx*3+1]=il;nor[idx*3+2]=-dz*il;
      var tint=tints[Math.min(jj>>1,bn-1)*bn+Math.min(ii>>1,bn-1)];
      var macro=0.88+fbm(x*0.02+14,z*0.02+6)*0.24;
      var micro=0.94+fbm(x*0.11+3,z*0.11+9)*0.12;
      var v=macro*micro*(shade||1);
      col[idx*3]=tint[0]*v;col[idx*3+1]=tint[1]*v;col[idx*3+2]=tint[2]*v;
    }
    for(var jj=0;jj<verts;jj++)for(var ii=0;ii<verts;ii++)
      put(jj*verts+ii,ii,jj,0,1);
    var skirtBase=verts*verts;
    border.forEach(function(b,k){put(skirtBase+k,b[0],b[1],skirtDepth,0.5);});
    var idx=[];
    for(var qj=0;qj<n;qj++)for(var qi=0;qi<n;qi++){
      var a=qj*verts+qi,b=a+1,c=a+verts,d=c+1;
      idx.push(a,c,b,b,c,d);
    }
    for(var k2=0;k2<border.length;k2++){
      var b0=border[k2],b1=border[(k2+1)%border.length];
      var t0=b0[1]*verts+b0[0],t1=b1[1]*verts+b1[0];
      var s0=skirtBase+k2,s1=skirtBase+(k2+1)%border.length;
      idx.push(t0,s0,t1,t1,s0,s1);
    }
    var geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(nor,3));
    geo.setAttribute('color',new THREE.BufferAttribute(col,3));
    geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return {geo:geo,wet:wet};
  }

  var splat=buildSplatTextures();
  /* Desktop uses the 7 extra textureGrad detail-atlas lookups; mobile/APK
     skips them to avoid 14 fetches per ground pixel while keeping all real
     2K Poly Haven albedo maps crisp and smooth at 60 FPS. */
  var scan=IS_DESKTOP?(window.SCAN_PBR||null):null;
  var mat=std({map:texMeadow||groundDetail,vertexColors:true,roughness:1,metalness:0});
  mat.envMapIntensity=0.02; /* matte earth: no sky reflection on dry land */
  if(scan){
    /* marks the material so realism.js does not overwrite the
       scanned detail below; no normalMap sampler is spent here —
       the packed detail atlas carries the normal (phones expose as
       few as 16 fragment texture units) */
    mat.userData.scanPBR=true;
  }
  mat.onBeforeCompile=function(sh){
    sh.uniforms.tSplatA={value:splat.a};
    sh.uniforms.tSplatB={value:splat.b};
    sh.uniforms.tSplatOuterA={value:splat.outerA};
    sh.uniforms.tSplatOuterB={value:splat.outerB};
    sh.uniforms.tDry={value:texDryGrass};
    sh.uniforms.tRock={value:texCliff};
    sh.uniforms.tDirt={value:texDirt};
    sh.uniforms.tSand={value:texSand};
    sh.uniforms.tSnow={value:texSnow};
    sh.uniforms.tForest={value:texForestFloor};
    if(scan)sh.uniforms.tScanAtlas={value:scan.detailAtlas};
    sh.uniforms.uGrassTint={value:texMeadow?
      new THREE.Vector3(0.8,1.1,0.68):new THREE.Vector3(0.5,0.7,0.4)};
    sh.vertexShader=('varying vec3 vWorldPos;\n'+
      'varying vec3 vWorldNormal;\n')+sh.vertexShader
      .replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n'+
        'vWorldNormal=normalize(mat3(modelMatrix)*objectNormal);')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\nvWorldPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
    var frag=('varying vec3 vWorldPos;\n'+
      'varying vec3 vWorldNormal;\n'+
      'uniform sampler2D tSplatA;uniform sampler2D tSplatB;\n'+
      'uniform sampler2D tSplatOuterA;uniform sampler2D tSplatOuterB;\n'+
      'uniform sampler2D tDry;uniform sampler2D tRock;uniform sampler2D tDirt;\n'+
      'uniform sampler2D tSand;uniform sampler2D tSnow;uniform sampler2D tForest;\n'+
      (scan?
      'uniform sampler2D tScanAtlas;\n'+
      'vec2 gScanN=vec2(0.0);float gScanAO=1.0;float gScanRough=0.96;\n'+
      /* tile: 0 grass 1 dry 2 cliff 3 gravel 4 sand 5 snow 6 forest */
      'vec4 scanDetail(float tile,vec2 uv){'+
      'vec2 f=fract(uv);'+
      'vec2 tuv=(vec2(mod(tile,4.0),floor(tile/4.0))+f*0.992+0.004)'+
      '/vec2(4.0,2.0);'+
      'return textureGrad(tScanAtlas,tuv,'+
      'dFdx(uv)/vec2(4.0,2.0),dFdy(uv)/vec2(4.0,2.0));}\n'+
      'vec3 scanPerturbNormal(vec3 eyePos,vec3 surfNorm,vec3 mapN){'+
      'vec3 q0=dFdx(eyePos);vec3 q1=dFdy(eyePos);'+
      'vec2 st0=dFdx(vWorldPos.xz);vec2 st1=dFdy(vWorldPos.xz);'+
      'vec3 N=surfNorm;'+
      'vec3 q1perp=cross(q1,N);vec3 q0perp=cross(N,q0);'+
      'vec3 T=q1perp*st0.x+q0perp*st1.x;'+
      'vec3 B=q1perp*st0.y+q0perp*st1.y;'+
      'float det=max(dot(T,T),dot(B,B));'+
      'float sc=(det==0.0)?0.0:inversesqrt(det);'+
      'return normalize(T*(mapN.x*sc)+B*(mapN.y*sc)+N*mapN.z);}\n':'')+
      'uniform vec3 uGrassTint;\n'+
      'float rvHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n'+
      'float rvNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);'+
      'return mix(mix(rvHash(i),rvHash(i+vec2(1,0)),f.x),mix(rvHash(i+vec2(0,1)),rvHash(i+vec2(1,1)),f.x),f.y);}\n')
      +sh.fragmentShader.replace('#include <map_fragment>',
      /* biome splat: core grids inside, seed biome field outside,
         blended across the old rim. Scanned-style PBR detail
         (scanned.js) is sampled at the same world scales as each
         albedo layer, and steep slopes blend to cliff rock whatever
         the biome says, like a scanned cliff material on a slope. */
      'vec2 p=vWorldPos.xz;'+
      'vec2 suv=(p+380.0)/760.0;vec2 ouv=(p+1280.0)/2560.0;'+
      'vec4 sA=texture2D(tSplatA,suv);vec4 sB=texture2D(tSplatB,suv);'+
      'float ow=smoothstep(330.0,470.0,length(p));'+
      'sA=mix(sA,texture2D(tSplatOuterA,ouv),ow);'+
      'sB=mix(sB,texture2D(tSplatOuterB,ouv),ow);'+
      'float wsum=max(dot(sA,vec4(1.0))+dot(sB,vec4(1.0)),0.001);'+
      'sA/=wsum;sB/=wsum;'+
      'float slopeK=smoothstep(0.30,0.62,1.0-normalize(vWorldNormal).y)*0.72;'+
      'float wGrass=sA.r*(1.0-slopeK);float wDry=sA.g*(1.0-slopeK);'+
      'float wRock=sA.b*(1.0-slopeK)+slopeK;float wDirt=sA.a*(1.0-slopeK);'+
      'float wLush=sB.r*(1.0-slopeK);float wSand=sB.g*(1.0-slopeK);'+
      'float wSnow=sB.b*(1.0-slopeK);float wForest=sB.a*(1.0-slopeK);'+
      'vec3 grass=mix(texture2D(map,p*0.145).rgb,'+
      'texture2D(map,mat2(0.8,-0.6,0.6,0.8)*p*0.042+vec2(7.3,2.9)).rgb,'+
      'smoothstep(0.32,0.68,rvNoise(p*0.018)))*uGrassTint;'+
      'vec3 lush=texture2D(map,mat2(-0.45,0.89,-0.89,-0.45)*p*0.165+vec2(3.1,8.4)).rgb'+
      '*uGrassTint*vec3(0.68,0.96,0.58);'+
      'float rockBlend=smoothstep(0.3,0.7,rvNoise(p*0.021+9.0));'+
      'vec3 groundCol=grass*wGrass'+
      '+texture2D(tDry,p*0.18).rgb*vec3(0.88,1.0,0.72)*wDry'+
      '+mix(texture2D(tRock,p*0.115).rgb,'+
      'texture2D(tRock,mat2(0.6,-0.8,0.8,0.6)*p*0.068+vec2(4.7,1.3)).rgb,'+
      'rockBlend)*wRock'+
      '+texture2D(tDirt,p*0.24).rgb*wDirt'+
      '+lush*wLush'+
      '+texture2D(tSand,p*0.24).rgb*wSand'+
      '+texture2D(tSnow,p*0.08).rgb*wSnow'+
      '+texture2D(tForest,p*0.20).rgb*wForest;'+
      'diffuseColor.rgb*=groundCol;'+
      (scan?
      /* packed detail: RG normal XY, B AO, A roughness */
      'vec4 dGrass=scanDetail(0.0,p*0.145);'+
      'vec4 dDry=scanDetail(1.0,p*0.18);'+
      'vec4 dRock=mix(scanDetail(2.0,p*0.115),'+
      'scanDetail(2.0,mat2(0.6,-0.8,0.8,0.6)*p*0.068+vec2(4.7,1.3)),rockBlend);'+
      'vec4 dDirt=scanDetail(3.0,p*0.24);'+
      'vec4 dSand=scanDetail(4.0,p*0.24);'+
      'vec4 dSnow=scanDetail(5.0,p*0.08);'+
      'vec4 dForest=scanDetail(6.0,p*0.20);'+
      'gScanN=(dGrass.rg*2.0-1.0)*(wGrass+wLush)'+
      '+(dDry.rg*2.0-1.0)*wDry+(dRock.rg*2.0-1.0)*wRock'+
      '+(dDirt.rg*2.0-1.0)*wDirt+(dSand.rg*2.0-1.0)*wSand'+
      '+(dSnow.rg*2.0-1.0)*wSnow+(dForest.rg*2.0-1.0)*wForest;'+
      'float detailFade=1.0-smoothstep(90.0,260.0,'+
      'length(cameraPosition-vWorldPos));'+
      'gScanN*=mix(0.22,1.0,detailFade)*0.9;'+
      'gScanAO=dGrass.b*(wGrass+wLush)+dDry.b*wDry+dRock.b*wRock'+
      '+dDirt.b*wDirt+dSand.b*wSand+dSnow.b*wSnow+dForest.b*wForest;'+
      'gScanRough=dGrass.a*(wGrass+wLush)+dDry.a*wDry+dRock.a*wRock'+
      '+dDirt.a*wDirt+dSand.a*wSand+dSnow.a*wSnow+dForest.a*wForest;'
      :''));
    if(scan){
      frag=frag
        .replace('#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(gScanRough,0.5,1.0);')
        .replace('#include <normal_fragment_maps>',
          'vec3 mapN=normalize(vec3(gScanN,1.0));'+
          'normal=scanPerturbNormal(-vViewPosition,normal,mapN);')
        .replace('#include <aomap_fragment>',
          'reflectedLight.indirectDiffuse*=mix(0.55,1.0,gScanAO);');
    }
    sh.fragmentShader=frag;
  };
  mat.customProgramCacheKey=function(){return 'landSplatScan1';};

  function lodFor(dist,cur){
    var lod=dist<RANGES[0]?0:dist<RANGES[1]?1:dist<RANGES[2]?2:3;
    if(cur!==undefined&&lod!==cur){
      var edge=RANGES[Math.min(lod,cur)];
      if(Math.abs(dist-edge)<22)return cur; /* hysteresis, no flicker */
    }
    return lod;
  }
  var group=new THREE.Group();group.name='terrainChunks';
  group.userData.noMerge=true;
  scene.add(group);
  var chunkMap={};
  var waterGeoShared=null;
  function attachWater(m){
    var u=m.userData;
    if(!u.wet||u.waterMesh)return;
    if(typeof waterMat==='undefined'||!waterMat)return;
    if(typeof water==='undefined'||!water)return;
    if(!waterGeoShared){
      waterGeoShared=new THREE.PlaneGeometry(CHUNK,CHUNK);
      waterGeoShared.rotateX(-Math.PI/2);
    }
    var wm=new THREE.Mesh(waterGeoShared,waterMat);
    wm.position.set(u.ccx,wl,u.ccz);
    wm.receiveShadow=false;wm.renderOrder=2;
    wm.name='water_'+u.cx+'_'+u.cz;
    water.add(wm);u.waterMesh=wm;
  }
  function buildChunk(cx,cz,lod){
    var made=chunkGeo(cx,cz,lod);
    var mesh=new THREE.Mesh(made.geo,mat);
    mesh.receiveShadow=true;mesh.name='terrain_'+cx+'_'+cz;
    mesh.userData={cx:cx,cz:cz,ccx:(cx+0.5)*CHUNK,ccz:(cz+0.5)*CHUNK,
      lod:lod,cache:{},wet:made.wet,waterMesh:null};
    mesh.userData.cache[lod]=made.geo;
    group.add(mesh);
    chunkMap[cx+','+cz]=mesh;
    attachWater(mesh);
    __worldLOD.builds++;
    return mesh;
  }
  function setChunkLOD(mesh,lod){
    var u=mesh.userData;
    if(!u.cache[lod]){
      var made=chunkGeo(u.cx,u.cz,lod);
      u.cache[lod]=made.geo;u.wet=u.wet||made.wet;
      __worldLOD.builds++;
    }
    mesh.geometry=u.cache[lod];u.lod=lod;
    attachWater(mesh);
  }
  function dropChunk(key,mesh){
    var u=mesh.userData;
    Object.keys(u.cache).forEach(function(k){u.cache[k].dispose();});
    if(u.waterMesh&&u.waterMesh.parent)u.waterMesh.parent.remove(u.waterMesh);
    group.remove(mesh);
    delete chunkMap[key];
  }
  function refreshChunkList(){
    terrainChunks.length=0;
    Object.keys(chunkMap).forEach(function(k){terrainChunks.push(chunkMap[k]);});
    window.__worldStats={chunks:terrainChunks.length,
      builds:__worldLOD.builds,chunkSize:CHUNK,viewRadius:RVIEW,
      worldExtent:WORLD_EXT,worldSizeM:WORLD_EXT*2};
  }
  /* synchronous fill around a point (spawn, fast travel): ground
     under the player exists before the fade lifts */
  window.__streamWorldNow=function(px,pz,radius){
    radius=radius||380;
    var pcx=Math.floor(px/CHUNK),pcz=Math.floor(pz/CHUNK);
    var span=Math.ceil(radius/CHUNK);
    for(var cz=pcz-span;cz<=pcz+span;cz++)
      for(var cx=pcx-span;cx<=pcx+span;cx++){
        if(cx<CH_MIN||cx>CH_MAX||cz<CH_MIN||cz>CH_MAX)continue;
        var ccx=(cx+0.5)*CHUNK,ccz=(cz+0.5)*CHUNK;
        var d=Math.hypot(ccx-px,ccz-pz)-CHUNK*0.71;
        if(d>radius)continue;
        var want=lodFor(Math.max(d,0));
        if(Math.max(Math.abs(px-ccx),Math.abs(pz-ccz))<CHUNK*1.6)want=0;
        var key=cx+','+cz,mesh=chunkMap[key];
        if(!mesh)buildChunk(cx,cz,want);
        else if(mesh.userData.lod!==want)setChunkLOD(mesh,want);
        else attachWater(mesh);
      }
    refreshChunkList();
  };
  window.__streamWorldNow(0,58,SOFTWARE_GL?260:(IS_DESKTOP?420:280));

  /* called from the frame loop (throttled inside): stream chunks
     in/out around the camera, nearest first, small build budget */
  window.updateWorldLOD=function(camX,camZ,px,pz,nowMs){
    if(nowMs-__worldLOD.last<(IS_DESKTOP?160:280))return;
    __worldLOD.last=nowMs;
    var pcx=Math.floor(camX/CHUNK),pcz=Math.floor(camZ/CHUNK);
    var span=Math.ceil(RVIEW/CHUNK)+1;
    var desired=[];
    for(var cz=pcz-span;cz<=pcz+span;cz++)
      for(var cx=pcx-span;cx<=pcx+span;cx++){
        if(cx<CH_MIN||cx>CH_MAX||cz<CH_MIN||cz>CH_MAX)continue;
        var ccx=(cx+0.5)*CHUNK,ccz=(cz+0.5)*CHUNK;
        var dCam=Math.max(0,Math.hypot(camX-ccx,camZ-ccz)-CHUNK*0.71);
        if(dCam>RVIEW)continue;
        var key=cx+','+cz,mesh=chunkMap[key];
        var want=lodFor(dCam,mesh?mesh.userData.lod:undefined);
        var dPlayer=Math.max(Math.abs(px-ccx),Math.abs(pz-ccz));
        if(dPlayer<CHUNK*(SOFTWARE_GL?0.62:(IS_DESKTOP?1.6:1.0)))want=0;
        else if(SOFTWARE_GL&&dPlayer<CHUNK*1.6)want=Math.min(want,1);
        if(!mesh||mesh.userData.lod!==want)
          desired.push({cx:cx,cz:cz,want:want,d:dCam,mesh:mesh});
        else attachWater(mesh);
      }
    desired.sort(function(a,b){return a.d-b.d;});
    var budget=(typeof started!=='undefined'&&started)?(IS_DESKTOP?3:2):1;
    for(var i=0;i<desired.length&&budget>0;i++){
      var it=desired[i];
      budget-=[3,2,1,1][it.want];
      if(it.mesh)setChunkLOD(it.mesh,it.want);
      else buildChunk(it.cx,it.cz,it.want);
    }
    /* drop far chunks (memory stays flat however far you roam) */
    Object.keys(chunkMap).forEach(function(key){
      var m=chunkMap[key],u=m.userData;
      if(Math.hypot(camX-u.ccx,camZ-u.ccz)-CHUNK*0.71>RVIEW+320)
        dropChunk(key,m);
    });
    refreshChunkList();
  };
  window.__terrainChunks=terrainChunks;
  window.__terrainChunkSize=CHUNK;
})();

/* water: one level for river, lake and pool — the land carves
   every bed below it and every bank above it (land.json).
   Reflective shader water, not a tinted plane: planar reflection
   of the actual scene (mountains, trees, sky) rendered to a
   low-res target in water.js, distorted by animated ripple
   normals, Fresnel-blended over depth-tinted water (pale sandy
   shallows to deep teal, from a baked terrain-height texture),
   with shoreline foam and a sun glint. Sky-gradient reflection
   is the fallback when the reflection pass is off (software GL,
   car/sky modes, low quality). */
var waterUniforms=(function(){
  /* terrain height texture for depth tint + foam + shore fade */
  /* 512px desktop / 256px mobile (4x fewer startup heightAt calls) */
  var HS=IS_DESKTOP?512:256,hdata=new Uint8Array(HS*HS*4);
  for(var j=0;j<HS;j++)for(var i=0;i<HS;i++){
    var hx=-380+i/(HS-1)*760,hz=-380+j/(HS-1)*760;
    var hv=clamp((heightAt(hx,hz)+3)/12,0,1)*255;
    var o=(j*HS+i)*4;hdata[o]=hv;hdata[o+1]=hv;hdata[o+2]=hv;hdata[o+3]=255;
  }
  var htex=new THREE.DataTexture(hdata,HS,HS,THREE.RGBAFormat);
  htex.flipY=false;htex.magFilter=THREE.LinearFilter;
  htex.minFilter=THREE.LinearFilter;htex.needsUpdate=true;
  return{
    uTime:{value:0},uDisturb:{value:0},uDay:{value:1},
    uFoamStrength:{value:1},uRippleStrength:{value:1},
    uRippleTex:{value:null},uRippleCenter:{value:new THREE.Vector2(0,58)},
    uRippleExtent:{value:80},uRippleOn:{value:0},
    uSunDir:{value:new THREE.Vector3(0.4,0.8,0.3)},
    uSunColor:{value:new THREE.Color(0xfff2dd)},
    uSkyHorizon:{value:new THREE.Color(0xcfe0e2)},
    uSkyZenith:{value:new THREE.Color(0x5f93b8)},
    uDeepColor:{value:new THREE.Color(0x14424e)},
    uShallowColor:{value:new THREE.Color(0x4d8b8a)},
    uReflectTex:{value:null},uReflectOn:{value:0},
    uReflectMatrix:{value:new THREE.Matrix4()},
    uHeightTex:{value:htex},
    uFogColor:{value:new THREE.Color(0xb7c5c4)},
    uFogNear:{value:280},uFogFar:{value:980},
    /* hero particle volume mask (water.js): general surface is
       discarded inside the active bounded volume so there is no
       double water under the particles */
    uHeroMaskOn:{value:0},
    uHeroMaskCenter:{value:new THREE.Vector2(-54,109)},
    uHeroMaskRadii:{value:new THREE.Vector2(17.6,13.2)}
  };
})();
var waterMat=new THREE.ShaderMaterial({
  uniforms:waterUniforms,transparent:true,depthWrite:false,
  vertexShader:[
    'varying vec3 vWorld;varying vec4 vProj;',
    'uniform mat4 uReflectMatrix;',
    'void main(){',
    ' vec4 wp=modelMatrix*vec4(position,1.0);vWorld=wp.xyz;',
    ' vProj=uReflectMatrix*vec4(wp.xyz,1.0);',
    ' gl_Position=projectionMatrix*viewMatrix*wp;}'
  ].join('\n'),
  fragmentShader:[
    'varying vec3 vWorld;varying vec4 vProj;',
    'uniform float uTime,uDisturb,uDay,uReflectOn,uFogNear,uFogFar,uFoamStrength,uRippleStrength;',
    'uniform vec3 uSunDir,uSunColor,uSkyHorizon,uSkyZenith;',
    'uniform vec3 uDeepColor,uShallowColor,uFogColor;',
    'uniform sampler2D uReflectTex,uHeightTex,uRippleTex;'
    +'uniform vec2 uRippleCenter;uniform float uRippleExtent,uRippleOn;'
    +'uniform float uHeroMaskOn;uniform vec2 uHeroMaskCenter,uHeroMaskRadii;',
    'float whash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float wnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
    ' return mix(mix(whash(i),whash(i+vec2(1,0)),f.x),',
    ' mix(whash(i+vec2(0,1)),whash(i+vec2(1,1)),f.x),f.y);}',
    'float wfbm(vec2 p){return wnoise(p)*0.55+wnoise(p*2.13+7.0)*0.3+wnoise(p*4.7+13.0)*0.15;}',
    'void main(){',
    ' vec2 p=vWorld.xz;',
    /* depth from baked terrain height: shore fade, tint, foam */
    ' float terrH=texture2D(uHeightTex,(p+380.0)/760.0).r*12.0-3.0;',
    /* outer world: depth from the same seed formulas that carved
       the river / Serenity Lake (no stored height texture) */
    ' float ow2=smoothstep(330.0,470.0,length(p));',
    ' if(ow2>0.001){',
    '  float riverX=42.0+17.0*sin(p.y*0.014)+7.0*sin(p.y*0.037+1.7);',
    '  float rd2=abs(p.x-riverX);',
    '  float oTerr=mix(-1.7,2.0,smoothstep(4.2,11.0,rd2));',
    '  vec2 lp=vec2((p.x+820.0)/1.18,(p.y-600.0)/0.86);',
    '  float ld0=length(lp);',
    '  float ang=atan(lp.y,lp.x);',
    '  float warp=0.86+0.3*wfbm(vec2(cos(ang)*1.7+4.4,sin(ang)*1.7+8.8));',
    '  float ld2=ld0/max(warp,0.001);',
    '  float lakeTerr=mix(-2.4,1.6,smoothstep(55.0,95.0,ld2));',
    '  if(ld2<140.0)oTerr=min(oTerr,lakeTerr);',
    '  terrH=mix(terrH,oTerr,ow2);',
    ' }',
    ' float depth=-0.22-terrH;',
    ' if(uHeroMaskOn>0.5){vec2 hq=(p-uHeroMaskCenter)/uHeroMaskRadii;',
    '  if(dot(hq,hq)<1.0)discard;}',
    ' float edge=smoothstep(-0.015,0.16,depth);',
    ' if(edge<0.004)discard;',
    /* animated ripple normal: two scrolling noise octaves */
    ' float t=uTime;',
    ' vec2 q1=p*0.55+vec2(t*0.055,t*0.038);',
    ' vec2 q2=p*1.7+vec2(-t*0.09,t*0.07);',
    ' float e=0.14;',
    ' float hC=wfbm(q1)*0.75+wfbm(q2)*0.35;',
    ' float hX=wfbm(q1+vec2(e,0.0))*0.75+wfbm(q2+vec2(e*2.4,0.0))*0.35;',
    ' float hZ=wfbm(q1+vec2(0.0,e))*0.75+wfbm(q2+vec2(0.0,e*2.4))*0.35;',
    ' float rip=(0.16+uDisturb*0.55)*uRippleStrength;',
    ' vec2 ripGrad=vec2(0.0);float ripH=0.0;',
    ' if(uRippleOn>0.5){',
    '  vec2 ruv2=(p-uRippleCenter)/uRippleExtent+0.5;',
    '  if(all(greaterThan(ruv2,vec2(0.002)))&&all(lessThan(ruv2,vec2(0.998)))){',
    '   float texel=1.0/256.0;',
    '   ripH=texture2D(uRippleTex,ruv2).r;',
    '   ripGrad=vec2(texture2D(uRippleTex,ruv2+vec2(texel,0.0)).r-',
    '    texture2D(uRippleTex,ruv2-vec2(texel,0.0)).r,',
    '    texture2D(uRippleTex,ruv2+vec2(0.0,texel)).r-',
    '    texture2D(uRippleTex,ruv2-vec2(0.0,texel)).r);',
    '  }',
    ' }',
    ' vec3 n=normalize(vec3((hC-hX)/e*rip-ripGrad.x*2.4,1.0,',
    '  (hC-hZ)/e*rip-ripGrad.y*2.4));',
    ' vec3 viewDir=normalize(cameraPosition-vWorld);',
    ' float fres=0.02+0.98*pow(1.0-max(dot(viewDir,n),0.0),5.0);',
    ' float reflAmt=clamp(0.42+0.56*fres,0.0,0.94)*(0.45+0.55*uDay);',
    /* planar scene reflection, ripple-distorted */
    ' vec2 ruv=vProj.xy/max(vProj.w,0.0001);',
    ' ruv+=n.xz*(0.055+uDisturb*0.08);',
    ' vec3 refl=texture2D(uReflectTex,clamp(ruv,0.001,0.999)).rgb;',
    /* sky fallback reflection (also tints the planar sample) */
    ' vec3 rdir=reflect(-viewDir,n);',
    ' vec3 sky=mix(uSkyHorizon,uSkyZenith,pow(clamp(rdir.y,0.0,1.0),0.55));',
    ' sky+=uSunColor*pow(max(dot(rdir,uSunDir),0.0),64.0)*2.4*uDay;',
    ' refl=mix(sky,refl*1.08,uReflectOn);',
    /* depth-tinted body colour */
    ' float deepF=1.0-exp(-max(depth,0.0)*0.5);',
    ' vec3 body=mix(uShallowColor,uDeepColor,deepF);',
    ' body*=0.25+0.75*uDay;',
    ' vec3 col=mix(body,refl,reflAmt);',
    /* sun glint sparkle path on ripple crests */
    ' vec3 hv=normalize(viewDir+uSunDir);',
    ' col+=uSunColor*(pow(max(dot(n,hv),0.0),220.0)*4.6+',
    '   pow(max(dot(n,hv),0.0),32.0)*0.48)*uDay;',
    /* shoreline foam: animated lace where depth is thin */
    ' float foamBand=1.0-smoothstep(0.06,0.55,depth);',
    ' float lace=0.5+0.5*sin(depth*26.0-t*1.7+wfbm(p*1.3)*7.0);',
    ' float foam=(foamBand*smoothstep(0.35,0.85,lace)*0.55+'
    +' smoothstep(0.035,0.12,abs(ripH))*0.38)*uDay*uFoamStrength;',
    ' col=mix(col,vec3(0.93,0.97,0.97),foam);',
    ' float alpha=edge*clamp(mix(0.52,0.97,deepF)+reflAmt*0.35+foam,0.0,0.98);',
    /* manual linear fog, matching the scene */
    ' float fogF=smoothstep(uFogNear,uFogFar,length(cameraPosition-vWorld));',
    ' col=mix(col,uFogColor,fogF);',
    ' gl_FragColor=vec4(col,alpha);',
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
    '}'
  ].join('\n')
});
/* water surface: one plane per streamed terrain chunk that
   actually contains water (attached in buildWorld above as chunks
   stream in/out). The shader discards every fragment above the
   waterline, so chunk edges never show. `water` is a group;
   water.js toggles its visibility for the reflection pass. */
var water=new THREE.Group();water.name='waterChunks';
water.userData.noMerge=true;
scene.add(water);
window.__waterUniforms=waterUniforms;

/* distant mountain ring: one continuous ridged range around the
   whole 2,560 m world (impostor skyline beyond the playable rim),
   not 26 separate cones. Height comes from ridged noise
   sampled on the circle (seamless), so the skyline is a chain of
   peaks, shoulders and saddles; vertex colours grade forest ->
   warm rock -> snow by height. This is what reflects in the lake. */
(function mountainRing(){
  var SEG=SOFTWARE_GL?112:(IS_DESKTOP?256:160),ROWS=IS_DESKTOP?22:16;
  var posA=[],colA=[],idx=[];
  var cForest=new THREE.Color(0x4a5e40),cRock=new THREE.Color(0x7d7264),
      cRockHi=new THREE.Color(0x968a78),cSnow=new THREE.Color(0xe9edf0),
      tmp=new THREE.Color();
  for(var j=0;j<=ROWS;j++){
    var t=j/ROWS; /* 0 inner foot .. 1 outer fall */
    for(var i=0;i<=SEG;i++){
      var a=i/SEG*Math.PI*2;
      var ca=Math.cos(a),sa=Math.sin(a);
      var ridgeN=fbm(ca*2.1+13.7,sa*2.1+7.3);
      var ridge=1-Math.abs(2*ridgeN-1);
      var peak=42+Math.pow(ridge,1.65)*168+fbm(ca*5.2+3,sa*5.2+17)*40;
      var crest=0.38+0.26*fbm(ca*3.1+31,sa*3.1+5);
      var prof=Math.exp(-Math.pow((t-crest)/0.38,2));
      var rad=1210+t*860+(fbm(ca*4+9,sa*4+t*3)-0.5)*70;
      var h=-4+peak*prof+(fbm(ca*9+t*6,sa*9+2)-0.5)*11*prof;
      if(t===0)h=-2.5;
      posA.push(ca*rad,h,sa*rad);
      var snowLine=128+fbm(ca*6+21,sa*6+4)*70; /* broken snowline, no contour band */
      if(h<snowLine-52)tmp.copy(cForest).lerp(cRock,sstep(2,snowLine-52,h));
      else if(h<snowLine)tmp.copy(cRock).lerp(cRockHi,sstep(snowLine-52,snowLine,h));
      else tmp.copy(cRockHi).lerp(cSnow,sstep(snowLine,snowLine+34,h));
      var shade=0.72+fbm(ca*38+t*16,sa*38)*0.56; /* crag breakup, no row banding */
      colA.push(tmp.r*shade,tmp.g*shade,tmp.b*shade);
    }
  }
  for(var jj=0;jj<ROWS;jj++)for(var ii=0;ii<SEG;ii++){
    var a0=jj*(SEG+1)+ii,b0=a0+1,c0=a0+SEG+1,d0=c0+1;
    idx.push(a0,c0,b0,b0,c0,d0);
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(posA,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colA,3));
  g.setIndex(idx);g.computeVertexNormals();
  var ring=new THREE.Mesh(g,std({vertexColors:true,roughness:1,metalness:0}));
  ring.material.envMapIntensity=0.02;
  scene.add(ring);
  /* continuous outer horizon floor skirt: eliminates any sky void
     showing between streamed terrain chunks and mountain-ring feet */
  var skirtGeo=new THREE.RingGeometry(480,1650,72,2);
  skirtGeo.rotateX(-Math.PI/2);
  var skirtMat=std({color:0x4f613d,roughness:1,metalness:0});
  skirtMat.envMapIntensity=0.01;
  var skirt=new THREE.Mesh(skirtGeo,skirtMat);
  skirt.position.y=-2.6;
  skirt.name='horizon-floor-skirt';
  scene.add(skirt);
})();

/* volumetric sky clouds (dark slate underside + sunlit pearl crown, reflected in water) */
var clouds=[];
(function makeClouds(){
  var cloudTex=canvasTex(256,128,function(g,w,h){
    g.clearRect(0,0,w,h);
    var puffs=[[0.22,0.58,0.22,0.34],[0.36,0.44,0.26,0.42],[0.52,0.36,0.30,0.46],[0.68,0.46,0.26,0.40],[0.80,0.60,0.20,0.32],[0.48,0.62,0.38,0.28]];
    for(var i=0;i<puffs.length;i++){
      var pf=puffs[i],cx=pf[0]*w,cy=pf[1]*h,rx=pf[2]*w,ry=pf[3]*h;
      var gr=g.createRadialGradient(cx,cy-ry*0.32,ry*0.08,cx,cy,Math.max(rx,ry));
      gr.addColorStop(0,'rgba(248,246,240,0.92)');
      gr.addColorStop(0.52,'rgba(196,202,204,0.68)');
      gr.addColorStop(0.84,'rgba(118,128,136,0.32)');
      gr.addColorStop(1,'rgba(110,120,128,0)');
      g.fillStyle=gr;
      g.save();g.translate(cx,cy);g.scale(1,ry/rx);
      g.beginPath();g.arc(0,0,rx,0,Math.PI*2);g.fill();g.restore();
    }
  });
  cloudTex.wrapS=cloudTex.wrapT=THREE.ClampToEdgeWrapping;
  var cloudN=SOFTWARE_GL?10:(IS_DESKTOP?28:18); /* each sprite is a draw call */
  for(var i=0;i<cloudN;i++){
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,opacity:rr(0.42,0.72),color:0xc8ccca,depthWrite:false,fog:false}));
    var a=(i/cloudN)*6.283+rr(-0.22,0.22),rad=rr(260,1150);
    s.position.set(Math.cos(a)*rad,rr(135,260),Math.sin(a)*rad);
    var w=rr(260,520);s.scale.set(w,w*0.36,1);
    s.userData.v=rr(0.5,1.4);
    s.userData.baseOp=s.material.opacity;
    clouds.push(s);scene.add(s);
  }
})();
