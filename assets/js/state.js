/* AETHERIA — Twin Worlds · assets/js/state.js — game state, HUD, input.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- game state & HUD ---------- */
var $=function(id){return document.getElementById(id);};
var P={
  pos:new THREE.Vector3(0,heightAt(0,58),58),vel:new THREE.Vector3(),
  vy:0,grounded:true,facing:Math.PI,phase:0,speedNow:0,
  stamina:100,hp:100,gold:0,found:0,inWater:false
};
var camYaw=0,camPitch=0.29,camDist=6.4,firstPerson=false;
var started=false,autoWalk=false,runToggle=false,timeHours=17.55; /* RDR2 golden-hour default: low amber sun, long crisp opposite shadows, misty shafts */
var keys={},joyVec={x:0,y:0},jumpQueued=false;
var gpVec={x:0,y:0},gpButtons={},gpShift=false;
function pollGamepad(){
  gpVec.x=0;gpVec.y=0;
  try{
    var pads=navigator.getGamepads?navigator.getGamepads():[];
    var gp=null;
    for(var i=0;i<pads.length;i++)if(pads[i]&&pads[i].connected){gp=pads[i];break;}
    if(!gp)return;
    var dz=function(v){return Math.abs(v)<0.14?0:v;};
    gpVec.x=dz(gp.axes[0]||0);gpVec.y=-dz(gp.axes[1]||0);
    camYaw-=dz(gp.axes[2]||0)*0.045;
    camPitch=clamp(camPitch+dz(gp.axes[3]||0)*0.03,-0.12,1.25);
    var rt=gp.buttons[7]?gp.buttons[7].value:0;
    var lt=gp.buttons[6]?gp.buttons[6].value:0;
    if(driving)gpVec.y=rt-lt;
    function edge(idx,fn){
      var down=!!(gp.buttons[idx]&&gp.buttons[idx].pressed);
      if(down&&!gpButtons[idx])fn();
      gpButtons[idx]=down;
    }
    edge(0,function(){jumpQueued=true;});
    edge(1,function(){if(skydiving)jumpQueued=true;else talk();});
    edge(2,function(){openSwitchWheel();});
    edge(3,function(){toggleCamera();});
    gpShift=!!(gp.buttons[5]&&gp.buttons[5].pressed);
  }catch(e){}
}
var objOverrideUntil=0,toastTimer=null,boundToastAt=0;
var elapsed=0;

function setObjective(text,sub,holdSec){
  $('objText').textContent=text;
  if(sub)$('objSub').textContent=sub;
  if(holdSec)objOverrideUntil=elapsed+holdSec;
}
function objectiveLine(){
  var left=nuggets.filter(function(n){return !n.taken;});
  if(!left.length)return 'Every nugget recovered. The valley is yours, legend.';
  return 'Recover the gold nuggets — nearest glints near '+left[0].label+'.';
}
function refreshObjective(){
  if(gameMode!=='open')return;
  if(elapsed<objOverrideUntil)return;
  setObjective(objectiveLine(),'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length);
}
var __weatherToastTimer=null;
function toast(big,small){
  var bb=document.getElementById('bossBar');
  var bossOn=!!(bb&&bb.style.display==='block');
  document.body.classList.toggle('boss-bar-on',bossOn);
  if(bossOn&&/^Weather shift$/i.test(String(big||''))){
    clearTimeout(__weatherToastTimer);
    __weatherToastTimer=setTimeout(function(){toast(big,small);},5000);
    return;
  }
  $('toastBig').textContent=big;$('toastSmall').textContent=small||'';
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){$('toast').classList.remove('show');},3400);
}
var subtitleTimer=null,activeSpeaker=null;
function showSubtitle(name,text,seconds){
  var box=$('subtitle');if(!box)return;
  var clean=String(text||'').replace(/^[^:]{1,24}:\s*/,'').replace(/^"|"$/g,'');
  $('subtitleName').textContent=name||'';
  $('subtitleText').textContent=clean;
  box.classList.add('show');
  clearTimeout(subtitleTimer);
  var words=clean.split(/\s+/).filter(Boolean).length;
  var dur=seconds||clamp(2.4+words*0.34,3.2,9);
  subtitleTimer=setTimeout(hideSubtitle,dur*1000);
  return dur;
}
function hideSubtitle(){
  var box=$('subtitle');if(box)box.classList.remove('show');
  if(activeSpeaker){activeSpeaker.talkUntil=0;activeSpeaker=null;}
}
window.showSubtitle=showSubtitle;window.hideSubtitle=hideSubtitle;
function nearestNugget(){
  var best=null,bd=1e12;
  nuggets.forEach(function(n){
    if(n.taken)return;
    var d=(n.x-P.pos.x)*(n.x-P.pos.x)+(n.z-P.pos.z)*(n.z-P.pos.z);
    if(d<bd){bd=d;best=n;}
  });
  return best;
}
function resetGame(full){
  gameMode='open';transitioning=null;skydiving=false;chuteOut=false;
  activeChar='west';charSwitch=null;
  keys={};joyVec.x=0;joyVec.y=0;jumpQueued=false;autoWalk=false;runToggle=false;
  if(typeof combat!=='undefined'){
    combat.drawn=false;combat.attack=0;combat.blocking=false;
    combat.lockOn=false;combat.dodge=0;combat.comboCount=0;
  }
  if(typeof boss!=='undefined'&&full){
    boss.hp=boss.maxHp;boss.phase=1;boss.state='sleep';boss.t=0;
    boss.defeated=false;boss.x=ARENA.x;boss.z=ARENA.z-8;boss.ry=0;
    if(bossGroup){bossGroup.rotation.x=0;
      bossGroup.position.set(boss.x,heightAt(boss.x,boss.z),boss.z);}
    if(typeof updateBossHUD==='function')updateBossHUD();
  }
  hideSubtitle();
  var pf=$('portalFade');if(pf)pf.style.opacity='0';
  var sw=$('switchWheel');if(sw)sw.style.display='none';
  if(window.AETHERIA_AUDIO&&started)
    window.AETHERIA_AUDIO.setState('frontier',{manual:true,holdMs:1200});
  if(typeof chuteGroup!=='undefined')chuteGroup.visible=false;
  if(typeof setModeButtons==='function')setModeButtons();
  riding=false;driving=false;
  window.__activeDrivenCar=null;window.__primaryCarState=null;
  carState.x=4.8;carState.z=50.2;carState.ry=-2.48;carState.speed=0;carState.steer=0;
  var __sp=document.getElementById('speedo');if(__sp)__sp.style.display='none';
  horseState.x=-9.2;horseState.z=52.8;horseState.ry=0.65;horseState.speed=0;
  if(typeof horseCtrl!=='undefined'){horseCtrl.speed=0;horseCtrl.gait='idle';horseCtrl.turn=0;horseCtrl.headTurn=0;}
  if(window.__syncDynamicColliders)window.__syncDynamicColliders();
  P.pos.set(0,heightAt(0,58),58);P.vel.set(0,0,0);P.vy=0;
  P.facing=Math.PI;camYaw=0;camPitch=0.29;camDist=6.4;P.stamina=100;P.hp=100;
  if(window.__assertSpawnNoOverlap)window.__assertSpawnNoOverlap();
  if(full){
    P.gold=0;P.found=0;timeHours=17.55;
    nuggets.forEach(function(n){n.taken=false;n.g.visible=true;});
    landmarks.forEach(function(l){l.found=false;});
    $('win').style.display='none';
  }
  refreshObjective();
}
function enterCar(){
    driving=true;
    var ac=window.__activeDrivenCar;
    P.pos.x=carState.x;P.pos.z=carState.z;
    P.pos.y=groundAt(P.pos.x,P.pos.z);
    P.facing=carState.ry;P.vel.set(0,0,0);
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    camDist=Math.max(camDist,10.5);
    camYaw=P.facing+Math.PI;
    $('speedo').style.display='block';
    var cTitle=(ac&&ac.spec&&ac.spec.name)||'Aetheria GT';
    toast(cTitle,'W/S drive · A/D steer · Shift boost · Space handbrake · E exit');
    setObjective('Drive the valley roads. Recover the gold nuggets — nearest glints near '+
      (nearestNugget()?nearestNugget().label:'the trail')+'.',
      'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,6);
    if(AC&&!window.__engineOsc){
      window.__engineOsc=AC.createOscillator();
      window.__engineOsc.type='sawtooth';
      var ef=AC.createBiquadFilter();ef.type='lowpass';ef.frequency.value=420;
      window.__engineGain=AC.createGain();window.__engineGain.gain.value=0;
      window.__engineOsc.connect(ef);ef.connect(window.__engineGain);
      window.__engineGain.connect(masterGain);
      window.__engineOsc.start();
    }
    noiseBurst(0.3,180,0.09);tone(98,0.6,0.07,'sawtooth');
}
function talk(){
  if(driving){
    driving=false;
    var ac=window.__activeDrivenCar;
    var exX=P.pos.x,exZ=P.pos.z,exRy=P.facing;
    var carName=(ac&&ac.spec&&ac.spec.name)||'Aetheria GT';
    if(ac&&ac.kind&&ac.kind!=='primary'&&ac.ref){
      ac.ref.x=exX;ac.ref.z=exZ;ac.ref.ry=exRy;
      if(ac.ref.col){ac.ref.col.x=exX;ac.ref.col.z=exZ;ac.ref.col.rot=exRy;ac.ref.col.active=true;}
      if(window.__primaryCarState){
        carState.x=window.__primaryCarState.x;
        carState.z=window.__primaryCarState.z;
        carState.ry=window.__primaryCarState.ry;
      }
      carState.speed=0;carState.steer=0;
      window.__activeDrivenCar=null;window.__primaryCarState=null;
    }else{
      carState.x=exX;carState.z=exZ;carState.ry=exRy;carState.speed=0;
      window.__activeDrivenCar=null;window.__primaryCarState=null;
    }
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    var ex=window.__findSafeExit?window.__findSafeExit(exX,exZ,exRy,2.05)
      :{x:exX+Math.cos(exRy)*2.05,z:exZ-Math.sin(exRy)*2.05};
    P.pos.x=ex.x;P.pos.z=ex.z;
    P.pos.y=groundAt(P.pos.x,P.pos.z);
    P.vel.set(0,0,0);
    if(window.__setGrassHeroPad)window.__setGrassHeroPad(exX,exZ);
    $('speedo').style.display='none';
    if(window.__engineGain)window.__engineGain.gain.value=0;
    if(typeof animPlay==='function')animPlay('interact-carExit',0.95,0.6);
    toast(carName,'Parked. Press E beside it to drive again');
    noiseBurst(0.12,500,0.05);
    return;
  }
  if(!riding&&Math.hypot(carState.x-P.pos.x,carState.z-P.pos.z)<3.9){
    window.__activeDrivenCar={kind:'primary',g:carGroup,wheels:carWheels,steerWheels:carSteerWheels,spec:window.__carSpec};
    window.__primaryCarState=null;
    if(typeof animPlay==='function')animPlay('interact-carEnter',0.95,0.55);
    if(typeof ANIM!=='undefined')ANIM.pendingDrive=0.42;
    else enterCar();
    return;
  }
  /* Drive parked world fleet cars DIRECTLY — zero model swap! */
  if(!riding&&window.__parkedCars){
    for(var pci=0;pci<window.__parkedCars.length;pci++){
      var pc=window.__parkedCars[pci];
      if(pc.m&&Math.hypot(pc.x-P.pos.x,pc.z-P.pos.z)<4.2){
        pc.m.visible=true;
        window.__primaryCarState={x:carState.x,z:carState.z,ry:carState.ry};
        window.__activeDrivenCar={
          kind:'parked',ref:pc,g:pc.m,
          wheels:pc.wheels||[],steerWheels:pc.steerWheels||[],
          spec:(typeof VEHICLE_SPECS!=='undefined'&&VEHICLE_SPECS[pc.k])||{name:'Parked '+pc.k.toUpperCase(),maxSpeed:36,torque:15.2,offroad:0.72,drift:0.28,lift:0.035}
        };
        carState.x=pc.x;carState.z=pc.z;carState.ry=pc.ry;carState.speed=0;carState.steer=0;
        if(pc.col)pc.col.active=false;
        if(window.__syncDynamicColliders)window.__syncDynamicColliders();
        if(typeof animPlay==='function')animPlay('interact-carEnter',0.95,0.55);
        if(typeof ANIM!=='undefined')ANIM.pendingDrive=0.42;
        else enterCar();
        return;
      }
    }
  }
  /* Steal any Neon City traffic car DIRECTLY — zero model swap, stays parked where exited! */
  if(!riding&&window.__cityTraffic&&window.__cityTraffic.length){
    var bestTC=null,bestTCD=4.9;
    for(var tci=0;tci<window.__cityTraffic.length;tci++){
      var tc=window.__cityTraffic[tci];
      if(!tc.active)continue;
      var tcd=Math.hypot(tc.x-P.pos.x,tc.z-P.pos.z);
      if(tcd<bestTCD){bestTCD=tcd;bestTC=tc;}
    }
    if(bestTC&&bestTC.c&&bestTC.c.g){
      window.__primaryCarState={x:carState.x,z:carState.z,ry:carState.ry};
      bestTC.stolen=true;bestTC.active=true;bestTC.respawnT=0;
      if(bestTC.col)bestTC.col.active=false;
      bestTC.c.g.visible=true;
      window.__activeDrivenCar={
        kind:'traffic',ref:bestTC,g:bestTC.c.g,
        wheels:bestTC.c.wheels||[],steerWheels:[],
        spec:{name:'City '+(bestTC.k||'GT').toUpperCase(),maxSpeed:38,torque:15.5,offroad:0.72,drift:0.30,lift:0}
      };
      carState.x=bestTC.x;carState.z=bestTC.z;carState.ry=bestTC.ry;carState.speed=0;carState.steer=0;
      if(window.__syncDynamicColliders)window.__syncDynamicColliders();
      toast('Car Entered!','Driving this '+bestTC.k.toUpperCase()+' directly · E to park');
      if(typeof noiseBurst==='function')noiseBurst(0.22,360,0.08);
      if(typeof animPlay==='function')animPlay('interact-carEnter',0.95,0.55);
      if(typeof ANIM!=='undefined')ANIM.pendingDrive=0.35;
      else enterCar();
      return;
    }
  }
  /* Interact with enterable city building stations (Wardrobe / Phone / Cafe) */
  if(!riding&&window.__cityStations&&window.__cityStations.length){
    for(var sti=0;sti<window.__cityStations.length;sti++){
      var st=window.__cityStations[sti];
      if(Math.hypot(st.x-P.pos.x,st.z-P.pos.z)<3.6){
        if(st.kind==='wardrobe'&&window.openWardrobe){
          window.openWardrobe();return;
        }else if(st.kind==='phone'){
          window.__cityPhoneUnlocked=true;
          if(window.toggleCityPhone)window.toggleCityPhone();
          toast('Nexus Phones','City Phone unlocked! Press P anytime.');
          return;
        }else if(st.kind==='cafe'){
          P.hp=100;P.stamina=100;
          spawnBurst(P.pos.x,P.pos.y+1.2,P.pos.z,14,0.6,1.4,0xffcb7a);
          toast('Sunset Cafe','Fresh espresso! HP & Stamina restored.');
          if(typeof showSubtitle==='function')showSubtitle('Barista','One Sunset roast — keep your head up out there!',3.4);
          return;
        }
      }
    }
  }
  /* Manually swing open a nearby city building door on E */
  if(!riding&&window.__cityDoors&&window.__cityDoors.length){
    for(var dri=0;dri<window.__cityDoors.length;dri++){
      var dr=window.__cityDoors[dri];
      if(Math.hypot(dr.x-P.pos.x,dr.z-P.pos.z)<4.0){
        dr.manualHold=4.5;
        toast(dr.title,'Door open — walk right inside!');
        tone(340,0.16,0.035,'triangle');
        return;
      }
    }
  }
  if(riding){
    riding=false;
    horseState.x=P.pos.x;horseState.z=P.pos.z;horseState.ry=P.facing;
    if(typeof horseCtrl!=='undefined')horseCtrl.speed=0;
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    $('speedo').style.display='none';
    var saddlePos=P.pos.clone();
    var hx=window.__findSafeExit?window.__findSafeExit(P.pos.x,P.pos.z,P.facing,1.75)
      :{x:P.pos.x+Math.cos(P.facing)*1.75,z:P.pos.z-Math.sin(P.facing)*1.75};
    P.pos.x=hx.x;P.pos.z=hx.z;
    P.pos.y=groundAt(P.pos.x,P.pos.z);
    P.vel.set(0,0,0);
    if(typeof deformRigs!=='undefined'&&deformRigs.wade)
      mountAnim={t:0,dir:-1,from:new THREE.Vector3(P.pos.x,P.pos.y,P.pos.z),
        saddle:saddlePos,fromRy:P.facing};
    if(typeof animPlay==='function')animPlay('interact-dismountL',0.9,0.7);
    toast('Ember','She will wait here for you');
    noiseBurst(0.16,300,0.06);
    return;
  }
  if(Math.hypot(horseState.x-P.pos.x,horseState.z-P.pos.z)<3.4){
    if(!window.__realHorse){
      toast('Ember','She is still on her way — one moment');
      return;
    }
    var mountFrom=P.pos.clone(),mountFromRy=P.facing;
    riding=true;
    P.pos.x=horseState.x;P.pos.z=horseState.z;
    P.pos.y=groundAt(P.pos.x,P.pos.z);
    P.facing=horseState.ry;P.vel.set(0,0,0);
    if(typeof horseCtrl!=='undefined'){horseCtrl.speed=0;horseCtrl.gait='idle';}
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    camDist=Math.max(camDist,9.2);
    camYaw=P.facing+Math.PI;
    $('speedo').style.display='block';
    if(typeof deformRigs!=='undefined'&&deformRigs.wade)
      mountAnim={t:0,dir:1,from:mountFrom,fromRy:mountFromRy};
    if(typeof animPlay==='function')animPlay('interact-mountL',0.9,0.7);
    toast('Ember','W trot · Shift gallop · A/D turn · S stop/back · Space leap · E dismount');
    noiseBurst(0.18,520,0.04);
    setObjective('Ride Ember across the valley. Recover the gold nuggets — nearest glints near '+
      (nearestNugget()?nearestNugget().label:'the trail')+'.',
      'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,6);
    tone(392,0.3,0.05,'triangle');tone(587,0.42,0.045,'triangle',0.13);
    spawnBurst(P.pos.x,P.pos.y+0.15,P.pos.z,10,0.8,0.9,0xd8c49a);
    return;
  }
  if(window.__nearestNPC20&&window.__interactNPC20){
    var n20=window.__nearestNPC20(4.4);
    if(n20){
      window.__interactNPC20(n20);
      setObjective('Talking with '+n20.name+' ('+n20.role+').',
        'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,8);
      return;
    }
  }
  var best=null,bd=1e9;
  npcs.forEach(function(n){
    var d=Math.hypot(n.x-P.pos.x,n.z-P.pos.z);
    if(d<bd){bd=d;best=n;}
  });
  var cf=window.__campfire;
  if(best&&bd<4.6){
    best.wave=2.6;
    if(typeof animPlay==='function')animPlay('interact-talk',0.85);
    best.ry=Math.atan2(P.pos.x-best.x,P.pos.z-best.z);
    activeSpeaker=best;
    best.talkText=best.line;
    best.talkUntil=elapsed+showSubtitle(best.name,best.line);
    setObjective('Talking with '+best.name+'. Press E near Ember, the GT, townsfolk or the campfire.',
      'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,8);
    tone(520,0.18,0.05,'triangle');tone(660,0.22,0.045,'triangle',0.12);
  }else if(Math.hypot(cf.x-P.pos.x,cf.z-P.pos.z)<3.4){
    P.hp=100;P.stamina=100;
    if(typeof animPlay==='function')animPlay('interact-restFire',0.95,1.7);
    setObjective('You rest by the campfire. Health and stamina restored.','Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,5);
    spawnBurst(cf.x,cf.y+0.6,cf.z,16,0.5,1.6,0xffa63e);
    tone(392,0.5,0.05,'sine');tone(587,0.6,0.04,'sine',0.15);
  }else{
    setObjective('Nothing to use here. Ember, townsfolk and the campfire respond to Ride / Use.','Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,4);
  }
}

/* compass strip */
(function compass(){
  var names=['N','NE','E','SE','S','SW','W','NW'];
  var html='';
  for(var rep=0;rep<3;rep++)for(var i=0;i<8;i++){
    html+='<span style="display:inline-block;width:90px;text-align:center">'+
      (i%2===0?'<b>'+names[i]+'</b>':names[i])+'</span>';
  }
  $('compassStrip').innerHTML=html;
})();

/* ---------- input ---------- */
function startGame(){
  if(started)return;
  /* Play always opens once the world modules are in. Exact Wade
     normally verified by now; if he is still loading/failed, the
     labelled temporary stand-in plays and exact Wade swaps in
     when his background retry verifies. Never a Try-again
     dead-end. */
  if(!window.__modulesReady)return;
  if(window.__heroesPending&&window.__releasePlayFallback)
    window.__releasePlayFallback('play pressed');
  started=true;
  var _sEl=$('start');
  if(_sEl){
    _sEl.classList.add('fade-out');
    setTimeout(function(){if(_sEl&&started)_sEl.style.display='none';},760);
  }
  document.body.classList.remove('prestart');
  if(window.__syncDynamicColliders)window.__syncDynamicColliders();
  if(window.__assertSpawnNoOverlap)window.__assertSpawnNoOverlap();
  initAudio();
  /* Do NOT call synchronous renderer.compile(scene, camera) here: on laptops
     (ANGLE/D3D11) compiling every shader in the entire 2.56km scene in one
     blocking call freezes the tab for ~10s right after clicking Play. Visible
     shaders are already compiled during the loading screen, and off-screen
     materials compile lazily as you approach them. */
  setTimeout(function(){
    if(window.AETHERIA_WATER&&window.AETHERIA_WATER.ensureParticles)
      window.AETHERIA_WATER.ensureParticles('play');
  },220);
  if(window.AETHERIA_AUDIO){
    window.AETHERIA_AUDIO.setState('menu',{fade:0.15});
    window.AETHERIA_AUDIO.setState('frontier',{manual:true,holdMs:1800});
  }
  if(window.__wadeFallback)
    toast('Wade','Temporary stand-in — real Wade still loading');
  showSubtitle('Wade','Eight nuggets, two worlds. Ember first — then the gold.',4.2);
  toast('Aetheria','Ember waits by the campfire — press E to ride');
  refreshObjective();
}
$('enterBtn').addEventListener('click',startGame);
(function carPanelControls(){
  var btn=$('carPanelsBtn'),paint=$('carPaint'),dust=$('carDust');
  if(btn)btn.addEventListener('click',function(){
    window.__carDoorsOpen=!window.__carDoorsOpen;
    window.__carHoodOpen=window.__carDoorsOpen;
    toast('Aetheria GT',window.__carDoorsOpen?
      'Doors + hood open — hinge pivots, panel gaps':'Panels closed');
  });
  if(paint)paint.addEventListener('change',function(){
    if(window.AETHERIA_GT)window.AETHERIA_GT.setPaint(paint.value);
  });
  if(dust)dust.addEventListener('input',function(){
    if(window.AETHERIA_GT){
      window.AETHERIA_GT.setDust(parseFloat(dust.value));
      window.AETHERIA_GT.setWear(parseFloat(dust.value)*0.6);
    }
  });
})();
if($('modeOpen'))$('modeOpen').addEventListener('click',function(){startModeTransition('open');});
if($('modeCar'))$('modeCar').addEventListener('click',function(){startModeTransition('car');});
if($('modeSky'))$('modeSky').addEventListener('click',function(){startModeTransition('sky');});
$('switchBtn').addEventListener('click',function(){openSwitchWheel();});
(function wireMenu(){
  var mb=$('menuBtn'),tb=$('toolbar');
  if(!mb||!tb)return;
  function setOpen(open){
    tb.classList.toggle('open',open);
    mb.setAttribute('aria-expanded',open?'true':'false');
    mb.textContent=open?'×':'☰';
  }
  mb.addEventListener('pointerdown',function(e){e.stopPropagation();});
  tb.addEventListener('pointerdown',function(e){e.stopPropagation();});
  mb.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    setOpen(!tb.classList.contains('open'));
  });
  document.addEventListener('pointerdown',function(e){
    if(tb.classList.contains('open')&&!tb.contains(e.target)&&e.target!==mb)setOpen(false);
  });
  document.addEventListener('keydown',function(e){
    if(e.code==='Escape'&&tb.classList.contains('open'))setOpen(false);
  });
  var fb=$('liveFpsBtn'),badge=$('fpsBadge');
  var fpsOn=false;
  try{fpsOn=localStorage.getItem('aetheria_live_fps')==='1';}catch(err){}
  function applyFps(on){
    fpsOn=!!on;window.__liveFpsOn=fpsOn;
    if(badge){
      badge.classList.toggle('on',fpsOn);
      if(fpsOn&&!badge.textContent)badge.textContent=(typeof __perf!=='undefined'&&__perf.fps)?(__perf.fps+' FPS · '+(__perf.ms||0).toFixed(0)+'ms'):'FPS …';
    }
    if(fb){fb.textContent='Live FPS: '+(fpsOn?'ON':'OFF');fb.classList.toggle('on',fpsOn);}
    try{localStorage.setItem('aetheria_live_fps',fpsOn?'1':'0');}catch(err){}
  }
  applyFps(fpsOn);
  if(fb)fb.addEventListener('click',function(){applyFps(!fpsOn);});
  if(badge)badge.addEventListener('click',function(e){
    e.stopPropagation();
    if(typeof window.__togglePerfOverlay==='function')window.__togglePerfOverlay();
  });
})();
$('charWest').addEventListener('click',function(){switchCharacter('west');});
$('charCity').addEventListener('click',function(){switchCharacter('city');});
$('switchWheel').addEventListener('click',function(e){
  if(e.target===this)closeSwitchWheel();
});
/* GTA V / RDR2 Weapon Wheel handlers */
document.querySelectorAll('.wwSlot').forEach(function(btn){
  btn.addEventListener('click',function(e){
    e.stopPropagation();
    if(typeof window.setWeaponMode==='function')window.setWeaponMode(btn.dataset.w);
    if(typeof window.toggleWeaponWheel==='function')window.toggleWeaponWheel(false);
  });
});
if($('weaponWheel'))$('weaponWheel').addEventListener('click',function(e){
  if(e.target===this||e.target.closest('#wwCenter'))
    if(typeof window.toggleWeaponWheel==='function')window.toggleWeaponWheel(false);
});
window.addEventListener('keydown',function(e){
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].indexOf(e.code)>=0)e.preventDefault();
  if(!started){startGame();}
  keys[e.code]=true;
  if(e.code==='Space'&&!e.repeat)jumpQueued=true;
  if(e.code==='KeyE'&&!e.repeat){if(skydiving)jumpQueued=true;else talk();}
  if(e.code==='Digit1'&&!e.repeat&&typeof window.setWeaponMode==='function')window.setWeaponMode('unarmed');
  if(e.code==='Digit2'&&!e.repeat&&typeof window.setWeaponMode==='function')window.setWeaponMode('sword');
  if(e.code==='Digit3'&&!e.repeat&&typeof window.setWeaponMode==='function')window.setWeaponMode('pistol');
  if(e.code==='Digit4'&&!e.repeat&&typeof window.setWeaponMode==='function')window.setWeaponMode('shotgun');
  if(e.code==='Digit5'&&!e.repeat&&typeof window.setWeaponMode==='function')window.setWeaponMode('rifle');
  if(e.code==='Digit6'&&!e.repeat&&typeof window.setWeaponMode==='function')window.setWeaponMode('sniper');
  if(e.code==='KeyV'&&!e.repeat){
    if($('switchWheel').style.display==='flex')closeSwitchWheel();
    else openSwitchWheel();
  }
  if(e.code==='KeyC'&&!e.repeat)toggleCamera();
  if(e.code==='KeyT'&&!e.repeat){timeHours=(timeHours+2)%24;toast(clockText(),'Time moves on');}
  if(e.code==='KeyH'&&!e.repeat){
    if(driving&&typeof window.honkCarHorn==='function')window.honkCarHorn();
    else toggleMinimalHUD();
  }
  if(e.code==='KeyM'&&!e.repeat)toggleSound();
  if(e.code==='KeyG'&&!e.repeat&&!riding&&!driving&&typeof animEmote==='function')
    animEmote(e.shiftKey?-1:1);
  if(e.code==='Backquote'&&!e.repeat&&typeof animToggleDebug==='function')
    animToggleDebug();
  if(e.code==='Comma'&&!e.repeat&&typeof animPreviewStep==='function')
    e.shiftKey?animPreviewCategory(-1):animPreviewStep(-1);
  if(e.code==='Period'&&!e.repeat&&typeof animPreviewStep==='function')
    e.shiftKey?animPreviewCategory(1):animPreviewStep(1);
  if(e.code==='KeyU'&&!e.repeat)startAttack('thrust');
  if(e.code==='KeyI'&&!e.repeat)startAttack('uppercut');
  if(e.code==='KeyR'&&!e.repeat){
    if(combat.drawn&&window.weaponMode&&window.weaponMode!=='sword'&&window.weaponMode!=='unarmed'&&typeof window.reloadGun==='function')window.reloadGun();
    else startAttack('kick');
  }
  if(e.code==='KeyP'&&!e.repeat){
    if(typeof ANIM!=='undefined'&&ANIM.preview.on)ANIM.preview.paused=!ANIM.preview.paused;
    else if(typeof window.toggleCityPhone==='function')window.toggleCityPhone();
  }
  if(e.code==='ControlLeft'||e.code==='ControlRight')e.preventDefault();
  if(e.code==='KeyF'&&!e.repeat&&!riding&&!driving){
    if(typeof window.setWeaponMode==='function'){
      window.setWeaponMode(combat.drawn?'unarmed':'sword');
    }else{
      combat.drawn=!combat.drawn;
    }
    if(typeof animPlay==='function')
      animPlay(combat.drawn?'combat-draw':'combat-sheath',0.9);
  }
  if(e.code==='KeyJ'&&!e.repeat)startAttack(P.grounded?'light':'air');
  if(e.code==='KeyK'&&!e.repeat)startAttack(P.grounded?'heavy':'airHeavy');
  if(e.code==='KeyQ'&&!e.repeat)startDodge();
  if(e.code==='KeyB'&&!e.repeat&&combat.drawn){
    combat.blocking=true;combat.parryWindow=0.24;
  }
  if(e.code==='KeyZ'&&!e.repeat){
    combat.lockOn=!combat.lockOn&&!boss.defeated;
    var lbtn=$('lockBtn');if(lbtn)lbtn.classList.toggle('on',combat.lockOn);
    toast(combat.lockOn?'LOCKED ON':'LOCK RELEASED',combat.lockOn?'Camera tracking Emberfall Giant':'');
  }
  if(e.code==='Tab'){e.preventDefault();
    if(!e.repeat){
      if(typeof window.toggleWeaponWheel==='function')window.toggleWeaponWheel();
      else{combat.lockOn=!combat.lockOn&&boss.state!=='sleep';
        toast(combat.lockOn?'Locked on':'Lock released','');}
    }
  }
});
window.addEventListener('keyup',function(e){keys[e.code]=false;
  if(e.code==='KeyB')combat.blocking=false;});

var dragging=false,dragId=null,lastPX=0,lastPY=0,camVelYaw=0,camVelPitch=0;
renderer.domElement.addEventListener('pointerdown',function(e){
  if(!started)startGame();
  if(dragId!==null)return;
  dragId=e.pointerId;dragging=true;lastPX=e.clientX;lastPY=e.clientY;
  camVelYaw=0;camVelPitch=0;
  try{renderer.domElement.setPointerCapture(e.pointerId);}catch(err){}
});
renderer.domElement.addEventListener('pointermove',function(e){
  if(!dragging||e.pointerId!==dragId)return;
  var dx=e.clientX-lastPX,dy=e.clientY-lastPY;
  lastPX=e.clientX;lastPY=e.clientY;
  var dyaw=-dx*(window.gunScoped?0.0022:0.0052);
  var dpitch=dy*(window.gunScoped?0.0018:0.0042);
  camYaw+=dyaw;
  camPitch=clamp(camPitch+dpitch,-0.12,1.25);
  camVelYaw=camVelYaw*0.45+dyaw*0.55;
  camVelPitch=camVelPitch*0.45+dpitch*0.55;
});
['pointerup','pointercancel'].forEach(function(ev){
  renderer.domElement.addEventListener(ev,function(e){
    if(e.pointerId!==dragId)return;
    dragging=false;dragId=null;
  });
});
if(typeof surrealUpdaters!=='undefined'){
  surrealUpdaters.push(function(dt){
    if(!dragging&&(Math.abs(camVelYaw)>0.0002||Math.abs(camVelPitch)>0.0002)){
      camYaw+=camVelYaw;
      camPitch=clamp(camPitch+camVelPitch,-0.12,1.25);
      var damp=Math.exp(-dt*9.5);
      camVelYaw*=damp;camVelPitch*=damp;
    }
  });
}
renderer.domElement.addEventListener('mousedown',function(e){
  if(!started||!combat.drawn||riding||driving)return;
  var isGun=typeof _isGunMode==='function'&&_isGunMode(window.weaponMode);
  if(e.button===0)startAttack(P.grounded?'light':'air');
  if(e.button===2){
    if(isGun&&typeof window.toggleGunScope==='function')window.toggleGunScope();
    else startAttack(P.grounded?'heavy':'airHeavy');
  }
});
renderer.domElement.addEventListener('contextmenu',function(e){
  if(combat.drawn)e.preventDefault();
});
renderer.domElement.addEventListener('wheel',function(e){
  e.preventDefault();
  camDist=clamp(camDist+e.deltaY*0.01,2.1,12);
},{passive:false});
renderer.domElement.addEventListener('dblclick',function(){
  try{renderer.domElement.requestPointerLock();}catch(e){}
});
/* desktop-first: click captures the mouse for look control (Esc releases) */
renderer.domElement.addEventListener('click',function(){
  if(IS_DESKTOP&&started&&document.pointerLockElement!==renderer.domElement){
    try{
      var pr=renderer.domElement.requestPointerLock();
      if(pr&&pr.catch)pr.catch(function(){});
    }catch(e){}
  }
});
document.addEventListener('mousemove',function(e){
  if(document.pointerLockElement===renderer.domElement){
    camYaw-=e.movementX*0.0026;
    camPitch=clamp(camPitch+e.movementY*0.0022,-0.12,1.25);
  }
});

/* dual-thumb virtual joystick with deadzone, expo curve & omnidirectional sprint */
(function joystick(){
  var joy=$('joy'),knob=$('joyKnob'),active=null;
  function setKnob(dx,dy,sprint){
    knob.style.transform='translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px))';
    knob.classList.toggle('sprint',!!sprint);
  }
  joy.addEventListener('pointerdown',function(e){
    e.stopPropagation();
    if(!started)startGame();
    if(active!==null)return;
    active=e.pointerId;
    try{joy.setPointerCapture(active);}catch(err){}
    move(e);
  });
  function move(e){
    if(active===null||e.pointerId!==active)return;
    var r=joy.getBoundingClientRect();
    var dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
    var len=Math.hypot(dx,dy),max=Math.max(1,r.width/2-8);
    if(len>max){dx*=max/len;dy*=max/len;len=max;}
    var rawMag=len/max;
    var dz=0.10;
    if(rawMag<dz){
      setKnob(dx*0.5,dy*0.5,false);
      joyVec.x=0;joyVec.y=0;keys.__joySprint=false;
      return;
    }
    var nm=(rawMag-dz)/(1-dz);
    var curve=Math.pow(nm,1.32);
    var nx=dx/Math.max(1e-4,len),ny=dy/Math.max(1e-4,len);
    var autoSprint=rawMag>0.90;
    setKnob(dx,dy,autoSprint||runToggle);
    joyVec.x=nx*curve;joyVec.y=-ny*curve;
    keys.__joySprint=autoSprint;
  }
  joy.addEventListener('pointermove',move);
  ['pointerup','pointercancel'].forEach(function(ev){
    joy.addEventListener(ev,function(e){
      if(e.pointerId!==active)return;
      active=null;joyVec.x=0;joyVec.y=0;keys.__joySprint=false;setKnob(0,0,false);
    });
  });
})();
function holdButton(id,on,off){
  var el=$(id);if(!el)return;
  var pid=null;
  el.addEventListener('pointerdown',function(e){
    e.preventDefault();e.stopPropagation();
    if(!started)startGame();
    if(pid!==null)return;
    pid=e.pointerId;
    try{el.setPointerCapture(pid);}catch(err){}
    if(navigator.vibrate)try{navigator.vibrate(10);}catch(err){}
    on();
  });
  ['pointerup','pointercancel'].forEach(function(ev){
    el.addEventListener(ev,function(e){
      if(pid!==null&&e.pointerId!==pid)return;
      pid=null;
      if(off)off();
    });
  });
}
holdButton('jumpBtn',function(){jumpQueued=true;keys.Space=true;},
  function(){keys.Space=false;});
holdButton('runBtn',function(){
  runToggle=!runToggle;$('runBtn').classList.toggle('on',runToggle);
});
holdButton('actBtn',function(){if(skydiving)jumpQueued=true;else talk();});
holdButton('resetBtn',function(){resetGame(true);toast('Aetheria','A fresh ride begins');});
holdButton('scopeBtn',function(){
  if(typeof window.toggleGunScope==='function')window.toggleGunScope();
});
holdButton('swordBtn',function(){
  if(riding||driving)return;
  if(typeof window.cycleWeapon==='function')window.cycleWeapon();
  else{
    combat.drawn=!combat.drawn;
    $('swordBtn').classList.toggle('on',combat.drawn);
  }
});
holdButton('attackBtn',function(){
  if(riding||driving||skydiving)return;
  var wm=window.weaponMode||'sword';
  if(wm==='pistol'||wm==='shotgun'||wm==='rifle'||wm==='sniper'){
    if(!combat.drawn)combat.drawn=true;
    if(typeof window.fireGun==='function')window.fireGun();
  }else if(wm==='unarmed'){
    startAttack('kick');
  }else{
    if(!combat.drawn&&typeof window.setWeaponMode==='function')window.setWeaponMode('sword');
    startAttack(P.grounded?'light':'air');
  }
});
holdButton('dodgeBtn',function(){if(!riding&&!driving)startDodge();});
holdButton('blockBtn',function(){
  if(riding||driving||skydiving)return;
  if(!combat.drawn&&typeof window.setWeaponMode==='function')window.setWeaponMode('sword');
  combat.attack=0;combat.hitPending=false;combat.bufferedAttack=null;
  combat.blocking=true;combat.parryWindow=0.28;
  $('blockBtn').classList.add('on');
},function(){
  combat.blocking=false;
  if($('blockBtn'))$('blockBtn').classList.remove('on');
});
holdButton('emoteBtn',function(){
  if(typeof animEmote==='function')animEmote(1);
});
holdButton('lockBtn',function(){
  var nb=window.__nearestLiveBoss?window.__nearestLiveBoss(80):null;
  if(!nb&&(typeof boss==='undefined'||boss.defeated))return;
  combat.lockOn=!combat.lockOn;
  var lb=$('lockBtn');if(lb)lb.classList.toggle('on',combat.lockOn);
  toast(combat.lockOn?'LOCKED ON':'LOCK RELEASED',nb&&!nb.isMain?nb.ref.name:'');
});
holdButton('heavyBtn',function(){
  if(riding||driving||skydiving)return;
  if(!combat.drawn&&typeof window.setWeaponMode==='function')window.setWeaponMode('sword');
  startAttack(P.grounded?'heavy':'airHeavy');
});
if($('summonCarBtn'))$('summonCarBtn').addEventListener('click',function(){
  if(!started)startGame();
  var sel=$('vehicleSelect');
  var kind=sel?sel.value:'gt';
  if(typeof window.summonVehicle==='function')window.summonVehicle(kind);
  var tb=$('toolbar');if(tb)tb.classList.remove('open');
  var mb=$('menuBtn');if(mb){mb.setAttribute('aria-expanded','false');mb.textContent='☰';}
});
if($('vehicleSelect'))$('vehicleSelect').addEventListener('change',function(e){
  if(typeof window.setActiveVehicle==='function')window.setActiveVehicle(e.target.value,false);
});
if($('mapBtn'))$('mapBtn').addEventListener('click',function(){
  if(typeof window.toggleWorldMap==='function')window.toggleWorldMap(true);
});
if($('bossBtn'))$('bossBtn').addEventListener('click',function(){
  if(!started)startGame();
  if(typeof window.fastTravelTo==='function')window.fastTravelTo('boss');
  var tb=$('toolbar');if(tb)tb.classList.remove('open');
  var mb=$('menuBtn');if(mb){mb.setAttribute('aria-expanded','false');mb.textContent='☰';}
});
if($('weatherMode'))$('weatherMode').addEventListener('change',function(e){
  if(typeof window.setWeather==='function')window.setWeather(e.target.value);
});
if($('ammoPill'))$('ammoPill').addEventListener('click',function(e){
  e.stopPropagation();
  if(typeof window.reloadGun==='function')window.reloadGun();
});
if($('forestMood'))$('forestMood').addEventListener('change',function(e){
  if(typeof window.setForestMood==='function')window.setForestMood(e.target.value);
});
$('walkBtn').addEventListener('click',function(){
  if(!started)startGame();
  autoWalk=!autoWalk;
  $('walkBtn').textContent=autoWalk?'■ Stop':'▶ Walk';
  $('walkBtn').classList.toggle('on',autoWalk);
});
$('lookBtn').addEventListener('click',function(){
  if(!started)startGame();
  camYaw-=0.55;
});
function toggleCamera(){
  firstPerson=!firstPerson;
  player.root.visible=!firstPerson;
  capeCloth.mesh.visible=false; /* coat is part of the real Wade GLB */
  $('camBtn').textContent=firstPerson?'Camera: 1st person':'Camera: 3rd person';
}
$('camBtn').addEventListener('click',function(){if(!started)startGame();toggleCamera();});
function toggleSound(){
  soundOn=!soundOn;
  if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setMuted(!soundOn);
  else if(masterGain)masterGain.gain.value=soundOn?0.85:0;
  $('soundBtn').textContent=soundOn?'Sound: on':'Sound: off';
}
$('soundBtn').addEventListener('click',function(){initAudio();toggleSound();});
var __volumeSlider=$('volumeSlider');
if(__volumeSlider)__volumeSlider.addEventListener('input',function(){
  initAudio();
  var v=parseFloat(__volumeSlider.value);
  if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setVolume(v);
  if(v>0&&!soundOn)toggleSound();
});
var __waterQuality=$('waterQuality');
if(__waterQuality)__waterQuality.addEventListener('change',function(){
  if(window.AETHERIA_WATER)
    window.AETHERIA_WATER.setQuality(__waterQuality.value);
  toast('Water','Quality: '+__waterQuality.value);
});
$('blurBtn').addEventListener('click',function(){
  motionBlurOn=!motionBlurOn;
  $('blurBtn').textContent='Motion blur: '+(motionBlurOn?'on':'off');
});
$('againBtn').addEventListener('click',function(){resetGame(true);});
var __animBtn=$('animBtn');
if(__animBtn)__animBtn.addEventListener('click',function(){
  if(!started)startGame();
  if(typeof animToggleDebug==='function')animToggleDebug();
  __animBtn.textContent='Animations: '+
    (typeof ANIM_CLIPS!=='undefined'?ANIM_CLIPS.length:'')+
    (typeof ANIM!=='undefined'&&ANIM.debugOn?' (on)':'');
});
$('timeSlider').addEventListener('input',function(e){timeHours=parseFloat(e.target.value);});
/* minimal HUD: reference-style clean frame — objective/clock/map/
   compass/modebar/meters hidden, controls + toasts + boss bar stay */
function toggleMinimalHUD(){
  var on=document.body.classList.toggle('minimal-hud');
  var b=$('hudBtn');
  if(b)b.textContent='Minimal HUD: '+(on?'on':'off')+' (H)';
  if(typeof toast==='function')
    toast(on?'Minimal HUD':'Full HUD','Press H to switch back');
}
var __hudBtn=$('hudBtn');
if(__hudBtn)__hudBtn.addEventListener('click',toggleMinimalHUD);
/* Dynamic resolution starts at a scale the tier can hold and
   climbs only with measured headroom (animation.js). Starting
   at 2x supersampling was a guaranteed slow first minute. */
var qualityMaxScale=SOFTWARE_GL?0.5:(IS_DESKTOP?2.25:1.15),
    qualityFloor=SOFTWARE_GL?0.5:(IS_DESKTOP?1.0:0.70),
    qualityThermalFloor=SOFTWARE_GL?0.5:0.85,
    renderScale=SOFTWARE_GL?0.5:Math.min(devicePixelRatio||1,IS_DESKTOP?1.75:1.0);
function applyQuality(q){
  /* Option A (Balanced Sharp): Auto stays smooth (1K PBR);
     High/Ultra keep Wade crisp (>= 1.0x, up to 1.5x Ultra) and unlock 2K ground PBR. */
  if(q==='ultra'){renderTier.shadowScale=0.90;renderTier.mist=true;renderTier.ao=true;
    qualityMaxScale=IS_DESKTOP?3.0:1.85;
    qualityFloor=IS_DESKTOP?1.5:1.15;
    renderScale=Math.min(devicePixelRatio||1,IS_DESKTOP?2.5:1.5);
    setShadow(2048);setGrass(1.0);useBloom=IS_DESKTOP;motionBlurOn=IS_DESKTOP;
    if(window.__setCloudQuality)window.__setCloudQuality('high');
    if(window.__setGroundPBRTier)window.__setGroundPBRTier(true);}
  if(q==='high'){renderTier.shadowScale=IS_DESKTOP?0.95:0.80;renderTier.mist=true;renderTier.ao=true;
    qualityMaxScale=IS_DESKTOP?2.5:1.5;
    qualityFloor=IS_DESKTOP?1.25:1.0;
    renderScale=Math.min(devicePixelRatio||1,IS_DESKTOP?2.0:1.25);
    setShadow(IS_DESKTOP?2048:1536);setGrass(IS_DESKTOP?1.0:0.88);
    useBloom=IS_DESKTOP;motionBlurOn=false;
    if(window.__setCloudQuality)window.__setCloudQuality('high');
    if(window.__setGroundPBRTier)window.__setGroundPBRTier(true);}
  if(q==='med'){renderTier.shadowScale=IS_DESKTOP?0.9:0.68;renderTier.mist=true;renderTier.ao=true;
    qualityMaxScale=IS_DESKTOP?1.5:1.1;qualityFloor=IS_DESKTOP?0.90:0.78;
    renderScale=Math.min(devicePixelRatio||1,IS_DESKTOP?1.25:0.90);
    setShadow(IS_DESKTOP?2048:1024);setGrass(0.60);useBloom=IS_DESKTOP;motionBlurOn=false;
    if(window.__setCloudQuality)window.__setCloudQuality('med');
    if(window.__setGroundPBRTier)window.__setGroundPBRTier(false);}
  if(q==='low'){renderTier.shadowScale=IS_DESKTOP?1.0:0.72;renderTier.mist=false;renderTier.ao=false;
    qualityMaxScale=1.0;qualityFloor=0.68;renderScale=IS_DESKTOP?0.90:0.78;
    setShadow(512);setGrass(0.35);useBloom=false;motionBlurOn=false;
    if(window.__setCloudQuality)window.__setCloudQuality('low');
    if(window.__setGroundPBRTier)window.__setGroundPBRTier(false);}
  if(q==='auto'){renderTier.shadowScale=IS_DESKTOP?0.95:0.75;renderTier.mist=true;renderTier.ao=true;
    qualityMaxScale=IS_DESKTOP?2.25:1.15;
    qualityFloor=IS_DESKTOP?1.0:0.78;
    renderScale=Math.min(devicePixelRatio||1,IS_DESKTOP?1.75:1.0);
    setShadow(IS_DESKTOP?2048:1024);setGrass(IS_DESKTOP?1.0:0.60);
    useBloom=IS_DESKTOP;motionBlurOn=false;
    if(window.__setCloudQuality)window.__setCloudQuality(IS_DESKTOP?'high':'med');
    if(window.__setGroundPBRTier)window.__setGroundPBRTier(false);}
  if(SOFTWARE_GL){renderScale=0.5;qualityMaxScale=0.5;qualityFloor=0.5;qualityThermalFloor=0.5;useBloom=false;
    if(window.__setCloudQuality)window.__setCloudQuality('low');}
  renderer.setPixelRatio(renderScale);
  if(composer)composer.setPixelRatio(renderScale);
  var bb=$('blurBtn');
  if(bb)bb.textContent='Motion blur: '+(motionBlurOn?'on':'off');
  window.__qualityPreset=q;
  if(window.__aetheriaFX)window.__aetheriaFX.setQuality(q);
  if(typeof onResize==='function')onResize();
}
$('quality').addEventListener('change',function(e){applyQuality(e.target.value);});
if(!SOFTWARE_GL){
  if(IS_DESKTOP){$('quality').value='high';applyQuality('high');}
  else applyQuality('auto');
}
function setShadow(size){
  if(sun.shadow.mapSize.x===size)return;
  sun.shadow.mapSize.set(size,size);
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
}
function setGrass(frac){
  /* grass is spatially chunked now: scale every chunk's count
     (instances within a chunk are unordered, so thinning is even) */
  if(typeof __instChunks==='undefined')return;
  __instChunks.forEach(function(m){
    var c=m.userData.chunk;
    if(c&&c.grass)m.count=Math.floor(c.fullCount*frac);
  });
}

