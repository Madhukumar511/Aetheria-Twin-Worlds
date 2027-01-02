/* AETHERIA — Twin Worlds · assets/js/sky.js — sun, sky & atmosphere.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- sun, sky & atmosphere ---------- */
var sunDir=new THREE.Vector3(),moonDir=new THREE.Vector3();
var cDay=new THREE.Color(0x9fb8cf),cDawn=new THREE.Color(0xe09d82),cDusk=new THREE.Color(0xd99e6c),cTwilight=new THREE.Color(0x4b4266),cNight=new THREE.Color(0x0c1628);
var cSunWarm=new THREE.Color(0xffac52),cSunDawn=new THREE.Color(0xffb48a),cSunNoon=new THREE.Color(0xfff5e0),cMoon=new THREE.Color(0x94bff7);
var cCloudDay=new THREE.Color(0xf2f4f7),cCloudGold=new THREE.Color(0xffcf94),cCloudDawn=new THREE.Color(0xf0b29c),cCloudDusk=new THREE.Color(0x885c62),cCloudNight=new THREE.Color(0x324360);
var tmpC=new THREE.Color(),tmpC2=new THREE.Color(),tmpC3=new THREE.Color(),tmpC2v=new THREE.Vector3();
var _clNightShade=new THREE.Color(0x22304c),_clDayShade=new THREE.Color(0x7092bc),
    _clDuskShade=new THREE.Color(0x5c648e),_clDawnShade=new THREE.Color(0x745c7d),
    _clTwiShade=new THREE.Color(0x423a5c);
var dayFactor=1;
var goldenFactor=0; /* 0..1 dusk/golden-hour amount, drives grade+mist */
var nightRayFactor=0; /* 0..1 silver moonlight ray strength at night */
function clockText(){
  var h=Math.floor(timeHours),m=Math.floor((timeHours-h)*60);
  return (h<10?'0':'')+h+':'+(m<10?'0':'')+m;
}
function phaseText(){
  var h=timeHours;
  if(h<5)return'Night';if(h<7)return'Dawn';if(h<11)return'Morning';
  if(h<14)return'Midday';if(h<17.2)return'Afternoon';if(h<19.4)return'Golden hour';
  if(h<21)return'Dusk';return'Night';
}
function updateSun(){
  var h=timeHours;
  var a=(h-6)/13*Math.PI;
  sunDir.set(Math.cos(a)*0.88,Math.sin(a)*1.12-0.06,0.44).normalize();
  moonDir.set(-sunDir.x*0.9,Math.max(0.28,Math.abs(sunDir.y)*0.72+0.32),-sunDir.z*0.9).normalize();
  dayFactor=sstep(-0.08,0.28,sunDir.y);
  var dawn=sstep(5.0,6.2,h)*(1-sstep(7.2,8.8,h));
  var dusk=sstep(0.46,0.03,Math.abs(sunDir.y-0.06))*(sunDir.y>-0.22?1:0)*(1-dawn*0.7);
  var twilight=sstep(18.8,19.9,h)*(1-sstep(20.6,21.8,h));
  var noon=sstep(9.5,12.5,h)*(1-sstep(14.5,16.8,h));
  goldenFactor=Math.max(dusk,dawn*0.75);
  nightRayFactor=sstep(0.18,-0.08,sunDir.y);
  if(sky){
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    /* Deep sapphire-cobalt zenith + warm apricot-golden sun glow (no white blowout) */
    sky.material.uniforms.rayleigh.value=lerp(2.85,2.20,dayFactor)+dusk*1.35+dawn*1.12+twilight*1.20;
    sky.material.uniforms.turbidity.value=lerp(2.05,1.65,noon)+dusk*1.45+dawn*1.15;
    if(sky.material.uniforms.mieCoefficient)
      sky.material.uniforms.mieCoefficient.value=0.0012+noon*0.00035+dusk*0.0024+dawn*0.0018;
    if(sky.material.uniforms.mieDirectionalG)
      sky.material.uniforms.mieDirectionalG.value=lerp(0.82,0.87,goldenFactor);
  }
  var isDay=sunDir.y>-0.04;
  var lightDir=isDay?sunDir:moonDir;
  /* Snap shadow target FIRST, then lock sun.position relative to the
     snapped target so shadow edges never swim as the camera moves. */
  sun.target.position.copy(P.pos);
  updateShadowCascade();
  sun.position.copy(sun.target.position).addScaledVector(lightDir,195);
  sun.target.updateMatrixWorld();
  var overcast=(typeof gameMode!=='undefined'&&gameMode==='car')?1:0;
  if(isDay){
    sun.intensity=(3.05+noon*0.45+dusk*0.95)*sstep(-0.04,0.20,sunDir.y)*(1-overcast*0.35);
    if(IS_PHONE)sun.intensity*=1.12;
    sun.color.copy(tmpC.copy(cSunWarm).lerp(cSunNoon,sstep(0.08,0.58,sunDir.y)));
    if(dawn>0.01)sun.color.lerp(cSunDawn,dawn*0.65);
    if(overcast)sun.color.lerp(tmpC2.set(0xe4e0d4),0.55);
  }else{
    /* Bright silver-blue moonlight so night world, trees & water stay crisp and moody */
    sun.intensity=0.88+nightRayFactor*0.28;
    sun.color.copy(cMoon);
  }
  /* Cool azure sky fill vs warm amber sun bounce so shaded foliage & objects never crush to black */
  hemi.intensity=(0.38+lerp(0.72,0.62,goldenFactor)*dayFactor)*(1+overcast*0.35);
  if(IS_PHONE)hemi.intensity*=0.90;
  hemi.color.copy(tmpC.set(0x3a5a8c).lerp(tmpC2.set(0x7caee4),dayFactor))
    .lerp(tmpC2.set(0xebb57c),dusk*0.44)
    .lerp(tmpC2.set(0xe8ac94),dawn*0.44)
    .lerp(tmpC2.set(0x766494),twilight*0.50);
  hemi.groundColor.copy(tmpC.set(0x222c3c).lerp(tmpC2.set(0x6b4e2e),dayFactor));
  amb.intensity=0.09+0.07*dayFactor+overcast*0.03;
  /* Warm apricot-amber golden-hour fog matched to sky horizon for zero seam */
  scene.fog.color.copy(cNight)
    .lerp(tmpC.set(0x9ab4ca),dayFactor)
    .lerp(tmpC2.set(0xe2b074),dusk*0.78)
    .lerp(cDawn,dawn*0.64)
    .lerp(cTwilight,twilight*0.58);
  if(overcast)scene.fog.color.lerp(tmpC.set(0x959ea2),0.5*dayFactor);
  if(!sky)scene.background=scene.fog.color;
  /* Clean aerial perspective — foreground crisp, warm golden haze in mid/far trees */
  scene.fog.near=SOFTWARE_GL?120:lerp(lerp(lerp(95,210,dayFactor),92,goldenFactor),110,overcast);
  scene.fog.far=SOFTWARE_GL?520:lerp(lerp(lerp(540,1240,dayFactor),680,goldenFactor),660,overcast);
  /* auto exposure: balanced warm golden brightness without white blowout */
  var camFwd=camera.getWorldDirection(tmpC2v);
  var facing=camFwd.dot(sunDir);
  var sunFacing=Math.max(0,facing);
  var exposureTarget=clamp(0.52+0.16*dayFactor+goldenFactor*0.06-sunFacing*0.04*dayFactor+(1-dayFactor)*0.18,IS_PHONE?0.54:0.52,0.74);
  exposureState=lerp(exposureState,exposureTarget,0.05);
  renderer.toneMappingExposure=exposureState;
  starMat.opacity=(1-dayFactor)*0.95;
  moon.material.opacity=Math.max(0.22*goldenFactor,(1-dayFactor)*0.95);
  moon.position.copy(P.pos).addScaledVector(moonDir,1500);
  if(typeof starPoints!=='undefined')starPoints.position.set(P.pos.x,0,P.pos.z);
  if(sky)sky.position.set(P.pos.x,0,P.pos.z);
  if(typeof cloudDome!=='undefined'&&cloudDome)cloudDome.position.set(P.pos.x,0,P.pos.z);
  moon.lookAt(camera.position);
  /* Warm golden sun disc + soft halo corona (controlled, no flat white washout) */
  var lowBoost=sstep(0.58,0.05,sunDir.y);
  var glareAmt=dayFactor*sstep(0.26,0.92,facing)*(0.42+0.55*lowBoost);
  if(glareAmt>0.01)glareAmt*=1-sunOcclusion()*0.68;
  sunGlare.material.opacity=Math.min(0.42,glareAmt*0.38);
  sunCore.material.opacity=Math.min(0.85,glareAmt*0.72);
  sunGlare.scale.set(165+lowBoost*110,165+lowBoost*110,1);
  sunGlare.position.copy(camera.position).addScaledVector(sunDir,1400);
  sunCore.position.copy(sunGlare.position);
  var coreScale=32+lowBoost*18;
  sunCore.scale.set(coreScale,coreScale,1);
  sunGlare.material.color.copy(tmpC.copy(cSunWarm).lerp(tmpC2.set(0xfff0c8),
    sstep(0.03,0.52,sunDir.y)));
  /* lanterns come on during golden hour/dusk/night */
  var lampOn=1-sstep(0.12,0.40,sunDir.y);
  if(updateSun._lamp===undefined||Math.abs(lampOn-updateSun._lamp)>0.005){
    updateSun._lamp=lampOn;
    var lVis=lampOn>0.02,lInt=52*lampOn;
    for(var li=0;li<lanternLights.length;li++){
      lanternLights[li].intensity=lInt;
      lanternLights[li].visible=lVis;
    }
    MAT.windowLit.emissiveIntensity=2.4*lampOn;
    var cfInt=0.24+1.35*lampOn;
    for(var fi=0;fi<cityFacadeMats.length;fi++){
      cityFacadeMats[fi].emissiveIntensity=cfInt;
    }
    MAT.lampGlass.emissiveIntensity=0.25+3.6*lampOn;
  }
  if('environmentIntensity' in scene)
    scene.environmentIntensity=lerp(0.48,0.92,dayFactor)+goldenFactor*0.24;
  /* Luminous cloud lit/shade palette shared by cloudDome & water reflections (zero alloc) */
  var _clLit=tmpC.set(0x647da4).lerp(tmpC2.set(0xfffbf4),dayFactor)
    .lerp(tmpC2.set(0xffe0a4),dusk*0.86)
    .lerp(tmpC2.set(0xffc2a4),dawn*0.78)
    .lerp(tmpC2.set(0xe09892),twilight*0.65);
  var _clShade=tmpC3.copy(_clNightShade).lerp(_clDayShade,dayFactor)
    .lerp(_clDuskShade,dusk*0.72)
    .lerp(_clDawnShade,dawn*0.64)
    .lerp(_clTwiShade,twilight*0.72);
  var _wCover=(typeof weatherState!=='undefined'&&weatherState.active==='clear')?0.46
    :(typeof weatherState!=='undefined'&&weatherState.active==='cloudy')?0.68
    :(typeof weatherState!=='undefined'&&(weatherState.active==='rain'||weatherState.active==='storm'))?0.86:0.56;
  var _wStorm=(typeof weatherState!=='undefined'&&weatherState.active==='storm')?0.85
    :(typeof weatherState!=='undefined'&&weatherState.active==='rain')?0.45:0.0;
  if(typeof cloudUniforms!=='undefined'&&cloudUniforms){
    cloudUniforms.uTime.value=elapsed;
    cloudUniforms.uSunDir.value.copy(isDay?sunDir:moonDir);
    cloudUniforms.uSunColor.value.copy(sun.color);
    cloudUniforms.uCloudLit.value.copy(_clLit);
    cloudUniforms.uCloudShade.value.copy(_clShade);
    cloudUniforms.uCloudCover.value=lerp(cloudUniforms.uCloudCover.value,_wCover,0.04);
    cloudUniforms.uStormDark.value=lerp(cloudUniforms.uStormDark.value,_wStorm,0.04);
    cloudUniforms.uDay.value=dayFactor;
    cloudUniforms.uGolden.value=goldenFactor;
  }
  /* reflective water shader follows sun/moon, cobalt sky & warm amber horizon */
  if(typeof waterUniforms!=='undefined'){
    waterUniforms.uSunDir.value.copy(isDay?sunDir:moonDir);
    waterUniforms.uSunColor.value.copy(sun.color);
    waterUniforms.uDay.value=Math.max(0.28,dayFactor);
    waterUniforms.uSkyHorizon.value.copy(scene.fog.color)
      .lerp(tmpC2.set(0xffcd8a),0.48*dusk)
      .lerp(tmpC2.set(0xfab8a2),0.42*dawn);
    waterUniforms.uSkyZenith.value.set(0x0d1f3c)
      .lerp(tmpC2.set(0x1f5ca6),dayFactor)
      .lerp(tmpC2.set(0x3a548e),dusk*0.56)
      .lerp(tmpC2.set(0x463b68),twilight*0.58);
    if(waterUniforms.uCloudLit)waterUniforms.uCloudLit.value.copy(_clLit);
    if(waterUniforms.uCloudShade)waterUniforms.uCloudShade.value.copy(_clShade);
    if(waterUniforms.uCloudCover)waterUniforms.uCloudCover.value=cloudUniforms?cloudUniforms.uCloudCover.value:0.5;
    waterUniforms.uFogColor.value.copy(scene.fog.color);
    waterUniforms.uFogNear.value=scene.fog.near;
    waterUniforms.uFogFar.value=scene.fog.far;
  }
  if(bloomPass)bloomPass.strength=0.05+0.12*(1-dayFactor)+dusk*0.10+overcast*0.03;
  /* DOM writes only when the displayed minute changes */
  var ct=clockText();
  if(ct!==updateSun._ct){
    updateSun._ct=ct;
    $('clock').firstChild.textContent=ct;
    $('phase').textContent=phaseText();
  }
}

/* ---------- dynamic randomized weather system ---------- */
var WEATHER_LIST=['clear','rain','storm','cloudy','fog','snow'];
var WEATHER_WEIGHTS={
  clear: {cloudy:0.32,fog:0.16,rain:0.18,storm:0.08,snow:0.08,clear:0.18},
  cloudy:{clear:0.25,rain:0.30,storm:0.14,fog:0.18,snow:0.10,cloudy:0.03},
  rain:  {storm:0.24,cloudy:0.30,fog:0.20,clear:0.18,snow:0.06,rain:0.02},
  storm: {rain:0.42,cloudy:0.28,fog:0.18,clear:0.10,snow:0.02,storm:0.0},
  fog:   {clear:0.34,cloudy:0.26,rain:0.20,snow:0.12,storm:0.05,fog:0.03},
  snow:  {clear:0.28,cloudy:0.32,fog:0.22,rain:0.10,storm:0.04,snow:0.04}
};
function _pickRandomWeather(cur){
  var weights=WEATHER_WEIGHTS[cur]||WEATHER_WEIGHTS.clear;
  var r=Math.random(),sum=0;
  for(var i=0;i<WEATHER_LIST.length;i++){
    var w=WEATHER_LIST[i];
    sum+=(weights[w]||0);
    if(r<=sum)return w;
  }
  return WEATHER_LIST[Math.floor(Math.random()*WEATHER_LIST.length)];
}
/* Start each session with genuinely varied weather (biased toward clear/cloudy/fog so spawn stays readable) */
var _startWeatherPool=['clear','clear','cloudy','fog','rain','snow'];
var _initWeather=_startWeatherPool[Math.floor(Math.random()*_startWeatherPool.length)];
var weatherState={
  mode:'auto',        /* 'auto' | 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' */
  active:_initWeather,
  cycleTimer:24+Math.random()*30,
  flash:0,
  boltT:0,
  nextBolt:3.0+Math.random()*5.0,
  lastUpdate:0
};
var WEATHER_CFG={
  clear: {label:'Clear Sunny',  sunMul:1.0,  fogNear:340, fogFar:1650, overcast:0.0,  rain:0,    snow:0,   cloudBoost:1.0, tint:0xcacdb8},
  cloudy:{label:'Cloudy',       sunMul:0.65, fogNear:220, fogFar:1150, overcast:0.55, rain:0,    snow:0,   cloudBoost:1.4, tint:0x9ea5a8},
  rain:  {label:'Rain',         sunMul:0.42, fogNear:100, fogFar:580,  overcast:0.86, rain:0.85, snow:0,   cloudBoost:1.7, tint:0x66737e},
  storm: {label:'Thunderstorm', sunMul:0.26, fogNear:72,  fogFar:420,  overcast:1.0,  rain:1.0,  snow:0,   cloudBoost:1.9, tint:0x3e4a56},
  fog:   {label:'Heavy Fog',    sunMul:0.55, fogNear:38,  fogFar:260,  overcast:0.75, rain:0,    snow:0,   cloudBoost:1.3, tint:0xb8c0be},
  snow:  {label:'Snowfall',     sunMul:0.72, fogNear:95,  fogFar:560,  overcast:0.68, rain:0,    snow:1.0, cloudBoost:1.4, tint:0xd4dce6}
};
var _wRainCount=IS_DESKTOP?1200:(SOFTWARE_GL?260:720);
var _wRainPos=new Float32Array(_wRainCount*6);
var _wRainVel=new Float32Array(_wRainCount);
for(var _ri=0;_ri<_wRainCount;_ri++){
  var _rx=(Math.random()-0.5)*54,_ry=Math.random()*28,_rz=(Math.random()-0.5)*54;
  _wRainPos[_ri*6]=_rx;_wRainPos[_ri*6+1]=_ry;_wRainPos[_ri*6+2]=_rz;
  _wRainPos[_ri*6+3]=_rx+0.14;_wRainPos[_ri*6+4]=_ry+1.65;_wRainPos[_ri*6+5]=_rz+0.09;
  _wRainVel[_ri]=22+Math.random()*13;
}
var _wRainGeo=new THREE.BufferGeometry();
_wRainGeo.setAttribute('position',new THREE.BufferAttribute(_wRainPos,3));
var _wRainMesh=new THREE.LineSegments(_wRainGeo,new THREE.LineBasicMaterial({
  color:0xd8ecff,transparent:true,opacity:0.64,depthWrite:false,blending:THREE.AdditiveBlending
}));
_wRainMesh.frustumCulled=false;_wRainMesh.visible=false;scene.add(_wRainMesh);

/* Mystical night fireflies & bioluminescent spirit motes */
var _ffCount=IS_DESKTOP?180:(SOFTWARE_GL?60:110);
var _ffPos=new Float32Array(_ffCount*3);
var _ffSeed=new Float32Array(_ffCount*3);
for(var _ffi=0;_ffi<_ffCount;_ffi++){
  _ffSeed[_ffi*3]=(Math.random()-0.5)*52;
  _ffSeed[_ffi*3+1]=0.6+Math.random()*4.8;
  _ffSeed[_ffi*3+2]=(Math.random()-0.5)*52;
  _ffPos[_ffi*3]=_ffSeed[_ffi*3];
  _ffPos[_ffi*3+1]=_ffSeed[_ffi*3+1];
  _ffPos[_ffi*3+2]=_ffSeed[_ffi*3+2];
}
var _ffGeo=new THREE.BufferGeometry();
_ffGeo.setAttribute('position',new THREE.BufferAttribute(_ffPos,3));
var _ffTex=canvasTex(64,64,function(g,w,h){
  var gr=g.createRadialGradient(w/2,h/2,1,w/2,h/2,w/2);
  gr.addColorStop(0,'rgba(220,255,240,1.0)');
  gr.addColorStop(0.35,'rgba(110,255,210,0.65)');
  gr.addColorStop(1,'rgba(40,180,160,0.0)');
  g.fillStyle=gr;g.fillRect(0,0,w,h);
});
var _ffMat=new THREE.PointsMaterial({
  map:_ffTex,color:0xa8ffe4,size:0.42,transparent:true,opacity:0,
  depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true
});
var _ffMesh=new THREE.Points(_ffGeo,_ffMat);
_ffMesh.frustumCulled=false;_ffMesh.visible=false;scene.add(_ffMesh);
window.__nightFireflies=_ffMesh;

/* Real 3D branching sky lightning bolt */
var _boltMaxSegs=36;
var _boltPos=new Float32Array(_boltMaxSegs*6);
var _boltGeo=new THREE.BufferGeometry();
_boltGeo.setAttribute('position',new THREE.BufferAttribute(_boltPos,3));
var _boltMat=new THREE.LineBasicMaterial({
  color:0xe8f4ff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending
});
var _boltMesh=new THREE.LineSegments(_boltGeo,_boltMat);
_boltMesh.frustumCulled=false;_boltMesh.visible=false;scene.add(_boltMesh);
function _spawnLightningBolt(){
  var ang=Math.atan2(-Math.sin(camYaw),-Math.cos(camYaw))+(Math.random()-0.5)*1.25;
  var dist=95+Math.random()*130;
  var bx=camera.position.x+Math.sin(ang)*dist;
  var bz=camera.position.z+Math.cos(ang)*dist;
  var topY=camera.position.y+95+Math.random()*35;
  var botY=Math.max(0,typeof heightAt==='function'?heightAt(bx,bz):0);
  var si=0,px=bx,py=topY,pz=bz;
  var steps=18;
  for(var i=0;i<steps&&si<_boltMaxSegs;i++){
    var t=(i+1)/steps;
    var nx=bx+(Math.random()-0.5)*(1-t*0.35)*16;
    var ny=lerp(topY,botY,t);
    var nz=bz+(Math.random()-0.5)*(1-t*0.35)*16;
    _boltPos[si*6]=px;_boltPos[si*6+1]=py;_boltPos[si*6+2]=pz;
    _boltPos[si*6+3]=nx;_boltPos[si*6+4]=ny;_boltPos[si*6+5]=nz;
    si++;
    /* Branch forks off main bolt */
    if(i>3&&i<14&&Math.random()<0.42&&si<_boltMaxSegs-2){
      var fx=nx,fy=ny,fz=nz;
      var dir=(Math.random()<0.5?-1:1)*(4+Math.random()*6);
      for(var b=0;b<2&&si<_boltMaxSegs;b++){
        var fnx=fx+dir+(Math.random()-0.5)*4;
        var fny=fy-6-Math.random()*7;
        var fnz=fz+(Math.random()-0.5)*5;
        _boltPos[si*6]=fx;_boltPos[si*6+1]=fy;_boltPos[si*6+2]=fz;
        _boltPos[si*6+3]=fnx;_boltPos[si*6+4]=fny;_boltPos[si*6+5]=fnz;
        fx=fnx;fy=fny;fz=fnz;si++;
      }
    }
    px=nx;py=ny;pz=nz;
  }
  for(var rem=si;rem<_boltMaxSegs;rem++){
    _boltPos[rem*6]=0;_boltPos[rem*6+1]=-999;_boltPos[rem*6+2]=0;
    _boltPos[rem*6+3]=0;_boltPos[rem*6+4]=-999;_boltPos[rem*6+5]=0;
  }
  _boltGeo.attributes.position.needsUpdate=true;
  weatherState.boltT=0.28;
  _boltMesh.visible=true;
}
window.__triggerLightning=function(){
  weatherState.flash=1.0;
  _spawnLightningBolt();
  if(typeof noiseBurst==='function')setTimeout(function(){noiseBurst(1.4,125,0.16);},220);
};

var _wSnowCount=IS_DESKTOP?900:(SOFTWARE_GL?200:480);
var _wSnowPos=new Float32Array(_wSnowCount*3);
var _wSnowSpd=new Float32Array(_wSnowCount);
for(var _si=0;_si<_wSnowCount;_si++){
  _wSnowPos[_si*3]=(Math.random()-0.5)*56;
  _wSnowPos[_si*3+1]=Math.random()*26;
  _wSnowPos[_si*3+2]=(Math.random()-0.5)*56;
  _wSnowSpd[_si]=1.4+Math.random()*1.8;
}
var _wSnowGeo=new THREE.BufferGeometry();
_wSnowGeo.setAttribute('position',new THREE.BufferAttribute(_wSnowPos,3));
var _wSnowTex=(function(){
  var cv=document.createElement('canvas');cv.width=32;cv.height=32;
  var cx=cv.getContext('2d');
  var rg=cx.createRadialGradient(16,16,1,16,16,15);
  rg.addColorStop(0,'rgba(255,255,255,1)');
  rg.addColorStop(0.45,'rgba(240,248,255,0.85)');
  rg.addColorStop(1,'rgba(240,248,255,0)');
  cx.fillStyle=rg;cx.fillRect(0,0,32,32);
  var tx=new THREE.CanvasTexture(cv);
  return tx;
})();
var _wSnowMesh=new THREE.Points(_wSnowGeo,new THREE.PointsMaterial({
  map:_wSnowTex,color:0xf2f7ff,size:0.28,transparent:true,opacity:0.88,depthWrite:false,alphaTest:0.02
}));
_wSnowMesh.frustumCulled=false;_wSnowMesh.visible=false;scene.add(_wSnowMesh);

window.weatherState=weatherState;
window.setWeather=function(mode){
  var sel=document.getElementById('weatherMode');
  if(!WEATHER_CFG[mode]&&mode!=='auto')mode='clear';
  weatherState.mode=mode;
  if(mode==='auto'){
    weatherState.cycleTimer=24+Math.random()*26;
  }else{
    weatherState.active=mode;
  }
  if(sel&&sel.value!==mode)sel.value=mode;
  var cfg=WEATHER_CFG[weatherState.active];
  if(typeof toast==='function')toast('Weather: '+cfg.label,mode==='auto'?'Randomized weather active':'');
  if(weatherState.active==='storm'){
    weatherState.nextBolt=1.2;
    window.__triggerLightning();
  }
};
function updateWeather(dt){
  if(weatherState.mode==='auto'){
    weatherState.cycleTimer-=dt;
    if(weatherState.cycleTimer<=0){
      weatherState.cycleTimer=24+Math.random()*32;
      var next=_pickRandomWeather(weatherState.active);
      weatherState.active=next;
      if(next==='storm')weatherState.nextBolt=1.5+Math.random()*2.5;
      if(typeof toast==='function')toast('Weather shift',WEATHER_CFG[next].label);
    }
  }
  var cfg=WEATHER_CFG[weatherState.active]||WEATHER_CFG.clear;
  /* Update mystical night fireflies / spirit motes */
  var nightGlow=clamp((1-dayFactor)*1.25-0.12,0,1);
  if(nightGlow>0.04&&typeof P!=='undefined'){
    _ffMesh.visible=true;
    _ffMat.opacity=nightGlow*(0.65+0.25*Math.sin((typeof elapsed!=='undefined'?elapsed:0)*1.6));
    var fT=typeof elapsed!=='undefined'?elapsed:0;
    for(var f0=0;f0<_ffCount;f0++){
      var sx=_ffSeed[f0*3],sy=_ffSeed[f0*3+1],sz=_ffSeed[f0*3+2];
      var wx=P.pos.x+sx+Math.sin(fT*0.42+f0*1.7)*2.2;
      var wz=P.pos.z+sz+Math.cos(fT*0.36+f0*1.3)*2.2;
      var baseY=typeof heightAt==='function'?Math.max(-0.1,heightAt(wx,wz)):0;
      _ffPos[f0*3]=wx;
      _ffPos[f0*3+1]=baseY+sy+Math.sin(fT*1.1+f0*2.1)*0.65;
      _ffPos[f0*3+2]=wz;
    }
    _ffGeo.attributes.position.needsUpdate=true;
  }else if(_ffMesh.visible){
    _ffMesh.visible=false;
  }
  /* apply weather lighting & atmosphere cleanly on top of time-of-day */
  sun.intensity*=cfg.sunMul;
  hemi.intensity*=lerp(1,0.72,cfg.overcast);
  if(cfg.overcast>0.01){
    scene.fog.color.lerp(tmpC.set(cfg.tint),cfg.overcast*0.65);
    if(!sky)scene.background=scene.fog.color;
  }
  if(!SOFTWARE_GL){
    scene.fog.near=Math.min(scene.fog.near,cfg.fogNear);
    scene.fog.far=Math.min(scene.fog.far,cfg.fogFar);
  }
  for(var wci=0;wci<clouds.length;wci++){
    clouds[wci].material.opacity=Math.min(0.92,clouds[wci].material.opacity*cfg.cloudBoost);
  }
  /* thunderstorm lightning bolt + double flash + thunder */
  if(weatherState.active==='storm'){
    weatherState.nextBolt-=dt;
    if(weatherState.nextBolt<=0){
      window.__triggerLightning();
      weatherState.nextBolt=3.8+Math.random()*5.5;
    }
  }
  if(weatherState.boltT>0){
    weatherState.boltT=Math.max(0,weatherState.boltT-dt);
    var flicker=weatherState.boltT>0.18?1.0:(weatherState.boltT>0.11?0.25:0.85);
    _boltMat.opacity=clamp(weatherState.boltT/0.22,0,1)*flicker;
    if(weatherState.boltT<=0)_boltMesh.visible=false;
  }
  if(weatherState.flash>0){
    weatherState.flash=Math.max(0,weatherState.flash-dt*3.4);
    var bolt=weatherState.flash*weatherState.flash;
    sun.intensity+=bolt*4.2;
    hemi.intensity+=bolt*2.0;
    scene.fog.color.lerp(tmpC.set(0xddeeff),bolt*0.62);
  }
  /* 3D rain streaks following camera */
  _wRainMesh.visible=cfg.rain>0;
  if(cfg.rain>0){
    var windX=weatherState.active==='storm'?3.2:0.9;
    var attrR=_wRainGeo.attributes.position,ar=attrR.array;
    var cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
    for(var i=0;i<_wRainCount;i++){
      var idx=i*6;
      ar[idx+1]-=_wRainVel[i]*dt*(0.8+cfg.rain*0.42);
      ar[idx]+=windX*dt;
      if(ar[idx+1]<cy-8||Math.abs(ar[idx]-cx)>28||Math.abs(ar[idx+2]-cz)>28){
        ar[idx]=cx+(Math.random()-0.5)*54;
        ar[idx+1]=cy+14+Math.random()*14;
        ar[idx+2]=cz+(Math.random()-0.5)*54;
      }
      ar[idx+3]=ar[idx]+windX*0.05;
      ar[idx+4]=ar[idx+1]+1.65;
      ar[idx+5]=ar[idx+2];
    }
    attrR.needsUpdate=true;
  }
  /* 3D drifting snowflakes following camera */
  _wSnowMesh.visible=cfg.snow>0;
  if(cfg.snow>0){
    var attrS=_wSnowGeo.attributes.position,as=attrS.array;
    var scx=camera.position.x,scy=camera.position.y,scz=camera.position.z;
    for(var j=0;j<_wSnowCount;j++){
      var jx=j*3;
      as[jx+1]-=_wSnowSpd[j]*dt;
      as[jx]+=Math.sin(elapsed*0.9+j*0.37)*0.7*dt;
      if(as[jx+1]<scy-6||Math.abs(as[jx]-scx)>30||Math.abs(as[jx+2]-scz)>30){
        as[jx]=scx+(Math.random()-0.5)*56;
        as[jx+1]=scy+12+Math.random()*14;
        as[jx+2]=scz+(Math.random()-0.5)*56;
      }
    }
    attrS.needsUpdate=true;
  }
  /* Rain-reactive wet road clearcoat reflections */
  if(weatherState.wetness===undefined)weatherState.wetness=0.34;
  var wetTarget=(weatherState.active==='storm'?1.0:
    weatherState.active==='rain'?0.92:
    weatherState.active==='fog'?0.52:
    weatherState.active==='cloudy'?0.38:0.28);
  weatherState.wetness=lerp(weatherState.wetness,wetTarget,Math.min(1,dt*0.9));
  if(window.__wetRoadMats){
    var w=weatherState.wetness,rm=window.__wetRoadMats;
    if(rm.road){
      rm.road.roughness=lerp(0.82,0.16,w);
      rm.road.clearcoat=lerp(0.22,1.0,w);
      rm.road.clearcoatRoughness=lerp(0.26,0.03,w);
      rm.road.envMapIntensity=lerp(0.45,2.75,w);
    }
    if(rm.puddle){
      rm.puddle.opacity=lerp(0.05,0.58,Math.max(0,(w-0.25)/0.75));
      rm.puddle.roughness=lerp(0.16,0.03,w);
      rm.puddle.envMapIntensity=lerp(1.2,2.85,w);
    }
    if(rm.streets){
      for(var si2=0;si2<rm.streets.length;si2++){
        var sm=rm.streets[si2];
        sm.roughness=lerp(0.80,0.15,w);
        sm.clearcoat=lerp(0.24,1.0,w);
        sm.clearcoatRoughness=lerp(0.24,0.03,w);
        sm.envMapIntensity=lerp(0.50,2.85,w);
      }
    }
  }
  /* Full-screen CSS filter on a WebGL canvas forces an extra GPU/compositor
     pass on Android WebView and caused severe frame drops/freezes. Keep
     it 'none' everywhere — ACES tone mapping + sun/fog grading handle look
     at 0 ms extra cost. */
  if(renderer&&renderer.domElement&&weatherState._lastGrade!=='none'){
    weatherState._lastGrade='none';
    renderer.domElement.style.filter='none';
  }
  if(typeof updateSun._ct==='string'){
    var phEl=$('phase');
    if(phEl)phEl.textContent=phaseText()+(weatherState.active!=='clear'?' · '+cfg.label:'');
  }
}
/* hook updateWeather into updateSun cleanly */
var _origUpdateSun=updateSun;
updateSun=function(){
  _origUpdateSun();
  var now=performance.now();
  var dt=weatherState.lastUpdate?Math.min(0.05,(now-weatherState.lastUpdate)/1000):0.016;
  weatherState.lastUpdate=now;
  updateWeather(dt);
};

