/* AETHERIA — Twin Worlds · assets/js/vegetation.js — vegetation, rocks, hero-oak GLB.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- vegetation & rocks ---------- */
function scatterOK(x,z,opts){
  if(Math.hypot(x-145,z-95)<84)return false;
  if(window.__isClearOfVehicles&&!window.__isClearOfVehicles(x,z,6.5))return false;
  opts=opts||{};
  var h=heightAt(x,z);
  if(h<0.55||h>(opts.maxH||30))return false;
  if(Math.abs(x-riverX(z))<10)return false;
  if(pathDist(x,z)<(opts.path||3.2))return false;
  var td=Math.sqrt((x-TOWN.x)*(x-TOWN.x)+(z-TOWN.z)*(z-TOWN.z));
  if(td<(opts.town||30))return false;
  var e=2,slope=Math.max(Math.abs(heightAt(x+e,z)-h),Math.abs(heightAt(x,z+e)-h))/e;
  if(slope>=(opts.slope||0.75))return false;
  /* placement map: X = road/trail/town/city/pads/water/steep */
  var place=placementAt(x,z);
  if(place==='X')return false;
  /* authored map design: no wild scatter on streets/trails or
     inside the Dustfall village plan (mapdesign.js) */
  if(window.designTreeAllowed&&!window.designTreeAllowed(x,z))return false;
  if(opts.place&&opts.place.indexOf(place)<0)return false;
  return true;
}
var dummy=new THREE.Object3D(), tmpCol=new THREE.Color();
/* Spatially chunked instancing. The old single InstancedMesh per
   scatter type spanned the whole 760 m map, so frustum culling
   never fired: every canopy cluster, grass tuft and leaf card was
   vertex-processed every frame (and again in the shadow pass),
   ~14M triangles submitted on desktop. Lists are now split into
   ~85 m grid cells; each cell is its own InstancedMesh with a
   real bounding sphere, so the main pass, the shadow pass and
   the distance-LOD streaming in animation.js can all cull it.
   opts: {cell: metres, maxDist: hide cell beyond this camera
   distance, castDist: stop casting shadows beyond this player
   distance, grass: register for setGrass density scaling}. */
var __instChunks=[];
function registerChunk(mesh,cx,cz,radius,opts){
  /* draw budget: chunk view distance is capped per device class
     (callers asked for up to 340 m; at spawn that submitted most
     of the forest every frame). Far chunks are fog + impostors. */
  var cap=SOFTWARE_GL?115:(IS_DESKTOP?165:140);
  mesh.userData.chunk={x:cx,z:cz,r:radius,
    maxDist:Math.min((opts&&opts.maxDist)||cap,cap),
    castDist:Math.min((opts&&opts.castDist)||42,42),
    shadow:mesh.castShadow,fullCount:mesh.count,
    grass:!!(opts&&opts.grass)};
  __instChunks.push(mesh);
  return mesh;
}
function instanced(geo,mat,list,shadow,opts){
  opts=opts||{};
  if(!list.length){
    var empty=new THREE.InstancedMesh(geo,mat,0);
    empty.visible=false;scene.add(empty);return empty;
  }
  /* fewer, larger chunks: draw calls over triangle culling
     (193 visible chunk draws at title before this) */
  var cell=Math.max(opts.cell||0,SOFTWARE_GL?240:(IS_DESKTOP?190:200));
  var cells={},order=[];
  for(var i=0;i<list.length;i++){
    var it=list[i];
    var key=Math.floor(it.p.x/cell)+','+Math.floor(it.p.z/cell);
    if(!cells[key]){cells[key]=[];order.push(key);}
    cells[key].push(it);
  }
  /* small / local lists stay one mesh (no draw-call inflation) */
  var group=new THREE.Group();
  order.forEach(function(key){
    var items=cells[key];
    var m=new THREE.InstancedMesh(geo,mat,items.length);
    var cx=0,cz=0;
    items.forEach(function(it2,i2){
      dummy.position.copy(it2.p);
      dummy.rotation.set(it2.rx||0,it2.ry||0,it2.rz||0);
      dummy.scale.copy(it2.s);dummy.updateMatrix();
      m.setMatrixAt(i2,dummy.matrix);
      if(it2.c)m.setColorAt(i2,it2.c);
      cx+=it2.p.x;cz+=it2.p.z;
    });
    cx/=items.length;cz/=items.length;
    m.castShadow=!!shadow;m.receiveShadow=true;
    m.computeBoundingSphere();
    var bs=m.boundingSphere;
    registerChunk(m,bs?bs.center.x:cx,bs?bs.center.z:cz,
      bs?bs.radius:cell*0.72,opts);
    group.add(m);
  });
  group.userData.chunks=group.children.slice();
  /* legacy callers set .receiveShadow/.renderOrder on the return
     value; forward those to every chunk mesh */
  ['receiveShadow','castShadow','renderOrder','frustumCulled']
  .forEach(function(prop){
    Object.defineProperty(group,prop,{
      get:function(){return group.children.length?
        group.children[0][prop]:undefined;},
      set:function(v){group.children.forEach(function(ch){
        ch[prop]=v;
        if(prop==='castShadow'&&ch.userData.chunk)
          ch.userData.chunk.shadow=!!v;
      });}
    });
  });
  scene.add(group);
  return group;
}
function smoothGeo(geo){
  geo.computeVertexNormals();
  var pp=geo.attributes.position,nn=geo.attributes.normal,map={};
  for(var i=0;i<pp.count;i++){
    var k=Math.round(pp.getX(i)*1000)+','+Math.round(pp.getY(i)*1000)+','+Math.round(pp.getZ(i)*1000);
    if(!map[k])map[k]=[0,0,0,[]];
    map[k][0]+=nn.getX(i);map[k][1]+=nn.getY(i);map[k][2]+=nn.getZ(i);map[k][3].push(i);
  }
  Object.keys(map).forEach(function(k){
    var a=map[k],l=Math.hypot(a[0],a[1],a[2])||1;
    a[3].forEach(function(i){nn.setXYZ(i,a[0]/l,a[1]/l,a[2]/l);});
  });
  nn.needsUpdate=true;return geo;
}
var treePts=[];
/* desktop-first density (Infinigen-style biome scatter, denser far out);
   phones get a lighter forest, software-GL audit lighter still via QF */
var DENS=SOFTWARE_GL?0.45:(IS_DESKTOP?1.35:(IS_PHONE?0.6:1));
/* Shared wind clock + leaf sway shader patch (also used by the GLB
   tree leaves in models.js). Sway grows with height and gusts, and
   each instance gets its own phase from its world position, so the
   whole forest breathes instead of moving as one block. */
if(!window.__windUniform)window.__windUniform={value:0};
if(!window.__windStrength)window.__windStrength={value:1.0};
function patchLeafWind(mat,amp,height){
  if(!mat||mat.userData.__wind)return mat;
  mat.userData.__wind=true;
  var prev=mat.onBeforeCompile;
  mat.onBeforeCompile=function(sh){
    if(prev)prev(sh);
    sh.uniforms.uWindTime=window.__windUniform;
    sh.uniforms.uWindStrength=window.__windStrength;
    sh.uniforms.uLeafSunDir=window.__sunDirUniform||(typeof sunDir!=='undefined'?{value:sunDir}:{value:new THREE.Vector3(-0.6,0.45,0.4)});
    sh.vertexShader='uniform float uWindTime;\nuniform float uWindStrength;\nvarying float vCanopyH;\nvarying vec3 vLeafWP;\n'
      +sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n'+
      '#ifdef USE_INSTANCING\n'+
      ' float wPh=instanceMatrix[3][0]*0.21+instanceMatrix[3][2]*0.17;\n'+
      '#else\n'+
      ' float wPh=modelMatrix[3][0]*0.21+modelMatrix[3][2]*0.17;\n'+
      '#endif\n'+
      ' float wNorm=clamp(position.y/'+height.toFixed(2)+',0.0,1.0);\n'+
      ' vCanopyH=wNorm;\n'+
      ' float wGust=0.55+0.75*pow(0.5+0.5*sin(uWindTime*0.31+wPh*0.35),2.0);\n'+
      ' float wTrunk=pow(wNorm,2.0)*sin(uWindTime*0.62+wPh)*0.55;\n'+
      ' float wBranch=pow(wNorm,1.4)*(sin(uWindTime*1.45+wPh*1.7)+sin(uWindTime*2.3+wPh)*0.4);\n'+
      ' float wHash=fract(sin(dot(position.xz,vec2(12.9898,78.233)))*43758.5453);\n'+
      ' float wFlutter=sin(uWindTime*(5.2+wHash*3.4)+wHash*39.0+wPh)*0.38*wNorm;\n'+
      ' float wAmp='+amp.toFixed(3)+'*wGust*uWindStrength;\n'+
      ' transformed.x+=(wTrunk+wBranch+wFlutter)*wAmp;\n'+
      ' transformed.z+=(cos(uWindTime*0.53+wPh)*0.4*pow(wNorm,2.0)'+
      '+cos(uWindTime*1.2+wPh*1.3)*0.7*pow(wNorm,1.4)'+
      '+cos(uWindTime*4.6+wHash*31.0)*0.24*wNorm)*wAmp;\n'+
      ' transformed.y+=sin(uWindTime*3.8+wHash*47.0)*0.12*wNorm*wAmp;\n'+
      '#ifdef USE_INSTANCING\n'+
      ' vLeafWP=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;\n'+
      '#else\n'+
      ' vLeafWP=(modelMatrix*vec4(transformed,1.0)).xyz;\n'+
      '#endif\n');
    if(sh.fragmentShader.indexOf('#include <map_fragment>')>=0){
      sh.fragmentShader='uniform vec3 uLeafSunDir;\nvarying float vCanopyH;\nvarying vec3 vLeafWP;\n'+sh.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n'+
        ' float canopyAO=mix(0.46,1.16,pow(vCanopyH,1.32));\n'+
        ' diffuseColor.rgb*=canopyAO*vec3(mix(0.80,1.10,vCanopyH),1.0,mix(0.76,0.88,vCanopyH));\n'+
        /* Subsurface backlit leaf translucency: warm sunlight passes through outer/thin leaves */
        ' vec3 lView=normalize(vLeafWP-cameraPosition);\n'+
        ' vec3 lSun=normalize(uLeafSunDir+vec3(0.0,1e-5,0.0));\n'+
        ' float lDay=smoothstep(-0.04,0.18,lSun.y);\n'+
        ' float lBack=pow(clamp(dot(lView,lSun),0.0,1.0),3.0)*mix(0.35,1.0,vCanopyH)*lDay;\n'+
        ' diffuseColor.rgb+=diffuseColor.rgb*vec3(0.95,1.18,0.42)*lBack*0.92;\n');
    }
  };
  mat.customProgramCacheKey=function(){return 'leafwind3_'+amp+'_'+height;};
  mat.needsUpdate=true;
  return mat;
}
/* instance tint helper: RGB multipliers around 1 keep the leaf
   texture readable while shifting hue/brightness per cluster
   (the old HSL lightness 0.5-0.8 washed every canopy pale). */
function tintCol(r,g,b,bright){
  var bb=bright==null?rr(0.95,1.32):bright;
  return new THREE.Color(
    clamp(r*bb,0.15,1.35),clamp(g*bb,0.15,1.35),clamp(b*bb,0.15,1.35));
}
/* canopy materials: wind sway + backlit-leaf translucency fake */
patchLeafWind(MAT.leaf,IS_DESKTOP?0.06:0.045,1.0);
patchLeafWind(MAT.pine,IS_DESKTOP?0.05:0.04,1.0);
MAT.leaf.roughness=0.76;MAT.leaf.envMapIntensity=0.52;
MAT.pine.roughness=0.78;MAT.pine.envMapIntensity=0.48;
if(MAT.leaf.map&&!MAT.leaf.emissiveMap){
  MAT.leaf.emissive=new THREE.Color(0x283e1f);
  MAT.leaf.emissiveMap=MAT.leaf.map;MAT.leaf.emissiveIntensity=0.18;
}
if(MAT.pine.map&&!MAT.pine.emissiveMap){
  MAT.pine.emissive=new THREE.Color(0x1a2e20);
  MAT.pine.emissiveMap=MAT.pine.map;MAT.pine.emissiveIntensity=0.16;
}
(function vegetation(){
  var pines=[],oaks=[],tries=0;
  while(pines.length<Math.round(325*QF*DENS)&&tries++<16000){
    var a=rr(0,6.28),rad=34+Math.pow(rnd(),0.7)*250;
    var x=Math.cos(a)*rad,z=Math.sin(a)*rad;
    if(!scatterOK(x,z,{maxH:34,path:4,town:34,place:'FT'}))continue;
    if(placementAt(x,z)==='T'&&heightAt(x,z)<8)continue; /* pines own the high forest */
    pines.push({x:x,z:z,s:rr(0.75,1.7),hs:rr(0.85,1.55),ry:rr(0,6.28),lean:rr(-0.045,0.045),hue:rr(0,1)});
  }
  tries=0;
  while(oaks.length<Math.round(165*QF*DENS)&&tries++<10000){
    var a2=rr(0,6.28),rad2=26+Math.pow(rnd(),0.8)*205;
    var x2=Math.cos(a2)*rad2,z2=Math.sin(a2)*rad2;
    if(!scatterOK(x2,z2,{maxH:17,path:4.5,town:32,place:'TGW'}))continue;
    oaks.push({x:x2,z:z2,s:rr(0.8,1.6),hs:rr(0.8,1.4),ry:rr(0,6.28),lean:rr(-0.06,0.06),hue:rr(0,1)});
  }
  /* natural clustering: tree lines along the road and the riverbanks */
  for(var pi2=0;pi2<PATH.length-1;pi2++){
    var ax=PATH[pi2][0],az=PATH[pi2][1],bx=PATH[pi2+1][0],bz=PATH[pi2+1][1];
    var segLen=Math.hypot(bx-ax,bz-az),steps=Math.floor(segLen/8.5);
    for(var st=0;st<steps;st++){
      if(rnd()<0.32)continue;
      var tt=(st+rnd())/steps,side=rnd()<0.5?-1:1,off=rr(7,14)*side;
      var nx=-(bz-az)/segLen,nz=(bx-ax)/segLen;
      var tx=lerp(ax,bx,tt)+nx*off+rr(-2,2),tz=lerp(az,bz,tt)+nz*off+rr(-2,2);
      if(!scatterOK(tx,tz,{maxH:24,path:5.2,town:30}))continue;
      if(Math.hypot(tx,tz-58)<42)continue;
      var rec={x:tx,z:tz,s:rr(0.85,1.55),hs:rr(0.9,1.45),ry:rr(0,6.28),lean:rr(-0.05,0.05),hue:rr(0,1)};
      if(rnd()<0.55)oaks.push(rec);else pines.push(rec);
    }
  }
  for(var rz=-170;rz<150;rz+=7.5){
    if(rnd()<0.3)continue;
    var rside=rnd()<0.5?-1:1;
    var rtx=riverX(rz)+rside*rr(11.5,17),rtz=rz+rr(-3,3);
    if(!scatterOK(rtx,rtz,{maxH:20,path:5,town:30}))continue;
    if(Math.hypot(rtx,rtz-58)<42)continue;
    var rrec={x:rtx,z:rtz,s:rr(0.9,1.6),hs:rr(0.85,1.35),ry:rr(0,6.28),lean:rr(-0.07,0.07),hue:rr(0,1)};
    if(rnd()<0.72)oaks.push(rrec);else pines.push(rrec);
  }
  treePts=pines.concat(oaks);
  treePts.forEach(function(t){colliders.push({x:t.x,z:t.z,r:0.5*t.s});});

  /* realistic trees: tapered bent bark trunks with root flare,
     two levels of branches, layered leaf-cluster canopies with
     alpha leaf cards (all instanced). Laptop hero tier gets
     denser cards/twigs and higher-detail clusters than phone. */
  var trunkGeo=new THREE.CylinderGeometry(0.095,0.34,3.9,IS_DESKTOP?12:9,IS_DESKTOP?6:4);
  trunkGeo.translate(0,1.95,0);
  (function bend(geo){
    var pp=geo.attributes.position;
    for(var vi=0;vi<pp.count;vi++){
      var vy=pp.getY(vi),vx=pp.getX(vi),vz=pp.getZ(vi);
      /* root flare + bark ridge undulation around the trunk */
      var ang=Math.atan2(vz,vx);
      var flare=1+Math.exp(-Math.max(vy,0)*2.6)*0.85
        +Math.sin(ang*7+vy*1.3)*0.055+Math.sin(ang*13-vy*2.1)*0.03;
      pp.setX(vi,vx*flare+Math.sin(vy*0.5)*vy*0.16);
      pp.setZ(vi,vz*flare+Math.cos(vy*0.38)*vy*0.07);
    }
    geo.computeVertexNormals();
  })(trunkGeo);
  instanced(trunkGeo,MAT.trunk,treePts.map(function(t){
    var sl=(typeof slopeAt==='function')?slopeAt(t.x,t.z):0;
    return{p:new THREE.Vector3(t.x,heightAt(t.x,t.z)-0.18-sl*0.55,t.z),
      ry:t.ry,rz:t.lean,s:new THREE.Vector3(t.s,t.s*t.hs,t.s)};}),true,
    {maxDist:340});
  /* root fins radiating from the flare */
  var rootGeo=new THREE.ConeGeometry(0.5,0.85,7);
  rootGeo.translate(0,0.2,0);rootGeo.scale(1.25,0.62,0.5);
  var rootFins=[];
  treePts.forEach(function(t){
    var gy=heightAt(t.x,t.z),nf=IS_DESKTOP?5:3;
    for(var fi=0;fi<nf;fi++){
      var fa=t.ry+fi/nf*6.283+rr(-0.3,0.3);
      rootFins.push({
        p:new THREE.Vector3(t.x+Math.cos(fa)*0.34*t.s,gy-0.06,t.z+Math.sin(fa)*0.34*t.s),
        ry:-fa,rz:rr(0.5,0.85),
        s:new THREE.Vector3(t.s*rr(0.8,1.25),t.s,t.s)});
    }
  });
  instanced(rootGeo,MAT.trunk,rootFins,false,{maxDist:160,cell:120});
  /* branches: primaries fork into secondary twigs that carry the
     leaf clusters, so canopies connect to the trunk visibly */
  var branchGeo=new THREE.CylinderGeometry(0.018,0.08,1,6);
  branchGeo.translate(0,0.5,0);
  var branches=[],twigs=[];
  function addBranches(t,count,y0,y1,len,tilt){
    var gy=heightAt(t.x,t.z);
    for(var bi=0;bi<count;bi++){
      var bt=bi/count;
      var bry=t.ry+bi*2.4+rr(-0.4,0.4),brz=tilt*rr(0.8,1.2);
      var blen=len*t.s*rr(0.75,1.2)*(1-bt*0.35);
      var by=gy+lerp(y0,y1,bt)*t.s*t.hs;
      branches.push({
        p:new THREE.Vector3(t.x,by,t.z),ry:bry,rz:brz,
        s:new THREE.Vector3(t.s,blen,t.s)});
      if(IS_DESKTOP||bi%2===0){
        /* twig continuing from the branch tip, angled upward */
        var dirx=Math.sin(brz)*Math.cos(bry),dirz=-Math.sin(brz)*Math.sin(bry);
        var tipx=t.x+dirx*blen*0.92,tipz=t.z+dirz*blen*0.92;
        var tipy=by+Math.cos(brz)*blen*0.92;
        twigs.push({
          p:new THREE.Vector3(tipx,tipy,tipz),
          ry:bry+rr(-0.7,0.7),rz:brz*rr(0.45,0.75),
          s:new THREE.Vector3(t.s*0.55,blen*rr(0.5,0.8),t.s*0.55)});
        twigs.push({
          p:new THREE.Vector3(t.x+dirx*blen*0.55,by+Math.cos(brz)*blen*0.55,
            t.z+dirz*blen*0.55),
          ry:bry+rr(0.6,1.4),rz:brz*rr(0.7,1.05),
          s:new THREE.Vector3(t.s*0.45,blen*rr(0.4,0.65),t.s*0.45)});
      }
    }
  }
  pines.forEach(function(t){addBranches(t,IS_DESKTOP?9:6,2.1,4.6,1.9,1.15);});
  oaks.forEach(function(t){addBranches(t,IS_DESKTOP?10:7,2.4,3.9,2.3,0.85);});
  instanced(branchGeo,MAT.trunk,branches,false,{maxDist:240});
  instanced(branchGeo,MAT.trunk,twigs,false,{maxDist:200});
  /* irregular leaf-cluster geometry: strong noise displacement,
     flattened underside, lumpy silhouette — not a smooth blob */
  function clusterGeo(detail){
    var cg=new THREE.SphereGeometry(1,detail?(IS_DESKTOP?13:10):9,detail?(IS_DESKTOP?9:7):6);
    var pp=cg.attributes.position;
    for(var vi=0;vi<pp.count;vi++){
      var px=pp.getX(vi),py=pp.getY(vi),pz=pp.getZ(vi);
      var f=1+(fbm(px*2.6+9,py*2.6+pz*1.9)-0.5)*0.66
        +(fbm(px*6.1+3,pz*6.1+py*4.0)-0.5)*0.3
        +(hash2(vi*1.7,vi*0.3)-0.5)*0.13;
      var yy=py*f*(py<0?0.52:0.82);
      pp.setXYZ(vi,px*f,yy,pz*f);
    }
    return smoothGeo(cg);
  }
  /* pine tiers: drooping layered skirts of needles */
  var pineClusters=[];
  pines.forEach(function(t){
    var gy=heightAt(t.x,t.z),tiers=9;
    for(var tier=0;tier<tiers;tier++){
      var ft=tier/(tiers-1);
      var cy=gy+(2.05+ft*3.95)*t.s*t.hs;
      var rad=(2.15-ft*1.45)*t.s;
      var per=tier===tiers-1?1:2;
      for(var ci=0;ci<per;ci++){
        var ca=t.ry+ci*(Math.PI*2/per)+tier*0.9;
        var co=per===1?0:rad*0.42;
        pineClusters.push({
          p:new THREE.Vector3(t.x+Math.cos(ca)*co,cy+rr(-0.08,0.08),t.z+Math.sin(ca)*co),
          ry:rr(0,6.28),rz:rr(-0.09,0.09),
          s:new THREE.Vector3(rad*rr(0.78,1.0),0.52*t.s+rad*0.17,rad*rr(0.72,0.95)),
          /* canopy gradient: deep shadow-green low tiers to
             yellow-green sunlit top */
          c:tintCol(0.52+ft*0.34+t.hue*0.12,0.82+ft*0.3,0.55+ft*0.2+t.hue*0.08,
            rr(0.8,1.05)+ft*0.22)});
      }
    }
  });
  instanced(clusterGeo(SOFTWARE_GL?0:1),MAT.pine,pineClusters,true,{maxDist:300,castDist:56,cell:120});
  /* oak crowns: many overlapping leaf clusters, varied greens + blossom */
  var oakClusters=[],vines=[];
  oaks.forEach(function(t){
    var gy=heightAt(t.x,t.z);
    var crownY=gy+4.35*t.s*t.hs,crownR=2.05*t.s;
    var n=15;
    for(var ci=0;ci<n;ci++){
      var th=rr(0,6.28),ph=Math.acos(rr(-0.75,1)),cr=crownR*Math.pow(rnd(),0.45);
      var ox=Math.sin(ph)*Math.cos(th)*cr,oz=Math.sin(ph)*Math.sin(th)*cr;
      var oy=Math.cos(ph)*cr*0.62;
      var col;
      var roll=rnd();
      /* height gradient inside the crown: shaded interior low,
         sunlit yellow-green shell on top */
      var grad=clamp(0.5+oy/(crownR*1.1),0,1);
      var gb=0.68+grad*0.52;
      if(roll<0.06)col=tintCol(1.18,0.82,0.95,gb);            /* cherry blossom */
      else if(roll<0.17)col=tintCol(1.2,0.72,0.42,gb);        /* maple autumn */
      else if(roll<0.25)col=tintCol(1.02,1.08,0.78,gb);       /* birch pale */
      else if(roll<0.33)col=tintCol(0.9,1.06,0.66,gb);        /* willow yellow-green */
      else col=tintCol(0.62+grad*0.34+t.hue*0.18,0.86+grad*0.26,
        0.52+grad*0.18+t.hue*0.12,gb);                        /* oak greens */
      oakClusters.push({
        p:new THREE.Vector3(t.x+ox,crownY+oy,t.z+oz),
        ry:rr(0,6.28),rx:rr(-0.3,0.3),
        s:new THREE.Vector3(rr(0.62,1.12)*t.s,rr(0.48,0.82)*t.s,rr(0.62,1.12)*t.s),
        c:col});
      if(ci%4===0&&ox*ox+oz*oz>crownR*crownR*0.35){
        vines.push({p:new THREE.Vector3(t.x+ox,crownY+oy-0.75,t.z+oz),
          rz:rr(-0.14,0.14),s:new THREE.Vector3(1,rr(0.8,1.7),1),
          c:tintCol(0.82,1.0,0.62,rr(0.7,1.0))});
      }
    }
  });
  instanced(clusterGeo(SOFTWARE_GL?0:1),MAT.leaf,oakClusters,true,{maxDist:300,castDist:56,cell:120});
  /* individual leaf cards on oak crown shells: painted branchlets
     with layered shadow/highlight leaves and alpha gaps, so the
     crown edge reads as foliage, not a solid blob */
  var leafCardTex=canvasTex(256,256,function(g,w,h){
    g.clearRect(0,0,w,h);
    for(var b=0;b<26;b++){
      var bx=w/2+rr(-30,30),by=h*rr(0.55,0.95),ba=rr(-2.4,-0.7),bl=rr(70,150);
      var ex=bx+Math.cos(ba)*bl,ey=by+Math.sin(ba)*bl;
      g.strokeStyle='rgba(52,38,22,.9)';g.lineWidth=rr(1.6,3);
      g.beginPath();g.moveTo(bx,by);
      g.quadraticCurveTo((bx+ex)/2+rr(-14,14),(by+ey)/2,ex,ey);g.stroke();
      var leaves=16+Math.floor(rnd()*14);
      for(var i=0;i<leaves;i++){
        var tt=i/leaves;
        var x=lerp(bx,ex,tt)+rr(-16,16),y=lerp(by,ey,tt)+rr(-16,16);
        var a=ba+rr(-1.1,1.1),l=rr(9,22)*(1-tt*0.35);
        var light=16+tt*30+rnd()*16;
        g.fillStyle='hsl('+(78+rnd()*52)+','+(38+rnd()*34)+'%,'+light+'%)';
        g.save();g.translate(x,y);g.rotate(a);
        g.beginPath();g.ellipse(0,0,l,l*0.36,0,0,7);g.fill();
        g.strokeStyle='rgba(26,44,16,.6)';g.lineWidth=1;
        g.beginPath();g.moveTo(-l,0);g.lineTo(l,0);g.stroke();
        g.fillStyle='rgba(255,248,205,.28)';
        g.beginPath();g.ellipse(-l*0.3,-l*0.12,l*0.45,l*0.14,0,0,7);g.fill();
        g.restore();
      }
    }
  });
  leafCardTex.wrapS=leafCardTex.wrapT=THREE.ClampToEdgeWrapping;
  leafCardTex.generateMipmaps=true;
  leafCardTex.minFilter=THREE.LinearMipmapLinearFilter;
  leafCardTex.magFilter=THREE.LinearFilter;
  leafCardTex.anisotropy=Math.min(4,MAX_ANISO||4);
  var leafCardMat=new THREE.MeshStandardMaterial({map:leafCardTex,alphaTest:0.32,
    side:THREE.DoubleSide,roughness:0.78});
  leafCardMat.envMapIntensity=0.55;
  patchLeafWind(leafCardMat,IS_DESKTOP?0.09:0.06,0.5);
  var leafCards=[];
  oaks.forEach(function(t){
    var gy=heightAt(t.x,t.z),crownY=gy+4.35*t.s*t.hs,crownR=2.15*t.s;
    var cardN=Math.round((IS_DESKTOP?42:16)*QF)+4;
    for(var ci=0;ci<cardN;ci++){
      var th=rr(0,6.28),ph=Math.acos(rr(-0.6,1));
      var cy2=crownY+Math.cos(ph)*crownR*0.62;
      var grad2=clamp(0.5+(cy2-crownY)/(crownR*1.1),0,1);
      leafCards.push({
        p:new THREE.Vector3(
          t.x+Math.sin(ph)*Math.cos(th)*crownR,
          cy2,
          t.z+Math.sin(ph)*Math.sin(th)*crownR),
        ry:rr(0,6.28),rx:rr(-0.7,0.7),
        s:new THREE.Vector3(rr(1.0,1.75)*t.s,rr(1.0,1.75)*t.s,1),
        c:tintCol(0.66+grad2*0.32+t.hue*0.16,0.88+grad2*0.24,
          0.56+grad2*0.16+t.hue*0.1,0.75+grad2*0.45)});
    }
  });
  var leafCardGeo=new THREE.PlaneGeometry(1,1);
  var leafCardDepth=new THREE.MeshDepthMaterial({
    depthPacking:THREE.RGBADepthPacking,map:leafCardTex,alphaTest:0.34});
  var leafCardMesh=instanced(leafCardGeo,leafCardMat,leafCards,!SOFTWARE_GL,{maxDist:240,castDist:44,cell:120});
  leafCardMesh.receiveShadow=true;
  if(leafCardMesh.userData&&leafCardMesh.userData.chunks){
    leafCardMesh.userData.chunks.forEach(function(ch){ch.customDepthMaterial=leafCardDepth;});
  }
  if(IS_DESKTOP&&!SOFTWARE_GL){
    /* crossed second layer on laptop: cards read from every angle */
    var crossed=leafCards.map(function(cd){
      return{p:cd.p,ry:cd.ry+Math.PI/2,rx:cd.rx*0.6,s:cd.s,c:cd.c};});
    var crossedMesh=instanced(leafCardGeo,leafCardMat,crossed,false,{maxDist:240,cell:120});
    crossedMesh.receiveShadow=true;
  }
  var vineGeo=new THREE.CylinderGeometry(0.016,0.03,1.5,5);vineGeo.translate(0,-0.75,0);
  instanced(vineGeo,MAT.leaf,vines,false,{maxDist:160,cell:120});
  /* ferns + undergrowth clustered at tree bases */
  var fernMat=new THREE.MeshStandardMaterial({map:texGrassBlade,alphaTest:0.36,
    side:THREE.DoubleSide,roughness:0.78,color:0xb5d694,
    emissive:new THREE.Color(0x132206),emissiveIntensity:0.22});
  fernMat.envMapIntensity=0.60;
  fernMat.onBeforeCompile=function(sh){
    sh.fragmentShader=sh.fragmentShader
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;','float faceDirection = 1.0;')
      .replace('normal *= faceDirection;','normal = normalize(normal);')
      .replace('normal = normal * faceDirection;','normal = normalize(normal);');
  };
  fernMat.customProgramCacheKey=function(){return 'fernSunlit1';};
  var fernGeo=new THREE.PlaneGeometry(1.5,1.05);fernGeo.translate(0,0.48,0);
  var ferns=[];
  for(var fi2=0;fi2<720*QF*DENS;fi2++){
    var ft2=treePts[Math.floor(rnd()*treePts.length)];
    var fa=rr(0,6.28),fd=rr(0.8,3.4);
    var fx2=ft2.x+Math.cos(fa)*fd,fz2=ft2.z+Math.sin(fa)*fd;
    var fh2=heightAt(fx2,fz2);
    if(fh2<0.4||pathDist(fx2,fz2)<1.8)continue;
    ferns.push({p:new THREE.Vector3(fx2,fh2-0.02,fz2),ry:rr(0,6.28),
      s:new THREE.Vector3(rr(0.8,1.6),rr(0.8,1.5),1),
      c:tintCol(0.8,1.0,0.66)});
  }
  instanced(fernGeo,fernMat,ferns,false,{maxDist:140,cell:110});
  instanced(fernGeo,fernMat,ferns.map(function(f){
    return{p:f.p,ry:f.ry+Math.PI/2,s:f.s,c:f.c};}),false,{maxDist:140,cell:110});
  /* fallen logs + stumps */
  var logGeo=new THREE.CylinderGeometry(0.17,0.22,2.6,8);
  var logs=[],stumps=[];
  for(var li=0;li<Math.round(70*DENS);li++){
    var lt=treePts[Math.floor(rnd()*treePts.length)];
    var lx=lt.x+rr(-7,7),lz=lt.z+rr(-7,7);
    if(pathDist(lx,lz)<2.4)continue;
    logs.push({p:new THREE.Vector3(lx,heightAt(lx,lz)+0.16,lz),
      ry:rr(0,6.28),rz:Math.PI/2+rr(-0.06,0.06),
      s:new THREE.Vector3(rr(0.8,1.4),rr(0.8,1.6),rr(0.8,1.4))});
  }
  for(var si2=0;si2<Math.round(55*DENS);si2++){
    var st2=treePts[Math.floor(rnd()*treePts.length)];
    var sx=st2.x+rr(-6,6),sz=st2.z+rr(-6,6);
    if(pathDist(sx,sz)<2.2)continue;
    stumps.push({p:new THREE.Vector3(sx,heightAt(sx,sz)+0.22,sz),ry:rr(0,6.28),
      s:new THREE.Vector3(rr(0.8,1.5),rr(0.7,1.2),rr(0.8,1.5))});
  }
  instanced(logGeo,MAT.trunk,logs,true,{maxDist:160,castDist:48,cell:120});
  instanced(new THREE.CylinderGeometry(0.3,0.38,0.55,9),MAT.trunk,stumps,true,{maxDist:160,castDist:48,cell:120});

  /* bushes */
  var bushes=[];tries=0;
  while(bushes.length<Math.round(560*QF*DENS)&&tries++<3000){
    var bx=rr(-240,240),bz=rr(-240,240);
    if(!scatterOK(bx,bz,{maxH:22,path:2.6,town:26}))continue;
    bushes.push({p:new THREE.Vector3(bx,heightAt(bx,bz)+0.32,bz),ry:rr(0,6.28),
      s:new THREE.Vector3(rr(0.6,1.5),rr(0.45,0.85),rr(0.6,1.5)),
      c:tintCol(0.76+rnd()*0.24,1.0,0.62+rnd()*0.14)});
  }
  var bushPts=bushes.map(function(b){
    return {x:b.p.x,z:b.p.z,s:Math.max(b.s.x,b.s.z)};});
  window.bushPts=bushPts; /* camera collision (animation.js) */
  instanced(smoothGeo(new THREE.IcosahedronGeometry(0.85,1)),MAT.leaf,bushes,false,{maxDist:250,cell:120});

  /* rocks */
  var rocks=[];tries=0;
  while(rocks.length<Math.round(320*DENS)&&tries++<6000){
    var rx2=rr(-255,255),rz2=rr(-255,255),rh=heightAt(rx2,rz2);
    if(rh<-0.6||rh>26||pathDist(rx2,rz2)<3||Math.hypot(rx2-145,rz2-95)<84)continue;
    if(window.__isClearOfVehicles&&!window.__isClearOfVehicles(rx2,rz2,5.6))continue;
    var rslope=Math.max(Math.abs(heightAt(rx2+2,rz2)-rh),Math.abs(heightAt(rx2,rz2+2)-rh))/2;
    if(rslope>0.85)continue;
    if(placementAt(rx2,rz2)!=='R'&&rnd()<0.72)continue;
    var rs=rr(0.35,2.1)*(rh>14?1.5:1);
    rocks.push({p:new THREE.Vector3(rx2,rh-rs*0.34,rz2),ry:rr(0,6.28),rx:rr(-0.3,0.3),rz:rr(-0.3,0.3),
      s:new THREE.Vector3(rs,rs*rr(0.55,0.9),rs*rr(0.7,1.15)),
      c:tmpCol.setHSL(0.08,rr(0.03,0.1),rr(0.42,0.62)).clone()});
    if(rs>0.42)colliders.push({x:rx2,z:rz2,r:rs*0.78});
  }
  instanced(window.SCAN_ROCK.lod0,MAT.scanRock,rocks,true,{maxDist:280,castDist:56,cell:120});

  /* hero scanned props near spawn (scanned.js equivalents):
     displaced mossy boulders on gravel grounding discs + a fallen
     bark log, placed clear of the trail and campfire */
  (function heroScannedProps(){
    var spots=[[11,50,1.7,0.7],[-12,47,1.25,2.4],[15,41,0.95,4.1],
      [-16,38,1.5,1.2],[24,55,1.1,5.3]];
    var heroRocks=[],discs=[];
    spots.forEach(function(sp){
      var gy=heightAt(sp[0],sp[1]);
      heroRocks.push({p:new THREE.Vector3(sp[0],gy-sp[2]*0.3,sp[1]),
        ry:sp[3],rx:rr(-0.12,0.12),rz:rr(-0.1,0.1),
        s:new THREE.Vector3(sp[2],sp[2]*0.82,sp[2]*0.92),
        c:tmpCol.setHSL(0.08,0.07,0.58).clone()});
      discs.push({p:new THREE.Vector3(sp[0],gy+0.045,sp[1]),
        ry:sp[3],s:new THREE.Vector3(sp[2]*1.28,1,sp[2]*1.12)});
      colliders.push({x:sp[0],z:sp[1],r:sp[2]*0.85});
    });
    instanced(window.SCAN_ROCK.lod0,MAT.scanRock,heroRocks,true,
      {maxDist:300,castDist:56,cell:120});
    var discGeo=new THREE.CircleGeometry(1,24);
    discGeo.rotateX(-Math.PI/2);
    var discMesh=instanced(discGeo,window.SCAN_PBR.gravelMat,discs,
      false,{maxDist:260});
    discMesh.receiveShadow=true;
    /* fallen log: bark PBR trunk + branch stubs + cut ends */
    var lx=12.5,lz=44.5,lgy=heightAt(lx,lz);
    var log=new THREE.Mesh(
      new THREE.CylinderGeometry(0.24,0.32,4.6,11,3),MAT.trunk);
    log.position.set(lx,lgy+0.27,lz);
    log.rotation.set(0,0.65,Math.PI/2-0.04);
    log.castShadow=true;log.receiveShadow=true;scene.add(log);
    [-1.4,0.2,1.5].forEach(function(off,i){
      var stub=new THREE.Mesh(
        new THREE.CylinderGeometry(0.035,0.075,0.85,7),MAT.trunk);
      var dirx=Math.cos(0.65),dirz=-Math.sin(0.65);
      stub.position.set(lx+dirx*off,lgy+0.55,lz+dirz*off);
      stub.rotation.set(rr(-0.5,0.5),i*2.1,rr(0.5,0.9));
      stub.castShadow=true;scene.add(stub);
    });
    colliders.push({x:lx,z:lz,r:1.5});
    window.__heroScannedProps=spots.length;
  })();

  /* grass — 3-plane crossed star-tuft (0/60/120 deg) looks full from top
     and every side angle, plus player-centered wrapping off-road carpet
     with vertex-shader distance grow-in taper (zero pop-in across the
     entire 2.56 km world, 1 draw call!). */
  var grassUniform={value:0};
  var grassPlayerXZ={value:new THREE.Vector2(0,0)};
  var grassInteractorXZ={value:new THREE.Vector2(0,0)};
  var grassInteractorR={value:1.8};
  var grassCarXZ={value:new THREE.Vector2(-3.8,50.2)};
  var grassCarDir={value:new THREE.Vector2(Math.sin(-2.48),Math.cos(-2.48))};
  var grassCarHalf={value:new THREE.Vector2(1.52,3.05)};
  var grassSunDir={value:new THREE.Vector3(0.45,0.75,0.35)};
  var grassSunColor={value:new THREE.Color(0xfff0d0)};
  var grassWakeArr=[];
  for(var wk=0;wk<8;wk++)grassWakeArr.push(new THREE.Vector4(0,-999,0,1.6));
  var grassWakeIdx=0,grassLastWakeX=-999,grassLastWakeZ=-999;
  function pushGrassWake(x,z,strength,radius){
    if(Math.hypot(x-grassLastWakeX,z-grassLastWakeZ)<0.65)return;
    grassLastWakeX=x;grassLastWakeZ=z;
    grassWakeArr[grassWakeIdx].set(x,z,clamp(strength||1,0,1.35),radius||1.75);
    grassWakeIdx=(grassWakeIdx+1)%8;
  }
  function decayGrassWake(dt){
    var d=Math.exp(-dt*1.85);
    for(var i=0;i<8;i++){
      if(grassWakeArr[i].z>0.01)grassWakeArr[i].z*=d;
      else grassWakeArr[i].z=0;
    }
  }
  var grassFadeIn=SOFTWARE_GL?18:(IS_DESKTOP?34:26);
  var grassFadeOut=SOFTWARE_GL?26:(IS_DESKTOP?56:42);
  var grassTuftTex=texGrassBlade;
  if(THREE.TextureLoader){
    grassTuftTex=new THREE.TextureLoader().load('assets/textures/grass_tuft.png'+(window.AETHERIA_ASSET_V||''),function(tx){
      tx.colorSpace=THREE.SRGBColorSpace;
      tx.wrapS=tx.wrapT=THREE.ClampToEdgeWrapping;
      tx.generateMipmaps=true;
      tx.minFilter=THREE.LinearMipmapLinearFilter;
      tx.magFilter=THREE.LinearFilter;
      tx.anisotropy=Math.min(4,MAX_ANISO||4);
      grassMat.map=tx;
      grassMat.needsUpdate=true;
      if(window.__toolboxTuftMat){window.__toolboxTuftMat.map=tx;window.__toolboxTuftMat.needsUpdate=true;}
    });
    grassTuftTex.colorSpace=THREE.SRGBColorSpace;
    grassTuftTex.wrapS=grassTuftTex.wrapT=THREE.ClampToEdgeWrapping;
    grassTuftTex.generateMipmaps=true;
    grassTuftTex.minFilter=THREE.LinearMipmapLinearFilter;
    grassTuftTex.magFilter=THREE.LinearFilter;
    grassTuftTex.anisotropy=Math.min(4,MAX_ANISO||4);
  }
  window.__grassTuftTex=grassTuftTex;
  var grassMat=new THREE.MeshStandardMaterial({
    map:grassTuftTex,alphaTest:0.38,side:THREE.DoubleSide,roughness:0.90,metalness:0,
    emissive:new THREE.Color(0x26320c),emissiveIntensity:0.18});
  grassMat.envMapIntensity=0.08; /* prevent cold blue sky HDRI from washing grass grey-blue */
  grassMat.onBeforeCompile=function(sh){
    sh.uniforms.uTime=grassUniform;
    sh.uniforms.uPlayerXZ=grassPlayerXZ;
    sh.uniforms.uInteractorXZ=grassInteractorXZ;
    sh.uniforms.uInteractorR=grassInteractorR;
    sh.uniforms.uCarXZ=grassCarXZ;
    sh.uniforms.uCarDir=grassCarDir;
    sh.uniforms.uCarHalf=grassCarHalf;
    sh.uniforms.uWake={value:grassWakeArr};
    sh.uniforms.uSunDir=grassSunDir;
    sh.uniforms.uSunColor=grassSunColor;
    sh.uniforms.uFadeIn={value:grassFadeIn};
    sh.uniforms.uFadeOut={value:grassFadeOut};
    sh.vertexShader=
      'uniform float uTime;\n'+
      'uniform vec2 uPlayerXZ;\n'+
      'uniform vec2 uInteractorXZ;\n'+
      'uniform float uInteractorR;\n'+
      'uniform vec2 uCarXZ;\n'+
      'uniform vec2 uCarDir;\n'+
      'uniform vec2 uCarHalf;\n'+
      'uniform vec4 uWake[8];\n'+
      'uniform float uFadeIn;\n'+
      'uniform float uFadeOut;\n'+
      'varying float vGrassH;\n'+
      'varying float vGrassGust;\n'+
      'varying vec3 vGrassWP;\n'+
      sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n'+
      'vec3 gCenter=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);\n'+
      'float gDist=length(gCenter.xz-uPlayerXZ);\n'+
      'float gGrow=1.0-smoothstep(uFadeIn,uFadeOut,gDist);\n'+
      'transformed*=gGrow;\n'+
      'float hUv=clamp(uv.y,0.0,1.0);\n'+
      'vGrassH=hUv;\n'+
      'float bend=hUv*hUv;\n'+
      /* Dual-octave traveling wind gust waves (meadow ripples visibly!) */
      'vec2 wDir=vec2(0.84,0.54);\n'+
      'float wave1=sin(dot(gCenter.xz,wDir)*0.22-uTime*1.95);\n'+
      'float wave2=sin(dot(gCenter.xz,vec2(-0.51,0.86))*0.41-uTime*3.1)*0.45;\n'+
      'float gust=0.42+0.58*(0.5+0.5*wave1);\n'+
      'vGrassGust=gust;\n'+
      'float nearWind=1.0-smoothstep(14.0,32.0,gDist);\n'+
      'float flutter=sin(uTime*4.6+gCenter.x*1.7+gCenter.z*1.3+position.x*3.0)*0.045*nearWind;\n'+
      'float pushW=(wave1*0.15+wave2*0.07)*gust+0.05;\n'+
      'transformed.x+=(wDir.x*pushW+flutter)*bend;\n'+
      'transformed.z+=(wDir.y*pushW+flutter*0.6)*bend;\n'+
      /* Interactive parting around Wade + 8-slot damped harmonic spring-back wake trail */
      'vec2 totPush=vec2(0.0);\n'+
      'float totFlat=0.0;\n'+
      'vec2 toBlade=gCenter.xz-uInteractorXZ;\n'+
      'float iDist=length(toBlade);\n'+
      'float push=1.0-smoothstep(0.0,uInteractorR,iDist);\n'+
      'if(push>0.001){\n'+
      '  vec2 pDir=iDist>0.01?toBlade/iDist:vec2(1.0,0.0);\n'+
      '  totPush+=pDir*(push*push*0.95);\n'+
      '  totFlat+=push*0.46;\n'+
      '}\n'+
      'for(int wi=0;wi<8;wi++){\n'+
      '  float ws=uWake[wi].z;\n'+
      '  if(ws<0.02)continue;\n'+
      '  vec2 toW=gCenter.xz-uWake[wi].xy;\n'+
      '  float dW=length(toW);\n'+
      '  float pW=(1.0-smoothstep(0.0,uWake[wi].w,dW))*ws;\n'+
      '  if(pW>0.005){\n'+
      '    vec2 dirW=dW>0.01?toW/dW:vec2(1.0,0.0);\n'+
      '    float spring=1.0+sin(uTime*7.5+dW*2.2)*0.22*ws;\n'+
      '    totPush+=dirW*(pW*0.62*spring);\n'+
      '    totFlat+=pW*0.30;\n'+
      '  }\n'+
      '}\n'+
      'float magP=length(totPush);\n'+
      'if(magP>1.05)totPush*=1.05/magP;\n'+
      'transformed.x+=totPush.x*bend;\n'+
      'transformed.z+=totPush.y*bend;\n'+
      'transformed.y-=min(totFlat,0.52)*bend;\n'+
      /* Hard oriented-box exclusion around the car body & wheels (parked OR driving!) */
      'vec2 dc=gCenter.xz-uCarXZ;\n'+
      'float clz=dc.x*uCarDir.x+dc.y*uCarDir.y;\n'+
      'float clx=dc.x*uCarDir.y-dc.y*uCarDir.x;\n'+
      'float cax=abs(clx)-uCarHalf.x;\n'+
      'float caz=abs(clz)-uCarHalf.y;\n'+
      'float cEdge=max(cax,caz);\n'+
      'if(cEdge<0.0){\n'+
      '  transformed=vec3(0.0);\n'+
      '}else if(cEdge<2.15){\n'+
      '  float cp=1.0-cEdge/2.15;\n'+
      '  float cp2=cp*cp;\n'+
      '  float sideSign=clx>=0.0?1.0:-1.0;\n'+
      '  vec2 latDir=vec2(uCarDir.y,-uCarDir.x)*sideSign;\n'+
      '  transformed.x+=(latDir.x*0.62+uCarDir.x*0.32)*cp2*bend;\n'+
      '  transformed.z+=(latDir.y*0.62+uCarDir.y*0.32)*cp2*bend;\n'+
      '  transformed.y*=1.0-cp*0.86;\n'+
      '  transformed.xz*=1.0-cp2*0.28;\n'+
      '}\n'+
      'vGrassWP=(instanceMatrix*vec4(transformed,1.0)).xyz;');
    /* Soft root AO + wrap-around sunlit emerald + golden-hour backlit translucency */
    sh.fragmentShader=
      'uniform vec3 uSunDir;\n'+
      'uniform vec3 uSunColor;\n'+
      'varying float vGrassH;\n'+
      'varying float vGrassGust;\n'+
      'varying vec3 vGrassWP;\n'+
      sh.fragmentShader
        .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;','float faceDirection = 1.0;')
        .replace('normal *= faceDirection;','normal = normalize(normal);')
        .replace('normal = normal * faceDirection;','normal = normalize(normal);')
        .replace('#include <map_fragment>',
          '#include <map_fragment>\n'+
          'float rootAO=mix(0.56,1.18,smoothstep(0.0,0.85,vGrassH));\n'+
          'vec3 gSunN=normalize(uSunDir);\n'+
          'vec3 tipGlow=mix(vec3(0.95,1.08,0.78),vec3(1.18,1.18,0.68),smoothstep(0.38,1.0,vGrassH));\n'+
          'diffuseColor.rgb*=rootAO*tipGlow*(0.94+0.12*vGrassGust);\n'+
          'vec3 gView=normalize(vGrassWP-cameraPosition);\n'+
          'float gDay=smoothstep(-0.08,0.08,gSunN.y);\n'+
          'float gBack=pow(clamp(dot(gView,gSunN),0.0,1.0),2.2)*gDay;\n'+
          'float gTip=smoothstep(0.25,1.0,vGrassH);\n'+
          'float gWarm=(1.0-smoothstep(0.08,0.58,gSunN.y))*gDay;\n'+
          'float sunWrap=clamp(gSunN.y*0.65+0.44,0.26,1.0);\n'+
          'vec3 rimCol=mix(vec3(0.55,0.68,0.18),vec3(1.18,0.82,0.28),gWarm);\n'+
          'diffuseColor.rgb+=diffuseColor.rgb*uSunColor*0.22*sunWrap*vGrassH;\n'+
          'diffuseColor.rgb+=diffuseColor.rgb*rimCol*gBack*gTip*(0.85+0.65*gWarm);\n'+
          'diffuseColor.rgb+=vec3(0.30,0.20,0.05)*gBack*gTip*gWarm*0.48;');
  };
  grassMat.customProgramCacheKey=function(){return 'grassPhysicsCarClear4';};
  grassMat.userData.uniform=grassUniform;
  window.__grassUniform=grassUniform;
  window.__grassInteractorXZ=grassInteractorXZ;
  window.__grassInteractorR=grassInteractorR;
  window.__grassCarXZ=grassCarXZ;
  window.__grassCarDir=grassCarDir;
  window.__grassSunDir=grassSunDir;
  window.__grassSunColor=grassSunColor;
  window.__pushGrassWake=pushGrassWake;
  window.__decayGrassWake=decayGrassWake;

  /* Curved 3-segment crossed star-tuft geometry (18 tris, gentle arch droop) */
  function makeStarTuftGeo(w,h){
    var p=[],n=[],u=[],idx=[],off=0;
    for(var a=0;a<3;a++){
      var g=new THREE.PlaneGeometry(w,h,1,3);
      var pa=g.attributes.position,ua=g.attributes.uv;
      for(var i=0;i<pa.count;i++){
        var vy=ua.getY(i);
        var bendZ=vy*vy*(0.16+0.04*(a%2));
        pa.setY(i,vy*h*0.95);
        pa.setZ(i,bendZ);
      }
      g.rotateY(a*Math.PI/3);
      pa=g.attributes.position;
      for(var j=0;j<pa.count;j++){
        var px=pa.getX(j),pz=pa.getZ(j),vy2=ua.getY(j);
        p.push(px,pa.getY(j),pz);
        var nx=px*0.28,ny=0.92,nz=pz*0.28,nl=Math.hypot(nx,ny,nz)||1;
        n.push(nx/nl,ny/nl,nz/nl);
        u.push(ua.getX(j),vy2);
      }
      var gi=g.index;
      for(var k=0;k<gi.count;k++)idx.push(gi.getX(k)+off);
      off+=pa.count;
      g.dispose();
    }
    var out=new THREE.BufferGeometry();
    out.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    out.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
    out.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));
    out.setIndex(idx);
    return out;
  }
  var starGeo=makeStarTuftGeo(1.30,1.08);

  /* Static meadow tufts around spawn for extra close-up lushness */
  var tufts=[];tries=0;
  var _tuftTarget=Math.round((IS_DESKTOP?2800:480)*QF*DENS);
  var _carSpawnX=(typeof carState!=='undefined')?carState.x:-3.8;
  var _carSpawnZ=(typeof carState!=='undefined')?carState.z:50.2;
  while(tufts.length<_tuftTarget&&tries++<42000){
    var ga=rr(0,6.28),grad2=Math.pow(rnd(),0.78)*185;
    var gx=Math.cos(ga)*grad2,gz=Math.sin(ga)*grad2,gh=heightAt(gx,gz);
    if(gh<0.18||gh>22||Math.abs(gx-riverX(gz))<6.2||pathDist(gx,gz)<3.25||Math.hypot(gx-145,gz-95)<84)continue;
    if(Math.hypot(gx-_carSpawnX,gz-_carSpawnZ)<4.9)continue;
    var gbio=biomeAt(gx,gz);
    if(gbio!=='G'&&gbio!=='L'&&gbio!=='D')continue;
    var gs=rr(0.82,1.52);
    tufts.push({p:new THREE.Vector3(gx,gh-0.06,gz),ry:rr(0,6.28),
      s:new THREE.Vector3(gs,gs*rr(0.9,1.42),gs),
      c:tmpCol.setHSL(0.18+rnd()*0.075,rr(0.36,0.58),rr(0.68,0.88)).clone()});
  }
  window.__grassA=instanced(starGeo,grassMat,tufts,false,
    {maxDist:IS_DESKTOP?74:44,cell:90,grass:true});
  window.__grassB=null;
  window.__grassCount=tufts.length;

  /* Infinite off-road grass carpet wrapping around player/car everywhere */
  var CG_N=SOFTWARE_GL?26:(IS_DESKTOP?70:32);
  var CG_CELL=SOFTWARE_GL?1.65:(IS_DESKTOP?1.10:1.28);
  var CG_TOTAL=CG_N*CG_N;
  var grassCarpet=new THREE.InstancedMesh(starGeo,grassMat,CG_TOTAL);
  grassCarpet.name='offroad-grass-carpet';
  grassCarpet.castShadow=false;
  grassCarpet.receiveShadow=IS_DESKTOP;
  grassCarpet.frustumCulled=false;
  var _gcQ=new THREE.Quaternion(),_gcP=new THREE.Vector3(),_gcS=new THREE.Vector3(),_gcM=new THREE.Matrix4();
  var _gcEuler=new THREE.Euler(),_gcCol=new THREE.Color();
  var _gcLastX=-99999,_gcLastZ=-99999,_gcLastWX=-99999,_gcLastWZ=-99999;
  function _gHash(a,b){
    var h=Math.sin(a*127.1+b*311.7)*43758.5453123;
    return h-Math.floor(h);
  }
  var _gcMatDirty=false,_gcColDirty=false;
  var _gcUploadStats={
    gridN:CG_N,totalInstances:CG_TOTAL,
    fullMatrixBytes:CG_TOTAL*16*4,fullColorBytes:CG_TOTAL*3*4,
    lastMatrixBytes:0,lastColorBytes:0,
    lastMatrixRanges:0,lastColorRanges:0,
    lastDirtyCells:0,lastMode:'init',
    steps:0,partialSteps:0,fullSteps:0,parkedRefreshes:0
  };
  var _gcLastCarSig='',_gcLastCarPts=[];
  function _parkedCarSnapshot(){
    var parked=window.__parkedCars||[];
    var pts=[],sig=_carSpawnX.toFixed(1)+','+_carSpawnZ.toFixed(1);
    for(var i=0;i<parked.length;i++){
      var p=parked[i];
      if(!p)continue;
      var vis=(p.m?p.m.visible!==false:true);
      if(!vis)continue;
      pts.push({x:p.x,z:p.z,r:3.6});
      sig+='|'+p.x.toFixed(1)+','+p.z.toFixed(1);
    }
    return {sig:sig,pts:pts,parked:parked};
  }
  function _markCellRange(idx,didCol){
    grassCarpet.instanceMatrix.addUpdateRange(idx*16,16);
    _gcMatDirty=true;
    if(didCol&&grassCarpet.instanceColor){
      grassCarpet.instanceColor.addUpdateRange(idx*3,3);
      _gcColDirty=true;
    }
  }
  function _writeCarpetCell(cx,cz,parked){
    var rx=((cx%CG_N)+CG_N)%CG_N;
    var rz=((cz%CG_N)+CG_N)%CG_N;
    var idx=rz*CG_N+rx;
    var h1=_gHash(cx,cz),h2=_gHash(cz+19.3,cx-7.1),h3=_gHash(cx*1.7,cz*2.3);
    var wx=(cx+(h1-0.5)*0.86)*CG_CELL;
    var wz=(cz+(h2-0.5)*0.86)*CG_CELL;
    var wy=heightAt(wx,wz);
    var ok=true;
    if(wy<0.12||wy>48)ok=false;
    else if(Math.abs(wx-riverX(wz))<5.8)ok=false;
    else if(pathDist(wx,wz)<3.25)ok=false;           /* keep dirt road & shoulders 100% clear! */
    else if(Math.hypot(wx-145,wz-95)<84)ok=false;   /* Neon City */
    else if(Math.hypot(wx+40,wz+14)<24)ok=false;    /* Dustfall Town */
    else if(Math.hypot(wx+132,wz+2)<35)ok=false;    /* Emberfall Arena */
    else if(Math.hypot(wx-_carSpawnX,wz-_carSpawnZ)<4.7)ok=false; /* Hero car gravel pad */
    else if(parked.length){
      for(var pci=0;pci<parked.length;pci++){
        if(Math.hypot(wx-parked[pci].x,wz-parked[pci].z)<3.4){ok=false;break;}
      }
    }
    if(ok&&window.__enterableBuildings&&window.__enterableBuildings.length){
      var ebs=window.__enterableBuildings;
      for(var ebi=0;ebi<ebs.length;ebi++){
        var eb=ebs[ebi],dx=wx-eb.x,dz=wz-eb.z;
        var s=Math.sin(eb.ry||0),c=Math.cos(eb.ry||0);
        var lx=dx*c-dz*s,lz=dx*s+dz*c;
        if(Math.abs(lx)<eb.W*0.5+1.8&&Math.abs(lz)<eb.D*0.5+3.4){ok=false;break;}
      }
    }
    var didCol=false;
    if(!ok){
      _gcS.set(0,0,0);_gcP.set(wx,-20,wz);_gcQ.identity();
    }else{
      var nearBank=Math.abs(wx-riverX(wz))<9.5;
      var sc=(nearBank?0.92:0.78)+h3*0.74;
      _gcS.set(sc,sc*((nearBank?1.16:0.86)+h1*0.56),sc);
      _gcP.set(wx,wy-0.06,wz);
      _gcEuler.set(0,h2*6.28318,0);
      _gcQ.setFromEuler(_gcEuler);
      /* Natural golden-olive meadow grass palette (no neon cyan-green clumps!) */
      var hue=0.155+h1*0.058;
      var sat=0.28+h2*0.20;
      var lit=0.58+h3*0.20;
      _gcCol.setHSL(hue,sat,lit);
      grassCarpet.setColorAt(idx,_gcCol);
      didCol=true;
    }
    _gcM.compose(_gcP,_gcQ,_gcS);
    grassCarpet.setMatrixAt(idx,_gcM);
    return {idx:idx,didCol:didCol};
  }
  function _finalizeGrassUpload(mode,dirtyCells,matBytes,colBytes,matRanges,colRanges){
    if(_gcMatDirty){
      grassCarpet.instanceMatrix.needsUpdate=true;
      _gcMatDirty=false;
    }
    if(_gcColDirty&&grassCarpet.instanceColor){
      grassCarpet.instanceColor.needsUpdate=true;
      _gcColDirty=false;
    }
    _gcUploadStats.lastMode=mode;
    _gcUploadStats.lastDirtyCells=dirtyCells;
    _gcUploadStats.lastMatrixBytes=matBytes;
    _gcUploadStats.lastColorBytes=colBytes;
    _gcUploadStats.lastMatrixRanges=matRanges;
    _gcUploadStats.lastColorRanges=colRanges;
  }
  function _refreshGrassNear(wx,wz,radius){
    if(_gcLastX<-90000||isNaN(wx)||isNaN(wz))return 0;
    var r=Math.max(CG_CELL,(radius||4.9)+CG_CELL);
    var half=Math.floor(CG_N/2);
    var minX=Math.max(_gcLastX-half,Math.floor((wx-r)/CG_CELL));
    var maxX=Math.min(_gcLastX+half-1,Math.ceil((wx+r)/CG_CELL));
    var minZ=Math.max(_gcLastZ-half,Math.floor((wz-r)/CG_CELL));
    var maxZ=Math.min(_gcLastZ+half-1,Math.ceil((wz+r)/CG_CELL));
    if(minX>maxX||minZ>maxZ)return 0;
    var parked=window.__parkedCars||[];
    var dirty=0,colDirty=0,matRanges=0,colRanges=0;
    for(var cz=minZ;cz<=maxZ;cz++){
      var rz=((cz%CG_N)+CG_N)%CG_N;
      var rowBase=rz*CG_N;
      for(var cx=minX;cx<=maxX;cx++){
        var rx=((cx%CG_N)+CG_N)%CG_N;
        var idx=rowBase+rx;
        var res=_writeCarpetCell(cx,cz,parked);
        _markCellRange(idx,res.didCol);
        dirty++;matRanges++;
        if(res.didCol){colDirty++;colRanges++;}
      }
    }
    if(dirty>0){
      _gcUploadStats.parkedRefreshes++;
      _finalizeGrassUpload('parked-near',dirty,dirty*64,colDirty*12,matRanges,colRanges);
    }
    return dirty;
  }
  function updateGrassCarpet(px,pz,force){
    if(isNaN(px)||isNaN(pz))return;
    grassPlayerXZ.value.set(px,pz);
    var ix0=Math.round(px/CG_CELL),iz0=Math.round(pz/CG_CELL);
    var snap=_parkedCarSnapshot();
    var carChanged=(snap.sig!==_gcLastCarSig);
    if(!force&&ix0===_gcLastX&&iz0===_gcLastZ){
      if(!carChanged)return;
      /* Stationary parked-car exclusion refresh without player movement */
      var dirty=0;
      for(var oi=0;oi<_gcLastCarPts.length;oi++){
        var op=_gcLastCarPts[oi];
        dirty+=_refreshGrassNear(op.x,op.z,op.r);
      }
      for(var ni=0;ni<snap.pts.length;ni++){
        var np=snap.pts[ni];
        dirty+=_refreshGrassNear(np.x,np.z,np.r);
      }
      _gcLastCarSig=snap.sig;
      _gcLastCarPts=snap.pts;
      return;
    }
    var parked=snap.parked;
    var half=Math.floor(CG_N/2);
    var dxStep=ix0-_gcLastX,dzStep=iz0-_gcLastZ;
    var full=force||_gcLastX<-90000||Math.abs(dxStep)>=half||Math.abs(dzStep)>=half;
    _gcLastX=ix0;_gcLastZ=iz0;_gcLastWX=px;_gcLastWZ=pz;
    _gcLastCarSig=snap.sig;_gcLastCarPts=snap.pts;
    _gcUploadStats.steps++;
    if(full){
      for(var dz=-half;dz<half;dz++){
        for(var dx=-half;dx<half;dx++){
          _writeCarpetCell(ix0+dx,iz0+dz,parked);
        }
      }
      grassCarpet.instanceMatrix.clearUpdateRanges();
      if(grassCarpet.instanceColor)grassCarpet.instanceColor.clearUpdateRanges();
      _gcMatDirty=true;
      _gcColDirty=!!grassCarpet.instanceColor;
      _gcUploadStats.fullSteps++;
      _finalizeGrassUpload('full',CG_TOTAL,CG_TOTAL*64,grassCarpet.instanceColor?CG_TOTAL*12:0,1,grassCarpet.instanceColor?1:0);
    }else{
      /* O(N) ring-shift + partial GPU upload ranges (addUpdateRange):
         rows emit one contiguous range (CG_N*16 floats); columns emit
         per-cell ranges (16 floats each). Avoids full 64KB+12KB upload
         every step on mobile (32x less data on single-axis step). */
      var dirtyCells=0,colCells=0,matRanges=0,colRanges=0;
      if(dxStep!==0){
        var dSteps=Math.abs(dxStep);
        for(var sdx=0;sdx<dSteps;sdx++){
          var nx=(dxStep>0)?(ix0+half-1-sdx):(ix0-half+sdx);
          for(var rdz=-half;rdz<half;rdz++){
            var resC=_writeCarpetCell(nx,iz0+rdz,parked);
            _markCellRange(resC.idx,resC.didCol);
            dirtyCells++;matRanges++;
            if(resC.didCol){colCells++;colRanges++;}
          }
        }
      }
      if(dzStep!==0){
        var zSteps=Math.abs(dzStep);
        for(var sdz=0;sdz<zSteps;sdz++){
          var nz=(dzStep>0)?(iz0+half-1-sdz):(iz0-half+sdz);
          var rowCol=false;
          for(var cdx=-half;cdx<half;cdx++){
            var resR=_writeCarpetCell(ix0+cdx,nz,parked);
            if(resR.didCol)rowCol=true;
          }
          var rz=((nz%CG_N)+CG_N)%CG_N;
          var rStart=rz*CG_N;
          grassCarpet.instanceMatrix.addUpdateRange(rStart*16,CG_N*16);
          _gcMatDirty=true;matRanges++;dirtyCells+=CG_N;
          if(rowCol&&grassCarpet.instanceColor){
            grassCarpet.instanceColor.addUpdateRange(rStart*3,CG_N*3);
            _gcColDirty=true;colRanges++;colCells+=CG_N;
          }
        }
      }
      _gcUploadStats.partialSteps++;
      _finalizeGrassUpload('partial',dirtyCells,dirtyCells*64,colCells*12,matRanges,colRanges);
    }
  }
  function _setGrassHeroPad(x,z){
    var ox=_carSpawnX,oz=_carSpawnZ;
    _carSpawnX=x;_carSpawnZ=z;
    var n1=_refreshGrassNear(ox,oz,4.9);
    var n2=_refreshGrassNear(x,z,4.9);
    _gcLastCarSig=_parkedCarSnapshot().sig;
    return n1+n2;
  }
  updateGrassCarpet(0,58,true);
  scene.add(grassCarpet);
  window.__grassCarpet=grassCarpet;
  window.__grassCarpetCount=CG_TOTAL;
  window.__updateGrassCarpet=updateGrassCarpet;
  window.__refreshGrassNear=_refreshGrassNear;
  window.__setGrassHeroPad=_setGrassHeroPad;
  window.__grassUploadStats=_gcUploadStats;
  window.__grassCount=tufts.length+CG_TOTAL;


  /* wildflowers — grounded firmly into soil, slope-rejected, never floating */
  var flowers=[];tries=0;
  var petalCols=[0xe8e3f2,0xf2c94c,0xd96a8a,0xe2724f,0x9a7fd4,0xff8fb3,0xfff3d6,0xb388ff];
  while(flowers.length<Math.round(1500*QF*DENS)&&tries++<16000){
    var fx=rr(-242,242),fz=rr(-242,242),fh=heightAt(fx,fz);
    if(fh<0.55||fh>15||pathDist(fx,fz)<2.6||Math.hypot(fx-145,fz-95)<88)continue;
    if(Math.hypot(fx-4.8,fz-50.2)<7.5||Math.hypot(fx+9.2,fz-52.8)<6.5)continue;
    var fbio=biomeAt(fx,fz);
    if(fbio!=='G'&&fbio!=='L')continue;
    /* Slope check: skip cliffs and steep banks so stems never float */
    var sdx=Math.abs(heightAt(fx+0.5,fz)-heightAt(fx-0.5,fz));
    var sdz=Math.abs(heightAt(fx,fz+0.5)-heightAt(fx,fz-0.5));
    if(Math.hypot(sdx,sdz)>0.34)continue;
    var fSc=rr(0.75,1.22);
    flowers.push({p:new THREE.Vector3(fx,fh+0.24*fSc,fz),ry:rr(0,6.28),
      s:new THREE.Vector3(fSc,fSc,fSc),
      c:new THREE.Color(petalCols[Math.floor(rnd()*petalCols.length)]),
      baseY:fh-0.06,sc:fSc});
  }
  instanced(new THREE.IcosahedronGeometry(0.085,0),
    std({color:0xffffff,roughness:0.6,emissive:0x222222}),flowers,false,
    {maxDist:135,cell:60});
  var stems=flowers.map(function(f){return{p:new THREE.Vector3(f.p.x,f.baseY+0.16*f.sc,f.p.z),s:new THREE.Vector3(1,f.sc,1)};});
  var stemGeo=new THREE.CylinderGeometry(0.012,0.016,0.34,4);
  instanced(stemGeo,std({color:0x4c642c,roughness:0.9}),stems,false,{maxDist:135,cell:60});

  /* leaf litter under procedural trees: fallen-leaf ground colour
     that grounds each trunk (soft radial falloff, per-tree tint) */
  var litterTex=canvasTex(128,128,function(g,w,h){
    var gr=g.createRadialGradient(64,64,4,64,64,62);
    gr.addColorStop(0,'rgba(255,255,255,0.9)');
    gr.addColorStop(0.55,'rgba(255,255,255,0.45)');
    gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    for(var i=0;i<260;i++){
      g.fillStyle='rgba(60,44,20,'+rr(0.15,0.5)+')';
      var a=rnd()*6.28,rad=Math.pow(rnd(),0.6)*56;
      g.beginPath();
      g.ellipse(64+Math.cos(a)*rad,64+Math.sin(a)*rad,rr(1.5,4),rr(1,2.4),a,0,7);
      g.fill();
    }
  });
  litterTex.wrapS=litterTex.wrapT=THREE.ClampToEdgeWrapping;
  var litterGeo=new THREE.CircleGeometry(1,18);litterGeo.rotateX(-Math.PI/2);
  var litterMat=new THREE.MeshBasicMaterial({map:litterTex,transparent:true,
    opacity:0.36,depthWrite:false});
  var litter=instanced(litterGeo,litterMat,treePts.map(function(t){
    var lr=2.35*t.s;
    return{p:new THREE.Vector3(t.x,heightAt(t.x,t.z)+0.035,t.z),ry:t.ry,
      s:new THREE.Vector3(lr,1,lr*rr(0.8,1)),
      c:tintCol(0.42,0.36,0.2,rr(0.7,1.15))};
  }),false,{maxDist:230});
  litter.renderOrder=1;litter.receiveShadow=false;

  /* horizon forest: dark pine silhouettes on the big-world rim so
     the world edge reads as endless forest, not bare hills */
  var rimCount=SOFTWARE_GL?60:(IS_DESKTOP?340:170);
  var rimGeo=new THREE.ConeGeometry(1,1,9,4);
  rimGeo.translate(0,0.5,0);
  (function jitter(geo){
    var pp=geo.attributes.position;
    for(var vi=0;vi<pp.count;vi++){
      var vy=pp.getY(vi);
      if(vy>0.02&&vy<0.98){
        pp.setX(vi,pp.getX(vi)*(1+(hash2(vi,7)-0.5)*0.5));
        pp.setZ(vi,pp.getZ(vi)*(1+(hash2(vi,11)-0.5)*0.5));
      }
    }
    geo.computeVertexNormals();
  })(rimGeo);
  var rimMat=std({map:texNeedles,color:0x74906f,roughness:1});
  var rim=new THREE.InstancedMesh(rimGeo,rimMat,rimCount);
  var rimPlaced=0,rimTries=0;
  while(rimPlaced<rimCount&&rimTries++<rimCount*14){
    var ra2=rr(0,6.283),rrad=rr(985,1155);
    var rx3=Math.cos(ra2)*rrad,rz3=Math.sin(ra2)*rrad;
    var rh3=heightAt(rx3,rz3);
    if(rh3<3||rh3>78)continue;
    var rH=rr(9,16),rW=rH*rr(0.42,0.56);
    dummy.position.set(rx3,rh3-0.6,rz3);
    dummy.rotation.set(rr(-0.03,0.03),rr(0,6.28),rr(-0.03,0.03));
    dummy.scale.set(rW,rH,rW);
    dummy.updateMatrix();rim.setMatrixAt(rimPlaced,dummy.matrix);
    rim.setColorAt(rimPlaced,tintCol(0.72,0.94,0.76,rr(0.85,1.2)));
    rimPlaced++;
  }
  rim.count=rimPlaced;
  rim.castShadow=false;rim.receiveShadow=false;
  rim.computeBoundingSphere();
  scene.add(rim);

  /* ---- LOD tiers (techniques borrowed from forest-scene practice:
     LOD0 hero/species GLBs near, LOD1 low-poly variants mid-far,
     billboard impostors on the horizon; shared materials, vertex
     wind flutter, leaf translucency fake above). The LOD1 pine /
     dead-pine / rounded variants below are our own procedural
     geometry, instanced with per-instance tint/scale/rotation. */
  var lod1=[];
  var lodTarget=SOFTWARE_GL?24:(IS_DESKTOP?180:80);
  var lodTries=0;
  while(lod1.length<lodTarget&&lodTries++<16000){
    var la=rr(0,6.283),lrad=195+Math.pow(rnd(),0.85)*120;
    var lx2=Math.cos(la)*lrad,lz2=Math.sin(la)*lrad;
    if(!scatterOK(lx2,lz2,{maxH:32,path:4,town:34,place:'FT'}))continue;
    var kindRoll=rnd();
    var lkind=heightAt(lx2,lz2)>11||kindRoll<0.46?'pine'
      :kindRoll<0.62?'dead':'rounded';
    lod1.push({x:lx2,z:lz2,kind:lkind,s:rr(0.85,1.65),hs:rr(0.9,1.5),
      ry:rr(0,6.283),lean:rr(-0.05,0.05),hue:rnd()});
    colliders.push({x:lx2,z:lz2,r:0.45});
  }
  function lodList(kind,fn){
    return lod1.filter(function(t){return t.kind===kind;}).map(fn);
  }
  function lodBase(t,y){return new THREE.Vector3(t.x,heightAt(t.x,t.z)+y,t.z);}
  var lodTrunkGeo=new THREE.CylinderGeometry(0.11,0.3,3.4,7);
  lodTrunkGeo.translate(0,1.7,0);
  instanced(lodTrunkGeo,MAT.trunk,lod1.map(function(t){
    return{p:lodBase(t,-0.15),ry:t.ry,rz:t.lean,
      s:new THREE.Vector3(t.s,t.s*t.hs,t.s)};}),false);
  /* LOD1 pine: three drooping cone tiers */
  [0,1,2].forEach(function(tier){
    var coneGeo=new THREE.ConeGeometry(1,1,9,1);
    coneGeo.translate(0,0.5,0);
    instanced(coneGeo,MAT.pine,lodList('pine',function(t){
      var ft=tier/2;
      return{p:lodBase(t,(1.9+tier*1.55)*t.s*t.hs),ry:t.ry+tier*0.7,
        rz:t.lean,s:new THREE.Vector3((2.25-ft*1.25)*t.s,
          2.5*t.s*t.hs,(2.25-ft*1.25)*t.s),
        c:tintCol(0.64+t.hue*0.16,0.95,0.68+t.hue*0.12,rr(0.85,1.22))};
    }),false);
  });
  /* LOD1 dead pine: bare trunk + angled branch stubs */
  [0,1,2,3].forEach(function(bi){
    var brGeo=new THREE.CylinderGeometry(0.02,0.07,1,5);
    brGeo.translate(0,0.5,0);
    instanced(brGeo,MAT.trunk,lodList('dead',function(t){
      return{p:lodBase(t,(2.0+bi*0.85)*t.s*t.hs),
        ry:t.ry+bi*1.85,rz:1.05+((bi*37)%10)*0.03,
        s:new THREE.Vector3(t.s,(1.7-bi*0.28)*t.s,t.s)};
    }),false);
  });
  /* LOD1 rounded: three overlapping canopy blobs */
  [[0,4.5,0,1.9],[0.95,3.9,0.35,1.3],[-0.9,4.0,-0.3,1.25]].forEach(function(off){
    var blobGeo=smoothGeo(new THREE.IcosahedronGeometry(1,1));
    instanced(blobGeo,MAT.leaf,lodList('rounded',function(t){
      var ca=Math.cos(t.ry),sa=Math.sin(t.ry);
      return{p:new THREE.Vector3(
          t.x+(off[0]*ca-off[2]*sa)*t.s,
          heightAt(t.x,t.z)+off[1]*t.s*t.hs,
          t.z+(off[0]*sa+off[2]*ca)*t.s),
        ry:t.ry,rz:t.lean,
        s:new THREE.Vector3(off[3]*t.s,off[3]*0.82*t.s*t.hs,off[3]*t.s),
        c:tintCol(0.76+t.hue*0.24,1.0,0.62+t.hue*0.16,rr(0.85,1.25))};
    }),false);
  });
  window.__lod1Trees=lod1.length;
  /* Billboard impostors: crossed alpha planes with painted pine /
     rounded silhouettes for the far rim — two draw calls for
     hundreds of horizon trees, wind sway via patchLeafWind. */
  function impostorTex(kind){
    var tex=canvasTex(128,256,function(g,w,h){
      g.clearRect(0,0,w,h);
      g.fillStyle='#4a3520';
      g.fillRect(w*0.465,h*0.72,w*0.07,h*0.28);
      if(kind==='pine'){
        for(var i=0;i<7;i++){
          var ft=i/6,ty=h*(0.06+ft*0.62),tw=w*(0.16+ft*0.36);
          var grad=g.createLinearGradient(0,ty,0,ty+h*0.2);
          grad.addColorStop(0,'#5d7d43');grad.addColorStop(1,'#2c4426');
          g.fillStyle=grad;
          g.beginPath();
          g.moveTo(w/2,ty-h*0.05);
          g.lineTo(w/2+tw,ty+h*0.17);
          g.lineTo(w/2+tw*0.55,ty+h*0.13);
          g.lineTo(w/2,ty+h*0.19);
          g.lineTo(w/2-tw*0.55,ty+h*0.13);
          g.lineTo(w/2-tw,ty+h*0.17);
          g.closePath();g.fill();
        }
      }else{
        for(var j=0;j<26;j++){
          var a2=rnd()*6.283,r2=Math.pow(rnd(),0.6);
          var cx=w/2+Math.cos(a2)*r2*w*0.34;
          var cy=h*0.34+Math.sin(a2)*r2*h*0.24;
          var cr=rr(13,30);
          var g2=g.createRadialGradient(cx-cr*0.3,cy-cr*0.3,2,cx,cy,cr);
          g2.addColorStop(0,'#7fa355');g2.addColorStop(1,'#33502a');
          g.fillStyle=g2;
          g.beginPath();g.arc(cx,cy,cr,0,7);g.fill();
        }
      }
    });
    tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
    return tex;
  }
  function crossedQuadGeo(){
    var pos=[],uv=[],idx=[],nor=[];
    [0,Math.PI/2].forEach(function(a){
      var base=pos.length/3,dx=Math.cos(a)*0.5,dz=Math.sin(a)*0.5;
      pos.push(-dx,0,-dz, dx,0,dz, dx,1,dz, -dx,1,-dz);
      uv.push(0,0, 1,0, 1,1, 0,1);
      for(var i=0;i<4;i++)nor.push(0,0,1);
      idx.push(base,base+1,base+2,base,base+2,base+3);
    });
    var geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
    geo.setIndex(idx);
    return geo;
  }
  ['pine','rounded'].forEach(function(kind){
    var mat=new THREE.MeshStandardMaterial({map:impostorTex(kind),
      alphaTest:0.42,side:THREE.DoubleSide,roughness:0.95});
    mat.envMapIntensity=0.25;
    patchLeafWind(mat,0.012,1.0);
    var count=SOFTWARE_GL?36:(IS_DESKTOP?230:110);
    var list=[],tries2=0;
    while(list.length<count&&tries2++<count*16){
      var ia=rr(0,6.283),irad=rr(252,525);
      var ix=Math.cos(ia)*irad,iz=Math.sin(ia)*irad;
      var ih=heightAt(ix,iz);
      if(ih<2.5||ih>54)continue;
      if(Math.hypot(ix-145,iz-95)<95)continue;
      var iH=kind==='pine'?rr(10,17):rr(8,13);
      list.push({p:new THREE.Vector3(ix,ih-0.5,iz),ry:rr(0,6.283),
        s:new THREE.Vector3(iH*rr(0.52,0.68),iH,iH*rr(0.52,0.68)),
        c:tintCol(0.74,0.96,0.78,rr(0.8,1.18))});
    }
    var mesh=instanced(crossedQuadGeo(),mat,list,false);
    mesh.receiveShadow=false;
    window.__impostorTrees=(window.__impostorTrees||0)+list.length;
  });
})();

/* Separate generated-texture 3D model asset: detailed hero oaks near
   the places the player sees first. Procedural instanced forest fills
   the distance; this GLB carries the close-up trunk/branch/canopy. */
(async function loadHeroOaks(){try{
  if(THREE.GLTFLoader){
    var heroOak=await Promise.race([
      new THREE.GLTFLoader().loadAsync('assets/models/hero-oak.glb'),
      new Promise(function(resolve){setTimeout(function(){resolve(null);},3500);})
    ]);
    if(heroOak&&heroOak.scene){
      var heroSpots=MAP_FRONTIER.heroOakSpots||[[-18,43,1.18,.4],[16,68,1.04,2.2],[-46,-2,1.1,1.3],[30,34,0.98,2.8]];
      /* laptop hero tier: more full-detail hero oaks along the
         road/town/river so close-ups beat the phone tier visibly */
      if(IS_DESKTOP&&!SOFTWARE_GL)heroSpots=heroSpots.concat([
        [-24,26,1.26,1.1],[8,44,1.08,2.9],[-38,14,1.2,0.2],
        [22,8,1.12,1.8],[-52,-26,1.3,2.4],[44,-14,1.05,0.9],
        [-12,76,1.22,1.5],[58,26,1.14,2.1]]);
      heroSpots.forEach(function(sp){
        var tree=heroOak.scene.clone(true);
        tree.position.set(sp[0],heightAt(sp[0],sp[1])-0.08,sp[1]);
        tree.rotation.y=sp[3];tree.scale.setScalar(sp[2]);
        tree.traverse(function(o){
          if(o.isMesh){o.castShadow=!SOFTWARE_GL;o.receiveShadow=true;
            if(o.material){
              if(!o.material.userData.__heroPatched){
                o.material.userData.__heroPatched=true;
                o.material.envMapIntensity=0.48;
                if(o.material.map)o.material.map.anisotropy=MAX_ANISO;
                if(o.material.name==='OakLeaves'){
                  o.material.emissive=new THREE.Color(0x16240f);
                  o.material.emissiveIntensity=0.17;
                  if(o.material.map){o.material.emissiveMap=o.material.map;}
                  patchLeafWind(o.material,0.07,9);
                }
                if(o.material.name==='Bark'){o.material.emissive=new THREE.Color(0x1c120a);o.material.emissiveIntensity=0.3;
                  if(window.SCAN_PBR&&!o.material.userData.scanPBR)
                    window.SCAN_PBR.applyPBR(o.material,
                      {normalMap:window.SCAN_PBR.bark.normalMap,
                       ormMap:window.SCAN_PBR.bark.ormMap},0.6,0.7);}
              }
            }
          }
        });
        scene.add(tree);
        if(window.__registerStreamable)window.__registerStreamable(tree);
        if(typeof texAO!=='undefined'){
          var hao=new THREE.Mesh(new THREE.CircleGeometry(3.4*sp[2],22),
            new THREE.MeshBasicMaterial({map:texAO,transparent:true,
              opacity:0.42,depthWrite:false}));
          hao.rotation.x=-Math.PI/2;hao.renderOrder=1;
          hao.position.set(sp[0],heightAt(sp[0],sp[1])+0.05,sp[1]);
          scene.add(hao);
        }
        colliders.push({x:sp[0],z:sp[1],r:0.62*sp[2]});
        treePts.push({x:sp[0],z:sp[1],s:sp[2],hs:1.25,ry:sp[3],lean:0,hue:0.5});
      });
    }
  }
}catch(e){}})();

