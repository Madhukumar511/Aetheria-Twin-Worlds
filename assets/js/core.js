/* AETHERIA — Twin Worlds · assets/js/core.js — utils, world shape (map-driven), renderer/scene.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
var __enterBtn=document.getElementById('enterBtn');
var errBox=document.getElementById('err');
/* Map data loaded at runtime from assets/maps/*.json by loader.js.
   Fallbacks below only cover opening index.html via file:// where
   fetch of local JSON is blocked. */
var MAPS=window.AETHERIA_MAPS||{};
var MAP_FRONTIER=MAPS.frontier||{},MAP_CITY=MAPS.city||{},
    MAP_CIRCUIT=MAPS.carCircuit||{},MAP_ARENA=MAPS.bossArena||{};
/* Non-blocking error notice: small, bottom, pointer-events none,
   auto-hides. A recovered frame error must never cover the game
   (the old full-width top banner hid the HUD on phones). */
var __errTimer=null,__errLast='';
function showError(msg){
  msg=String(msg||'').slice(0,180);
  if(!msg||msg===__errLast&&errBox.style.display==='block')return;
  __errLast=msg;
  errBox.textContent=msg;
  errBox.style.display='block';
  clearTimeout(__errTimer);
  __errTimer=setTimeout(function(){errBox.style.display='none';__errLast='';},5200);
}
window.__showError=showError;
window.addEventListener('error',function(e){
  if(window.console)console.warn('Aetheria error',e.message||e.type,e.filename,e.lineno);
});
window.addEventListener('unhandledrejection',function(e){
  if(window.console)console.warn('Aetheria rejection',e.reason);
});

/* ---------- utils ---------- */
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function lerp(a,b,t){return a+(b-a)*t;}
function sstep(a,b,x){var t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
var seed=(MAP_FRONTIER.seed!=null?MAP_FRONTIER.seed:1877);
function rnd(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}
function rr(a,b){return a+rnd()*(b-a);}
function hash2(x,z){var s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);}
function noise2(x,z){var xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi;
  var u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
  return lerp(lerp(hash2(xi,zi),hash2(xi+1,zi),u),lerp(hash2(xi,zi+1),hash2(xi+1,zi+1),u),v);}
function fbm(x,z){return noise2(x,z)*0.55+noise2(x*2.13+7,z*2.13+3)*0.3+noise2(x*4.7+13,z*4.7+9)*0.15;}
function distSeg(px,pz,ax,az,bx,bz){var dx=bx-ax,dz=bz-az;var t=clamp(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz),0,1);
  var ex=ax+dx*t-px,ez=az+dz*t-pz;return Math.sqrt(ex*ex+ez*ez);}

/* ---------- world shape ---------- */
var RIVER=MAP_FRONTIER.river||{baseX:42,amp1:17,freq1:0.014,amp2:7,freq2:0.037,phase2:1.7};
function riverX(z){return RIVER.baseX+RIVER.amp1*Math.sin(z*RIVER.freq1)+RIVER.amp2*Math.sin(z*RIVER.freq2+RIVER.phase2);}
var TOWN=MAP_FRONTIER.town||{x:-40,z:-14};
function heightAt(x,z){
  var r=Math.sqrt(x*x+z*z);
  var rolling=(noise2(x*0.016+5,z*0.016+2)-0.5)*5.6
    +Math.sin(x*0.045+z*0.021)*0.55+Math.cos(z*0.052-x*0.017)*0.45;
  var h=2.6+rolling;
  if(r>140)h+=sstep(150,330,r)*(34+noise2(x*0.02+9,z*0.02)*46); /* mountain rim */
  var rd=Math.abs(x-riverX(z));
  h-=4.6*Math.exp(-(rd*rd)/110);                               /* river channel */
  var td=Math.sqrt((x-TOWN.x)*(x-TOWN.x)+(z-TOWN.z)*(z-TOWN.z));
  h=lerp(2.1,h,sstep(26,58,td));                               /* town flat */
  var sd=Math.sqrt(x*x+(z-58)*(z-58));
  h=lerp(2.4,h,sstep(10,34,sd));                               /* spawn clearing */
  var cd=Math.sqrt((x-145)*(x-145)+(z-95)*(z-95));
  h=lerp(3.0,h,sstep(80,122,cd));                              /* city plateau */
  return h;
}
function bridgeDeckY(x){var cx=riverX(0);var t=(x-cx)/16;return 2.95-t*t*0.35;}
function groundAt(x,z){
  if(typeof gameMode!=='undefined'&&gameMode==='car'&&
     Math.hypot(x-(MAP_CIRCUIT.center?MAP_CIRCUIT.center.x:0),
       z-(MAP_CIRCUIT.center?MAP_CIRCUIT.center.z:3400))<175)return 8;
  var g=heightAt(x,z),cx=riverX(0);
  if(Math.abs(z)<2.4&&x>cx-16.5&&x<cx+16.5)g=Math.max(g,bridgeDeckY(x));
  /* lake dock deck (valley.js): walkable planks over the water */
  if(x>-50&&x<-33&&z>99&&z<109&&
     distSeg(x,z,-36,102.5,-47.5,106.2)<1.15){
    var ddx=-11.5,ddz=3.7;
    var dt2=clamp(((x+36)*ddx+(z-102.5)*ddz)/(ddx*ddx+ddz*ddz),0,1);
    g=Math.max(g,lerp(2.0,0.62,dt2));
  }
  /* Neon City road / sidewalk / plaza contact heights (matches city.js planes) */
  if(x>76&&x<222&&z>29&&z<173){
    var cgy=(typeof MAP_CITY!=='undefined'&&MAP_CITY.groundY!=null)?MAP_CITY.groundY:3.0;
    var onNS=(Math.abs(x-105)<5.75||Math.abs(x-145)<5.75||Math.abs(x-185)<5.75);
    var onEW=(Math.abs(z-55)<5.75||Math.abs(z-95)<5.75||Math.abs(z-135)<5.75);
    if(onNS||onEW){
      g=Math.max(g,cgy+0.12);
    }else{
      var onSWX=(Math.abs(x-98.2)<1.3||Math.abs(x-111.8)<1.3||Math.abs(x-138.2)<1.3||
                 Math.abs(x-151.8)<1.3||Math.abs(x-178.2)<1.3||Math.abs(x-191.8)<1.3);
      var onSWZ=(Math.abs(z-48.2)<1.3||Math.abs(z-61.8)<1.3||Math.abs(z-88.2)<1.3||
                 Math.abs(z-101.8)<1.3||Math.abs(z-128.2)<1.3||Math.abs(z-141.8)<1.3);
      if(onSWX||onSWZ)g=Math.max(g,cgy+0.16);
      else if(x>81&&x<213&&z>33&&z<161)g=Math.max(g,cgy+0.08);
    }
  }
  /* Enterable GLB building interior floors & front porches (e.g. Dustfall Saloon) */
  if(window.__enterableBuildings&&window.__enterableBuildings.length){
    var ebs=window.__enterableBuildings;
    for(var ei=0;ei<ebs.length;ei++){
      var eb=ebs[ei];
      if(!eb||eb.gy==null)continue;
      var edx=x-eb.x,edz=z-eb.z;
      var ec=Math.cos(eb.ry||0),es=Math.sin(eb.ry||0);
      var elx=edx*ec-edz*es,elz=edx*es+edz*ec;
      if(Math.abs(elx)<=eb.W*0.5+0.15&&elz>=-eb.D*0.5-0.15&&elz<=eb.D*0.5+2.3){
        g=Math.max(g,eb.gy+0.16);
      }
    }
  }
  return g;
}
/* Shared static vehicle/building clearance check so trees/rocks never spawn inside cars or doorways */
window.__isClearOfVehicles=function(x,z,pad){
  pad=pad||6.0;
  var fixed=[
    [4.8,50.2],   /* primary GT spawn */
    [-9.2,52.8],  /* Ember horse spawn */
    [0,58],       /* Wade spawn */
    [-33.5,-9.5], /* parked muscle (Dustfall) */
    [-146,-64],   /* parked SUV (Pinefall Hamlet) */
    [136,91],     /* parked hyper (Neon City) */
    [154,98]      /* parked sedan (Neon City) */
  ];
  for(var fi=0;fi<fixed.length;fi++){
    var dx=x-fixed[fi][0],dz=z-fixed[fi][1];
    if(dx*dx+dz*dz<pad*pad)return false;
  }
  if(typeof carState!=='undefined'&&Math.hypot(x-carState.x,z-carState.z)<pad)return false;
  if(typeof horseState!=='undefined'&&Math.hypot(x-horseState.x,z-horseState.z)<pad)return false;
  if(window.__parkedCars){
    for(var pi=0;pi<window.__parkedCars.length;pi++){
      var pc=window.__parkedCars[pi];
      if(Math.hypot(x-pc.x,z-pc.z)<pad)return false;
    }
  }
  if(window.__enterableBuildings){
    for(var ei=0;ei<window.__enterableBuildings.length;ei++){
      var eb=window.__enterableBuildings[ei];
      var r=Math.max(eb.W||11,eb.D||9)*0.5+3.8;
      if(Math.hypot(x-eb.x,z-eb.z)<r)return false;
    }
  }
  return true;
};
var PATH=MAP_FRONTIER.path||[[0,58],[-14,34],[-30,8],[-40,-14],[-16,-4],[8,0],[riverX(0)-16,0],[riverX(0)+16,0],[86,-26],[104,-70]];
function pathDist(x,z){var m=1e9;for(var i=0;i<PATH.length-1;i++)m=Math.min(m,distSeg(x,z,PATH[i][0],PATH[i][1],PATH[i+1][0],PATH[i+1][1]));return m;}

/* Small-water registry (puddles, waterfall pool, boss pools): shared across
   valley.js, roads.js, car.js, combat.js, physics.js, and water.js. */
window.WATER_LEVEL=-0.22;
window.__smallWaters=window.__smallWaters||[];
window.__registerSmallWater=function(x,y,z,r,kind){
  var rec={x:x,y:y,z:z,r:Math.max(0.5,r||1.2),kind:kind||'puddle'};
  window.__smallWaters.push(rec);
  return rec;
};
window.__smallWaterAt=function(x,z){
  var list=window.__smallWaters;
  for(var i=0;i<list.length;i++){
    var w=list[i],dx=x-w.x,dz=z-w.z;
    if(dx*dx+dz*dz<=w.r*w.r)return w;
  }
  return null;
};

/* ---------- renderer / scene ---------- */
/* Device tiers: PC is the peak-quality target; phones get a lighter
   but complete path (lower pixel ratio, smaller shadows, no MSAA
   composer) so the GPU context survives instead of dying black. */
/* Laptop = fine primary pointer + hover + wide viewport (a
   touchscreen laptop qualifies; a phone/tablet does not). The
   loader already set body.is-desktop / body.is-touch before first
   paint so phone buttons never flash on a laptop. */
var IS_APK=!!window.__AETHERIA_ANDROID||/AetheriaAPK/i.test(navigator.userAgent||'');
var IS_DESKTOP=!IS_APK&&!!(window.matchMedia&&matchMedia('(pointer:fine)').matches&&
  matchMedia('(hover:hover)').matches);
var IS_PHONE=IS_APK||(!IS_DESKTOP&&!!(window.matchMedia&&
  matchMedia('(pointer:coarse)').matches));
document.body.classList.toggle('is-desktop',IS_DESKTOP);
document.body.classList.toggle('is-touch',IS_PHONE);
document.body.classList.toggle('is-apk',IS_APK);
window.AETHERIA_IS_DESKTOP=IS_DESKTOP;
var container=document.getElementById('game');
var renderer;
try{
  renderer=new THREE.WebGLRenderer({antialias:true,
    powerPreference:'high-performance',stencil:false});
}catch(e){
  window.__webglFailed=true;window.__webglError=e;
  if(window.__recordLoadError)
    window.__recordLoadError('webgl','',e);
  var __st=document.getElementById('loadStatus');
  if(__st)__st.textContent=
    'WebGL could not start — enable hardware acceleration, then try again.';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,IS_DESKTOP?1.75:1.0));
renderer.setSize(innerWidth,innerHeight);
renderer.setClearColor(0x141820,1);
renderer.clear();
renderer.shadowMap.enabled=true;
renderer.shadowMap.autoUpdate=false;
renderer.shadowMap.needsUpdate=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=0.98;
if(IS_PHONE){
  THREE.ShaderChunk.tonemapping_pars_fragment=
    THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    'vec3 CustomToneMapping( vec3 color ) {\n'+
    '  vec3 c=ACESFilmicToneMapping(color);\n'+
    '  float l=dot(c,vec3(.2126,.7152,.0722));\n'+
    '  c*=mix(vec3(.98,1.0,1.03),vec3(1.05,1.0,.94),smoothstep(.05,.7,l));\n'+
    '  c=mix(vec3(l),c,1.05);\n'+
    '  return clamp(mix(c,c*c*(3.-2.*c),.18),0.,1.);\n'+
    '}');
  renderer.toneMapping=THREE.CustomToneMapping;
}
renderer.outputColorSpace=THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);
/* If the GPU context is lost (phone memory pressure), say so in the
   small notice and restore cleanly instead of a silent black view. */
renderer.domElement.addEventListener('webglcontextlost',function(e){
  e.preventDefault();
  showError('Graphics paused by the device — restoring…');
});
renderer.domElement.addEventListener('webglcontextrestored',function(){
  renderer.shadowMap.needsUpdate=true;
  showError('Graphics restored.');
});

var SOFTWARE_GL=false;
try{
  var __gl=renderer.getContext();
  var __dbg=__gl.getExtension('WEBGL_debug_renderer_info');
  var __rname=__dbg?String(__gl.getParameter(__dbg.UNMASKED_RENDERER_WEBGL)):'';
  SOFTWARE_GL=/swiftshader|llvmpipe|software/i.test(__rname);
}catch(e){}
if(SOFTWARE_GL){
  document.body.classList.add('software-gl');
  var __sw=document.getElementById('softwareWarning');
  if(__sw)__sw.hidden=false;
  renderer.setPixelRatio(0.4);
  /* software rasterizer (audit/low-end): shadow pass over ~600k
     tris takes seconds per frame; contact AO discs still ground
     everything. Real GPUs keep full shadows. */
  renderer.shadowMap.enabled=false;
}
var QF=SOFTWARE_GL?0.07:1;
var MAX_ANISO=Math.min(16,renderer.capabilities.getMaxAnisotropy());
var scene=new THREE.Scene();
scene.background=new THREE.Color(0xcacdb8); /* never a black first frame */
scene.fog=new THREE.Fog(0xcacdb8,340,1550); /* big world: districts read kilometres away, fog is aerial perspective only */
var camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,0.25,4200); /* far covers the 2,560 m world + mountain ring */
camera.position.set(0,6,72);
if(SOFTWARE_GL){camera.far=360;camera.updateProjectionMatrix();
  scene.fog.near=120;scene.fog.far=540;}

/* Procedural HDRI Sky IBL (PMREM): rich equirectangular sky dome with
   zenith gradient, warm golden horizon band, sunlit cloud wisps,
   bright solar disk & earthy ground bounce so clear-coat paint, wet
   roads, glass, steel weapons and water reflect realistic sky light. */
function buildProceduralHDRI(){
  var w=512,h=256;
  var data=new Uint8Array(w*h*4);
  var sx=0.55,sy=0.46,sz=0.35,sl=Math.hypot(sx,sy,sz);
  sx/=sl;sy/=sl;sz/=sl;
  for(var y=0;y<h;y++){
    var v=1-y/(h-1);
    var theta=(1-v)*Math.PI;
    var sinT=Math.sin(theta),cosT=Math.cos(theta);
    for(var x=0;x<w;x++){
      var phi=(x/(w-1))*Math.PI*2;
      var dx=sinT*Math.cos(phi),dy=cosT,dz=sinT*Math.sin(phi);
      var r,g,b;
      if(dy>=0){
        var hz=Math.pow(1-dy,2.8);
        var cl=Math.sin(phi*5+dy*18)*0.5+Math.sin(phi*11-dy*27)*0.3+Math.cos(phi*7+dy*9)*0.2;
        var cloudMask=sstep(0.18,0.68,cl)*sstep(0.06,0.24,dy)*sstep(0.88,0.45,dy)*0.55;
        r=lerp(72,218,hz);g=lerp(136,226,hz);b=lerp(220,214,hz);
        r=lerp(r,252,cloudMask);g=lerp(g,248,cloudMask);b=lerp(b,240,cloudMask);
        var dot=Math.max(0,dx*sx+dy*sy+dz*sz);
        var halo=Math.pow(dot,14)*0.65+Math.pow(dot,220)*1.8;
        r+=halo*255;g+=halo*232;b+=halo*192;
      }else{
        var gr=clamp(-dy,0,1);
        r=lerp(168,78,gr);g=lerp(160,68,gr);b=lerp(136,52,gr);
      }
      var idx=(y*w+x)*4;
      data[idx]=Math.min(255,Math.max(0,r));
      data[idx+1]=Math.min(255,Math.max(0,g));
      data[idx+2]=Math.min(255,Math.max(0,b));
      data[idx+3]=255;
    }
  }
  var tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  tex.mapping=THREE.EquirectangularReflectionMapping;
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.needsUpdate=true;
  return tex;
}
try{
  if(SOFTWARE_GL)throw new Error('skip pmrem on software gl');
  var pmrem=new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  var hdriTex=buildProceduralHDRI();
  window.__hdriRT=pmrem.fromEquirectangular(hdriTex);
  scene.environment=window.__hdriRT.texture;
  window.__hdriEnvTex=scene.environment;
  if('environmentIntensity' in scene)scene.environmentIntensity=0.68;
  hdriTex.dispose();
}catch(e){}

/* sky + sun + lights */
var sky=null;
if(THREE.Sky&&!SOFTWARE_GL){
  sky=new THREE.Sky();sky.scale.setScalar(3400);
  sky.material.uniforms.turbidity.value=2.4;
  sky.material.uniforms.rayleigh.value=1.55;
  sky.material.uniforms.mieCoefficient.value=0.0028;
  sky.material.uniforms.mieDirectionalG.value=0.80;
  scene.add(sky);
}
var sun=new THREE.DirectionalLight(0xf6cf92,2.85);
sun.castShadow=true;
var __shadowSize=SOFTWARE_GL?512:(IS_DESKTOP?2048:1024);
sun.shadow.mapSize.set(__shadowSize,__shadowSize);
sun.shadow.camera.left=IS_DESKTOP?-36:-30;sun.shadow.camera.right=IS_DESKTOP?36:30;
sun.shadow.camera.top=IS_DESKTOP?36:30;sun.shadow.camera.bottom=IS_DESKTOP?-36:-30;
sun.shadow.camera.near=10;sun.shadow.camera.far=320;
sun.shadow.bias=-0.00085;sun.shadow.normalBias=0.068;sun.shadow.radius=IS_DESKTOP?3.2:2.6;
scene.add(sun);scene.add(sun.target);
var hemi=new THREE.HemisphereLight(0xbcc9d6,0x4c402c,0.62);scene.add(hemi);
var amb=new THREE.AmbientLight(0xd8cbb4,0.06);scene.add(amb);

/* stars + moon */
var starGeo=new THREE.BufferGeometry();var sp=[];
for(var i=0;i<1700;i++){var th=rr(0,Math.PI*2),ph=Math.acos(rr(0.02,1));
  sp.push(1500*Math.sin(ph)*Math.cos(th),1500*Math.cos(ph),1500*Math.sin(ph)*Math.sin(th));}
starGeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
var starMat=new THREE.PointsMaterial({color:0xdfe9ff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,fog:false});
var starPoints=new THREE.Points(starGeo,starMat);scene.add(starPoints);
var moon=new THREE.Mesh(new THREE.CircleGeometry(34,32),
  new THREE.MeshBasicMaterial({color:0xe8eef7,transparent:true,opacity:0,fog:false}));
scene.add(moon);

