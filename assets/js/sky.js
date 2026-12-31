/* AETHERIA — Twin Worlds · assets/js/sky.js — sun, sky & atmosphere.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- sun, sky & atmosphere ---------- */
var sunDir=new THREE.Vector3(),moonDir=new THREE.Vector3();
var cDay=new THREE.Color(0xc3c7b4) /* warm pale haze: fog must never tint land blue */,cDusk=new THREE.Color(0xc98f5f),cNight=new THREE.Color(0x0d1622);
var cSunWarm=new THREE.Color(0xffa050),cSunNoon=new THREE.Color(0xfff2dd),cMoon=new THREE.Color(0x9db8dd);
var tmpC=new THREE.Color(),tmpC2=new THREE.Color(),tmpC2v=new THREE.Vector3();
var dayFactor=1;
var goldenFactor=0; /* 0..1 dusk/golden-hour amount, drives grade+mist */
function clockText(){
  var h=Math.floor(timeHours),m=Math.floor((timeHours-h)*60);
  return (h<10?'0':'')+h+':'+(m<10?'0':'')+m;
}
function phaseText(){
  var h=timeHours;
  if(h<5)return'Night';if(h<7)return'Dawn';if(h<11)return'Morning';
  if(h<14)return'Midday';if(h<17.5)return'Afternoon';if(h<19.5)return'Golden hour';
  if(h<21)return'Dusk';return'Night';
}
function updateSun(){
  var a=(timeHours-6)/13*Math.PI;
  sunDir.set(Math.cos(a)*0.88,Math.sin(a)*1.12-0.06,0.44).normalize();
  moonDir.set(-sunDir.x,0.62,-sunDir.z).normalize();
  dayFactor=sstep(-0.1,0.3,sunDir.y);
  var dusk=sstep(0.42,0.05,Math.abs(sunDir.y+0.02))*(sunDir.y>-0.28?1:0);
  goldenFactor=dusk;
  if(sky){
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    sky.material.uniforms.rayleigh.value=lerp(2.2,1.05,dayFactor)+dusk*0.7;
    sky.material.uniforms.turbidity.value=lerp(1.5,1.7,dayFactor);
  }
  var isDay=sunDir.y>-0.04;
  var lightDir=isDay?sunDir:moonDir;
  /* Snap shadow target FIRST, then lock sun.position relative to the
     snapped target so shadow edges never swim as the camera moves. */
  sun.target.position.copy(P.pos);
  updateShadowCascade();
  sun.position.copy(sun.target.position).addScaledVector(lightDir,195);
  sun.target.updateMatrixWorld();
  /* Car Mode: soft overcast — weaker sun, stronger sky ambient,
     grey-blue fog closing in (reference driving-game grade) */
  var overcast=(typeof gameMode!=='undefined'&&gameMode==='car')?1:0;
  if(isDay){
    sun.intensity=2.65*sstep(-0.04,0.24,sunDir.y)*(1-overcast*0.35);
    sun.color.copy(tmpC.copy(cSunWarm).lerp(cSunNoon,sstep(0.02,0.55,sunDir.y)));
    if(overcast)sun.color.lerp(tmpC2.set(0xe8e2d4),0.55);
  }else{
    sun.intensity=0.42;
    sun.color.copy(cMoon);
  }
  hemi.intensity=(0.06+0.52*dayFactor)*(1+overcast*0.5);
  /* daylight fill is desaturated and the ground bounce is warm
     earth, so shadowed land stays neutral brown-green. The old
     saturated blue sky fill (0x7fa8c8 at 0.68) turned every
     shadow into a blue blob. Sky itself stays blue; land doesn't. */
  hemi.color.copy(tmpC.set(0x2c2c30).lerp(tmpC2.set(0xc9c9ba),dayFactor)); /* neutral-warm sky fill: shadowed slopes stay earth, not blue */
  hemi.groundColor.copy(tmpC.set(0x201c16).lerp(tmpC2.set(0x7d6540),dayFactor));
  amb.intensity=0.006+0.02*dayFactor+overcast*0.012;
  scene.fog.color.copy(cNight).lerp(cDay,dayFactor).lerp(cDusk,dusk*0.55);
  if(overcast)scene.fog.color.lerp(tmpC.set(0xa8a894),0.5*dayFactor);
  if(!sky)scene.background=scene.fog.color;
  /* fog is aerial perspective only: the land must stay readable
     near and far in daylight; it closes in a little at dusk/night
     and in Car Mode overcast, never as a wash over the scenery */
  scene.fog.near=SOFTWARE_GL?120:lerp(lerp(lerp(70,340,dayFactor),190,dusk),140,overcast);
  scene.fog.far=SOFTWARE_GL?540:lerp(lerp(lerp(560,1550,dayFactor),980,dusk),760,overcast);
  /* auto exposure: eye adaptation by time of day + looking into sun */
  var camFwd=camera.getWorldDirection(tmpC2v);
  var facing=camFwd.dot(sunDir);
  var sunFacing=Math.max(0,facing);
  var exposureTarget=0.62+0.4*dayFactor+dusk*0.04-sunFacing*sunFacing*0.06*dayFactor
    +(1-dayFactor)*0.08;
  exposureState=lerp(exposureState,exposureTarget,0.035);
  renderer.toneMappingExposure=exposureState;
  starMat.opacity=(1-dayFactor)*0.95;
  moon.material.opacity=(1-dayFactor)*0.95;
  moon.position.copy(P.pos).addScaledVector(moonDir,1500);
  if(typeof starPoints!=='undefined')starPoints.position.set(P.pos.x,0,P.pos.z);
  if(sky)sky.position.set(P.pos.x,0,P.pos.z);
  moon.lookAt(camera.position);
  /* sun glare: strongest at golden hour, faded when a tree or
     house stands between the camera and the sun */
  var lowBoost=sstep(0.55,0.06,sunDir.y);
  var glareAmt=dayFactor*sstep(0.35,0.92,facing)*(0.3+0.7*lowBoost);
  if(glareAmt>0.01)glareAmt*=1-sunOcclusion()*0.94;
  sunGlare.material.opacity=glareAmt*0.07;
  sunCore.material.opacity=glareAmt*0.15;
  sunGlare.position.copy(camera.position).addScaledVector(sunDir,1400);
  sunCore.position.copy(sunGlare.position);
  var coreScale=30+lowBoost*20;
  sunCore.scale.set(coreScale,coreScale,1);
  sunGlare.material.color.copy(tmpC.copy(cSunWarm).lerp(tmpC2.set(0xfff6dd),
    sstep(0.03,0.5,sunDir.y)));
  /* lanterns come on during golden hour, warm pools against the
     cool shadow side — dirty-checked to avoid per-frame uniform churn */
  var lampOn=1-sstep(0.1,0.42,sunDir.y);
  if(updateSun._lamp===undefined||Math.abs(lampOn-updateSun._lamp)>0.005){
    updateSun._lamp=lampOn;
    var lVis=lampOn>0.02,lInt=46*lampOn;
    for(var li=0;li<lanternLights.length;li++){
      lanternLights[li].intensity=lInt;
      lanternLights[li].visible=lVis;
    }
    MAT.windowLit.emissiveIntensity=2.2*lampOn;
    var cfInt=0.24+1.25*lampOn;
    for(var fi=0;fi<cityFacadeMats.length;fi++){
      cityFacadeMats[fi].emissiveIntensity=cfInt;
    }
    MAT.lampGlass.emissiveIntensity=0.2+3.4*lampOn;
  }
  if('environmentIntensity' in scene)
    scene.environmentIntensity=lerp(0.24,0.46,dayFactor);
  /* reflective water shader follows sun, sky and fog */
  if(typeof waterUniforms!=='undefined'){
    waterUniforms.uSunDir.value.copy(isDay?sunDir:moonDir);
    waterUniforms.uSunColor.value.copy(sun.color);
    waterUniforms.uDay.value=dayFactor;
    waterUniforms.uSkyHorizon.value.copy(scene.fog.color)
      .lerp(tmpC.set(0xd8e6e4),0.45*dayFactor);
    waterUniforms.uSkyZenith.value.copy(tmpC.set(0x101c2a))
      .lerp(tmpC2.set(0x5f93b8),dayFactor)
      .lerp(tmpC.set(0xd98a52),dusk*0.45);
    waterUniforms.uFogColor.value.copy(scene.fog.color);
    waterUniforms.uFogNear.value=scene.fog.near;
    waterUniforms.uFogFar.value=scene.fog.far;
  }
  var clMul=0.14+0.86*dayFactor;
  for(var ci=0;ci<clouds.length;ci++){
    clouds[ci].material.opacity=clouds[ci].userData.baseOp*clMul;
  }
  if(bloomPass)bloomPass.strength=0.03+0.1*(1-dayFactor)+dusk*0.04+overcast*0.05;
  /* DOM writes only when the displayed minute changes */
  var ct=clockText();
  if(ct!==updateSun._ct){
    updateSun._ct=ct;
    $('clock').firstChild.textContent=ct;
    $('phase').textContent=phaseText();
  }
}
clouds.forEach(function(c){c.userData.baseOp=c.material.opacity;});

/* ---------- dynamic weather system ---------- */
var weatherState={
  mode:'auto',        /* 'auto' | 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' */
  active:'clear',
  cycleTimer:32,
  flash:0,
  boltT:0,
  nextBolt:4.5,
  lastUpdate:0
};
var WEATHER_LIST=['clear','rain','storm','cloudy','fog','snow'];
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
var _wSnowMesh=new THREE.Points(_wSnowGeo,new THREE.PointsMaterial({
  color:0xf2f7ff,size:0.22,transparent:true,opacity:0.82,depthWrite:false
}));
_wSnowMesh.frustumCulled=false;_wSnowMesh.visible=false;scene.add(_wSnowMesh);

window.weatherState=weatherState;
window.setWeather=function(mode){
  var sel=document.getElementById('weatherMode');
  if(!WEATHER_CFG[mode]&&mode!=='auto')mode='clear';
  weatherState.mode=mode;
  if(mode==='auto'){
    weatherState.cycleTimer=32;
  }else{
    weatherState.active=mode;
  }
  if(sel&&sel.value!==mode)sel.value=mode;
  var cfg=WEATHER_CFG[weatherState.active];
  if(typeof toast==='function')toast('Weather: '+cfg.label,mode==='auto'?'Auto cycling enabled':'');
  if(weatherState.active==='storm'){
    weatherState.nextBolt=1.2;
    window.__triggerLightning();
  }
};
function updateWeather(dt){
  if(weatherState.mode==='auto'){
    weatherState.cycleTimer-=dt;
    if(weatherState.cycleTimer<=0){
      weatherState.cycleTimer=32+Math.random()*22;
      var next=WEATHER_LIST[Math.floor(Math.random()*WEATHER_LIST.length)];
      if(next===weatherState.active)next=WEATHER_LIST[(WEATHER_LIST.indexOf(next)+1)%WEATHER_LIST.length];
      weatherState.active=next;
      if(next==='storm')weatherState.nextBolt=1.5;
      if(typeof toast==='function')toast('Weather shift',WEATHER_CFG[next].label);
    }
  }
  var cfg=WEATHER_CFG[weatherState.active]||WEATHER_CFG.clear;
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
      rm.puddle.opacity=lerp(0.32,0.74,w);
      rm.puddle.roughness=lerp(0.12,0.03,w);
      rm.puddle.envMapIntensity=lerp(1.75,2.95,w);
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
  /* Hardware-composited cinematic color grading (works at 0ms GPU cost
     on Android WebView where HDR EffectComposer is bypassed) */
  if(renderer&&renderer.domElement){
    var wa=weatherState.active;
    var gKey=wa+'_'+(goldenFactor>0.35?'g':dayFactor<0.25?'n':'d');
    if(weatherState._lastGrade!==gKey){
      weatherState._lastGrade=gKey;
      var gf='contrast(1.06) saturate(1.08)';
      if(wa==='storm')gf='contrast(1.14) saturate(0.76) brightness(0.92)';
      else if(wa==='rain')gf='contrast(1.09) saturate(0.84) brightness(0.96)';
      else if(wa==='fog')gf='contrast(0.95) saturate(0.82) brightness(1.04)';
      else if(wa==='snow')gf='contrast(1.05) saturate(0.90) brightness(1.06)';
      else if(wa==='cloudy')gf='contrast(1.04) saturate(0.94)';
      else if(goldenFactor>0.35)gf='contrast(1.08) saturate(1.18) sepia(0.14)';
      else if(dayFactor<0.25)gf='contrast(1.10) saturate(0.92) brightness(0.94)';
      renderer.domElement.style.filter=IS_DESKTOP?'none':gf;
    }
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

