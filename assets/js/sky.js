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
  sun.position.copy(P.pos).addScaledVector(lightDir,195);
  sun.target.position.copy(P.pos);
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
  var camFwd0=camera.getWorldDirection(tmpC2v);
  var sunFacing=Math.max(0,camFwd0.dot(sunDir));
  var exposureTarget=0.62+0.4*dayFactor+dusk*0.04-sunFacing*sunFacing*0.06*dayFactor
    +(1-dayFactor)*0.08;
  exposureState=lerp(exposureState,exposureTarget,0.035);
  renderer.toneMappingExposure=exposureState;
  updateShadowCascade();
  starMat.opacity=(1-dayFactor)*0.95;
  moon.material.opacity=(1-dayFactor)*0.95;
  moon.position.copy(P.pos).addScaledVector(moonDir,1500);
  if(typeof starPoints!=='undefined')starPoints.position.set(P.pos.x,0,P.pos.z);
  if(sky)sky.position.set(P.pos.x,0,P.pos.z);
  moon.lookAt(camera.position);
  /* sun glare: strongest at golden hour, faded when a tree or
     house stands between the camera and the sun */
  var camFwd=camera.getWorldDirection(tmpC2v);
  var facing=camFwd.dot(sunDir);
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
     cool shadow side — the reference look's main light contrast */
  var lampOn=1-sstep(0.1,0.42,sunDir.y);
  lanternLights.forEach(function(l){l.intensity=46*lampOn;});
  MAT.windowLit.emissiveIntensity=2.2*lampOn;
  cityFacadeMats.forEach(function(m){m.emissiveIntensity=1.35*lampOn;});
  MAT.lampGlass.emissiveIntensity=0.2+3.4*lampOn;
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
  clouds.forEach(function(c){c.material.opacity=c.userData.baseOp*(0.14+0.86*dayFactor);});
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

