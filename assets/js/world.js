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
var waterRippleArr=[];
for(var wri=0;wri<12;wri++)waterRippleArr.push(new THREE.Vector4(0,-9999,-99,0));
var waterRippleIdx=0,waterLastRipX=-9999,waterLastRipZ=-9999,waterLastRipT=-99;
function pushWaterRipple(x,z,strength,force){
  var t=(typeof elapsed!=='undefined')?elapsed:0;
  if(!force&&(t-waterLastRipT<0.14&&Math.hypot(x-waterLastRipX,z-waterLastRipZ)<0.85))return;
  waterLastRipX=x;waterLastRipZ=z;waterLastRipT=t;
  waterRippleArr[waterRippleIdx].set(x,z,t,clamp(strength==null?1:strength,0.15,1.8));
  waterRippleIdx=(waterRippleIdx+1)%12;
}
window.__pushWaterRipple=pushWaterRipple;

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
    uWaterRipples:{value:waterRippleArr},
    uWakePos:{value:new THREE.Vector2(0,-999)},
    uWakeDir:{value:new THREE.Vector2(0,1)},
    uWakeSpeed:{value:0},
    uSunDir:{value:new THREE.Vector3(0.4,0.8,0.3)},
    uSunColor:{value:new THREE.Color(0xfff2dd)},
    uSkyHorizon:{value:new THREE.Color(0xcfe0e2)},
    uSkyZenith:{value:new THREE.Color(0x3a6fa8)},
    uCloudLit:{value:new THREE.Color(0xfff7ea)},
    uCloudShade:{value:new THREE.Color(0x7c93b0)},
    uCloudCover:{value:0.50},
    uDeepColor:{value:new THREE.Color(0x091d34)},
    uShallowColor:{value:new THREE.Color(0x285c66)},
    uReflectTex:{value:null},uReflectOn:{value:0},
    uReflectMatrix:{value:new THREE.Matrix4()},
    uHeightTex:{value:htex},
    uFogColor:{value:new THREE.Color(0xb7c5c4)},
    uFogNear:{value:280},uFogFar:{value:980},
    /* hero particle volume mask (water.js) */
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
    'uniform float uTime;',
    'uniform vec4 uWaterRipples[12];',
    'void main(){',
    ' vec4 wp=modelMatrix*vec4(position,1.0);',
    /* 2-lobe Gerstner swell + interactive ripple displacement on subdivided near patch */
    ' float ph1=dot(wp.xz,vec2(0.84,0.54))*0.42+uTime*1.55;',
    ' float ph2=dot(wp.xz,vec2(-0.38,0.92))*0.78+uTime*2.05;',
    ' float ph3=dot(wp.xz,vec2(0.20,-0.98))*1.25+uTime*2.9;',
    ' float calm=1.0-smoothstep(32.0,68.0,distance(wp.xz,cameraPosition.xz));',
    ' float g1=sin(ph1)*0.095*calm,g2=(sin(ph2)*0.052+sin(ph3)*0.028)*calm;',
    ' wp.x+=cos(ph1)*0.022*0.84*calm-cos(ph2)*0.012*0.38*calm;',
    ' wp.z+=cos(ph1)*0.022*0.54*calm+cos(ph2)*0.012*0.92*calm;',
    ' float rDisp=0.0;',
    ' for(int i=0;i<12;i++){',
    '  float age=uTime-uWaterRipples[i].z;',
    '  if(age>0.0&&age<5.0&&uWaterRipples[i].w>0.01){',
    '   float d=length(wp.xz-uWaterRipples[i].xy);',
    '   float front=age*2.8;',
    '   float env=exp(-age*0.85)*exp(-abs(d-front)*1.35)*uWaterRipples[i].w;',
    '   rDisp+=sin((d-front)*5.8)*env*0.095;',
    '  }',
    ' }',
    ' wp.y+=g1+g2+rDisp;',
    ' vWorld=wp.xyz;',
    ' vProj=uReflectMatrix*vec4(wp.xyz,1.0);',
    ' gl_Position=projectionMatrix*viewMatrix*wp;}'
  ].join('\n'),
  fragmentShader:[
    'varying vec3 vWorld;varying vec4 vProj;',
    'uniform float uTime,uDisturb,uDay,uReflectOn,uFogNear,uFogFar,uFoamStrength,uRippleStrength,uCloudCover;',
    'uniform vec3 uSunDir,uSunColor,uSkyHorizon,uSkyZenith,uCloudLit,uCloudShade;',
    'uniform vec3 uDeepColor,uShallowColor,uFogColor;',
    'uniform vec4 uWaterRipples[12];',
    'uniform vec2 uWakePos,uWakeDir;uniform float uWakeSpeed;',
    'uniform sampler2D uReflectTex,uHeightTex,uRippleTex;',
    'uniform vec2 uRippleCenter;uniform float uRippleExtent,uRippleOn;',
    'uniform float uHeroMaskOn;uniform vec2 uHeroMaskCenter,uHeroMaskRadii;',
    'float whash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float wnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
    ' return mix(mix(whash(i),whash(i+vec2(1,0)),f.x),',
    ' mix(whash(i+vec2(0,1)),whash(i+vec2(1,1)),f.x),f.y);}',
    'float wfbm(vec2 p){',
    ' float v=0.0,a=0.52;',
    ' for(int i=0;i<3;i++){v+=a*wnoise(p);p=p*2.04+vec2(1.7,9.2);a*=0.48;}',
    ' return v;}',
    'float waveH(vec2 p,float t,vec2 flowDir,float flowAmt){',
    /* Still lake: calm broad glassy ripples with wind-gust shimmer. Moving river: downstream flow! */
    ' vec2 w1uv=vec2(p.x*0.72+p.y*0.69,-p.x*0.69+p.y*0.72);',
    ' vec2 w2uv=vec2(p.x*0.92-p.y*0.39,p.x*0.39+p.y*0.92);',
    ' float stillC=wnoise(w1uv*vec2(0.42,1.15)+vec2(t*0.18,-t*0.26))*0.52'
    +' +wnoise(w2uv*vec2(0.78,1.95)+vec2(-t*0.22,t*0.18))*0.26'
    +' +sin(dot(p,vec2(0.84,0.54))*0.52+t*1.15)*0.084'
    +' +sin(dot(p,vec2(-0.42,0.91))*0.86+t*1.55)*0.050;',
    ' float gust=0.55+0.45*wnoise(p*0.05+vec2(t*0.07,t*0.04));',
    ' stillC+=gust*(sin(dot(p,vec2(0.84,0.54))*1.6+t*2.3)*0.045'
    +' +sin(dot(p,vec2(-0.60,0.80))*2.7+t*3.1)*0.025);',
    ' if(flowAmt<0.01)return stillC;',
    ' vec2 fPerp=vec2(-flowDir.y,flowDir.x);',
    ' float ph0=fract(t*0.34);float ph1=fract(t*0.34+0.5);',
    ' float fBlend=abs(ph0*2.0-1.0);',
    ' vec2 pRivA=p-flowDir*(ph0*5.8);',
    ' vec2 pRivB=p-flowDir*(ph1*5.8)+vec2(3.7,1.9);',
    ' vec2 rUvA=vec2(dot(pRivA,fPerp)*1.35,dot(pRivA,flowDir)*0.68);',
    ' vec2 rUvB=vec2(dot(pRivB,fPerp)*1.35,dot(pRivB,flowDir)*0.68);',
    ' float rivC=mix(wnoise(rUvA),wnoise(rUvB),fBlend)*0.72'
    +' +sin(dot(p-flowDir*(t*2.45),flowDir)*1.85)*0.16'
    +' +wnoise(vec2(dot(p,fPerp)*2.6,dot(p-flowDir*(t*3.1),flowDir)*0.85))*0.24;',
    ' return mix(stillC,rivC,flowAmt);}',
    'void main(){',
    ' vec2 p=vWorld.xz;',
    ' float camDist=length(cameraPosition-vWorld);',
    ' float terrH=texture2D(uHeightTex,(p+380.0)/760.0).r*12.0-3.0;',
    ' float riverX=42.0+17.0*sin(p.y*0.014)+7.0*sin(p.y*0.037+1.7);',
    ' float riverSlope=17.0*0.014*cos(p.y*0.014)+7.0*0.037*cos(p.y*0.037+1.7);',
    ' vec2 riverDir=normalize(vec2(riverSlope,1.0));',
    ' float flowAmt=1.0-smoothstep(4.5,13.5,abs(p.x-riverX));',
    ' float ow2=smoothstep(330.0,470.0,length(p));',
    ' if(ow2>0.001){',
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
    ' float edge=smoothstep(-0.02,0.20,depth);',
    ' if(edge<0.004)discard;',
    ' float t=uTime;',
    ' float e=mix(0.22,0.68,smoothstep(18.0,120.0,camDist));',
    ' float hC=waveH(p,t,riverDir,flowAmt);',
    ' float hX=waveH(p+vec2(e,0.0),t,riverDir,flowAmt);',
    ' float hZ=waveH(p+vec2(0.0,e),t,riverDir,flowAmt);',
    /* Real physical Kelvin V-wake (dual +-19.5 deg diverging wave arms + frothy stern wash) */
    ' vec2 wakeGrad=vec2(0.0);float wakeFoam=0.0;',
    ' if(uWakeSpeed>0.35){',
    '  vec2 rel=p-uWakePos;',
    '  vec2 fwd=normalize(uWakeDir);',
    '  vec2 side=vec2(-fwd.y,fwd.x);',
    '  float along=dot(rel,-fwd);',
    '  float lat=dot(rel,side);',
    '  float wLen=clamp(4.0+uWakeSpeed*1.35,4.0,18.0);',
    '  if(along>-0.8&&along<wLen){',
    '   float tA=clamp(along/wLen,0.0,1.0);',
    '   float armX=0.38+along*0.355;',
    '   float dArm=abs(abs(lat)-armX);',
    '   float armW=mix(0.32,1.15,tA);',
    '   float env=(1.0-tA)*(1.0-tA)*smoothstep(-0.6,0.35,along)*clamp(uWakeSpeed*0.35,0.25,1.35);',
    '   float ridge=exp(-dArm*dArm/(armW*armW))*sin((abs(lat)-armX)*9.5-t*4.5);',
    '   float ridgeN=exp(-dArm*dArm/(armW*armW*0.75))*cos((abs(lat)-armX)*9.5-t*4.5);',
    '   wakeGrad+=side*sign(lat)*ridgeN*env*0.85;',
    '   float stern=exp(-lat*lat/(0.45+along*0.24))*env;',
    '   float churn=wnoise(vec2(lat*3.6,along*2.2-t*3.8));',
    '   wakeFoam=clamp((max(0.0,ridge)*0.55+stern*smoothstep(0.32,0.82,churn)*0.72)*env,0.0,0.88);',
    '  }',
    ' }',
    /* Interactive 12-slot dispersive circular ripple wakes */
    ' vec2 actGrad=vec2(0.0);float actFoam=0.0;',
    ' for(int i=0;i<12;i++){',
    '  float age=t-uWaterRipples[i].z;',
    '  float str=uWaterRipples[i].w;',
    '  if(age>0.0&&age<5.4&&str>0.01){',
    '   vec2 dv=p-uWaterRipples[i].xy;',
    '   float d=length(dv);',
    '   float front=age*2.9;',
    '   float ring=d-front;',
    '   float env=exp(-age*0.78)*exp(-ring*ring*0.36)*str;',
    '   if(env>0.004){',
    '    float phase=ring*7.8;',
    '    float dHdr=cos(phase)*7.8*env;',
    '    vec2 dir=d>0.02?dv/d:vec2(1.0,0.0);',
    '    actGrad+=dir*dHdr*0.20;',
    '    actFoam+=smoothstep(0.58,0.98,sin(phase))*env*0.34;',
    '   }',
    '  }',
    ' }',
    /* Optional GPU heightfield RT ripples (desktop) */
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
    /* Moving river has stronger rippled normals; still lake gets continuous concentric inner ripples */
    ' vec2 lakeRipGrad=vec2(0.0);float lakeRipFoam=0.0;',
    ' if(flowAmt<0.85){',
    '  float lakeW=1.0-flowAmt;',
    /* Multi-cell ambient concentric inner ripple rings across the lake surface (0 extra draw calls!) */
    '  vec2 luv=p*0.115;',
    '  vec2 li=floor(luv);vec2 lf=fract(luv)-0.5;',
    '  for(int cy=-1;cy<=1;cy++){for(int cx=-1;cx<=1;cx++){',
    '   vec2 cell=li+vec2(float(cx),float(cy));',
    '   float h1=whash(cell);',
    '   float h2=whash(cell+vec2(17.3,41.7));',
    '   vec2 ctr=vec2(h1-0.5,h2-0.5)*0.55;',
    '   float ph=fract(t*(0.24+h1*0.10)+h2);',
    '   vec2 dv=lf-vec2(float(cx),float(cy))-ctr;',
    '   float d=length(dv);',
    '   float front=ph*0.92;',
    '   float ring=d-front;',
    '   float env=sin(ph*3.14159)*exp(-ring*ring*72.0);',
    '   float wave=cos(ring*42.0)*env;',
    '   vec2 dir=d>0.01?dv/d:vec2(1.0,0.0);',
    '   lakeRipGrad+=dir*wave*lakeW*0.36;',
    '   lakeRipFoam+=smoothstep(0.45,0.98,sin(ring*42.0))*env*lakeW*0.18;',
    '  }}',
    /* Subtle concentric depth-following ripples radiating across the lake basin */
    '  float innerRings=cos(depth*11.5-t*2.1+wnoise(p*0.55+t*0.18)*2.4);',
    '  float innerMask=smoothstep(0.06,0.45,depth)*lakeW;',
    '  lakeRipGrad+=normalize(vec2(dFdx(depth)+1e-4,dFdy(depth)+1e-4))*innerRings*innerMask*0.09;',
    '  lakeRipFoam+=smoothstep(0.72,0.98,sin(depth*11.5-t*2.1+wnoise(p*0.55+t*0.18)*2.4))*innerMask*0.14;',
    ' }',
    ' float rip=mix(0.24,0.28,flowAmt)+uDisturb*0.16;',
    ' rip*=uRippleStrength*mix(1.0,0.44,smoothstep(32.0,150.0,camDist));',
    ' vec3 n=normalize(vec3((hC-hX)/e*rip-ripGrad.x*2.2-actGrad.x-wakeGrad.x-lakeRipGrad.x,1.0,',
    '  (hC-hZ)/e*rip-ripGrad.y*2.2-actGrad.y-wakeGrad.y-lakeRipGrad.y));',
    ' vec3 viewDir=normalize(cameraPosition-vWorld);',
    ' vec3 sDirW=normalize(uSunDir);',
    ' float NdotV=max(dot(viewDir,n),0.001);',
    ' float fres=0.04+0.96*pow(max(1.0-NdotV,0.0),mix(3.6,3.4,flowAmt));',
    ' float reflAmt=clamp(mix(0.30,0.20,flowAmt)+mix(0.72,0.62,flowAmt)*fres,0.0,0.97)*(0.66+0.34*uDay);',
    ' vec3 rdir=reflect(-viewDir,n);',
    ' float rElev=clamp(rdir.y,0.0,1.0);',
    ' vec3 skyCol=mix(uSkyHorizon,uSkyZenith,pow(max(rElev,0.0),0.48));',
    ' vec2 cUv=rdir.xz/(rElev+0.28)*1.05+vec2(t*0.012,t*0.005);',
    ' float clD=wfbm(cUv);',
    ' float clMask=smoothstep(0.66-uCloudCover*0.34,0.90-uCloudCover*0.18,clD)*smoothstep(0.02,0.16,rElev);',
    ' vec3 clCol=mix(uCloudShade,uCloudLit,smoothstep(0.38,0.84,clD));',
    ' skyCol=mix(skyCol,clCol,clMask*0.72);',
    ' float sunAlign=max(dot(rdir,sDirW),0.0);',
    ' skyCol+=uSunColor*(pow(max(sunAlign,0.0),10.0)*0.55+pow(max(sunAlign,0.0),200.0)*4.8)*(0.38+0.62*uDay);',
    /* DISTINCT reflection logic: still lake = crisp mirror; moving river = 3-tap flow-streaked blur + current ripple distortion */
    ' float rDistort=mix(0.038,0.095,flowAmt)+uDisturb*0.045;',
    ' vec2 ruv=vProj.xy/max(vProj.w,0.0001)+n.xz*rDistort;',
    ' vec3 planar=texture2D(uReflectTex,clamp(ruv,0.002,0.998)).rgb;',
    ' if(flowAmt>0.05){',
    '  vec2 fBlur=riverDir*0.014*flowAmt;',
    '  vec3 pA=texture2D(uReflectTex,clamp(ruv+fBlur,0.002,0.998)).rgb;',
    '  vec3 pB=texture2D(uReflectTex,clamp(ruv-fBlur,0.002,0.998)).rgb;',
    '  planar=mix(planar,(planar*0.44+pA*0.28+pB*0.28),flowAmt);',
    ' }',
    ' vec3 refl=mix(skyCol,mix(skyCol,planar,mix(0.90,0.62,flowAmt)),uReflectOn);',
    ' float deepF=1.0-exp(-max(depth,0.0)*0.78);',
    ' vec3 body=mix(uShallowColor,uDeepColor,deepF);',
    ' float caust=wnoise(p*1.8-riverDir*(t*1.6*flowAmt)+vec2(t*0.32,-t*0.22))*wnoise(p*2.2+vec2(-t*0.34,t*0.38));',
    ' float caustMask=(1.0-smoothstep(0.08,1.3,max(depth,0.0)))*smoothstep(0.26,0.62,caust)*uDay;',
    ' body+=uSunColor*caustMask*0.28;',
    ' body*=0.44+0.56*uDay;',
    ' vec3 col=mix(body,refl,reflAmt);',
    /* Subtle luminous crest shimmer on ambient inner lake ripples (clearly readable at dusk & night!) */
    ' col+=mix(vec3(0.42,0.62,0.78),vec3(0.86,0.94,1.0),uDay)*lakeRipFoam*(0.42+0.58*uDay);',
    ' vec3 hv=normalize(viewDir+sDirW);',
    ' float NdotH=max(dot(n,hv),0.0);',
    ' col+=uSunColor*(pow(max(NdotH,0.0),mix(520.0,180.0,flowAmt))*mix(9.5,5.8,flowAmt)+pow(max(NdotH,0.0),90.0)*1.35+pow(max(NdotH,0.0),18.0)*0.22)*(0.38+0.62*uDay);',
    /* River downstream foam streaks + shoreline foam lace + wake foam */
    ' float rivStreak=flowAmt*smoothstep(0.62,0.90,wnoise(vec2(dot(p,vec2(-riverDir.y,riverDir.x))*1.8,dot(p-riverDir*(t*2.8),riverDir)*0.45)))*0.28;',
    ' float foamBand=1.0-smoothstep(0.02,0.34,depth);',
    ' float lace=0.5+0.5*sin(depth*28.0-t*2.1+wnoise(p*2.2-riverDir*(t*1.4*flowAmt)+t*0.14)*4.5);',
    ' float foam=clamp((foamBand*smoothstep(0.45,0.88,lace)*0.38+rivStreak+actFoam+wakeFoam+'
    +' smoothstep(0.03,0.11,abs(ripH))*0.42)*(0.45+0.55*uDay)*uFoamStrength,0.0,0.92);',
    ' col=mix(col,mix(vec3(0.84,0.90,0.96),vec3(0.97,0.98,1.0),uDay),foam);',
    ' float alpha=edge*clamp(mix(0.42,0.98,deepF)+reflAmt*0.34+foam,0.0,0.99);',
    ' float fogF=smoothstep(uFogNear,uFogFar,camDist);',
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

/* GPU Procedural Volumetric Cloud Dome (1 draw call, zero blurry circle sprites!):
   Domain-warped multi-octave FBM cumulus deck + delicate high cirrus wisps,
   physical sunlit tops, warm golden-hour rim lighting, periwinkle shadowed
   bellies, and Mie silver-lining forward scattering around the sun. */
var clouds=[];
var cloudDome=null,cloudUniforms=null;
(function makeClouds(){
  cloudUniforms={
    uTime:{value:0},
    uSunDir:{value:new THREE.Vector3(0.45,0.55,0.35)},
    uSunColor:{value:new THREE.Color(0xfff0d0)},
    uCloudLit:{value:new THREE.Color(0xfff9f0)},
    uCloudShade:{value:new THREE.Color(0x7c95b4)},
    uCloudCover:{value:0.50},
    uStormDark:{value:0.0},
    uDay:{value:1.0},
    uGolden:{value:0.0}
  };
  var cGeo=new THREE.SphereGeometry(SOFTWARE_GL?310:2850,40,20);
  function _buildCloudMat(tier){
    var oct=(tier==='high')?5:3;
    var doWarp=(tier==='high')?1:0;
    var doSelfShade=(tier==='low')?0:1;
    var mat=new THREE.ShaderMaterial({
      uniforms:cloudUniforms,
      side:THREE.BackSide,
      transparent:true,
      depthWrite:false,
      fog:false,
      vertexShader:[
        'varying vec3 vDir;',
        'void main(){',
        ' vDir=normalize(position);',
        ' gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}'
      ].join('\n'),
      fragmentShader:[
        'varying vec3 vDir;',
        'uniform float uTime,uCloudCover,uStormDark,uDay,uGolden;',
        'uniform vec3 uSunDir,uSunColor,uCloudLit,uCloudShade;',
        'float chash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}',
        'float cnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
        ' return mix(mix(chash(i),chash(i+vec2(1.0,0.0)),f.x),',
        ' mix(chash(i+vec2(0.0,1.0)),chash(i+vec2(1.0,1.0)),f.x),f.y);}',
        'float cfbm(vec2 p){',
        ' float v=0.0,a=0.52;',
        ' mat2 rot=mat2(0.80,0.60,-0.60,0.80);',
        ' for(int i=0;i<'+oct+';i++){v+=a*cnoise(p);p=rot*p*2.03+vec2(1.7,9.2);a*=0.49;}',
        ' return v;}',
        'void main(){',
        ' vec3 dir=normalize(vDir);',
        ' if(dir.y<0.015)discard;',
        ' float horizon=smoothstep(0.015,0.20,dir.y);',
        ' vec2 uv=dir.xz/(dir.y+0.24)*1.28;',
        ' vec2 drift=vec2(uTime*0.010,uTime*0.0045);',
        (doWarp
          ? ' vec2 q=vec2(cfbm(uv*0.58+drift*0.7),cfbm(uv*0.58+vec2(5.2,1.3)+drift*0.55));\n float d=cfbm(uv*1.12+q*0.62+drift);\n float cirrus=cfbm(uv*vec2(0.45,1.65)-drift*1.4);'
          : ' float q0=cnoise(uv*0.75+drift*0.6);\n float d=cfbm(uv*1.08+vec2(q0*0.42)+drift);\n float cirrus=cnoise(uv*vec2(0.55,1.75)-drift*1.3);'),
        ' float cThresh=mix(0.68,0.24,uCloudCover);',
        ' float density=smoothstep(cThresh,cThresh+0.34,d);',
        ' float wispy=smoothstep(0.58,0.86,cirrus)*0.30*(1.0-density*0.7);',
        ' vec3 sDir=normalize(uSunDir);',
        (doSelfShade
          ? (doWarp
            ? ' float dSun=cfbm(uv*1.12+q*0.62+drift+sDir.xz*0.14);\n float lit=clamp(0.48+(d-dSun)*2.4+dir.y*0.18,0.0,1.0);'
            : ' float dSun=cnoise(uv*1.08+vec2(q0*0.42)+drift+sDir.xz*0.14);\n float lit=clamp(0.50+(d-dSun)*1.35+dir.y*0.18,0.0,1.0);')
          : ' float lit=clamp(0.48+dir.y*0.32,0.0,1.0);'),
        ' float cosS=max(dot(dir,sDir),0.0);',
        ' float silver=pow(cosS,7.0)*0.65+pow(cosS,36.0)*0.85;',
        ' vec3 shade=mix(uCloudShade,vec3(0.24,0.28,0.34),uStormDark);',
        ' vec3 bright=mix(uCloudLit,vec3(0.62,0.66,0.70),uStormDark*0.75);',
        ' vec3 col=mix(shade,bright,smoothstep(0.08,0.92,lit));',
        ' col+=uSunColor*(silver*(1.0-density*0.45)*0.26+uGolden*0.10*pow(cosS,2.0));',
        ' col=mix(col,bright*1.02,wispy*0.45);',
        ' float alpha=clamp((density*0.92+wispy)*horizon*(0.55+0.45*uDay+uGolden*0.2),0.0,0.96);',
        ' if(alpha<0.01)discard;',
        ' gl_FragColor=vec4(col,alpha);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
    mat.userData.cloudTier=tier;
    return mat;
  }
  var _cloudTier=SOFTWARE_GL?'low':(IS_DESKTOP?'high':'med');
  var _cloudMats={};
  _cloudMats[_cloudTier]=_buildCloudMat(_cloudTier);
  cloudDome=new THREE.Mesh(cGeo,_cloudMats[_cloudTier]);
  cloudDome.name='volumetric-cloud-dome';
  cloudDome.renderOrder=-10;
  cloudDome.frustumCulled=false;
  scene.add(cloudDome);
  window.__cloudDome=cloudDome;
  window.__cloudUniforms=cloudUniforms;
  window.__cloudTier=_cloudTier;
  window.__setCloudQuality=function(tier){
    tier=(tier==='high'||tier==='med'||tier==='low')?tier:'med';
    if(window.__cloudTier===tier)return tier;
    if(!_cloudMats[tier])_cloudMats[tier]=_buildCloudMat(tier);
    cloudDome.material=_cloudMats[tier];
    window.__cloudTier=tier;
    return tier;
  };
})();
