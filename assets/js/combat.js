/* AETHERIA — Twin Worlds · assets/js/combat.js — sword combat + Emberfall Giant boss (boss.glb).
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- sword combat + lava-giant boss (reference style) ----------
   Small knight vs massive dark rocky lava giant wreathed in green
   flame, purple arena with glowing green cracks, oversized glowing
   magenta sword with broad arc trails, fast airborne slashes.
   Tools named in the reference (Godot, TRELLIS, mesh2motion, LimboAI,
   Terrain3D, Effekseer) were not used; equivalents here are the GLB
   rig, hand-built boss AI state machine and particle/trail effects.
   Physika (Blender physics) likewise not used; its principles are
   applied at runtime: simulated cape cloth, debris chunks with
   gravity/bounce, splash droplets and impact particles. */
var ARENA=MAP_ARENA.arena||{x:-132,z:-2,r:34};
var combat={drawn:false,attack:0,attackKind:null,combo:0,comboTimer:0,comboCount:0,
  blocking:false,parryWindow:0,dodge:0,iframes:0,hitStop:0,shake:0,lockOn:false,
  swordDmg:1,airDashUsed:false,hurt:0,attackDur:0.42,comboInit:true,blockHit:0,parryPose:0,
  posture:0,maxPosture:100,
  hurtDir:0,dodgeDirRel:0,dodgeAir:false};
var __bossHp=Math.max(1500,(MAP_ARENA.boss&&MAP_ARENA.boss.hp)||1500);
var boss={hp:__bossHp,maxHp:__bossHp,poise:(MAP_ARENA.boss&&MAP_ARENA.boss.poise)||120,
  posture:0,maxPosture:120,deathblows:2,maxDeathblows:2,deathblowReady:false,
  perilous:null,perilT:0,mikiriDone:false,
  state:'sleep',t:0,phase:1,x:ARENA.x,z:ARENA.z-8,
  ry:0,attackKind:null,flash:0,stagger:0,defeated:false,respawn:0};
var swordGroup=null,swordTip=null,trailMesh=null,trailPts=[];
var bossGroup=null,bossArmL=null,bossArmR=null,bossHead=null,bossFlames=[];
var projectiles=[],pillars=[],debris=[];
window.__combatStats={hits:0,damage:0,lastHitAt:0,lastDamage:0,bossDeaths:0,playerDeaths:0};
(function buildArenaAndBoss(){
  var gy=heightAt(ARENA.x,ARENA.z);
  /* Procedural rock-textured arena floor with concentric rune rings (readable, not black!) */
  var _ac=document.createElement('canvas');_ac.width=512;_ac.height=512;
  var _ax=_ac.getContext('2d');
  var _ag=_ax.createRadialGradient(256,256,18,256,256,256);
  _ag.addColorStop(0,'#5d5566');_ag.addColorStop(0.55,'#4a4352');_ag.addColorStop(0.88,'#3d3644');_ag.addColorStop(1,'#312b38');
  _ax.fillStyle=_ag;_ax.fillRect(0,0,512,512);
  /* Radial stone flagstone seams */
  _ax.strokeStyle='rgba(20,16,26,0.58)';_ax.lineWidth=3;
  for(var _si=0;_si<16;_si++){
    var _sa=_si/16*Math.PI*2;
    _ax.beginPath();_ax.moveTo(256+Math.cos(_sa)*42,256+Math.sin(_sa)*42);
    _ax.lineTo(256+Math.cos(_sa)*250,256+Math.sin(_sa)*250);_ax.stroke();
  }
  [54,108,162,212,240].forEach(function(_rr,idx){
    _ax.beginPath();_ax.arc(256,256,_rr,0,Math.PI*2);
    _ax.strokeStyle=idx%2===0?'rgba(57,255,122,0.28)':'rgba(22,18,28,0.62)';
    _ax.lineWidth=idx%2===0?3:5;_ax.stroke();
  });
  /* Rock grit & worn stone grain */
  for(var _ni=0;_ni<1400;_ni++){
    var _nx=Math.random()*512,_ny=Math.random()*512,_nr=1+Math.random()*2.8;
    _ax.fillStyle=Math.random()<0.42?'rgba(145,134,158,0.22)':'rgba(24,20,30,0.22)';
    _ax.fillRect(_nx,_ny,_nr,_nr);
  }
  _ax.strokeStyle='rgba(57,255,122,0.34)';_ax.lineWidth=2.5;
  for(var _ri0=0;_ri0<8;_ri0++){
    var _ra0=_ri0/8*Math.PI*2;
    _ax.beginPath();
    _ax.moveTo(256+Math.cos(_ra0)*54,256+Math.sin(_ra0)*54);
    _ax.lineTo(256+Math.cos(_ra0+0.39)*108,256+Math.sin(_ra0+0.39)*108);
    _ax.lineTo(256+Math.cos(_ra0+0.78)*54,256+Math.sin(_ra0+0.78)*54);
    _ax.stroke();
  }
  var arenaTex=new THREE.CanvasTexture(_ac);
  arenaTex.encoding=THREE.sRGBEncoding;
  arenaTex.anisotropy=Math.min(4,MAX_ANISO||4);
  var rockNrm=(window.SCAN_PBR&&window.SCAN_PBR.rock&&window.SCAN_PBR.rock.normalMap)?window.SCAN_PBR.rock.normalMap:null;
  var discMat=std({map:arenaTex,normalMap:rockNrm,normalScale:new THREE.Vector2(0.7,0.7),
    roughness:0.86,metalness:0.06,emissive:0x1b1722,emissiveIntensity:0.35});
  discMat.envMapIntensity=0.52;
  var disc=new THREE.Mesh(new THREE.CircleGeometry(ARENA.r,56),discMat);
  disc.rotation.x=-Math.PI/2;disc.position.set(ARENA.x,gy+0.07,ARENA.z);
  disc.receiveShadow=true;scene.add(disc);
  /* Raised carved stone perimeter curb ring */
  var curbMat=std({color:0x52495c,roughness:0.88,metalness:0.1});
  var curb=new THREE.Mesh(new THREE.TorusGeometry(ARENA.r-0.35,0.65,8,56),curbMat);
  curb.rotation.x=Math.PI/2;curb.position.set(ARENA.x,gy+0.12,ARENA.z);
  curb.scale.set(1,1,0.55);curb.receiveShadow=true;curb.castShadow=IS_DESKTOP;scene.add(curb);
  /* Inner glowing emerald rune ring inlaid into stone floor */
  var runeRing=new THREE.Mesh(new THREE.RingGeometry(ARENA.r*0.44,ARENA.r*0.455,56),
    new THREE.MeshBasicMaterial({color:0x39ff7a,transparent:true,opacity:0.34,
      side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
  runeRing.rotation.x=-Math.PI/2;runeRing.position.set(ARENA.x,gy+0.11,ARENA.z);
  scene.add(runeRing);
  var __dm=new THREE.Object3D();
  var crackMat=new THREE.MeshBasicMaterial({color:0x39ff7a,transparent:true,opacity:0.46,
    blending:THREE.AdditiveBlending,depthWrite:false});
  var crackGeo=new THREE.PlaneGeometry(1,1);crackGeo.rotateX(-Math.PI/2);
  var crackIM=new THREE.InstancedMesh(crackGeo,crackMat,52);
  for(var i=0;i<52;i++){
    var a=rr(0,6.283),rad=rr(4,ARENA.r-3);
    __dm.position.set(ARENA.x+Math.cos(a)*rad,gy+0.12,ARENA.z+Math.sin(a)*rad);
    __dm.rotation.set(0,a+rr(-0.55,0.55),0);
    __dm.scale.set(rr(1.5,4.8),1,rr(0.08,0.20));
    __dm.updateMatrix();crackIM.setMatrixAt(i,__dm.matrix);
  }
  crackIM.instanceMatrix.needsUpdate=true;crackIM.computeBoundingSphere();scene.add(crackIM);
  /* Shared soft radial alpha texture so elemental pools blend seamlessly (never flat stickers!) */
  window.__makeSoftPoolTex=window.__makeSoftPoolTex||function(innerRgba,midRgba){
    var pc=document.createElement('canvas');pc.width=128;pc.height=128;
    var pg=pc.getContext('2d');
    var pgr=pg.createRadialGradient(64,64,4,64,64,62);
    pgr.addColorStop(0,innerRgba||'rgba(110,255,155,1.0)');
    pgr.addColorStop(0.42,midRgba||'rgba(38,220,104,0.55)');
    pgr.addColorStop(0.76,'rgba(20,120,60,0.16)');
    pgr.addColorStop(1,'rgba(0,0,0,0.0)');
    pg.fillStyle=pgr;pg.fillRect(0,0,128,128);
    var ptx=new THREE.CanvasTexture(pc);
    ptx.colorSpace=THREE.SRGBColorSpace;
    return ptx;
  };
  window.__bossPoolMats=window.__bossPoolMats||[];
  /* Soft radial additive toxin glow pools (opacity <= 0.48, slow pulse) */
  var poolGeo=new THREE.CircleGeometry(1,24);poolGeo.rotateX(-Math.PI/2);
  var poolMat=new THREE.MeshBasicMaterial({
    map:window.__makeSoftPoolTex('rgba(120,255,165,1.0)','rgba(42,225,112,0.52)'),
    transparent:true,opacity:0.40,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide
  });
  poolMat.userData.baseOp=0.38;poolMat.userData.ph=0;
  window.__bossPoolMats.push(poolMat);
  var poolIM=new THREE.InstancedMesh(poolGeo,poolMat,7);
  for(var pi=0;pi<7;pi++){
    var pa=(pi/7)*Math.PI*2+rr(-0.22,0.22),prad=rr(11,ARENA.r-6),pr=rr(1.7,2.9);
    var px2=ARENA.x+Math.cos(pa)*prad,pz2=ARENA.z+Math.sin(pa)*prad;
    __dm.position.set(px2,gy+0.115,pz2);__dm.rotation.set(0,0,0);__dm.scale.set(pr,1,pr);
    __dm.updateMatrix();poolIM.setMatrixAt(pi,__dm.matrix);
    if(window.__registerSmallWater)window.__registerSmallWater(px2,gy+0.12,pz2,pr,'pool');
  }
  poolIM.instanceMatrix.needsUpdate=true;poolIM.computeBoundingSphere();scene.add(poolIM);
  /* Ring of grounded rim rocks (seated INTO slope) + ruined brazier pillars with plinths & colliders */
  var rockIM=new THREE.InstancedMesh(window.SCAN_ROCK.lod1,MAT.scanRock,28);
  var pillarGeo=new THREE.CylinderGeometry(0.54,0.74,1,9);
  var plinthGeo=new THREE.CylinderGeometry(0.96,1.12,0.65,8);
  var bowlGeo=new THREE.CylinderGeometry(0.88,0.48,0.42,8);
  var pillarPos=[];
  for(var ri=0;ri<28;ri++){
    var ra=ri/28*6.283,rx=ARENA.x+Math.cos(ra)*(ARENA.r+2.2),rz=ARENA.z+Math.sin(ra)*(ARENA.r+2.2);
    var rockS=rr(1.5,3.1);
    /* Seat firmly into crater slope so rocks never float above hillside */
    __dm.position.set(rx,heightAt(rx,rz)-rockS*0.62,rz);
    __dm.rotation.set(rr(-0.22,0.22),rr(0,6.28),rr(-0.22,0.22));
    __dm.scale.set(rockS*1.25,rockS*1.05,rockS*1.12);
    __dm.updateMatrix();rockIM.setMatrixAt(ri,__dm.matrix);
    colliders.push({x:rx,z:rz,r:rockS*0.68});
    if(ri%3===0){
      var ppx=ARENA.x+Math.cos(ra)*(ARENA.r-4.2),ppz=ARENA.z+Math.sin(ra)*(ARENA.r-4.2);
      var ppy=heightAt(ppx,ppz);
      pillarPos.push({x:ppx,y:ppy,z:ppz,h:rr(3.8,6.2),rz:rr(-0.04,0.04),lit:(pillarPos.length%2===0)});
      colliders.push({x:ppx,z:ppz,r:0.95});
    }
  }
  rockIM.castShadow=IS_DESKTOP;rockIM.receiveShadow=true;rockIM.instanceMatrix.needsUpdate=true;rockIM.computeBoundingSphere();scene.add(rockIM);
  var pillarIM=new THREE.InstancedMesh(pillarGeo,MAT.stone,pillarPos.length);
  var plinthIM=new THREE.InstancedMesh(plinthGeo,curbMat,pillarPos.length);
  var bowlIM=new THREE.InstancedMesh(bowlGeo,curbMat,pillarPos.length);
  var brazierMat=new THREE.SpriteMaterial({map:texPuff,color:0x42ff8a,transparent:true,
    opacity:0.75,depthWrite:false,blending:THREE.AdditiveBlending});
  for(var pli=0;pli<pillarPos.length;pli++){
    var pp2=pillarPos[pli];
    __dm.position.set(pp2.x,pp2.y+0.26,pp2.z);__dm.rotation.set(0,0,0);__dm.scale.set(1,1,1);
    __dm.updateMatrix();plinthIM.setMatrixAt(pli,__dm.matrix);
    __dm.position.set(pp2.x,pp2.y+pp2.h*0.5,pp2.z);__dm.rotation.set(0,0,pp2.rz);__dm.scale.set(1,pp2.h,1);
    __dm.updateMatrix();pillarIM.setMatrixAt(pli,__dm.matrix);
    __dm.position.set(pp2.x-Math.sin(pp2.rz)*pp2.h*0.48,pp2.y+pp2.h+0.12,pp2.z);
    __dm.rotation.set(0,0,pp2.rz);__dm.scale.set(1,1,1);
    __dm.updateMatrix();bowlIM.setMatrixAt(pli,__dm.matrix);
    if(pp2.lit){
      var bsp=new THREE.Sprite(brazierMat);
      bsp.position.set(pp2.x-Math.sin(pp2.rz)*pp2.h*0.48,pp2.y+pp2.h+0.95,pp2.z);
      bsp.scale.set(2.4,3.1,1);scene.add(bsp);
    }
  }
  plinthIM.receiveShadow=true;plinthIM.castShadow=IS_DESKTOP;plinthIM.instanceMatrix.needsUpdate=true;plinthIM.computeBoundingSphere();scene.add(plinthIM);
  pillarIM.castShadow=IS_DESKTOP;pillarIM.receiveShadow=true;pillarIM.instanceMatrix.needsUpdate=true;pillarIM.computeBoundingSphere();scene.add(pillarIM);
  bowlIM.castShadow=IS_DESKTOP;bowlIM.receiveShadow=true;bowlIM.instanceMatrix.needsUpdate=true;bowlIM.computeBoundingSphere();scene.add(bowlIM);
  window.__arenaInstanced=true;
  window.__arenaRuneRing=runeRing;
  var arenaLight=new THREE.PointLight(0x39ff7a,0,72,1.6);
  arenaLight.userData.baseIntensity=IS_DESKTOP?60:46;
  arenaLight.position.set(ARENA.x,gy+7,ARENA.z);
  arenaLight.visible=false;
  window.__arenaLight=arenaLight;
  scene.add(arenaLight);
  /* one arena light only: every point light taxes every
     standard-material fragment in the whole scene */
  landmarks.push({x:ARENA.x,z:ARENA.z,r:36,name:'Emberfall Arena',
    sub:'Something massive sleeps in the green cracks. Draw your sword (F).',found:false});

  /* --- the giant: dark rock masses, green flame cracks, huge arms --- */
  bossGroup=new THREE.Group();bossGroup.name='boss';
  var rockMat=std({color:0x241c22,roughness:0.94,flatShading:true});
  var rockMat2=std({color:0x33262c,roughness:0.9,flatShading:true});
  var glowMat=new THREE.MeshBasicMaterial({color:0x39ff7a});
  function rockBall(parent,x,y,z,r,mat){
    var m=new THREE.Mesh(new THREE.DodecahedronGeometry(r,1),mat||rockMat);
    m.position.set(x,y,z);m.rotation.set(rr(0,3),rr(0,3),rr(0,3));
    m.scale.y=rr(0.8,1.15);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  var torso=new THREE.Group();torso.position.y=4.6;bossGroup.add(torso);
  rockBall(torso,0,0.6,0,2.5);rockBall(torso,0,2.2,0.2,2.1,rockMat2);
  rockBall(torso,-1.5,1.2,0.6,1.35);rockBall(torso,1.5,1.2,0.6,1.35);
  rockBall(torso,0,-0.9,0,2.0,rockMat2);
  bossHead=new THREE.Group();bossHead.position.set(0,4.15,0.35);torso.add(bossHead);
  rockBall(bossHead,0,0,0,1.05);
  rockBall(bossHead,0,-0.55,0.45,0.62,rockMat2); /* jaw */
  [-0.38,0.38].forEach(function(ex){
    var eye=new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8),glowMat);
    eye.position.set(ex,0.18,0.92);bossHead.add(eye);
    var horn=new THREE.Mesh(new THREE.ConeGeometry(0.24,1.5,7),rockMat2);
    horn.position.set(ex*2.1,0.75,-0.1);horn.rotation.z=ex>0?-0.7:0.7;
    horn.castShadow=true;bossHead.add(horn);
  });
  /* glowing cracks across torso */
  for(var ci=0;ci<34;ci++){
    var ca=rr(0,6.28),cy=rr(-1.2,3.1),crad=rr(1.7,2.45);
    var cm=new THREE.Mesh(new THREE.BoxGeometry(rr(0.35,0.95),0.07,0.07),glowMat);
    cm.position.set(Math.cos(ca)*crad,cy,Math.sin(ca)*crad);
    cm.rotation.set(rr(0,3),rr(0,3),rr(0,3));torso.add(cm);
  }
  function bossArm(side){
    var sh=new THREE.Group();sh.position.set(side*2.7,2.5,0.2);torso.add(sh);
    rockBall(sh,0,0,0,1.15,rockMat2);
    rockBall(sh,side*0.35,-1.5,0.15,0.95);
    var el=new THREE.Group();el.position.set(side*0.4,-2.4,0.25);sh.add(el);
    rockBall(el,0,-0.9,0.1,0.8);
    var fist=rockBall(el,0,-2.15,0.3,1.05,rockMat2);
    for(var fi=0;fi<4;fi++){
      var claw=new THREE.Mesh(new THREE.ConeGeometry(0.17,0.95,6),rockMat);
      claw.position.set(-0.55+fi*0.37,-2.95,0.55);claw.rotation.x=Math.PI;
      claw.castShadow=true;el.add(claw);
    }
    for(var gi=0;gi<8;gi++){
      var gm=new THREE.Mesh(new THREE.BoxGeometry(rr(0.3,0.7),0.06,0.06),glowMat);
      gm.position.set(rr(-0.7,0.7),rr(-2.6,0),rr(0.5,0.95));
      gm.rotation.z=rr(0,3);el.add(gm);
    }
    sh.userData.el=el;sh.userData.fist=fist;
    return sh;
  }
  bossArmL=bossArm(-1);bossArmR=bossArm(1);
  [-1.35,1.35].forEach(function(lx){
    rockBall(bossGroup,lx,2.2,0,1.15,rockMat2);
    rockBall(bossGroup,lx*1.08,0.8,0.25,0.95);
    rockBall(bossGroup,lx*1.08,0.25,0.85,0.8,rockMat2);
  });
  /* green flame sprites wreathed around shoulders/head (capped on phone) */
  var flameCount=IS_DESKTOP?22:10;
  for(var fi2=0;fi2<flameCount;fi2++){
    var fs=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0x2fe86a,
      transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending}));
    var fa=rr(0,6.28);
    fs.position.set(Math.cos(fa)*rr(1.4,2.9),rr(5.6,9.4),Math.sin(fa)*rr(1.2,2.4));
    var fsc=rr(1.4,3.2);fs.scale.set(fsc,fsc*1.5,1);
    fs.userData={ph:rr(0,9),base:fsc};
    bossGroup.add(fs);bossFlames.push(fs);
  }
  bossGroup.position.set(boss.x,heightAt(boss.x,boss.z),boss.z);
  /* Show towering glowing-rock stand-in immediately so Emberfall Arena is
     never empty; swaps smoothly to HD boss.glb as soon as it finishes loading. */
  bossGroup.name='boss-standin';
  bossGroup.userData.noMerge=true;
  bossGroup.userData.streamLive=true;
  bossGroup.visible=true;
  scene.add(bossGroup);

  /* --- realistic brushed-steel energy sword + GTA pistol & rifle --- */
  var steelM=std({color:0xd8e0e8,roughness:0.22,metalness:0.92});
  var darkMetM=std({color:0x1f242c,roughness:0.38,metalness:0.86});
  var goldM=std({color:0xd6a648,roughness:0.28,metalness:0.9});
  var gripM=std({color:0x2b1d15,roughness:0.85,metalness:0.05});
  var bladeGlow=new THREE.MeshStandardMaterial({color:0xdce6f0,roughness:0.18,metalness:0.95});

  swordGroup=new THREE.Group();
  /* blade points along local +X (forward out of Wade's hand in orient space) */
  var swB=new THREE.Group();swB.rotation.z=-Math.PI/2;swordGroup.add(swB);
  var blade=new THREE.Mesh(new THREE.BoxGeometry(0.022,0.72,0.068),steelM);
  blade.position.y=0.46;swB.add(blade);
  var edge=new THREE.Mesh(new THREE.BoxGeometry(0.012,0.70,0.016),bladeGlow);
  edge.position.set(0,0.46,0.036);swB.add(edge);
  var fuller=new THREE.Mesh(new THREE.BoxGeometry(0.024,0.56,0.012),darkMetM);
  fuller.position.y=0.43;swB.add(fuller);
  var tip=new THREE.Mesh(new THREE.ConeGeometry(0.044,0.18,4),steelM);
  tip.position.y=0.91;tip.scale.x=0.35;swB.add(tip);
  var guard=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.028,0.22),goldM);
  guard.position.y=0.09;swB.add(guard);
  var grip=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.02,0.18,10),gripM);
  grip.position.y=0;swB.add(grip);
  var pommel=new THREE.Mesh(new THREE.SphereGeometry(0.028,10,8),goldM);
  pommel.position.y=-0.1;swB.add(pommel);
  swordTip=new THREE.Object3D();swordTip.position.set(1.0,0,0);swordGroup.add(swordTip);
  swordGroup.visible=false;

  /* GTA-style 9mm tactical pistol */
  window.pistolGroup=new THREE.Group();
  var pSlide=new THREE.Mesh(new THREE.BoxGeometry(0.21,0.044,0.036),darkMetM);
  pSlide.position.set(0.08,0.055,0);window.pistolGroup.add(pSlide);
  var pFrame=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.03,0.032),std({color:0x34383e,roughness:0.55,metalness:0.4}));
  pFrame.position.set(0.06,0.024,0);window.pistolGroup.add(pFrame);
  var pGrip=new THREE.Mesh(new THREE.BoxGeometry(0.044,0.11,0.03),gripM);
  pGrip.position.set(0,-0.025,0);pGrip.rotation.z=0.22;window.pistolGroup.add(pGrip);
  var pBarrel=new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.008,0.06,8),steelM);
  pBarrel.rotation.z=Math.PI/2;pBarrel.position.set(0.20,0.055,0);window.pistolGroup.add(pBarrel);
  window.pistolGroup.visible=false;

  /* GTA-style carbine rifle */
  window.rifleGroup=new THREE.Group();
  var rRecv=new THREE.Mesh(new THREE.BoxGeometry(0.26,0.062,0.044),darkMetM);
  rRecv.position.set(0.08,0.055,0);window.rifleGroup.add(rRecv);
  var rBar=new THREE.Mesh(new THREE.CylinderGeometry(0.011,0.012,0.38,8),steelM);
  rBar.rotation.z=Math.PI/2;rBar.position.set(0.35,0.062,0);window.rifleGroup.add(rBar);
  var rRail=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.016,0.026),darkMetM);
  rRail.position.set(0.12,0.095,0);window.rifleGroup.add(rRail);
  var rOptic=new THREE.Mesh(new THREE.BoxGeometry(0.065,0.028,0.026),darkMetM);
  rOptic.position.set(0.06,0.112,0);window.rifleGroup.add(rOptic);
  var rMag=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.12,0.026),darkMetM);
  rMag.position.set(0.13,-0.02,0);rMag.rotation.z=-0.22;window.rifleGroup.add(rMag);
  var rStock=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.055,0.036),std({color:0x2b2d30,roughness:0.65}));
  rStock.position.set(-0.12,0.04,0);window.rifleGroup.add(rStock);
  var rGrip=new THREE.Mesh(new THREE.BoxGeometry(0.038,0.10,0.028),gripM);
  rGrip.position.set(0,-0.02,0);rGrip.rotation.z=0.25;window.rifleGroup.add(rGrip);
  window.rifleGroup.visible=false;

  /* GTA-style pump-action combat shotgun */
  window.shotgunGroup=new THREE.Group();
  var sgRecv=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.068,0.048),darkMetM);
  sgRecv.position.set(0.06,0.055,0);window.shotgunGroup.add(sgRecv);
  var sgBar=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.016,0.44,8),steelM);
  sgBar.rotation.z=Math.PI/2;sgBar.position.set(0.36,0.065,0);window.shotgunGroup.add(sgBar);
  var sgTube=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,0.34,8),darkMetM);
  sgTube.rotation.z=Math.PI/2;sgTube.position.set(0.31,0.035,0);window.shotgunGroup.add(sgTube);
  var sgPump=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.044,0.052),gripM);
  sgPump.position.set(0.26,0.032,0);window.shotgunGroup.add(sgPump);
  var sgStock=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.068,0.040),gripM);
  sgStock.position.set(-0.15,0.03,0);sgStock.rotation.z=-0.08;window.shotgunGroup.add(sgStock);
  window.shotgunGroup.visible=false;

  /* GTA-style precision bolt-action sniper rifle with scope */
  window.sniperGroup=new THREE.Group();
  var snRecv=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.060,0.044),darkMetM);
  snRecv.position.set(0.08,0.055,0);window.sniperGroup.add(snRecv);
  var snBar=new THREE.Mesh(new THREE.CylinderGeometry(0.010,0.013,0.62,8),steelM);
  snBar.rotation.z=Math.PI/2;snBar.position.set(0.49,0.060,0);window.sniperGroup.add(snBar);
  var snBrake=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.026,0.028),darkMetM);
  snBrake.position.set(0.80,0.060,0);window.sniperGroup.add(snBrake);
  var snScope=new THREE.Mesh(new THREE.CylinderGeometry(0.019,0.019,0.22,10),darkMetM);
  snScope.rotation.z=Math.PI/2;snScope.position.set(0.12,0.115,0);window.sniperGroup.add(snScope);
  var snLens=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.015,0.012,10),new THREE.MeshBasicMaterial({color:0x4ce8ff}));
  snLens.rotation.z=Math.PI/2;snLens.position.set(0.23,0.115,0);window.sniperGroup.add(snLens);
  var snStock=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.065,0.038),std({color:0x363b40,roughness:0.7}));
  snStock.position.set(-0.15,0.038,0);window.sniperGroup.add(snStock);
  var snMag=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.09,0.028),darkMetM);
  snMag.position.set(0.12,0.0,0);window.sniperGroup.add(snMag);
  window.sniperGroup.visible=false;

  /* weaponMount holds whichever weapon is active, driven by exact FK */
  window.weaponMount=new THREE.Group();
  window.weaponMount.add(swordGroup);
  window.weaponMount.add(window.pistolGroup);
  window.weaponMount.add(window.shotgunGroup);
  window.weaponMount.add(window.rifleGroup);
  window.weaponMount.add(window.sniperGroup);

  /* muzzle flash & tracer pool */
  window.__muzzleFlash=new THREE.Mesh(new THREE.SphereGeometry(0.11,8,6),
    new THREE.MeshBasicMaterial({color:0xffe47a,transparent:true,opacity:0.92,blending:THREE.AdditiveBlending,depthWrite:false}));
  window.__muzzleFlash.visible=false;
  scene.add(window.__muzzleFlash);
  window.__tracers=[];

  /* Genshin-style 32-segment vertex-colored crescent slash ribbon */
  var TRAIL_N=32;
  var trailGeo=new THREE.BufferGeometry();
  trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAIL_N*2*3),3));
  trailGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(TRAIL_N*2*3),3));
  var trailIdx=[];
  for(var ti=0;ti<TRAIL_N-1;ti++){var b0=ti*2;trailIdx.push(b0,b0+1,b0+2,b0+1,b0+3,b0+2);}
  trailGeo.setIndex(trailIdx);
  trailMesh=new THREE.Mesh(trailGeo,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,opacity:0.88,side:THREE.DoubleSide,
    depthWrite:false,blending:THREE.AdditiveBlending}));
  trailMesh.frustumCulled=false;trailMesh.visible=false;trailMesh.userData.n=TRAIL_N;
  scene.add(trailMesh);
})();

window.weaponMode='sword'; /* 'unarmed' | 'sword' | 'pistol' | 'shotgun' | 'rifle' | 'sniper' */
var __gunCooldown=0,__gunRecoil=0,__flashT=0,__reloadT=0,__reloadDur=1,__hmT=0;
window.__recoilPitch=0;
window.__wwSlowMo=false;
var __ammo={pistol:12,shotgun:6,rifle:30,sniper:5};
var __magMax={pistol:12,shotgun:6,rifle:30,sniper:5};
var WEAPON_META={
  unarmed:{name:'FISTS',label:'Unarmed'},
  sword:  {name:'BLADE',label:'Energy Blade'},
  pistol: {name:'9MM',label:'9mm Tactical Pistol',dmg:28,hs:1.6,cd:0.22,recoil:0.18,kick:0.018,rl:1.05,pellets:1,spread:0,len:0.24,snd:820},
  shotgun:{name:'SHOTGUN',label:'Pump Shotgun',dmg:16,hs:1.4,cd:0.68,recoil:0.34,kick:0.048,rl:1.85,pellets:6,spread:0.075,len:0.58,snd:420},
  rifle:  {name:'RIFLE',label:'Carbine Rifle',dmg:19,hs:1.6,cd:0.11,recoil:0.13,kick:0.014,rl:1.45,pellets:1,spread:0.012,len:0.54,snd:1150},
  sniper: {name:'SNIPER',label:'Precision Sniper',dmg:95,hs:2.0,cd:0.95,recoil:0.40,kick:0.055,rl:1.95,pellets:1,spread:0,len:0.82,snd:620}
};
var __wmPos=new THREE.Vector3(),__wmQ=new THREE.Quaternion();
var __wmQtmp=new THREE.Quaternion(),__axX=new THREE.Vector3(1,0,0),__axY=new THREE.Vector3(0,1,0),__axZ=new THREE.Vector3(0,0,1);
function _dRotZ(v,a){var c=Math.cos(a),s=Math.sin(a),x=v.x,y=v.y;v.x=c*x-s*y;v.y=s*x+c*y;}
function _dRotX(v,a){var c=Math.cos(a),s=Math.sin(a),y=v.y,z=v.z;v.y=c*y-s*z;v.z=s*y+c*z;}
function _dRotY(v,a){var c=Math.cos(a),s=Math.sin(a),x=v.x,z=v.z;v.x=c*x+s*z;v.z=-s*x+c*z;}

/* Ejecting brass & red shotgun shell casings (GTA/RDR2 detail) */
var __casings=[];
var __casingGeo=new THREE.CylinderGeometry(0.011,0.011,0.042,6);
var __brassMat=std({color:0xd8b24c,roughness:0.28,metalness:0.92});
var __hullMat=std({color:0xb82424,roughness:0.55,metalness:0.15});
function spawnShellCasing(pos,rightDir,isShotgun){
  if(__casings.length>24){
    var old=__casings.shift();scene.remove(old.m);
  }
  var m=new THREE.Mesh(__casingGeo,isShotgun?__hullMat:__brassMat);
  m.position.copy(pos);
  if(isShotgun)m.scale.set(1.5,1.45,1.5);
  scene.add(m);
  __casings.push({
    m:m,
    vx:rightDir.x*rr(1.8,3.1)+rr(-0.5,0.5),
    vy:rr(1.8,3.2),
    vz:rightDir.z*rr(1.8,3.1)+rr(-0.5,0.5),
    rx:rr(8,16),rz:rr(8,16),life:2.6,bounced:false
  });
}

/* Soft atmospheric emerald beacon over the Final Boss Arena — fades out smoothly inside the arena */
var __bossBeacon=(function(){
  var mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,fog:false,
    uniforms:{uAlpha:{value:0.35},uTime:{value:0},uColor:{value:new THREE.Color(0x39ff7a)}},
    vertexShader:
      'varying vec2 vUv;varying vec3 vN;varying vec3 vV;'+
      'void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.0);'+
      'vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-wp.xyz);'+
      'gl_Position=projectionMatrix*viewMatrix*wp;}',
    fragmentShader:
      'uniform float uAlpha;uniform float uTime;uniform vec3 uColor;'+
      'varying vec2 vUv;varying vec3 vN;varying vec3 vV;'+
      'void main(){'+
      'float hFade=smoothstep(0.0,0.22,vUv.y)*pow(max(1.0-vUv.y,0.0),1.35);'+
      'float edge=pow(max(abs(dot(vN,vV)),0.0),1.4);'+
      'float pulse=0.82+0.18*sin(uTime*2.0-vUv.y*8.0);'+
      'float a=hFade*edge*pulse*uAlpha;'+
      'gl_FragColor=vec4(uColor*(0.85+0.4*hFade),a);}'
  });
  var g=new THREE.Mesh(new THREE.CylinderGeometry(1.4,4.2,175,18,1,true),mat);
  g.position.set(ARENA.x,heightAt(ARENA.x,ARENA.z)+87.5,ARENA.z);
  g.renderOrder=3;
  scene.add(g);
  return g;
})();

function _isGunMode(m){return m==='pistol'||m==='shotgun'||m==='rifle'||m==='sniper';}
window.gunScoped=false;
window.toggleGunScope=function(force){
  var isGun=combat.drawn&&_isGunMode(window.weaponMode)&&!driving&&!riding&&!skydiving;
  var next=isGun?(force!==undefined?!!force:!window.gunScoped):false;
  window.gunScoped=next;
  var so=document.getElementById('scopeOverlay');
  if(so){
    so.classList.toggle('on',next);
    so.classList.toggle('sniper',next&&window.weaponMode==='sniper');
  }
  var sb=document.getElementById('scopeBtn');
  if(sb)sb.classList.toggle('on',next);
  var ch=document.getElementById('crosshair');
  if(ch&&next)ch.classList.remove('show');
  else if(ch)ch.classList.toggle('show',isGun);
  if(typeof camera!=='undefined'){
    var targetFov=next?(window.weaponMode==='sniper'?22:window.weaponMode==='rifle'?36:44):60;
    camera.fov=targetFov;
    camera.updateProjectionMatrix();
  }
  return next;
};
function _updateAmmoHUD(){
  var el=document.getElementById('ammoPill');
  var ch=document.getElementById('crosshair');
  var sb=document.getElementById('scopeBtn');
  var isGun=combat.drawn&&_isGunMode(window.weaponMode);
  if(sb){sb.classList.toggle('show',isGun);if(!isGun&&window.gunScoped)window.toggleGunScope(false);}
  if(ch){
    ch.classList.toggle('show',isGun&&!window.gunScoped);
    ch.classList.toggle('sniper',isGun&&window.weaponMode==='sniper');
  }
  ['pistol','shotgun','rifle','sniper'].forEach(function(wk){
    var ae=document.getElementById('wwAmmo'+wk[0].toUpperCase()+wk.slice(1));
    if(ae)ae.textContent=__ammo[wk]+'/'+__magMax[wk];
  });
  var cur=document.getElementById('wwCurName');
  var sub=document.getElementById('wwCurSub');
  if(cur)cur.textContent=(WEAPON_META[window.weaponMode]||WEAPON_META.sword).name;
  if(sub)sub.textContent=combat.drawn?((WEAPON_META[window.weaponMode]||WEAPON_META.sword).label):'Holstered';
  document.querySelectorAll('.wwSlot').forEach(function(btn){
    btn.classList.toggle('active',btn.dataset.w===window.weaponMode);
  });
  if(!el)return;
  if(!isGun){el.style.display='none';el.classList.remove('reloading');return;}
  el.style.display='block';
  var nm=WEAPON_META[window.weaponMode].name;
  if(__reloadT>0){
    el.classList.add('reloading');
    var pct=clamp(1-__reloadT/Math.max(0.01,__reloadDur),0,1);
    var filled=Math.round(pct*6);
    var bar='';for(var bi=0;bi<6;bi++)bar+=bi<filled?'█':'░';
    el.textContent=nm+' · RELOAD '+bar;
  }else{
    el.classList.remove('reloading');
    el.textContent=nm+' · '+__ammo[window.weaponMode]+' / '+__magMax[window.weaponMode]+'  (TAP RELOAD)';
  }
}
window.toggleWeaponWheel=function(force){
  var ww=document.getElementById('weaponWheel');
  if(!ww)return;
  var open=force!==undefined?!!force:!ww.classList.contains('open');
  if(riding||driving||skydiving)open=false;
  ww.classList.toggle('open',open);
  window.__wwSlowMo=open;
  if(open){
    _updateAmmoHUD();
    if(document.pointerLockElement){try{document.exitPointerLock();}catch(e){}}
    if(typeof tone==='function')tone(460,0.08,0.03,'sine');
  }
};
window.reloadGun=function(){
  if(!_isGunMode(window.weaponMode)||__reloadT>0)return;
  var meta=WEAPON_META[window.weaponMode],max=__magMax[window.weaponMode];
  if(__ammo[window.weaponMode]>=max)return;
  __reloadDur=meta.rl;
  __reloadT=meta.rl;
  if(typeof tone==='function')tone(260,0.12,0.04,'square');
  if(typeof toast==='function')toast('Reloading…',meta.label);
  _updateAmmoHUD();
};
window.setWeaponMode=function(mode){
  if(!WEAPON_META[mode])mode='sword';
  if(window.gunScoped)window.toggleGunScope(false);
  window.weaponMode=mode;
  combat.drawn=mode!=='unarmed';
  __reloadT=0;
  var btn=document.getElementById('swordBtn');
  if(btn){
    btn.classList.toggle('on',combat.drawn);
    btn.textContent=mode==='unarmed'?'EQUIP':WEAPON_META[mode].name;
  }
  var atk=document.getElementById('attackBtn');
  if(atk)atk.textContent=_isGunMode(mode)?'FIRE':'ATK';
  _updateAmmoHUD();
  if(typeof toast==='function')toast(mode==='unarmed'?'Weapons holstered':WEAPON_META[mode].label+' equipped','');
  if(typeof tone==='function')tone(mode==='sword'?980:mode==='unarmed'?320:mode==='shotgun'?240:mode==='sniper'?360:480,0.12,0.045,'triangle');
};
window.cycleWeapon=function(){
  window.toggleWeaponWheel();
};
window.fireGun=function(){
  if(riding||driving||skydiving)return false;
  if(!_isGunMode(window.weaponMode))return false;
  if(__reloadT>0||__gunCooldown>0)return false;
  var meta=WEAPON_META[window.weaponMode];
  if(__ammo[window.weaponMode]<=0){window.reloadGun();return false;}
  __ammo[window.weaponMode]--;
  __gunCooldown=meta.cd;
  __gunRecoil=meta.recoil;
  window.__recoilPitch=Math.min(0.14,(window.__recoilPitch||0)+meta.kick);
  __flashT=0.06;
  combat.shake=Math.min(0.55,combat.shake+(meta.recoil*0.48));
  if(typeof noiseBurst==='function')noiseBurst(window.weaponMode==='shotgun'?0.22:window.weaponMode==='sniper'?0.18:0.085,meta.snd,window.weaponMode==='shotgun'?0.19:0.13);
  if(typeof tone==='function')tone(window.weaponMode==='shotgun'?78:window.weaponMode==='sniper'?95:130,0.07,0.065,'sawtooth');

  /* muzzle world position */
  var origin=new THREE.Vector3();
  var activeW=window.weaponMode==='shotgun'?window.shotgunGroup:
    window.weaponMode==='rifle'?window.rifleGroup:
    window.weaponMode==='sniper'?window.sniperGroup:window.pistolGroup;
  if(activeW&&activeW.visible){
    origin.set(meta.len,0.06,0);
    activeW.localToWorld(origin);
  }else{
    origin.set(P.pos.x+Math.sin(P.facing)*0.7,P.pos.y+1.3,P.pos.z+Math.cos(P.facing)*0.7);
  }
  /* eject brass / shotgun shell casing to the right */
  var camDir=new THREE.Vector3();
  camera.getWorldDirection(camDir).normalize();
  var rightDir=new THREE.Vector3().crossVectors(camDir,new THREE.Vector3(0,1,0)).normalize();
  spawnShellCasing(origin.clone().addScaledVector(camDir,-0.25),rightDir,window.weaponMode==='shotgun');

  /* turn Wade toward camera aim direction for crisp GTA shooting feel */
  P.facing=Math.atan2(camDir.x,camDir.z);
  var aimOrigin=camera.position.clone();
  var maxDist=window.weaponMode==='sniper'?220:window.weaponMode==='shotgun'?42:125;
  var anyHit=false,anyHead=false;
  for(var pel=0;pel<meta.pellets;pel++){
    var dir=camDir.clone();
    if(meta.spread>0){
      dir.x+=rr(-meta.spread,meta.spread);
      dir.y+=rr(-meta.spread*0.7,meta.spread*0.7);
      dir.z+=rr(-meta.spread,meta.spread);
      dir.normalize();
    }
    var hitPt=aimOrigin.clone().addScaledVector(dir,maxDist);
    var hitWater=false;
    var wl=window.WATER_LEVEL!=null?window.WATER_LEVEL:-0.22;
    for(var rd=4;rd<=maxDist;rd+=(window.weaponMode==='sniper'?3:4)){
      var rx=aimOrigin.x+dir.x*rd,ry=aimOrigin.y+dir.y*rd,rz=aimOrigin.z+dir.z*rd;
      var gh=heightAt(rx,rz);
      if(ry<=wl&&gh<wl){hitPt.set(rx,wl+0.04,rz);hitWater=true;break;}
      if(ry<=gh){hitPt.set(rx,gh+0.06,rz);break;}
    }
    /* check hit on Emberfall Giant boss (body + headshot crit) */
    var hitBoss=false;
    if(typeof boss!=='undefined'&&boss.state!=='sleep'&&!boss.defeated){
      var bGround=heightAt(boss.x,boss.z);
      var bCenter=(window.__shotCenter||(window.__shotCenter=new THREE.Vector3())).set(boss.x,bGround+3.8,boss.z);
      var toB=(window.__shotToB||(window.__shotToB=new THREE.Vector3())).subVectors(bCenter,aimOrigin);
      var proj=toB.dot(dir);
      if(proj>0&&proj<maxDist){
        var closest=(window.__shotClosest||(window.__shotClosest=new THREE.Vector3())).copy(aimOrigin).addScaledVector(dir,proj);
        var radXZ=Math.hypot(closest.x-boss.x,closest.z-boss.z);
        var relY=closest.y-bGround;
        if(radXZ<3.8&&relY>-0.5&&relY<10.5){
          hitBoss=true;anyHit=true;
          hitPt.copy(closest);
          var isHead=relY>7.2;if(isHead)anyHead=true;
          damageBoss(isHead?Math.round(meta.dmg*meta.hs):meta.dmg,isHead);
          __hmT=0.16;
        }
      }
    }
    if(!hitBoss&&typeof spawnBurst==='function'){
      spawnBurst(hitPt.x,hitPt.y,hitPt.z,hitWater?6:4,0.85,hitWater?1.5:0.9,hitWater?0xe2f4ff:0xd8c49a);
    }else if(hitBoss&&typeof spawnBurst==='function'){
      spawnBurst(hitPt.x,hitPt.y,hitPt.z,5,1.1,1.0,0xffa042);
    }
    var tGeo=new THREE.BufferGeometry().setFromPoints([origin,hitPt]);
    var tMat=new THREE.LineBasicMaterial({color:hitBoss?0xff5b5b:0xffe48f,transparent:true,opacity:0.95});
    var tLine=new THREE.Line(tGeo,tMat);
    scene.add(tLine);
    window.__tracers.push({m:tLine,life:window.weaponMode==='sniper'?0.16:0.085});
  }
  if(anyHead&&typeof toast==='function')toast('HEADSHOT!','Critical hit');
  /* alert nearby NPCs (RDR2 reaction!) */
  if(typeof npcs!=='undefined'){
    npcs.forEach(function(n){
      if(Math.hypot(n.x-P.pos.x,n.z-P.pos.z)<22)n.scaredT=4.5;
    });
  }
  if(window.__muzzleFlash){
    window.__muzzleFlash.position.copy(origin);
    window.__muzzleFlash.scale.setScalar(window.weaponMode==='shotgun'?1.65:window.weaponMode==='sniper'?1.4:window.weaponMode==='rifle'?1.15:0.85);
    window.__muzzleFlash.visible=true;
  }
  if(typeof spawnBurst==='function')spawnBurst(origin.x,origin.y,origin.z,4,0.8,0.6,0xffe48f);
  if(__ammo[window.weaponMode]<=0)window.reloadGun();
  else _updateAmmoHUD();
  return true;
};

var _gsQ=new THREE.Quaternion(),_gsE=new THREE.Euler(0,0,0,'YXZ');
var _gsQ2=new THREE.Quaternion(),_gsBaseQ=new THREE.Quaternion();
var _gsBoneCache=null;
var _gsAnim={prevFacing:0,turnBank:0,airW:0,landDip:0,wasGrounded:true,rideW:0,aimW:0,coatWave:0,hurtW:0,emoteT:0};
function _gsGetBones(){
  if(_gsBoneCache&&_gsBoneCache.root===player.root&&_gsBoneCache.rh)return _gsBoneCache;
  if(!player||!player.root)return null;
  var r=player.root,rh=r.getObjectByName('RightHand');
  if(!rh)return null;
  var coat=[];
  ['CoatBackUpper','CoatBackLower','CoatBackLeftUpper','CoatBackLeftLower',
   'CoatBackRightUpper','CoatBackRightLower','CoatSideLeftUpper','CoatSideLeftLower',
   'CoatSideRightUpper','CoatSideRightLower','CoatFrontLeftUpper','CoatFrontLeftLower',
   'CoatFrontRightUpper','CoatFrontRightLower'].forEach(function(nm){
    var nd=r.getObjectByName(nm);
    if(nd)coat.push({b:nd,lower:nm.indexOf('Lower')>=0,back:nm.indexOf('Back')>=0,
      side:nm.indexOf('Side')>=0,left:nm.indexOf('Left')>=0});
  });
  _gsBoneCache={
    root:r,hs:r.children[0]||null,
    hips:r.getObjectByName('Hips'),
    sp:r.getObjectByName('Spine'),
    sp1:r.getObjectByName('Spine1'),
    sp2:r.getObjectByName('Spine2'),
    neck:r.getObjectByName('Neck'),
    head:r.getObjectByName('Head'),
    hat:r.getObjectByName('HatTip'),
    ls:r.getObjectByName('LeftShoulder'),
    la:r.getObjectByName('LeftArm'),
    lf:r.getObjectByName('LeftForeArm'),
    lh:r.getObjectByName('LeftHand'),
    rs:r.getObjectByName('RightShoulder'),
    ra:r.getObjectByName('RightArm'),
    rf:r.getObjectByName('RightForeArm'),
    rh:rh,
    lul:r.getObjectByName('LeftUpLeg'),
    ll:r.getObjectByName('LeftLeg'),
    lfoot:r.getObjectByName('LeftFoot'),
    rul:r.getObjectByName('RightUpLeg'),
    rl:r.getObjectByName('RightLeg'),
    rfoot:r.getObjectByName('RightFoot'),
    scab:r.getObjectByName('SwordScabbard'),
    coat:coat
  };
  return _gsBoneCache;
}
function _gsMulRot(bone,rx,ry,rz,w){
  if(!bone||w<=0.001)return;
  _gsE.set(rx,ry,rz,'XYZ');
  _gsQ.setFromEuler(_gsE);
  _gsBaseQ.identity();
  _gsQ2.slerpQuaternions(_gsBaseQ,_gsQ,clamp(w,0,1));
  bone.quaternion.multiply(_gsQ2);
}
function _gsEaseSlash(u){
  if(u<0.18){var a=u/0.18;return -0.28*Math.sin(a*Math.PI*0.5);}
  if(u<0.46){var b=(u-0.18)/0.28;return -0.28+1.38*(1-Math.pow(1-b,3));}
  if(u<0.68){var c=(u-0.46)/0.22;return 1.10-0.10*c;}
  var d=(u-0.68)/0.32;return 1.0*(1-d*d*(3-2*d));
}
window.__applyGenshinSword=function(dt,t){
  var b=_gsGetBones();
  if(!b||!b.hs)return;
  var baseYaw=Math.PI;
  var cDt=Math.min(dt||0.016,0.05);
  var spd=(typeof P!=='undefined'&&P.speedNow)||0;
  var move01=clamp(spd/5.5,0,1.25);

  /* Smooth turn banking delta */
  var face=(typeof P!=='undefined'&&P.facing)||0;
  var dFace=((face-_gsAnim.prevFacing+Math.PI*3)%(Math.PI*2))-Math.PI;
  _gsAnim.prevFacing=face;
  var targetBank=clamp((dFace/Math.max(0.008,cDt))*0.045*clamp(spd/3.5,0,1),-0.22,0.22);
  _gsAnim.turnBank=lerp(_gsAnim.turnBank,targetBank,Math.min(1,cDt*8.5));

  /* Smooth landing dip spring */
  var grounded=(typeof P==='undefined')?true:!!P.grounded;
  if(!_gsAnim.wasGrounded&&grounded)_gsAnim.landDip=clamp(Math.abs((P.vy||0))/10,0.25,1.0);
  _gsAnim.wasGrounded=grounded;
  _gsAnim.landDip=lerp(_gsAnim.landDip,0,Math.min(1,cDt*7.5));
  _gsAnim.airW=lerp(_gsAnim.airW,(grounded||riding||driving||skydiving)?0:1,Math.min(1,cDt*11));
  _gsAnim.rideW=lerp(_gsAnim.rideW,riding?1:0,Math.min(1,cDt*10));
  var gunMode=window.weaponMode&&window.weaponMode!=='sword'&&window.weaponMode!=='unarmed';
  _gsAnim.aimW=lerp(_gsAnim.aimW,(gunMode&&!riding&&!driving&&!skydiving)?1:0,Math.min(1,cDt*10));
  _gsAnim.hurtW=lerp(_gsAnim.hurtW,(combat.hurt>0)?1:0,Math.min(1,cDt*12));

  /* Always reset model pitch/roll before layering active poses */
  b.hs.rotation.x=0;
  b.hs.rotation.z=0;
  b.hs.rotation.y=baseYaw;

  /* 0. Dedicated smooth 58-bone swimming (treading water / freestyle-breaststroke)
        Tilts the whole body root cleanly so the neck bone never stretches! */
  var swimming=(typeof P!=='undefined'&&P.swimming&&!riding&&!driving&&!skydiving);
  if(swimming&&!(window.__heroActions&&window.__heroActions.swim)){
    var sm=clamp(spd/2.6,0,1);
    var sph=t*(sm>0.15?4.6:2.2);
    var sn=Math.sin(sph),cs=Math.cos(sph);
    /* Tilt whole body smoothly forward (treading ~0.28 -> horizontal swim ~1.08 rad)
       so Wade actually swims through water with zero neck stretching */
    b.hs.rotation.x=lerp(0.28,1.08,sm)+Math.sin(sph*0.5)*0.04;
    b.hs.rotation.z=sn*0.08*sm;
    _gsMulRot(b.sp1,0.04*sm,sn*0.12*sm,0,1);
    _gsMulRot(b.sp2,0.02,sn*0.08*sm,0,1);
    _gsMulRot(b.head,lerp(-0.14,-0.32,sm),0,0,1);
    /* Smooth alternating arm pulls (moving) or gentle sculling (idle tread) */
    if(sm>0.15){
      _gsMulRot(b.la,-1.55+sn*0.95*sm,-0.15+cs*0.45*sm,-0.32-Math.max(0,cs)*0.38*sm,1);
      _gsMulRot(b.lf,-0.38-Math.max(0,cs)*0.55*sm,0,0,1);
      _gsMulRot(b.ra,-1.55-sn*0.95*sm,0.15-cs*0.45*sm,0.32+Math.max(0,-cs)*0.38*sm,1);
      _gsMulRot(b.rf,-0.38-Math.max(0,-cs)*0.55*sm,0,0,1);
    }else{
      _gsMulRot(b.la,-0.55+sn*0.22,-0.25+cs*0.35,-0.62,1);
      _gsMulRot(b.lf,-0.65,0,0,1);
      _gsMulRot(b.ra,-0.55-sn*0.22,0.25-cs*0.35,0.62,1);
      _gsMulRot(b.rf,-0.65,0,0,1);
    }
    /* Smooth alternating flutter kick */
    var kick=sm>0.15?0.42:0.22;
    _gsMulRot(b.lul,-0.18+sn*kick,0,-0.08,1);_gsMulRot(b.ll,0.32+Math.max(0,-cs)*0.32,0,0,1);
    _gsMulRot(b.rul,-0.18-sn*kick,0,0.08,1);_gsMulRot(b.rl,0.32+Math.max(0,cs)*0.32,0,0,1);
    _gsMulRot(b.hat,-0.04,0,sn*0.02,1);
    return;
  }

  /* When real baked clips are playing via AnimationMixer (Claude's 16 clips
     include full torso twist, lean, 360 spin, and lunge), DO NOT double-spin
     or overwrite bone axes! Keep only turn-banking, hat flutter, horse saddle
     pose, and block blade cant. */
  if(window.__heroHasCombatClips){
    b.hs.rotation.y=baseYaw;
    b.hs.rotation.x=0;
    b.hs.rotation.z=(move01>0.08&&!riding&&!driving&&!skydiving)?_gsAnim.turnBank*0.42:0;
    _gsMulRot(b.hat,-move01*0.06+Math.sin(t*3.6)*0.018,0,Math.sin(t*2.3)*0.02,1);
    if(_gsAnim.rideW>0.02){
      var rw2=_gsAnim.rideW,hs2=(typeof horseState!=='undefined')?horseState:{speed:0,phase:0};
      var gal2=clamp((hs2.speed||0)/11,0,1),rb2=Math.sin(hs2.phase||0)*0.07*gal2;
      _gsMulRot(b.hips,0.10*gal2-rb2*0.5,0,0,rw2);
      _gsMulRot(b.sp1,0.12+0.26*gal2+rb2,0,-_gsAnim.turnBank*0.35,rw2);
      _gsMulRot(b.lul,-1.18,0,-0.46,rw2);_gsMulRot(b.ll,1.22,0,0,rw2);
      _gsMulRot(b.rul,-1.18,0,0.46,rw2);_gsMulRot(b.rl,1.22,0,0,rw2);
      _gsMulRot(b.la,-0.78-0.16*gal2,0.28,-0.22,rw2);_gsMulRot(b.lf,-0.85,0,0,rw2);
      _gsMulRot(b.ra,-0.78-0.16*gal2,-0.28,0.22,rw2);_gsMulRot(b.rf,-0.85,0,0,rw2);
    }
    if(swordGroup){
      swordGroup.rotation.z=lerp(swordGroup.rotation.z,
        (window.weaponMode==='sword'&&combat.blocking)?0.25:0,Math.min(1,cDt*14));
      swordGroup.rotation.x=lerp(swordGroup.rotation.x,0,Math.min(1,cDt*14));
    }
    return;
  }

  /* 1. Ambient breathing + subtle hat bob + coat wind wave (ALL states) */
  var breath=Math.sin(t*2.15)*(1-move01*0.45);
  _gsMulRot(b.sp1,breath*0.024,0,0,1);
  _gsMulRot(b.sp2,breath*0.018,Math.sin(t*0.9)*0.018,0,1);
  _gsMulRot(b.head,-breath*0.018,Math.sin(t*0.65)*0.032*(1-move01),0,1);
  _gsMulRot(b.hat,-move01*0.08+Math.sin(t*3.8)*0.022,0,Math.sin(t*2.4)*0.025,1);
  var coatSpeed=clamp((riding?(horseState.speed||0):spd)/8,0,1.25);
  for(var ci=0;ci<b.coat.length;ci++){
    var cb=b.coat[ci];
    var wave=Math.sin(t*(2.2+coatSpeed*4.2)+ci*0.85)*(0.035+coatSpeed*0.095);
    var billow=coatSpeed*(cb.lower?0.34:0.18)+(cb.back?coatSpeed*0.16:0)+_gsAnim.landDip*0.26;
    if(cb.side){
      _gsMulRot(cb.b,billow*0.45,0,(cb.left?1:-1)*(billow*0.55+wave*0.8),1);
    }else{
      _gsMulRot(cb.b,cb.back?(billow+wave):(-billow*0.28+wave*0.4),0,wave*0.25,1);
    }
  }
  if(b.scab)_gsMulRot(b.scab,coatSpeed*0.14+Math.sin(t*5.5)*0.02*move01,0,_gsAnim.turnBank*0.45,1);

  /* 2. Driving in car — seated steering posture on real 58 bones */
  if(driving){
    var st=(typeof carState!=='undefined'?carState.steer:0)||0;
    _gsMulRot(b.hips,0.08,0,0,1);
    _gsMulRot(b.sp1,0.12,0,-st*0.08,1);
    _gsMulRot(b.la,-1.08,0.22+st*0.28,-0.16,1);
    _gsMulRot(b.lf,-0.65,0,0,1);
    _gsMulRot(b.ra,-1.08,-0.22+st*0.28,0.16,1);
    _gsMulRot(b.rf,-0.65,0,0,1);
    _gsMulRot(b.lul,-1.35,0,-0.14,1);_gsMulRot(b.ll,1.25,0,0,1);
    _gsMulRot(b.rul,-1.35,0,0.14,1);_gsMulRot(b.rl,1.25,0,0,1);
    return;
  }

  /* 3. Horse riding — full 58-bone seated rider with gallop counter-bounce & reins */
  if(_gsAnim.rideW>0.02){
    var rw=_gsAnim.rideW;
    var hs=(typeof horseState!=='undefined')?horseState:{speed:0,phase:0};
    var gal=clamp((hs.speed||0)/11,0,1);
    var rBounce=Math.sin(hs.phase||0)*0.075*gal;
    _gsMulRot(b.hips,0.10*gal-rBounce*0.5,0,0,rw);
    _gsMulRot(b.sp1,0.12+0.30*gal+rBounce,0,-_gsAnim.turnBank*0.4,rw);
    _gsMulRot(b.sp2,0.08+0.14*gal-rBounce*0.5,0,0,rw);
    _gsMulRot(b.head,-0.14*gal-rBounce*0.4,0,0,rw);
    /* Legs straddle saddle with bent knees in stirrups */
    _gsMulRot(b.lul,-1.18,0,-0.46,rw);_gsMulRot(b.ll,1.22,0,0,rw);_gsMulRot(b.lfoot,-0.18,0,0,rw);
    _gsMulRot(b.rul,-1.18,0,0.46,rw);_gsMulRot(b.rl,1.22,0,0,rw);_gsMulRot(b.rfoot,-0.18,0,0,rw);
    /* Both hands hold reins forward */
    _gsMulRot(b.la,-0.78-0.18*gal,0.28,-0.22,rw);_gsMulRot(b.lf,-0.85,0,0,rw);
    _gsMulRot(b.ra,-0.78-0.18*gal,-0.28,0.22,rw);_gsMulRot(b.rf,-0.85,0,0,rw);
    return;
  }

  /* 4. Sprint forward lean + banking roll into turns */
  if(move01>0.05&&!skydiving){
    _gsMulRot(b.sp1,0.11*move01,0,-_gsAnim.turnBank*0.55,1);
    _gsMulRot(b.sp2,0.06*move01,0,-_gsAnim.turnBank*0.45,1);
    b.hs.rotation.z=_gsAnim.turnBank*0.52;
  }

  /* 5. Jump / Fall / Shock-Absorbing Landing Crouch */
  if(_gsAnim.airW>0.02){
    var aw=_gsAnim.airW;
    var vy=(typeof P!=='undefined'&&P.vy)||0;
    var rising=clamp(vy/7,-1,1);
    _gsMulRot(b.sp1,0.16-rising*0.10,0,0,aw);
    _gsMulRot(b.lul,-0.62-Math.max(0,rising)*0.32,0,-0.10,aw);
    _gsMulRot(b.ll,0.92+Math.max(0,rising)*0.28,0,0,aw);
    _gsMulRot(b.rul,-0.32-Math.max(0,rising)*0.18,0,0.10,aw);
    _gsMulRot(b.rl,0.68,0,0,aw);
    _gsMulRot(b.la,-0.45-Math.max(0,-rising)*0.55,0,-0.38,aw);
    _gsMulRot(b.ra,-0.45-Math.max(0,-rising)*0.55,0,0.38,aw);
  }
  if(_gsAnim.landDip>0.02){
    var ld=_gsAnim.landDip;
    _gsMulRot(b.hips,0.22*ld,0,0,ld);
    _gsMulRot(b.sp1,0.26*ld,0,0,ld);
    _gsMulRot(b.lul,-0.55*ld,0,0,ld);_gsMulRot(b.ll,0.88*ld,0,0,ld);
    _gsMulRot(b.rul,-0.55*ld,0,0,ld);_gsMulRot(b.rl,0.88*ld,0,0,ld);
  }

  /* 6. Dodge / Combat Somersault Roll */
  if(combat.dodge>0){
    var du=clamp(1-combat.dodge/0.42,0,1);
    var dw=Math.sin(du*Math.PI);
    b.hs.rotation.x=du*Math.PI*2;
    _gsMulRot(b.sp1,0.65,0,0,dw);
    _gsMulRot(b.sp2,0.45,0,0,dw);
    _gsMulRot(b.lul,-1.25,0,0,dw);_gsMulRot(b.ll,1.55,0,0,dw);
    _gsMulRot(b.rul,-1.25,0,0,dw);_gsMulRot(b.rl,1.55,0,0,dw);
    _gsMulRot(b.la,-0.85,0.45,0,dw);_gsMulRot(b.ra,-0.85,-0.45,0,dw);
    return;
  }

  /* 7. Hurt Recoil */
  if(_gsAnim.hurtW>0.02){
    var hw=_gsAnim.hurtW;
    _gsMulRot(b.sp1,-0.32,0.18,0.10,hw);
    _gsMulRot(b.head,-0.25,0.22,0,hw);
    _gsMulRot(b.la,-0.35,0,-0.45,hw);
    _gsMulRot(b.ra,-0.35,0,0.45,hw);
  }

  /* 8. Two-handed Tactical Gun Aiming */
  if(_gsAnim.aimW>0.02&&window.weaponMode!=='sword'){
    var gm=_gsAnim.aimW;
    var isPistol=window.weaponMode==='pistol';
    _gsMulRot(b.sp1,0.06,-0.18,0,gm);
    _gsMulRot(b.ra,-1.48,0.10,0.08,gm);
    _gsMulRot(b.rf,-0.12,0,0,gm);
    _gsMulRot(b.la,isPistol?-1.38:-1.32,isPistol?0.42:0.55,-0.15,gm);
    _gsMulRot(b.lf,isPistol?-0.35:-0.62,0,0,gm);
    return;
  }

  /* 9. Sword Combat — full-body legs lunge, torso twist, shoulder whip, coat follow-through */
  var vis=combat.swordAlpha||0;
  if(window.weaponMode==='sword'&&combat.attack>0){
    var dur=Math.max(0.05,combat.attackDur||0.42);
    var u=clamp(1-combat.attack/dur,0,1);
    var s=_gsEaseSlash(u);
    var w=u<0.78?1.0:(1-(u-0.78)/0.22);
    var kind=combat.attackKind||'light';
    var spin=0;
    /* Alternating lead-foot stance per combo step (no stiff identical squat) */
    var leadR=(combat.combo===0||combat.combo===3||kind==='heavy');
    if(grounded){
      _gsMulRot(b.lul,(leadR?-0.38:0.22)*w,0,-0.06*w,w);_gsMulRot(b.ll,(leadR?0.46:0.18)*w,0,0,w);
      _gsMulRot(b.rul,(leadR?0.26:-0.36)*w,0,0.06*w,w);_gsMulRot(b.rl,(leadR?0.18:0.44)*w,0,0,w);
    }else{
      _gsMulRot(b.lul,-0.22*w,0,-0.08*w,w);_gsMulRot(b.ll,0.52*w,0,0,w);
      _gsMulRot(b.rul,0.14*w,0,0.08*w,w);_gsMulRot(b.rl,0.34*w,0,0,w);
    }
    if(kind==='heavy'){
      spin=lerp(-0.45,Math.PI*2+0.2,clamp((u-0.12)/0.58,0,1));
      _gsMulRot(b.sp1,0.22*w,-0.48*s,0,w);
      _gsMulRot(b.ra,-1.35+0.25*s,0.55*s-0.35,-0.55,w);
      _gsMulRot(b.rf,-0.45+0.3*s,0,0,w);
      _gsMulRot(b.rh,0.25*s,-0.25,0.25*s,w);
      _gsMulRot(b.la,-0.45*w,0.45*w,0,w);
    }else if(kind==='airHeavy'){
      _gsMulRot(b.sp1,0.38*w,0,0,w);
      _gsMulRot(b.ra,-2.1*w,0,0.15*w,w);
      _gsMulRot(b.rf,-0.2*w,0,0,w);
      _gsMulRot(b.rh,0.95*w,0,0,w);
    }else if(combat.combo===0){
      _gsMulRot(b.sp1,0.16*s,-0.44*s+0.22,0.08*s,w);
      _gsMulRot(b.sp2,0.09*s,-0.34*s+0.15,0,w);
      _gsMulRot(b.ra,-1.55+1.95*s,-0.45+1.15*s,-0.52+0.88*s,w);
      _gsMulRot(b.rf,-0.55+0.42*s,0,0,w);
      _gsMulRot(b.rh,-0.35+0.95*s,0.25*s,0.18*s,w);
      _gsMulRot(b.la,0.35*s,0.35*w,0,w);
    }else if(combat.combo===1){
      _gsMulRot(b.sp1,0.12*w,0.50*s-0.25,-0.10*s,w);
      _gsMulRot(b.sp2,0.06*w,0.36*s-0.18,0,w);
      _gsMulRot(b.ra,-0.15-1.55*s,0.75-1.45*s,0.55-0.95*s,w);
      _gsMulRot(b.rf,-0.75+0.55*s,0,0,w);
      _gsMulRot(b.rh,0.45-0.85*s,-0.35*s,-0.20*s,w);
      _gsMulRot(b.la,0.25*s,0.25*w,0,w);
    }else if(combat.combo===2){
      spin=lerp(0,Math.PI*2,clamp((u-0.08)/0.62,0,1));
      _gsMulRot(b.sp1,0.22*w,0.38*s,0,w);
      _gsMulRot(b.ra,-1.28*w,0.55*s-0.25,-0.75*w,w);
      _gsMulRot(b.rf,-0.28*w,0,0,w);
      _gsMulRot(b.rh,0.18*w,-0.32*w,0,w);
      _gsMulRot(b.la,-0.65*w,0.55*w,0,w);
    }else{
      _gsMulRot(b.sp1,0.36*s,-0.24*s,0,w);
      _gsMulRot(b.sp2,0.22*s,0.14*s,0,w);
      _gsMulRot(b.ra,-1.45*s+0.25*(1-s),0.10*s,-0.15*w,w);
      _gsMulRot(b.rf,-0.85*(1-clamp(s,0,1)),0,0,w);
      _gsMulRot(b.rh,0.75*clamp(s,0,1),0,0,w);
      _gsMulRot(b.la,0.45*s,0.25*w,0,w);
    }
    b.hs.rotation.y=baseYaw+spin;
    if(swordGroup)swordGroup.rotation.z=lerp(0.0,kind==='airHeavy'?-1.1:(combat.combo===3?0.22:-0.18),w);
  }else if(window.weaponMode==='sword'&&combat.blocking){
    _gsMulRot(b.sp1,0.14,0.28,0,0.88);
    _gsMulRot(b.ra,-1.18,0.62,0.32,0.94);
    _gsMulRot(b.rf,-1.05,0,0,0.94);
    _gsMulRot(b.rh,-0.15,0.48,0.52,0.94);
    _gsMulRot(b.la,-0.45,0.22,0,0.65);
    if(swordGroup)swordGroup.rotation.z=0.35;
  }else if(window.weaponMode==='sword'&&vis>0.05){
    _gsMulRot(b.ra,-0.14*vis,0.08*vis,0,vis);
    _gsMulRot(b.rf,-0.32*vis,0,0,vis);
    if(swordGroup)swordGroup.rotation.z=lerp(swordGroup.rotation.z,0,Math.min(1,cDt*10));
  }else if(swordGroup){
    swordGroup.rotation.z=lerp(swordGroup.rotation.z,0,Math.min(1,cDt*10));
  }

  /* 10. Friendly Wave / Emote on real 58 bones */
  if(typeof ANIM!=='undefined'&&ANIM.emote>0){
    var ew=clamp(ANIM.emote*2,0,1);
    _gsMulRot(b.ra,-2.2,0,0.25+Math.sin(t*9.5)*0.32,ew);
    _gsMulRot(b.rf,-0.45,0,Math.sin(t*9.5)*0.22,ew);
    _gsMulRot(b.head,0.08,0,Math.sin(t*3.2)*0.12,ew);
  }
};
function ensureSwordAttached(){
  /* Always attach directly onto Wade's REAL RightHand bone when wade-rigged.glb is loaded! */
  var bones=_gsGetBones();
  if(bones&&bones.rh){
    if(window.weaponMount.parent!==bones.rh){
      var prevP=window.weaponMount.parent?(window.weaponMount.parent.name||window.weaponMount.parent.type):'none';
      bones.rh.add(window.weaponMount);
      /* Exact palm center between RightHandIndex1/Middle1/Ring1 (+0.040Y) */
      window.weaponMount.position.set(0.008,0.052,0.002);
      /* Aim blade cleanly forward out of Wade's clenched right fist */
      window.weaponMount.rotation.set(0,-Math.PI/2,Math.PI*0.04);
      window.weaponMount.scale.setScalar(0.95);
      if(window.console&&ensureSwordAttached._lastPrev!==prevP){
        ensureSwordAttached._lastPrev=prevP;
        console.info('[sword] attached to RightHand (was parent:',prevP,')');
      }
    }
    return;
  }
  /* Legacy unrigged deformRigs.wade fallback ONLY when rigged hero is NOT loaded */
  var wr=(typeof deformRigs!=='undefined')?deformRigs.wade:null;
  if(!window.__heroRigged&&!window.__heroMixer&&wr&&wr.orient&&player&&player.deformed){
    if(window.weaponMount.parent!==wr.orient){
      wr.orient.add(window.weaponMount);
      window.weaponMount.scale.setScalar(0.56); /* counter orient 1.9x -> world scale */
    }
    var u=wr.uniforms,zc=0.019;
    var elbP={x:-0.005,y:0.04,z:-0.152};
    var shP={x:0,y:0.24,z:-0.114};
    /* hand palm in Wade GLB rest space */
    var p={x:0.025,y:-0.105,z:-0.152};
    var aElb=u.uElbR.value,aArm=u.uArmR.value,aArmZ=u.uArmZR.value;
    var aTw=u.uTwist.value,aLn=u.uLean.value,aRl=u.uTorsoRoll.value;
    var shLift=u.uShLiftR?u.uShLiftR.value:0;
    p.x-=elbP.x;p.y-=elbP.y;p.z-=elbP.z;_dRotZ(p,aElb);
    p.x+=elbP.x;p.y+=elbP.y;p.z+=elbP.z;
    p.x-=shP.x;p.y-=shP.y;p.z-=shP.z;_dRotZ(p,aArm);_dRotX(p,aArmZ);
    p.x+=shP.x;p.y+=shP.y+shLift;p.z+=shP.z;
    _dRotY(p,aTw);
    p.z-=zc;p.y+=0.02;_dRotZ(p,-aLn);_dRotX(p,aRl);p.z+=zc;p.y-=0.02;
    p.x-=__gunRecoil*0.022;
    window.weaponMount.position.set(p.x,p.y,p.z);
    __wmQ.setFromAxisAngle(__axY,aTw);
    __wmQtmp.setFromAxisAngle(__axZ,-aLn);__wmQ.multiply(__wmQtmp);
    __wmQtmp.setFromAxisAngle(__axX,aRl);__wmQ.multiply(__wmQtmp);
    __wmQtmp.setFromAxisAngle(__axX,aArmZ);__wmQ.multiply(__wmQtmp);
    __wmQtmp.setFromAxisAngle(__axZ,aArm+aElb*0.55);__wmQ.multiply(__wmQtmp);
    window.weaponMount.quaternion.copy(__wmQ);
    if(window.weaponMode!=='sword')window.weaponMount.rotateZ(0.08+__gunRecoil*0.35);
    return;
  }
  if(player&&player.armR&&player.armR.el&&window.weaponMount.parent!==player.armR.el){
    player.armR.el.add(window.weaponMount);
    window.weaponMount.position.set(0,-0.42,0.03);
    window.weaponMount.rotation.set(0,Math.PI/2,0);
    window.weaponMount.scale.setScalar(1);
  }
}
function bossDist(){return Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z);}
function showPeril(text,dur){
  var el=document.getElementById('sekiroPeril'),lb=document.getElementById('perilLabel');
  if(!el)return;
  if(lb)lb.textContent=text||'PERILOUS';
  el.classList.add('on');
  boss.perilT=dur||0.85;
  tone(880,0.09,0.07,'sawtooth');tone(540,0.22,0.08,'sawtooth',0.06);
}
function clearPeril(){
  boss.perilT=0;boss.perilous=null;
  var el=document.getElementById('sekiroPeril');
  if(el)el.classList.remove('on');
}
function addBossPosture(amt){
  if(boss.state==='sleep'||boss.defeated||boss.deathblowReady)return;
  boss.posture=Math.min(boss.maxPosture,boss.posture+amt);
  if(boss.posture>=boss.maxPosture){
    boss.posture=boss.maxPosture;
    boss.state='stagger';boss.t=0;boss.deathblowReady=true;clearPeril();
    toast('POSTURE BROKEN','Strike ATK for DEATHBLOW');
    tone(110,0.65,0.11,'sawtooth');tone(1760,0.18,0.06,'triangle');
    combat.hitStop=0.09;combat.shake=0.45;
    spawnBurst(boss.x,heightAt(boss.x,boss.z)+5.2,boss.z,32,3.2,2.8,0xff3b30);
    updateBossHUD();
  }
}
function performDeathblow(){
  if(!boss.deathblowReady||boss.defeated)return false;
  boss.deathblowReady=false;clearPeril();
  boss.deathblows=Math.max(0,boss.deathblows-1);
  boss.posture=0;
  combat.hitStop=0.18;combat.shake=0.85;
  var gy=heightAt(boss.x,boss.z);
  spawnBurst(boss.x,gy+4.8,boss.z,70,4.5,4.2,0xff2b2b);
  spawnBurst(boss.x,gy+4.2,boss.z,40,3.8,3.2,0xffd447);
  spawnDebris(boss.x,gy+5,boss.z,18);
  tone(92,0.55,0.14,'sawtooth');tone(1320,0.22,0.08,'square');noiseBurst(0.28,1600,0.12);
  window.__combatStats.hits++;
  window.__combatStats.lastHitAt=elapsed;
  if(boss.deathblows>0){
    /* Phase 2 resurrection: enraged, faster, more perilous attacks */
    boss.phase=2;
    boss.hp=boss.maxHp;
    boss.state='recover';boss.t=-0.8;
    if(bossGroup)bossGroup.rotation.x=0;
    toast('DEATHBLOW','Phase 2 — Emberfall awakens enraged');
    if(typeof showSubtitle==='function')showSubtitle('Wade','One more Deathblow ends this!',3.2);
  }else{
    boss.hp=0;boss.defeated=true;boss.state='dead';boss.t=0;boss.respawn=180;
    combat.lockOn=false;
    P.hp=100;P.stamina=100;combat.posture=0;combat.swordDmg=1.5;
    toast('SHINOBI EXECUTION','The Emberfall Giant falls. Blade empowered (+50% dmg).');
    setObjective('The giant is defeated. Aetheria breathes again.',
      'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,9);
    tone(523,0.8,0.07,'sine');tone(784,0.9,0.06,'sine',0.2);tone(1046,1.1,0.05,'sine',0.42);
    window.__combatStats.bossDeaths++;
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.sting('boss');
    if(typeof showSubtitle==='function')showSubtitle('Wade','Shinobi Execution. Aetheria breathes again.',4.5);
  }
  updateBossHUD();
  return true;
}
/* Shared GPU geometries/materials — zero mid-fight memory leaks! */
var __sharedDebrisGeo=new THREE.DodecahedronGeometry(0.18,0);
var __sharedDebrisMat=std({color:0x33262c,roughness:0.95,flatShading:true});
var __sharedProjGeo=new THREE.SphereGeometry(0.58,14,11);
var __sharedProjMat=new THREE.MeshBasicMaterial({color:0x39ff7a});
var __sharedRingGeo=new THREE.RingGeometry(1.15,1.55,28);
var __sharedPillarGeo=new THREE.ConeGeometry(1.45,6.8,14);
var __sharedSwGeo=new THREE.RingGeometry(0.68,1.0,32);
__sharedSwGeo.rotateX(-Math.PI/2);
var __shockwaves=[];
function spawnShockwave(x,y,z,color,maxR,dur){
  if(__shockwaves.length>16){
    var oldSw=__shockwaves.shift();scene.remove(oldSw.m);oldSw.m.material.dispose();
  }
  var mat=new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.9,
    side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
  var m=new THREE.Mesh(__sharedSwGeo,mat);
  m.position.set(x,y+0.12,z);m.scale.setScalar(0.35);scene.add(m);
  __shockwaves.push({m:m,t:0,dur:dur||0.38,maxR:maxR||5.0});
}
window.spawnShockwave=spawnShockwave;

/* Pre-allocated Genshin-style floating damage number pool (zero GC!) */
var __dmgPool=[],__dmgCursor=0,__dmgV=new THREE.Vector3();
function _ensureDmgPool(){
  if(__dmgPool.length)return;
  var layer=document.getElementById('dmgLayer');
  if(!layer){
    layer=document.createElement('div');layer.id='dmgLayer';
    layer.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden;';
    document.body.appendChild(layer);
  }
  for(var i=0;i<14;i++){
    var el=document.createElement('div');
    el.style.cssText='position:fixed;left:0;top:0;font-weight:900;font-family:system-ui,-apple-system,sans-serif;'+
      'letter-spacing:.04em;text-shadow:0 2px 6px #000,0 0 12px rgba(0,0,0,.85);will-change:transform,opacity;'+
      'transform:translate(-9999px,-9999px);opacity:0;pointer-events:none;white-space:nowrap;';
    layer.appendChild(el);
    __dmgPool.push({el:el,t:0,dur:0.85,x:0,y:0,z:0,vy:2.4,drift:0});
  }
}
function spawnDamageNumber(text,x,y,z,color,scale){
  _ensureDmgPool();
  var d=__dmgPool[__dmgCursor];__dmgCursor=(__dmgCursor+1)%__dmgPool.length;
  d.t=0.001;d.dur=scale>1.2?0.98:0.76;
  d.x=x+rr(-0.7,0.7);d.y=y+rr(0.1,0.7);d.z=z+rr(-0.7,0.7);
  d.vy=scale>1.2?3.2:2.5;d.drift=rr(-0.9,0.9);
  d.el.textContent=text;
  d.el.style.color=color||'#fff6e0';
  d.el.style.fontSize=Math.round(21*(scale||1))+'px';
  d.el.style.opacity='1';
}
function updateDamageNumbers(dt){
  if(!__dmgPool.length)return;
  var hw=innerWidth*0.5,hh=innerHeight*0.5;
  for(var i=0;i<__dmgPool.length;i++){
    var d=__dmgPool[i];
    if(d.t<=0)continue;
    d.t+=dt;
    if(d.t>=d.dur){d.t=0;d.el.style.opacity='0';d.el.style.transform='translate(-9999px,-9999px)';continue;}
    var u=d.t/d.dur;
    d.y+=d.vy*(1-u*0.72)*dt;d.x+=d.drift*dt;
    __dmgV.set(d.x,d.y,d.z).project(camera);
    if(__dmgV.z>1){d.el.style.opacity='0';continue;}
    var sx=(__dmgV.x+1)*hw,sy=(1-__dmgV.y)*hh;
    var pop=u<0.14?lerp(0.55,1.25,u/0.14):lerp(1.25,0.92,clamp((u-0.14)/0.3,0,1));
    d.el.style.opacity=String(clamp((1-u)*1.8,0,1));
    d.el.style.transform='translate('+sx.toFixed(1)+'px,'+sy.toFixed(1)+'px) translate(-50%,-50%) scale('+pop.toFixed(2)+')';
  }
}

/* Reusable Vector3 scratch objects for zero-GC trail/gun updates */
var __swTipW=new THREE.Vector3(),__swBaseW=new THREE.Vector3();
var __swDirW=new THREE.Vector3(),__swInnerW=new THREE.Vector3(),__swOuterW=new THREE.Vector3();
var __swTmp=new THREE.Vector3();

function damageBoss(amount,heavy){
  if(boss.state==='sleep'||boss.defeated)return;
  if(boss.deathblowReady){performDeathblow();return;}
  var dealt=Math.round(amount*combat.swordDmg);
  boss.hp-=dealt;
  var posDmg=heavy?24:12;
  if(boss.state==='recover'||boss.state==='stagger')posDmg*=1.6;
  boss.flash=1;boss.recoil=heavy?1.0:0.55;
  window.__combatStats.hits++;
  window.__combatStats.damage+=dealt;
  window.__combatStats.lastDamage=dealt;
  window.__combatStats.lastHitAt=elapsed;
  var fill=document.getElementById('bossFill');
  if(fill){fill.classList.add('hit');
    clearTimeout(damageBoss._ht);
    damageBoss._ht=setTimeout(function(){fill.classList.remove('hit');},140);}
  combat.hitStop=heavy?0.075:0.042;
  combat.shake=Math.min(0.62,combat.shake+(heavy?0.34:0.16));
  combat.comboCount++;combat.comboTimer=3.0;
  var bgy=heightAt(boss.x,boss.z);
  var hitX=lerp(P.pos.x,boss.x,0.62),hitZ=lerp(P.pos.z,boss.z,0.62);
  spawnBurst(hitX,bgy+3.4,hitZ,heavy?28:18,2.8,2.8,heavy?0xffd447:0xfff1cc);
  spawnBurst(hitX,bgy+3.1,hitZ,heavy?14:8,2.0,1.9,0xff6b2b);
  spawnDamageNumber(String(dealt)+(heavy?'!':''),hitX,bgy+4.6,hitZ,
    boss.state==='stagger'?'#ffdf6b':heavy?'#ff9e3d':'#ffffff',heavy?1.5:1.15);
  spawnShockwave(hitX,bgy+0.2,hitZ,heavy?0xffb833:0xffe6b0,heavy?5.4:3.2,0.32);
  spawnDebris(boss.x+rr(-1.5,1.5),bgy+rr(2,5.5),boss.z+rr(-1.5,1.5),heavy?6:3);
  tone(heavy?160:290,0.12,0.085,'sawtooth');noiseBurst(0.09,2200,0.065);
  addBossPosture(posDmg);
  if(boss.hp<=0&&!boss.defeated){
    boss.hp=1;
    boss.posture=boss.maxPosture;
    boss.state='stagger';boss.t=0;boss.deathblowReady=true;clearPeril();
    toast('DEATHBLOW READY','Strike ATK to execute!');
    spawnDamageNumber('BREAK!',boss.x,bgy+6.5,boss.z,'#ff4d3b',1.65);
    tone(110,0.55,0.1,'sawtooth');
  }
  updateBossHUD();
}
function damagePlayer(amount,fromX,fromZ){
  if(boss.defeated)return;
  /* Mikiri Counter: dodge into a perilous lunge/thrust */
  if(boss.perilous==='thrust'&&combat.dodge>0&&!boss.mikiriDone){
    boss.mikiriDone=true;clearPeril();
    combat.hitStop=0.11;combat.shake=0.5;
    combat.posture=Math.max(0,combat.posture-20);
    toast('MIKIRI COUNTER','Thrust crushed — massive posture damage!');
    tone(1480,0.2,0.09,'square');tone(210,0.28,0.11,'sawtooth');
    spawnBurst(P.pos.x,P.pos.y+1.4,P.pos.z,32,3.0,2.5,0xff5a2a);
    spawnBurst(P.pos.x,P.pos.y+1.6,P.pos.z,18,2.4,2.2,0xffd447);
    addBossPosture(55);
    return;
  }
  if(combat.iframes>0)return;
  /* Perilous attacks cannot be blocked cleanly (must Jump sweep or Mikiri thrust) */
  var canBlock=!boss.perilous;
  if(canBlock&&combat.parryWindow>0){
    combat.parryWindow=0;combat.hitStop=0.075;combat.shake=0.38;
    combat.parryPose=0.45;
    combat.posture=Math.min(combat.maxPosture-1,combat.posture+8);
    toast('DEFLECTED','Perfect clang — posture damaged!');
    tone(1760,0.22,0.08,'square');tone(1180,0.26,0.06,'triangle',0.02);
    noiseBurst(0.11,4200,0.09);
    spawnBurst(P.pos.x,P.pos.y+1.5,P.pos.z,26,2.8,2.4,0xffe46b);
    addBossPosture(42);
    return;
  }
  if(canBlock&&combat.blocking){
    amount*=0.18;P.stamina=Math.max(0,P.stamina-16);
    combat.posture=Math.min(combat.maxPosture,combat.posture+28);
    combat.blockHit=0.38;
    tone(420,0.15,0.06,'square');
    spawnBurst(P.pos.x,P.pos.y+1.4,P.pos.z,10,1.6,1.6,0xffd7fb);
    if(combat.posture>=combat.maxPosture){
      combat.posture=45;combat.hurt=0.55;combat.blocking=false;
      toast('POSTURE BROKEN','Block shattered — dodge or deflect!');
      tone(120,0.35,0.1,'sawtooth');
    }
  }else{
    combat.hurt=0.45;combat.shake=Math.min(0.7,combat.shake+0.42);
    combat.hurtDir=Math.atan2(fromX-P.pos.x,fromZ-P.pos.z)-P.facing;
    combat.posture=Math.min(combat.maxPosture,combat.posture+18);
    tone(140,0.3,0.09,'sawtooth');noiseBurst(0.18,500,0.09);
  }
  P.hp-=amount;
  var ka=Math.atan2(P.pos.x-fromX,P.pos.z-fromZ);
  P.vel.x+=Math.sin(ka)*7;P.vel.z+=Math.cos(ka)*7;
  if(P.hp<=0&&!(typeof ANIM!=='undefined'&&ANIM.dead>0)){
    if(typeof ANIM!=='undefined')ANIM.dead=1.7;
    if(typeof animPlay==='function')animPlay('combat-death',1);
    window.__combatStats.playerDeaths++;
    toast('DEATH','The giant waits. Master deflects and try again.');
  }
}
function respawnAfterDeath(){
  P.hp=100;P.stamina=100;combat.posture=0;
  P.pos.set(ARENA.x,heightAt(ARENA.x,ARENA.z+ARENA.r-4),ARENA.z+ARENA.r-4);
  P.vel.set(0,0,0);P.vy=0;P.grounded=true;
  keys={};jumpQueued=false;
  combat.attack=0;combat.blocking=false;combat.lockOn=false;
  combat.dodge=0;combat.comboCount=0;combat.iframes=1.2;
  projectiles.forEach(function(pr){scene.remove(pr.m);});projectiles.length=0;
  pillars.forEach(function(pil){
    if(pil.ring)scene.remove(pil.ring);
    if(pil.mesh)scene.remove(pil.mesh);
  });pillars.length=0;
  debris.forEach(function(db){scene.remove(db.m);});debris.length=0;
  __shockwaves.forEach(function(sw){scene.remove(sw.m);sw.m.material.dispose();});__shockwaves.length=0;
  boss.hp=boss.maxHp;boss.phase=1;boss.state='sleep';boss.poise=100;
  boss.posture=0;boss.deathblows=boss.maxDeathblows;boss.deathblowReady=false;
  boss.perilous=null;boss.perilT=0;
  boss.x=ARENA.x;boss.z=ARENA.z-8;boss.ry=0;boss.t=0;boss.defeated=false;
  if(bossGroup){bossGroup.rotation.x=0;
    bossGroup.position.set(boss.x,heightAt(boss.x,boss.z),boss.z);}
  if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('frontier',
    {manual:true,holdMs:1500});
  if(typeof animPlay==='function')animPlay('combat-getup',0.95);
  updateBossHUD();
}
function spawnDebris(x,y,z,n){
  for(var i=0;i<n;i++){
    if(debris.length>=42){var old=debris.shift();scene.remove(old.m);}
    var m=new THREE.Mesh(__sharedDebrisGeo,__sharedDebrisMat);
    m.scale.setScalar(rr(0.55,1.65));
    m.position.set(x,y,z);m.castShadow=false;scene.add(m);
    debris.push({m:m,vx:rr(-3.8,3.8),vy:rr(2.2,6.8),vz:rr(-3.8,3.8),
      rx:rr(-7,7),rz:rr(-7,7),life:rr(0.95,1.7)});
  }
}
function _executeStrikeHit(kind){
  if(window.AETHERIA_WATER&&P.inWater)
    window.AETHERIA_WATER.impact({type:'sword',
      x:P.pos.x+Math.sin(P.facing)*1.6,
      z:P.pos.z+Math.cos(P.facing)*1.6,
      speed:kind==='heavy'?9:6,radius:1.6,
      strength:kind==='heavy'?0.9:0.55});
  var gy=groundAt(P.pos.x,P.pos.z);
  if(kind==='heavy'||kind==='airHeavy'||combat.combo===2){
    spawnShockwave(P.pos.x,gy,P.pos.z,
      kind==='heavy'||kind==='airHeavy'?0xffd447:0x5ce2ff,
      kind==='airHeavy'?6.4:kind==='heavy'?5.2:4.2,0.34);
  }
  /* Auto-wake sleeping boss when struck inside the arena */
  if(boss.state==='sleep'&&!boss.defeated&&bossDist()<ARENA.r+2){
    boss.state='chase';boss.t=0;
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('boss',{manual:true,holdMs:2500});
    updateBossHUD();
  }
  /* Hit ANY of the 4 live bosses within generous fair reach */
  var reach=kind==='heavy'||kind==='airHeavy'?7.8:
    kind==='thrust'?8.2:kind==='kick'?5.6:6.8;
  var base=kind==='heavy'?112:kind==='airHeavy'?150:kind==='air'?74:
    kind==='thrust'?92:kind==='uppercut'?96:kind==='kick'?48:
    62+combat.combo*14;
  if(boss.state!=='sleep'&&!boss.defeated&&bossDist()<reach){
    damageBoss(boss.state==='stagger'?base*1.65:base,kind==='heavy'||kind==='airHeavy'||combat.combo===3);
  }
  if(window.__extraBosses&&window.__damageExtraBoss){
    for(var ebi=0;ebi<window.__extraBosses.length;ebi++){
      var eb=window.__extraBosses[ebi];
      if(!eb.defeated&&Math.hypot(eb.x-P.pos.x,eb.z-P.pos.z)<reach){
        window.__damageExtraBoss(eb,base,kind==='heavy'||kind==='airHeavy'||combat.combo===3);
      }
    }
  }
}
function startAttack(kind){
  if(riding||driving||skydiving)return;
  /* Genshin-style input buffering: pressing ATK during the back half
     of a swing queues the next combo hit seamlessly — zero dropped inputs! */
  if(combat.attack>0){
    var durNow=Math.max(0.05,combat.attackDur||0.42);
    if(combat.attack<durNow*0.64)combat.bufferedAttack=kind;
    return;
  }
  if(!combat.drawn&&kind!=='kick'){
    if(window.weaponMode==='sword'){combat.drawn=true;combat.lastUseT=elapsed;}
    else return;
  }
  combat.lastUseT=elapsed;
  combat.bufferedAttack=null;
  if(boss.deathblowReady&&!boss.defeated&&bossDist()<11.0){
    performDeathblow();
    return;
  }
  var cost=kind==='heavy'?22:kind==='airHeavy'?26:
    kind==='thrust'?14:kind==='uppercut'?16:kind==='kick'?8:10;
  if(P.stamina<cost){toast('Exhausted','Stamina too low');return;}
  P.stamina-=cost;
  combat.attackKind=kind;
  combat.attack=kind==='heavy'||kind==='airHeavy'?0.50:
    kind==='thrust'?0.32:kind==='uppercut'?0.44:kind==='kick'?0.34:0.32;
  combat.attackDur=combat.attack;
  combat.attackSeq=(combat.attackSeq||0)+1;
  if(kind==='light'){
    if(combat.comboTimer<=0||combat.comboInit){combat.combo=3;combat.comboInit=false;}
    combat.combo=(combat.combo+1)%4; /* forehand, backhand, 360 spin, lunge thrust */
    combat.comboTimer=2.2;
  }
  /* Magnetic auto-target facing toward nearest LIVE boss (all 4!) within 22 m */
  var nb=window.__nearestLiveBoss?window.__nearestLiveBoss(22):null;
  var la=nb?Math.atan2(nb.x-P.pos.x,nb.z-P.pos.z):
    ((combat.lockOn&&!boss.defeated)?Math.atan2(boss.x-P.pos.x,boss.z-P.pos.z):P.facing);
  P.facing=la;
  var lunge=P.grounded?(kind==='heavy'?7.2:kind==='thrust'?9.0:
    kind==='kick'?4.6:(combat.combo===3?8.2:combat.combo===2?5.2:5.8)):3.6;
  if(kind==='uppercut'&&P.grounded){P.vy=3.8;P.grounded=false;
    if(typeof LOCO!=='undefined')LOCO.airT=0.02;}
  P.vel.x=Math.sin(la)*lunge;P.vel.z=Math.cos(la)*lunge;
  if(kind==='airHeavy'){P.vy=-14;P.grounded=false;}
  tone(kind==='heavy'?480:740+combat.combo*75,0.12,0.038,'sine');
  combat.hitPending=true;
  combat.hitAt=kind==='heavy'?0.36:kind==='thrust'?0.32:0.24;
}
function startDodge(){
  if(combat.dodge>0||riding||driving)return;
  if(P.stamina<14)return;
  P.stamina-=14;
  combat.dodge=0.40;combat.iframes=0.38;combat.attack=0;combat.hitPending=false;combat.bufferedAttack=null;
  combat.blocking=false;
  var da=P.facing;
  var nb=window.__nearestLiveBoss?window.__nearestLiveBoss(26):null;
  if(combat.lockOn&&nb){
    var strafe=(keys.KeyA?1:0)-(keys.KeyD?1:0);
    var back=keys.KeyS?1:0;
    da=Math.atan2(nb.x-P.pos.x,nb.z-P.pos.z)+strafe*1.35+back*Math.PI;
  }
  combat.dodgeDirRel=da-P.facing;
  combat.dodgeAir=!P.grounded;
  var spd=P.grounded?12.2:14.0; /* crisp dodge dash / air dash */
  P.vel.x=Math.sin(da)*spd;P.vel.z=Math.cos(da)*spd;
  if(!P.grounded){P.vy=Math.max(P.vy,1.8);combat.airDashUsed=true;}
  spawnBurst(P.pos.x,P.pos.y+0.15,P.pos.z,10,1,0.8,0xd8c49a);
  noiseBurst(0.12,920,0.045);
}
function bossAttack(kind){
  boss.state='windup';boss.t=0;boss.attackKind=kind;
  boss.flash=0.7;boss.perilous=null;boss.mikiriDone=false;
  var bgy=heightAt(boss.x,boss.z);
  var isChain=(boss.comboQueue&&boss.comboQueue._chained);
  var windSec=(kind==='flame'?0.76:0.64)*(isChain?0.72:1.0);
  if(kind==='sweep'){
    if(boss.phase>=2||rnd()<0.4){
      boss.perilous='sweep';
      showPeril('SWEEP — JUMP',0.85);
    }
    if(window.__vfx)window.__vfx.ring(boss.x,bgy,boss.z,9.5,windSec,0xff4020);
    else spawnShockwave(boss.x,bgy+0.15,boss.z,boss.perilous?0xff3b30:0x39ff7a,9.5,0.68);
  }else if(kind==='lunge'){
    boss.perilous='thrust';
    showPeril('THRUST — DODGE / MIKIRI',0.85);
    var lx=boss.x+Math.sin(boss.ry)*3.8,lz=boss.z+Math.cos(boss.ry)*3.8;
    if(window.__vfx)window.__vfx.ring(lx,bgy,lz,6.5,windSec,0xff4020);
    else spawnShockwave(lx,bgy+0.15,lz,0xff3b30,5.2,0.62);
  }else if(kind==='eruption'||kind==='pillars'){
    if(window.__vfx)window.__vfx.ring(boss.x,bgy,boss.z,12.5,windSec,0xff4020);
    else spawnShockwave(boss.x,bgy+0.15,boss.z,0x39ff7a,11.0,0.78);
    tone(145,0.55,0.08,'sawtooth');
  }else{
    tone(196,0.5,0.06,'sawtooth');
  }
}
function bossStrike(){
  var kind=boss.attackKind,d=bossDist();
  var gy=heightAt(boss.x,boss.z);
  combat.shake=Math.min(0.68,combat.shake+0.34);
  if(kind==='sweep'||kind==='lunge'){
    noiseBurst(0.35,260,0.13);
    var ix=boss.x+Math.sin(boss.ry)*4.4,iz=boss.z+Math.cos(boss.ry)*4.4;
    if(window.__vfx)window.__vfx.slam(ix,gy,iz,kind==='lunge'?7.5:9.2);
    spawnBurst(ix,gy+1.2,iz,26,3,2.4,0x39ff7a);
    spawnShockwave(ix,gy+0.15,iz,kind==='lunge'?0xff4d3b:0x39ff7a,kind==='lunge'?7.5:9.2,0.42);
    spawnDebris(ix,gy+0.6,iz,8);
    var angTo=Math.atan2(P.pos.x-boss.x,P.pos.z-boss.z);
    var dAng=Math.abs(((angTo-boss.ry+Math.PI*3)%(Math.PI*2))-Math.PI);
    var maxHitY=boss.perilous==='sweep'?gy+2.4:gy+4.5;
    if(d<(kind==='lunge'?11:9.5)&&dAng<1.3&&P.pos.y<maxHitY)
      damagePlayer(kind==='lunge'?34:27,boss.x,boss.z);
  }else if(kind==='flame'){
    var volley=boss.phase>=2?3:1;
    for(var vi=0;vi<volley;vi++){
      var m=new THREE.Mesh(__sharedProjGeo,__sharedProjMat);
      m.position.set(boss.x,gy+8.2,boss.z);
      scene.add(m);
      var tx=P.pos.x,tz=P.pos.z,ty=P.pos.y+1.2;
      var dx=tx-m.position.x,dy=ty-m.position.y,dz=tz-m.position.z;
      var dl=Math.hypot(dx,dy,dz)||1,spd=17+boss.phase*2.5;
      var spreadA=(vi-(volley-1)*0.5)*0.22;
      var cs=Math.cos(spreadA),sn=Math.sin(spreadA);
      var vx0=dx/dl*spd,vz0=dz/dl*spd;
      projectiles.push({m:m,vx:vx0*cs-vz0*sn,vy:dy/dl*spd,vz:vx0*sn+vz0*cs,life:4});
    }
    noiseBurst(0.4,700,0.1);
  }else if(kind==='pillars'||kind==='eruption'){
    if(window.__vfx)window.__vfx.slam(boss.x,gy,boss.z,14.0);
    spawnShockwave(boss.x,gy+0.15,boss.z,0x39ff7a,14.0,0.52);
    var n=kind==='eruption'?9:5;
    for(var i=0;i<n;i++){
      var px=i===0?P.pos.x:P.pos.x+rr(-9,9);
      var pz=i===0?P.pos.z:P.pos.z+rr(-9,9);
      var ring=new THREE.Mesh(__sharedRingGeo,
        new THREE.MeshBasicMaterial({color:0x39ff7a,transparent:true,opacity:0.9,
          side:THREE.DoubleSide,depthWrite:false}));
      ring.rotation.x=-Math.PI/2;
      ring.position.set(px,heightAt(px,pz)+0.14,pz);scene.add(ring);
      pillars.push({x:px,z:pz,t:-i*0.09,ring:ring,mesh:null,done:false});
    }
    tone(110,0.6,0.08,'sawtooth');
  }
}
function updateBossHUD(){
  var bar=document.getElementById('bossBar');
  if(!bar)return;
  var show=boss.state!=='sleep'&&!boss.defeated;
  bar.style.display=show?'block':'none';
  document.body.classList.toggle('boss-bar-on',show||!!window.__activeExtraBoss);
  if(show){
    document.getElementById('bossFill').style.width=
      Math.max(0,boss.hp/boss.maxHp*100)+'%';
    var bp=document.getElementById('bossPostureFill');
    if(bp){
      var bpPct=clamp(boss.posture/boss.maxPosture*100,0,100);
      bp.style.width=bpPct+'%';
      bp.classList.toggle('hot',bpPct>=75);
    }
    var n1=document.getElementById('bossNode1'),n2=document.getElementById('bossNode2');
    if(n1)n1.classList.toggle('on',boss.deathblows>=1);
    if(n2)n2.classList.toggle('on',boss.deathblows>=2);
  }
  var ppBar=document.getElementById('playerPostureBar');
  var ppFill=document.getElementById('playerPostureFill');
  if(ppBar&&ppFill){
    var showPP=(show&&combat.posture>1)||combat.posture>5;
    ppBar.classList.toggle('on',showPP);
    var ppPct=clamp(combat.posture/combat.maxPosture*100,0,100);
    ppFill.style.width=ppPct+'%';
    ppFill.classList.toggle('hot',ppPct>=75);
  }
  var dbEl=document.getElementById('sekiroDeathblow');
  if(dbEl)dbEl.classList.toggle('on',Boolean(show&&boss.deathblowReady));
  var atkEl=document.getElementById('attackBtn');
  if(atkEl){
    if(show&&boss.deathblowReady){
      if(!boss.__execLabel){boss.__execLabel=true;atkEl.textContent='EXEC';atkEl.classList.add('exec');}
    }else if(boss.__execLabel){
      boss.__execLabel=false;
      atkEl.classList.remove('exec');
      atkEl.textContent=(window.weaponMode&&window.weaponMode!=='sword')?'FIRE':'ATK';
    }
  }
  var blade=document.getElementById('swordHpFill');
  if(blade)blade.style.width=Math.max(0,P.hp)+'%';
  var combo=document.getElementById('comboCount');
  if(combo){
    combo.style.display=combat.comboCount>1?'block':'none';
    combo.textContent=combat.comboCount+' HITS';
  }
}
function updateCombat(dt,t){
  /* Distance-gate both boss point lights (<90m fade) so distant meadow/village
     fragments pay zero point-light shading cost! */
  var __bdLight=(typeof boss!=='undefined'&&typeof P!=='undefined')?Math.hypot(ARENA.x-P.pos.x,ARENA.z-P.pos.z):999;
  var __lf=1-sstep(45,90,__bdLight);
  if(window.__arenaLight){
    var __alOn=__bdLight<90&&!boss.defeated;
    window.__arenaLight.visible=__alOn;
    if(__alOn)window.__arenaLight.intensity=(window.__arenaLight.userData.baseIntensity||46)*__lf;
  }
  if(window.__bossGlowLight){
    var __bgDist=(typeof boss!=='undefined'&&typeof P!=='undefined')?Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z):999;
    var __bgOn=__bgDist<90&&!boss.defeated;
    var __bgf=1-sstep(45,90,__bgDist);
    window.__bossGlowLight.visible=__bgOn;
    if(__bgOn)window.__bossGlowLight.intensity=(window.__bossGlowLight.userData.baseIntensity||28)*__bgf;
  }
  ensureSwordAttached();
  /* Genshin-style sword materialize & auto-vanish when not in use */
  var swordMode=(window.weaponMode==='sword')&&!driving&&!riding&&!skydiving;
  if(combat.swordAlpha===undefined)combat.swordAlpha=0;
  if(combat.lastUseT===undefined)combat.lastUseT=-99;
  if(combat.blocking||combat.parryWindow>0||combat.attack>0)combat.lastUseT=elapsed;
  var nearBossAwake=(typeof boss!=='undefined'&&boss.state!=='sleep'&&!boss.defeated&&bossDist()<22);
  var wantSword=swordMode&&((elapsed-combat.lastUseT<2.6)||combat.attack>0||combat.blocking||nearBossAwake);
  var prevAlpha=combat.swordAlpha;
  if(wantSword){
    combat.swordAlpha=Math.min(1,combat.swordAlpha+dt*7.5);
    if(prevAlpha<0.05&&combat.swordAlpha>=0.05){
      var sp0=new THREE.Vector3(P.pos.x,P.pos.y+1.15,P.pos.z);
      if(swordGroup)swordGroup.getWorldPosition(sp0);
      spawnBurst(sp0.x,sp0.y,sp0.z,10,1.2,1.3,0xffe9b5);
      tone(980,0.09,0.03,'triangle');
    }
  }else{
    combat.swordAlpha=Math.max(0,combat.swordAlpha-dt*2.4);
    if(prevAlpha>0.55&&combat.swordAlpha<=0.55){
      var sp1=new THREE.Vector3(P.pos.x,P.pos.y+1.15,P.pos.z);
      if(swordGroup)swordGroup.getWorldPosition(sp1);
      spawnBurst(sp1.x,sp1.y,sp1.z,16,1.4,1.6,0xffd86b);
    }
  }
  if(swordGroup){
    var sa=combat.swordAlpha;
    swordGroup.visible=swordMode&&sa>0.02;
    if(swordGroup.visible){
      var sc=0.25+0.75*(sa*sa*(3-2*sa));
      swordGroup.scale.set(sc,sc,sc);
    }
  }
  if(window.pistolGroup)window.pistolGroup.visible=combat.drawn&&window.weaponMode==='pistol';
  if(window.shotgunGroup)window.shotgunGroup.visible=combat.drawn&&window.weaponMode==='shotgun';
  if(window.rifleGroup)window.rifleGroup.visible=combat.drawn&&window.weaponMode==='rifle';
  if(window.sniperGroup)window.sniperGroup.visible=combat.drawn&&window.weaponMode==='sniper';
  __gunCooldown=Math.max(0,__gunCooldown-dt);
  __gunRecoil*=Math.pow(0.002,dt);
  if(window.__recoilPitch>0.0005){
    camPitch=clamp(camPitch+window.__recoilPitch*dt*14,-0.12,1.25);
    window.__recoilPitch*=Math.pow(0.004,dt);
  }
  /* subtle sniper scope FOV zoom */
  var targetFov=(combat.drawn&&window.weaponMode==='sniper'&&!driving&&!riding)?34:55;
  if(Math.abs(camera.fov-targetFov)>0.2){
    camera.fov=lerp(camera.fov,targetFov,Math.min(1,dt*8));
    camera.updateProjectionMatrix();
  }
  if(__reloadT>0){
    __reloadT-=dt;
    if(__reloadT<=0){
      __ammo[window.weaponMode]=__magMax[window.weaponMode];
      if(typeof tone==='function')tone(680,0.08,0.04,'triangle');
    }
    _updateAmmoHUD();
  }
  /* update ejecting shell casings with gravity & ground bounce */
  for(var ci=__casings.length-1;ci>=0;ci--){
    var cs=__casings[ci];cs.life-=dt;
    if(cs.life<=0){scene.remove(cs.m);__casings.splice(ci,1);continue;}
    cs.vy-=9.8*dt;
    cs.m.position.x+=cs.vx*dt;cs.m.position.y+=cs.vy*dt;cs.m.position.z+=cs.vz*dt;
    cs.m.rotation.x+=cs.rx*dt;cs.m.rotation.z+=cs.rz*dt;
    var cgy=heightAt(cs.m.position.x,cs.m.position.z)+0.02;
    if(cs.m.position.y<cgy){
      cs.m.position.y=cgy;
      cs.vy=Math.abs(cs.vy)*0.32;
      cs.vx*=0.48;cs.vz*=0.48;cs.rx*=0.4;cs.rz*=0.4;
      if(!cs.bounced){cs.bounced=true;if(typeof tone==='function')tone(1850+Math.random()*600,0.025,0.012,'sine');}
    }
  }
  var chEl=document.getElementById('crosshair');
  if(__hmT>0){__hmT-=dt;if(chEl)chEl.classList.add('hit');}
  else if(chEl)chEl.classList.remove('hit');
  if(__bossBeacon){
    var __bDist=Math.hypot(ARENA.x-P.pos.x,ARENA.z-P.pos.z);
    var __bFade=sstep(28,68,__bDist);
    __bossBeacon.visible=!boss.defeated&&__bFade>0.02;
    if(__bossBeacon.visible&&__bossBeacon.material.uniforms){
      __bossBeacon.material.uniforms.uTime.value=t;
      __bossBeacon.material.uniforms.uAlpha.value=0.38*__bFade;
    }
    __bossBeacon.position.x=boss.x;__bossBeacon.position.z=boss.z;
  }
  if(window.__arenaRuneRing&&!boss.defeated&&__bdLight<95){
    window.__arenaRuneRing.material.opacity=boss.state==='sleep'?0.24+0.10*Math.sin(t*1.6):0.34+0.14*Math.sin(t*2.8);
  }
  if(window.__bossPoolMats&&window.__bossPoolMats.length){
    for(var pmi=0;pmi<window.__bossPoolMats.length;pmi++){
      var pm=window.__bossPoolMats[pmi];
      pm.opacity=Math.min(0.48,(pm.userData.baseOp||0.36)*(0.74+0.26*Math.sin(t*1.35+(pm.userData.ph||0))));
    }
  }
  var blEl=document.getElementById('bossLoc');
  if(blEl){
    if(boss.defeated)blEl.textContent='Final Boss: DEFEATED';
    else{
      var bd=Math.round(Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z));
      var ang=Math.atan2(boss.x-P.pos.x,boss.z-P.pos.z);
      var dirs=['S','SW','W','NW','N','NE','E','SE'];
      var di=Math.round(((ang+Math.PI)/(Math.PI*2))*8)%8;
      blEl.textContent=bd<36?'☠ FIGHTING FINAL BOSS':'☠ Final Boss: '+bd+' m '+dirs[di];
    }
  }
  if(__flashT>0){__flashT-=dt;if(__flashT<=0&&window.__muzzleFlash)window.__muzzleFlash.visible=false;}
  if(window.__tracers&&window.__tracers.length){
    for(var tri=window.__tracers.length-1;tri>=0;tri--){
      var tr=window.__tracers[tri];tr.life-=dt;
      if(tr.m.material)tr.m.material.opacity=Math.max(0,tr.life/0.085);
      if(tr.life<=0){scene.remove(tr.m);tr.m.geometry.dispose();tr.m.material.dispose();window.__tracers.splice(tri,1);}
    }
  }
  if(combat.hitStop>0){combat.hitStop-=dt;dt*=0.12;}
  if(window.updateBossPack)window.updateBossPack(dt,t);
  var prevAtk=combat.attack;
  combat.attack=Math.max(0,combat.attack-dt);
  if(combat.hitPending&&combat.attack>0){
    var uAtk=1-combat.attack/Math.max(0.05,combat.attackDur||0.42);
    if(uAtk>=(combat.hitAt||0.38)){
      combat.hitPending=false;
      _executeStrikeHit(combat.attackKind||'light');
    }
  }
  if(prevAtk>0&&combat.attack<=0&&combat.bufferedAttack){
    var nextAtk=combat.bufferedAttack;
    combat.bufferedAttack=null;
    startAttack(nextAtk);
  }
  combat.dodge=Math.max(0,combat.dodge-dt);
  combat.iframes=Math.max(0,combat.iframes-dt);
  combat.parryWindow=Math.max(0,combat.parryWindow-dt);
  combat.hurt=Math.max(0,combat.hurt-dt);
  combat.blockHit=Math.max(0,combat.blockHit-dt);
  combat.parryPose=Math.max(0,combat.parryPose-dt);
  combat.shake=Math.max(0,combat.shake-dt*1.9);
  /* Animate shockwaves + floating damage numbers */
  for(var swi=__shockwaves.length-1;swi>=0;swi--){
    var sw=__shockwaves[swi];sw.t+=dt;
    if(sw.t>=sw.dur){scene.remove(sw.m);sw.m.material.dispose();__shockwaves.splice(swi,1);continue;}
    var swU=sw.t/sw.dur,swEase=1-Math.pow(1-swU,3);
    sw.m.scale.setScalar(lerp(0.35,sw.maxR,swEase));
    sw.m.material.opacity=Math.max(0,(1-swU)*0.9);
  }
  updateDamageNumbers(dt);
  /* Sekiro HP-coupled player posture recovery (slower at low vitality) */
  if(combat.posture>0&&combat.hurt<=0){
    var pHpRatio=clamp(P.hp/100,0.2,1);
    var pDecay=(combat.blocking?20:11)*pHpRatio;
    combat.posture=Math.max(0,combat.posture-pDecay*dt);
  }
  if(boss.perilT>0){
    boss.perilT-=dt;
    if(boss.perilT<=0){
      var perilEl=document.getElementById('sekiroPeril');
      if(perilEl)perilEl.classList.remove('on');
    }
  }
  if(combat.comboTimer>0){combat.comboTimer-=dt;
    if(combat.comboTimer<=0)combat.comboCount=0;}
  if(P.grounded)combat.airDashUsed=false;
  /* Genshin-style 32-segment vertex-colored crescent slash trail (zero-GC!) */
  var trailActive=!window.__vfx&&swordGroup&&swordGroup.visible&&combat.attack>0.04;
  trailMesh.visible=trailActive;
  if(trailActive){
    var TN=trailMesh.userData.n||32;
    swordTip.getWorldPosition(__swTipW);
    swordGroup.getWorldPosition(__swBaseW);
    __swDirW.subVectors(__swTipW,__swBaseW);
    __swInnerW.copy(__swBaseW).addScaledVector(__swDirW,0.26);
    __swOuterW.copy(__swBaseW).addScaledVector(__swDirW,combat.attackKind==='heavy'?1.24:1.10);
    var __tp=window.__trailPool;
    if(!__tp||__tp.length!==TN){
      __tp=window.__trailPool=[];
      for(var pi0=0;pi0<TN;pi0++)__tp.push({tip:new THREE.Vector3(),base:new THREE.Vector3()});
    }
    var __pushSlot=function(tipV,baseV){
      var reused=(trailPts.length>=TN)?trailPts.pop():__tp[trailPts.length];
      reused.tip.copy(tipV);reused.base.copy(baseV);
      trailPts.unshift(reused);
    };
    if(trailPts.length>0){
      var prevPt=trailPts[0];
      if(prevPt.tip.distanceTo(__swOuterW)>0.15){
        var __midTip=(window.__midTipTmp||(window.__midTipTmp=new THREE.Vector3())).copy(prevPt.tip).lerp(__swOuterW,0.5);
        var __midBase=(window.__midBaseTmp||(window.__midBaseTmp=new THREE.Vector3())).copy(prevPt.base).lerp(__swInnerW,0.5);
        __pushSlot(__midTip,__midBase);
      }
    }
    __pushSlot(__swOuterW,__swInnerW);
    var pos=trailMesh.geometry.attributes.position;
    var col=trailMesh.geometry.attributes.color;
    var isHeavy=(combat.attackKind==='heavy'||combat.attackKind==='airHeavy'||combat.combo===3||combat.attackKind==='thrust');
    var cHot,cTail;
    if(isHeavy){cHot=[1.0,0.92,0.48];cTail=[0.98,0.34,0.06];}
    else if(combat.combo===2){cHot=[0.65,1.0,0.88];cTail=[0.10,0.82,0.58];}
    else if(combat.combo===1){cHot=[0.84,0.72,1.0];cTail=[0.42,0.18,0.96];}
    else{cHot=[0.74,0.97,1.0];cTail=[0.12,0.48,1.0];}
    var validN=trailPts.length;
    for(var i=0;i<TN;i++){
      var pt=trailPts[Math.min(i,validN-1)];
      var uT=i/Math.max(1,TN-1);
      var fade=i<validN?Math.pow(1-uT,1.55):0;
      __swTmp.copy(pt.base).lerp(pt.tip,uT*0.36);
      pos.setXYZ(i*2,__swTmp.x,__swTmp.y,__swTmp.z);
      pos.setXYZ(i*2+1,pt.tip.x,pt.tip.y,pt.tip.z);
      if(col){
        col.setXYZ(i*2,cTail[0]*fade*0.32,cTail[1]*fade*0.32,cTail[2]*fade*0.38);
        col.setXYZ(i*2+1,lerp(cTail[0],cHot[0],fade)*fade*1.05,lerp(cTail[1],cHot[1],fade)*fade*1.05,lerp(cTail[2],cHot[2],fade)*fade*1.05);
      }
    }
    pos.needsUpdate=true;
    if(col)col.needsUpdate=true;
    trailMesh.material.opacity=isHeavy?0.94:0.86;
    if(Math.random()<dt*42){
      var spCol=isHeavy?0xffd447:(combat.combo===2?0x42ffb8:(combat.combo===1?0xb47dff:0x66dcff));
      spawnBurst(__swOuterW.x,__swOuterW.y,__swOuterW.z,1,0.7,0.85,spCol);
    }
  }else trailPts.length=0;
  /* debris physics (runtime rigid-body principles, shared geometry) */
  for(var di=debris.length-1;di>=0;di--){
    var db=debris[di];db.life-=dt;
    db.vy-=16*dt;
    db.m.position.x+=db.vx*dt;db.m.position.y+=db.vy*dt;db.m.position.z+=db.vz*dt;
    db.m.rotation.x+=db.rx*dt;db.m.rotation.z+=db.rz*dt;
    var dg=heightAt(db.m.position.x,db.m.position.z)+0.12;
    if(db.m.position.y<dg){db.m.position.y=dg;db.vy*=-0.42;db.vx*=0.7;db.vz*=0.7;}
    if(db.life<=0){scene.remove(db.m);debris.splice(di,1);}
  }
  /* projectiles */
  for(var pj=projectiles.length-1;pj>=0;pj--){
    var pr=projectiles[pj];pr.life-=dt;
    pr.m.position.x+=pr.vx*dt;pr.m.position.y+=pr.vy*dt;pr.m.position.z+=pr.vz*dt;
    if(Math.random()<dt*40)spawnBurst(pr.m.position.x,pr.m.position.y,pr.m.position.z,2,0.5,0.6,0x39ff7a);
    var hitP=Math.hypot(pr.m.position.x-P.pos.x,pr.m.position.z-P.pos.z)<1.2&&
      Math.abs(pr.m.position.y-(P.pos.y+1.2))<1.5;
    if(hitP){damagePlayer(22,boss.x,boss.z);pr.life=0;}
    if(pr.m.position.y<heightAt(pr.m.position.x,pr.m.position.z)+0.3){
      if(window.AETHERIA_WATER&&heightAt(pr.m.position.x,pr.m.position.z)<-0.3)
        window.AETHERIA_WATER.impact({type:'projectile',
          x:pr.m.position.x,z:pr.m.position.z,speed:14,radius:2.4,strength:1});
      spawnBurst(pr.m.position.x,pr.m.position.y,pr.m.position.z,18,2,2.2,0x39ff7a);
      spawnShockwave(pr.m.position.x,pr.m.position.y,pr.m.position.z,0x39ff7a,4.0,0.32);
      pr.life=0;
    }
    if(pr.life<=0){scene.remove(pr.m);projectiles.splice(pj,1);}
  }
  /* flame pillars: telegraph ring, then erupt (shared geo + mat dispose) */
  for(var pl=pillars.length-1;pl>=0;pl--){
    var pil=pillars[pl];pil.t+=dt;
    if(pil.t>0&&!pil.done){
      pil.ring.material.opacity=0.45+0.45*Math.sin(t*22);
      if(pil.t>0.75){
        pil.done=true;scene.remove(pil.ring);pil.ring.material.dispose();
        var cone=new THREE.Mesh(__sharedPillarGeo,
          new THREE.MeshBasicMaterial({color:0x2fe86a,transparent:true,opacity:0.84,
            blending:THREE.AdditiveBlending,depthWrite:false}));
        var pgy=heightAt(pil.x,pil.z);
        cone.position.set(pil.x,pgy+3.2,pil.z);
        scene.add(cone);pil.mesh=cone;
        spawnBurst(pil.x,pgy+0.5,pil.z,22,1.8,3.4,0x39ff7a);
        spawnShockwave(pil.x,pgy+0.15,pil.z,0x39ff7a,4.2,0.34);
        spawnDebris(pil.x,pgy+0.5,pil.z,5);
        noiseBurst(0.3,420,0.1);
        if(Math.hypot(P.pos.x-pil.x,P.pos.z-pil.z)<1.9&&P.pos.y<pgy+3.4)
          damagePlayer(26,pil.x,pil.z);
      }
    }else if(pil.done&&pil.mesh){
      pil.mesh.scale.y=Math.max(0.05,pil.mesh.scale.y-dt*2.6);
      pil.mesh.material.opacity-=dt*1.7;
      if(pil.mesh.material.opacity<=0){scene.remove(pil.mesh);pil.mesh.material.dispose();pillars.splice(pl,1);}
    }
  }
  /* --- boss AI state machine --- */
  var bd=bossDist();
  boss.flash=Math.max(0,boss.flash-dt*3.4);
  boss.recoil=Math.max(0,(boss.recoil||0)-dt*5.5);
  if(window.__bossHitMats&&window.__bossHitMats.length){
    var fl=boss.flash;
    for(var hmi=0;hmi<window.__bossHitMats.length;hmi++){
      var hm=window.__bossHitMats[hmi];
      if(hm&&hm.emissive){
        hm.emissive.setRGB(fl*0.95,fl*0.58,fl*0.22);
        hm.emissiveIntensity=fl>0.01?fl*1.6:0;
      }
    }
  }
  if(bossGroup&&!boss.defeated&&boss.recoil>0.01){
    bossGroup.rotation.x=-boss.recoil*0.14;
    bossGroup.rotation.z=Math.sin(t*36)*boss.recoil*0.06;
  }else if(bossGroup&&!boss.defeated){
    bossGroup.rotation.x*=0.85;bossGroup.rotation.z*=0.85;
  }
  bossFlames.forEach(function(fs,i){
    var s=fs.userData.base*(0.85+0.3*Math.sin(t*7+fs.userData.ph))*
      (boss.phase===3?1.45:boss.phase===2?1.2:1);
    fs.scale.set(s,s*1.5,1);
    fs.material.opacity=boss.defeated?0:0.34+0.2*Math.sin(t*9+i);
  });
  if(boss.defeated){
    boss.t+=dt;
    if(bossGroup){bossGroup.rotation.x=Math.min(1.25,bossGroup.rotation.x+dt*0.5);
    bossGroup.position.y=heightAt(boss.x,boss.z)-Math.max(0,boss.t-4)*0.4;}
    if(boss.t>boss.respawn){
      boss.defeated=false;boss.hp=boss.maxHp;boss.phase=1;boss.state='sleep';
      boss.posture=0;boss.deathblows=boss.maxDeathblows;boss.deathblowReady=false;
      boss.perilous=null;boss.perilT=0;boss.mikiriDone=false;
      if(bossGroup){bossGroup.rotation.x=0;bossGroup.position.y=heightAt(boss.x,boss.z);}
    }
    updateBossHUD();return;
  }
  if(boss.state==='sleep'){
    if(bossGroup)bossGroup.position.y=heightAt(boss.x,boss.z)+Math.sin(t*0.8)*0.08;
    if(bd<ARENA.r-2&&combat.drawn){
      boss.state='chase';boss.t=0;
      toast('EMBERFALL GIANT','Lock on (Z / LOCK) · Deflect (B) · Jump sweep · Dodge thrust');
      if(typeof showSubtitle==='function')showSubtitle('Emberfall Giant',
        'The emerald cracks awaken. Break his posture for a Deathblow.',3.8);
      if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('boss',
        {manual:true,holdMs:2500});
      tone(82,1.1,0.11,'sawtooth');combat.shake=0.5;
      updateBossHUD();
    }
    return;
  }
  boss.t+=dt;
  if(bd>ARENA.r+34&&boss.state!=='dead'){
    /* leash: leaving the arena resets the fight cleanly instead
       of a boss bar / chase following the player across the map */
    boss.hp=boss.maxHp;boss.phase=1;boss.state='sleep';boss.t=0;
    boss.posture=0;boss.deathblows=boss.maxDeathblows;boss.deathblowReady=false;
    boss.perilous=null;boss.perilT=0;boss.mikiriDone=false;
    var pEl=document.getElementById('sekiroPeril');
    if(pEl)pEl.classList.remove('on');
    boss.x=ARENA.x;boss.z=ARENA.z-8;combat.lockOn=false;
    if(bossGroup){bossGroup.rotation.x=0;
      bossGroup.position.set(boss.x,heightAt(boss.x,boss.z),boss.z);}
    updateBossHUD();
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('frontier',
      {manual:true,holdMs:1200});
    return;
  }
  /* Sekiro HP-coupled boss posture decay (only in chase/recover when not staggered or attacking) */
  if(boss.posture>0&&!boss.deathblowReady&&(boss.state==='chase'||boss.state==='recover')){
    var bHpRatio=clamp(boss.hp/boss.maxHp,0,1);
    var bDecay=bHpRatio>0.75?8.5:bHpRatio>0.5?5.2:bHpRatio>0.25?2.5:0.75;
    boss.posture=Math.max(0,boss.posture-bDecay*dt);
  }
  var gy=heightAt(boss.x,boss.z);
  var toPlayer=Math.atan2(P.pos.x-boss.x,P.pos.z-boss.z);
  var speedMul=boss.phase===3?1.52:boss.phase===2?1.28:1.06;
  if(!boss.comboQueue)boss.comboQueue=[];
  var armLX=0.25+Math.sin(t*1.7)*0.12,armRX=0.25+Math.cos(t*1.5)*0.12;
  if(boss.state==='chase'){
    boss.ry=angleLerp(boss.ry,toPlayer,dt*2.0*speedMul);
    if(bd>7.2){
      var bs=(boss.phase===3?5.1:3.9)*speedMul;
      boss.x+=Math.sin(boss.ry)*bs*dt;boss.z+=Math.cos(boss.ry)*bs*dt;
      armLX+=Math.sin(t*3.4)*0.35;armRX+=Math.cos(t*3.4)*0.35;
    }
    if(boss.t>0.95/speedMul){
      var combosP1=[['sweep','lunge'],['flame','sweep'],['lunge','pillars']];
      var combosP2=[['sweep','sweep','lunge'],['flame','lunge','sweep'],['pillars','lunge']];
      var combosP3=[['sweep','lunge','eruption'],['flame','pillars','lunge'],['lunge','sweep','eruption']];
      var pool=(boss.phase>=3)?combosP3:(boss.phase===2?combosP2:combosP1);
      var seq=pool[Math.floor(rnd()*pool.length)].slice();
      var first=seq.shift();
      boss.comboQueue=seq;boss.comboQueue._chained=false;
      bossAttack(first);
    }
  }else if(boss.state==='windup'){
    boss.ry=angleLerp(boss.ry,toPlayer,dt*2.8);
    var isChain=(boss.comboQueue&&boss.comboQueue._chained);
    var wind=(boss.attackKind==='flame'?0.76:0.64)*(isChain?0.72:1.0);
    armRX=lerp(armRX,-2.5,clamp(boss.t/wind,0,1));
    armLX=lerp(armLX,-1.7,clamp(boss.t/wind,0,1));
    if(Math.random()<dt*22)
      spawnBurst(boss.x+Math.sin(boss.ry)*2.5,gy+7.5,boss.z+Math.cos(boss.ry)*2.5,2,1,1,0x39ff7a);
    if(boss.t>=wind){boss.state='strike';boss.t=0;bossStrike();}
  }else if(boss.state==='strike'){
    armRX=lerp(-2.5,0.9,clamp(boss.t*5.5,0,1));
    armLX=lerp(-1.7,0.6,clamp(boss.t*5.5,0,1));
    if(boss.attackKind==='lunge'&&boss.t<0.32){
      boss.x+=Math.sin(boss.ry)*17*dt;boss.z+=Math.cos(boss.ry)*17*dt;
    }
    if(boss.t>0.46){
      if(boss.comboQueue&&boss.comboQueue.length>0){
        var nxt=boss.comboQueue.shift();
        boss.comboQueue._chained=true;
        bossAttack(nxt);
      }else{
        boss.state='recover';boss.t=0;boss.perilous=null;
        boss.comboQueue._chained=false;
      }
    }
  }else if(boss.state==='recover'){
    armLX=0.55;armRX=0.55;
    if(boss.t>(boss.phase===3?0.52:0.82)){boss.state='chase';boss.t=0;boss.perilous=null;}
  }else if(boss.state==='stagger'){
    armLX=1.15;armRX=1.15;
    if(bossGroup)bossGroup.rotation.x=boss.deathblowReady?0.24:0.16;
    var stagDur=boss.deathblowReady?3.8:2.4;
    if(boss.t>stagDur){
      if(boss.deathblowReady){boss.deathblowReady=false;boss.posture=40;}
      boss.state='chase';boss.t=0;boss.comboQueue=[];
      if(bossGroup)bossGroup.rotation.x=0;
    }
  }
  /* keep boss inside arena */
  var bRad=Math.hypot(boss.x-ARENA.x,boss.z-ARENA.z);
  if(bRad>ARENA.r-3){
    boss.x=ARENA.x+(boss.x-ARENA.x)/bRad*(ARENA.r-3);
    boss.z=ARENA.z+(boss.z-ARENA.z)/bRad*(ARENA.r-3);
  }
  if(bossGroup){
    bossGroup.position.set(boss.x,gy+Math.abs(Math.sin(t*2.1))*0.14,boss.z);
    bossGroup.rotation.y=boss.ry;
  }
  if(bossArmL&&bossArmL.rotation)
    bossArmL.rotation.x=lerp(bossArmL.rotation.x,armLX,clamp(dt*7,0,1));
  if(bossArmR&&bossArmR.rotation)
    bossArmR.rotation.x=lerp(bossArmR.rotation.x,armRX,clamp(dt*7,0,1));
  if(bossArmL&&bossArmL.userData.el)
    bossArmL.userData.el.rotation.x=-0.35+Math.sin(t*2.3)*0.14;
  if(bossArmR&&bossArmR.userData.el)
    bossArmR.userData.el.rotation.x=-0.35+Math.cos(t*2.1)*0.14;
  if(bossHead&&bossHead.rotation)
    bossHead.rotation.y=Math.sin(t*0.7)*0.16;
  if(boss.flash>0&&Math.random()<dt*30)
    spawnBurst(boss.x+rr(-2,2),gy+rr(3,8),boss.z+rr(-2,2),4,1.6,1.8,0xffb347);
  /* lock-on camera */
  if(combat.lockOn&&boss.state!=='sleep'){
    var wantYaw=Math.atan2(-(boss.x-P.pos.x),-(boss.z-P.pos.z));
    camYaw=angleLerp(camYaw,wantYaw,dt*4.5);
    if(combat.attack>0||combat.blocking)
      P.facing=angleLerp(P.facing,toPlayer,dt*10);
  }
  updateBossHUD();
}


/* --- Emberfall Giant: real image-to-3D GLB (assets/models/boss.glb,
   single-mesh unrigged statue from the 2D concept). Dummy arm/head
   joints + GPU vertex deformation (assets/js/deform.js); the green
   glow is baked into base colour only, so the engine re-uses that
   texture as emissiveMap and pulses it — cracks/core bloom, dark rock
   stays dark. Flame sprites + arena lights stay. --- */
(async function loadBossModel(){
  if(!THREE.GLTFLoader||typeof loadGLB!=='function')return;
  /* Defer 4.7 MB boss download until game starts (or player nears arena)
     so loading screen & first playable frames stay buttery smooth. */
  for(;;){
    var startedNow=(typeof started!=='undefined'&&started);
    var nearArena=(typeof P!=='undefined'&&Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z)<140);
    if(startedNow||nearArena)break;
    await new Promise(function(r){setTimeout(r,450);});
  }
  await new Promise(function(r){setTimeout(r,150);});
  var glb=null;
  for(var attempt=0;attempt<8&&!glb;attempt++){
    glb=(typeof loadHeroGLB==='function')
      ?await loadHeroGLB((MAP_ARENA.boss&&MAP_ARENA.boss.model)||'assets/models/boss.glb',1)
      :await loadGLB((MAP_ARENA.boss&&MAP_ARENA.boss.model)||'assets/models/boss.glb',1);
    if(glb&&typeof validateHeroGLB==='function'&&!validateHeroGLB(glb,20000))glb=null;
    if(!glb&&attempt<7)
      await new Promise(function(r){setTimeout(r,3000);});
  }
  if(!glb){
    if(typeof showError==='function')
      showError('The Giant could not load — reload to retry.');
    return;
  }
  var hasSkinned=false;
  glb.traverse(function(o){if(o.isSkinnedMesh)hasSkinned=true;});
  if(hasSkinned&&window.__extract49Rig){
    glb.traverse(function(o){
      if(o.isMesh){
        o.castShadow=!SOFTWARE_GL;o.receiveShadow=true;
        o.frustumCulled=true;
        if(o.isSkinnedMesh&&typeof o.computeBoundingSphere==='function'){
          o.computeBoundingSphere();
          if(o.boundingSphere)o.boundingSphere.radius*=1.45;
        }else if(o.geometry){
          o.geometry.computeBoundingSphere();
          if(o.geometry.boundingSphere)o.geometry.boundingSphere.radius*=1.45;
        }
        var m=o.material;
        if(m){
          m.roughness=0.80;m.metalness=0.16;m.envMapIntensity=0.45;
          if(m.map)m.map.anisotropy=MAX_ANISO;
          if(m.normalScale)m.normalScale.set(1.45,1.45);
          m.needsUpdate=true;
        }
      }
    });
    var bob49=new THREE.Group();
    glb.scale.setScalar(9.2);
    glb.rotation.y=-Math.PI/2;
    glb.position.y=4.6;
    bob49.add(glb);
    window.__boss49Rig=window.__extract49Rig(glb);
    var bAnims=glb.userData&&glb.userData.__animations;
    if(bAnims&&bAnims.length){
      var bMixer=new THREE.AnimationMixer(glb);
      var bActs={};
      var bOnce={attack:1,heavyslam:1,hit:1,roar:1,death:1};
      bAnims.forEach(function(cl){
        var k=String(cl.name||'').toLowerCase();
        var ac=bMixer.clipAction(cl);
        if(bOnce[k]){ac.setLoop(THREE.LoopOnce,1);ac.clampWhenFinished=true;}
        bActs[k]=ac;
      });
      if(bActs.idle)bActs.idle.play();
      window.__bossMixer=bMixer;
      window.__bossActions=bActs;
      window.__bossActiveAnim='idle';
    }
    bossGroup.children.slice().forEach(function(ch){
      if(!ch.isSprite)bossGroup.remove(ch);
    });
    bossFlames.forEach(function(fs,i){
      var fa=i/bossFlames.length*6.283;
      fs.position.set(Math.cos(fa)*rr(2.3,3.8),rr(6.4,9.4),Math.sin(fa)*rr(1.9,3.2));
    });
    bossGroup.add(bob49);
    function dummyArm49(){
      var sh=new THREE.Group();
      var el=new THREE.Group();sh.add(el);sh.userData.el=el;return sh;
    }
    bossArmL=dummyArm49();bossArmR=dummyArm49();
    bossHead=new THREE.Group();
    var glow49=new THREE.PointLight(0x39ff7a,0,38,1.65);
    glow49.userData.baseIntensity=IS_DESKTOP?34:28;
    glow49.visible=true;glow49.position.set(0,5.2,0);bossGroup.add(glow49);
    window.__bossGlowLight=glow49;
    var ao49=new THREE.Mesh(new THREE.CircleGeometry(3.8,28),
      new THREE.MeshBasicMaterial({color:0x050403,transparent:true,opacity:0.5,depthWrite:false}));
    ao49.rotation.x=-Math.PI/2;ao49.position.set(0,0.07,0);ao49.renderOrder=2;bossGroup.add(ao49);
    deformRigs.boss=null;
    bossGroup.name='emberfall-boss';
    bossGroup.visible=true;
    try{if(typeof renderer!=='undefined'&&renderer.compile)renderer.compile(bossGroup,camera,scene);}catch(ce){}
    window.__bossModelLoaded=true;
    window.__realBoss=true;
    if(window.console)console.info('Emberfall Giant loaded with 49 bones &',(bAnims?bAnims.length:0),'CC0 clips');
    return;
  }
  var bu=makeUniforms(['uArmL','uArmR','uArmXL','uArmXR','uElbL','uElbR',
    'uLegL','uLegR','uKneeL','uKneeR','uTwist','uLean','uHeadYaw','uHeadPitch',
    'uBreath','uCrouch','uRoar','uCrackPulse','uHitFlash']);
  bu.uCrackPulse.value=1.0;
  var wrapped=wrapRealModel(glb,{kind:'boss',uniforms:bu,scale:9.2,
    rotY:-Math.PI/2,yOff:4.6,env:0.42});
  if(!wrapped)return;
  var mat=wrapped.mesh.material;
  if(mat){
    /* Keep dark basalt rock realistic and high-contrast: our deform.js
       fragment shader isolates ONLY emerald magma fissures for glow. */
    mat.emissive=new THREE.Color(0x000000);
    mat.emissiveMap=null;
    mat.emissiveIntensity=0;
    mat.roughness=0.82;
    mat.metalness=0.14;
    if(mat.normalScale)mat.normalScale.set(1.45,1.45);
    mat.needsUpdate=true;
    window.__bossHitMats=window.__bossHitMats||[];
    window.__bossHitMats.push(mat);
  }
  bossGroup.children.slice().forEach(function(ch){
    if(!ch.isSprite)bossGroup.remove(ch);
  });
  /* flame sprites re-seated around the HD model's shoulders/head */
  bossFlames.forEach(function(fs,i){
    var fa=i/bossFlames.length*6.283;
    fs.position.set(Math.cos(fa)*rr(2.3,3.8),rr(6.4,9.4),Math.sin(fa)*rr(1.9,3.2));
  });
  bossGroup.add(wrapped.bob);
  function dummyArm(){
    var sh=new THREE.Group();
    var el=new THREE.Group();sh.add(el);sh.userData.el=el;return sh;
  }
  bossArmL=dummyArm();bossArmR=dummyArm();
  bossHead=new THREE.Group();
  var glow=new THREE.PointLight(0x39ff7a,0,38,1.65);
  glow.userData.baseIntensity=IS_DESKTOP?34:28;
  glow.visible=true;
  scene.add(glow);wrapped.glowLight=glow;
  window.__bossGlowLight=glow;
  var aoDisc=new THREE.Mesh(new THREE.CircleGeometry(3.8,28),
    new THREE.MeshBasicMaterial({color:0x050403,transparent:true,opacity:0.5,depthWrite:false}));
  aoDisc.rotation.x=-Math.PI/2;aoDisc.renderOrder=2;scene.add(aoDisc);
  wrapped.aoDisc=aoDisc;
  deformRigs.boss=wrapped;
  bossGroup.name='emberfall-boss';
  bossGroup.visible=true;
  try{if(typeof renderer!=='undefined'&&renderer.compile)renderer.compile(bossGroup,camera,scene);}catch(ce){}
  window.__bossModelLoaded=true;
  window.__realBoss=true;
})();
