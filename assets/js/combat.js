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
  hurtDir:0,dodgeDirRel:0,dodgeAir:false};
var __bossHp=(MAP_ARENA.boss&&MAP_ARENA.boss.hp)||1200;
var boss={hp:__bossHp,maxHp:__bossHp,poise:(MAP_ARENA.boss&&MAP_ARENA.boss.poise)||100,state:'sleep',t:0,phase:1,x:ARENA.x,z:ARENA.z-8,
  ry:0,attackKind:null,flash:0,stagger:0,defeated:false,respawn:0};
var swordGroup=null,swordTip=null,trailMesh=null,trailPts=[];
var bossGroup=null,bossArmL=null,bossArmR=null,bossHead=null,bossFlames=[];
var projectiles=[],pillars=[],debris=[];
window.__combatStats={hits:0,damage:0,lastHitAt:0,lastDamage:0,bossDeaths:0,playerDeaths:0};
(function buildArenaAndBoss(){
  var gy=heightAt(ARENA.x,ARENA.z);
  /* purple arena disc + glowing green cracks and pools */
  var disc=new THREE.Mesh(new THREE.CircleGeometry(ARENA.r,40),
    std({color:0x2a1e38,roughness:0.92}));
  disc.rotation.x=-Math.PI/2;disc.position.set(ARENA.x,gy+0.06,ARENA.z);
  disc.receiveShadow=true;scene.add(disc);
  var crackMat=new THREE.MeshBasicMaterial({color:0x39ff7a,transparent:true,opacity:0.85});
  for(var i=0;i<46;i++){
    var a=rr(0,6.28),rad=rr(3,ARENA.r-2);
    var cx=ARENA.x+Math.cos(a)*rad,cz=ARENA.z+Math.sin(a)*rad;
    var crack=new THREE.Mesh(new THREE.PlaneGeometry(rr(1.2,4.2),rr(0.09,0.22)),crackMat);
    crack.rotation.x=-Math.PI/2;crack.rotation.z=rr(0,3.14);
    crack.position.set(cx,gy+0.1,cz);scene.add(crack);
  }
  for(var pi=0;pi<7;pi++){
    var pa=rr(0,6.28),prad=rr(9,ARENA.r-5);
    var pool=new THREE.Mesh(new THREE.CircleGeometry(rr(1.1,2.3),20),
      std({color:0x0d3d1e,emissive:0x1fe05e,emissiveIntensity:1.1,roughness:0.25}));
    pool.rotation.x=-Math.PI/2;
    pool.position.set(ARENA.x+Math.cos(pa)*prad,gy+0.09,ARENA.z+Math.sin(pa)*prad);
    scene.add(pool);
  }
  /* ring of dead trees + rocks + ruined pillars */
  for(var ri=0;ri<26;ri++){
    var ra=ri/26*6.283,rx=ARENA.x+Math.cos(ra)*(ARENA.r+3),rz=ARENA.z+Math.sin(ra)*(ARENA.r+3);
    var rock=new THREE.Mesh(window.SCAN_ROCK.lod1,MAT.scanRock);
    var rockS=rr(1.2,2.6);rock.scale.set(rockS,rockS*0.82,rockS);
    rock.position.set(rx,heightAt(rx,rz)+rr(0.4,1.4),rz);
    rock.rotation.set(rr(0,3),rr(0,3),rr(0,3));rock.castShadow=true;scene.add(rock);
    colliders.push({x:rx,z:rz,r:1.7});
    if(ri%3===0){
      var pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.7,rr(3,6.5),9),MAT.stone);
      pillar.position.set(ARENA.x+Math.cos(ra)*(ARENA.r-4),gy+2.2,ARENA.z+Math.sin(ra)*(ARENA.r-4));
      pillar.rotation.z=rr(-0.09,0.09);pillar.castShadow=true;scene.add(pillar);
    }
  }
  var arenaLight=new THREE.PointLight(0x39ff7a,60,70,1.6);
  arenaLight.position.set(ARENA.x,gy+7,ARENA.z);scene.add(arenaLight);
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
  /* green flame sprites wreathed around shoulders/head */
  for(var fi2=0;fi2<22;fi2++){
    var fs=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0x2fe86a,
      transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending}));
    var fa=rr(0,6.28);
    fs.position.set(Math.cos(fa)*rr(1.4,2.9),rr(5.6,9.4),Math.sin(fa)*rr(1.2,2.4));
    var fsc=rr(1.4,3.2);fs.scale.set(fsc,fsc*1.5,1);
    fs.userData={ph:rr(0,9),base:fsc};
    bossGroup.add(fs);bossFlames.push(fs);
  }
  bossGroup.position.set(boss.x,heightAt(boss.x,boss.z),boss.z);
  /* invisible until the real 2D-to-3D boss GLB swaps in below;
     never show the procedural rock stand-in */
  bossGroup.name='procedural-boss-HIDDEN-until-real-GLB';
  bossGroup.visible=false;
  scene.add(bossGroup);

  /* --- oversized glowing magenta sword --- */
  swordGroup=new THREE.Group();
  var bladeMat=new THREE.MeshBasicMaterial({color:0xff3df0});
  var bladeCore=new THREE.MeshBasicMaterial({color:0xffd7fb});
  var blade=new THREE.Mesh(new THREE.BoxGeometry(0.055,1.55,0.16),bladeMat);
  blade.position.y=-0.95;swordGroup.add(blade);
  var core=new THREE.Mesh(new THREE.BoxGeometry(0.028,1.5,0.07),bladeCore);
  core.position.y=-0.95;swordGroup.add(core);
  var tip=new THREE.Mesh(new THREE.ConeGeometry(0.085,0.34,4),bladeMat);
  tip.position.y=-1.88;tip.rotation.x=Math.PI;tip.scale.z=0.55;swordGroup.add(tip);
  var guard=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.07,0.42),
    std({color:0x2a2033,roughness:0.35,metalness:0.85}));
  guard.position.y=-0.16;swordGroup.add(guard);
  var grip=new THREE.Mesh(new THREE.CylinderGeometry(0.032,0.036,0.3,10),
    std({color:0x1c1426,roughness:0.7}));
  grip.position.y=0.02;swordGroup.add(grip);
  var pommel=new THREE.Mesh(new THREE.SphereGeometry(0.055,10,8),bladeMat);
  pommel.position.y=0.2;swordGroup.add(pommel);
  var swordLight=new THREE.PointLight(0xff3df0,7,7,1.8);
  swordLight.position.y=-1;swordGroup.add(swordLight);
  swordTip=new THREE.Object3D();swordTip.position.y=-2.05;swordGroup.add(swordTip);
  swordGroup.visible=false;
  /* slash trail ribbon */
  var trailGeo=new THREE.BufferGeometry();
  trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24*2*3),3));
  var trailIdx=[];
  for(var ti=0;ti<23;ti++){var b0=ti*2;trailIdx.push(b0,b0+1,b0+2,b0+1,b0+3,b0+2);}
  trailGeo.setIndex(trailIdx);
  trailMesh=new THREE.Mesh(trailGeo,new THREE.MeshBasicMaterial({color:0xff3df0,
    transparent:true,opacity:0.55,side:THREE.DoubleSide,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  trailMesh.frustumCulled=false;trailMesh.visible=false;scene.add(trailMesh);
})();
function ensureSwordAttached(){
  if(player&&player.armR&&player.armR.el&&swordGroup.parent!==player.armR.el){
    player.armR.el.add(swordGroup);
    swordGroup.position.set(0,-0.42,0.03);
    swordGroup.rotation.set(0.4,0,0);
  }
}
function bossDist(){return Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z);}
function damageBoss(amount,heavy){
  if(boss.state==='sleep'||boss.defeated)return;
  boss.hp-=amount*combat.swordDmg;
  boss.poise-=heavy?26:11;
  boss.flash=1;
  window.__combatStats.hits++;
  window.__combatStats.damage+=amount*combat.swordDmg;
  window.__combatStats.lastDamage=amount*combat.swordDmg;
  window.__combatStats.lastHitAt=elapsed;
  var fill=document.getElementById('bossFill');
  if(fill){fill.classList.add('hit');
    setTimeout(function(){fill.classList.remove('hit');},130);}
  combat.hitStop=heavy?0.085:0.045;
  combat.shake=Math.min(0.5,combat.shake+(heavy?0.3:0.16));
  combat.comboCount++;combat.comboTimer=2.6;
  spawnBurst(P.pos.x+Math.sin(P.facing)*1.6,P.pos.y+2.2,P.pos.z+Math.cos(P.facing)*1.6,
    heavy?22:13,2.2,2.4,0xff3df0);
  spawnDebris(boss.x+rr(-1.5,1.5),heightAt(boss.x,boss.z)+rr(2,6),boss.z+rr(-1.5,1.5),heavy?7:4);
  tone(heavy?180:320,0.12,0.07,'sawtooth');noiseBurst(0.09,2400,0.05);
  if(boss.poise<=0&&boss.hp>0){
    boss.state='stagger';boss.t=0;boss.poise=100;
    toast('STAGGERED','Strike now — heavy attacks deal bonus damage');
    tone(98,0.7,0.09,'sawtooth');
  }
  var newPhase=boss.hp>boss.maxHp*0.66?1:boss.hp>boss.maxHp*0.33?2:3;
  if(newPhase!==boss.phase&&boss.hp>0){
    boss.phase=newPhase;
    toast(newPhase===2?'THE GIANT BURNS HOTTER':'ENRAGED','New attacks — watch the telegraphs');
    noiseBurst(0.8,300,0.16);combat.shake=0.55;
    spawnBurst(boss.x,heightAt(boss.x,boss.z)+6,boss.z,40,3.4,3.4,0x39ff7a);
  }
  if(boss.hp<=0){
    boss.hp=0;boss.defeated=true;boss.state='dead';boss.t=0;boss.respawn=180;
    combat.lockOn=false;
    P.hp=100;P.stamina=100;combat.swordDmg=1.5;
    toast('GIANT FELLED','The Emberfall Giant crumbles. Your blade burns brighter (+50% damage).');
    setObjective('The giant is defeated. Aetheria breathes again.',
      'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,9);
    tone(523,0.8,0.07,'sine');tone(784,0.9,0.06,'sine',0.2);tone(1046,1.1,0.05,'sine',0.42);
    window.__combatStats.bossDeaths++;
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.sting('boss');
    if(typeof showSubtitle==='function')showSubtitle('Wade',
      'The Giant is down. Aetheria breathes again.',4.5);
    spawnBurst(boss.x,heightAt(boss.x,boss.z)+5,boss.z,90,4.5,4.5,0x39ff7a);
    spawnDebris(boss.x,heightAt(boss.x,boss.z)+6,boss.z,26);
    combat.shake=0.8;
  }
  updateBossHUD();
}
function damagePlayer(amount,fromX,fromZ){
  if(combat.iframes>0||boss.defeated)return;
  if(combat.parryWindow>0){
    combat.parryWindow=0;combat.hitStop=0.12;combat.shake=0.35;
    combat.parryPose=0.45;
    boss.poise-=55;
    toast('PARRIED','Perfect timing');
    tone(1560,0.25,0.08,'square');noiseBurst(0.12,3200,0.07);
    spawnBurst(P.pos.x,P.pos.y+1.5,P.pos.z,20,2.4,2.2,0xffe97a);
    if(boss.poise<=0&&boss.hp>0){boss.state='stagger';boss.t=0;boss.poise=100;}
    return;
  }
  if(combat.blocking){
    amount*=0.22;P.stamina=Math.max(0,P.stamina-18);
    combat.blockHit=0.38;
    tone(420,0.15,0.06,'square');
    spawnBurst(P.pos.x,P.pos.y+1.4,P.pos.z,10,1.6,1.6,0xffd7fb);
  }else{
    combat.hurt=0.45;combat.shake=Math.min(0.7,combat.shake+0.4);
    combat.hurtDir=Math.atan2(fromX-P.pos.x,fromZ-P.pos.z)-P.facing;
    tone(140,0.3,0.09,'sawtooth');noiseBurst(0.18,500,0.09);
  }
  P.hp-=amount;
  var ka=Math.atan2(P.pos.x-fromX,P.pos.z-fromZ);
  P.vel.x+=Math.sin(ka)*7;P.vel.z+=Math.cos(ka)*7;
  if(P.hp<=0&&!(typeof ANIM!=='undefined'&&ANIM.dead>0)){
    if(typeof ANIM!=='undefined')ANIM.dead=1.7;
    if(typeof animPlay==='function')animPlay('combat-death',1);
    window.__combatStats.playerDeaths++;
    toast('YOU FELL','The giant waits. Draw your sword and try again.');
  }
}
function respawnAfterDeath(){
  P.hp=100;P.stamina=100;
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
  boss.hp=boss.maxHp;boss.phase=1;boss.state='sleep';boss.poise=100;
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
    var m=new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.09,0.3),0),
      std({color:0x33262c,roughness:0.95,flatShading:true}));
    m.position.set(x,y,z);m.castShadow=true;scene.add(m);
    debris.push({m:m,vx:rr(-3.4,3.4),vy:rr(2,6.5),vz:rr(-3.4,3.4),
      rx:rr(-6,6),rz:rr(-6,6),life:rr(1.2,2.2)});
  }
}
function startAttack(kind){
  if((!combat.drawn&&kind!=='kick')||combat.attack>0||riding||driving||skydiving)return;
  var cost=kind==='heavy'?26:kind==='airHeavy'?30:
    kind==='thrust'?18:kind==='uppercut'?20:kind==='kick'?12:14;
  if(P.stamina<cost){toast('Exhausted','Stamina too low');return;}
  P.stamina-=cost;
  combat.attackKind=kind;
  combat.attack=kind==='heavy'||kind==='airHeavy'?0.62:
    kind==='thrust'?0.5:kind==='uppercut'?0.55:kind==='kick'?0.45:0.42;
  combat.attackDur=combat.attack;
  if(kind==='light'){
    if(combat.comboInit){combat.combo=3;combat.comboInit=false;}
    combat.combo=(combat.combo+1)%4; /* slash, slash, spin, thrust */
  }
  /* lunge toward lock-on target / facing */
  var la=combat.lockOn?Math.atan2(boss.x-P.pos.x,boss.z-P.pos.z):P.facing;
  P.facing=la;
  var lunge=P.grounded?(kind==='heavy'?5.2:kind==='thrust'?6.4:
    kind==='kick'?3.4:4.2):2.6;
  if(kind==='uppercut'&&P.grounded){P.vy=3.6;P.grounded=false;
    if(typeof LOCO!=='undefined')LOCO.airT=0.02;}
  P.vel.x+=Math.sin(la)*lunge;P.vel.z+=Math.cos(la)*lunge;
  if(kind==='airHeavy'){P.vy=-13;P.grounded=false;}
  tone(kind==='heavy'?520:760,0.14,0.035,'sine');
  /* hit check at strike moment */
  setTimeout(function(){
    if(window.AETHERIA_WATER&&P.inWater)
      window.AETHERIA_WATER.impact({type:'sword',
        x:P.pos.x+Math.sin(P.facing)*1.5,
        z:P.pos.z+Math.cos(P.facing)*1.5,
        speed:kind==='heavy'?9:6,radius:1.5,
        strength:kind==='heavy'?0.9:0.55});
    if(boss.state==='sleep'||boss.defeated)return;
    var d=bossDist();
    var reach=kind==='heavy'||kind==='airHeavy'?6.4:
      kind==='thrust'?7.0:kind==='kick'?4.6:5.6;
    if(d<reach){
      var base=kind==='heavy'?95:kind==='airHeavy'?130:kind==='air'?62:
        kind==='thrust'?78:kind==='uppercut'?84:kind==='kick'?38:
        52+combat.combo*9;
      if(boss.state==='stagger')base*=1.6;
      damageBoss(base,kind==='heavy'||kind==='airHeavy');
    }
  },kind==='heavy'?230:kind==='thrust'?190:150);
}
function startDodge(){
  if(combat.dodge>0||riding||driving)return;
  if(P.stamina<18)return;
  P.stamina-=18;
  combat.dodge=0.42;combat.iframes=0.34;
  var da=P.facing;
  if(combat.lockOn){
    var strafe=(keys.KeyA?1:0)-(keys.KeyD?1:0);
    var back=keys.KeyS?1:0;
    da=Math.atan2(boss.x-P.pos.x,boss.z-P.pos.z)+strafe*1.35+back*Math.PI;
  }
  combat.dodgeDirRel=da-P.facing;
  combat.dodgeAir=!P.grounded;
  var spd=P.grounded?11.5:13.5; /* ground roll / air dash */
  P.vel.x=Math.sin(da)*spd;P.vel.z=Math.cos(da)*spd;
  if(!P.grounded){P.vy=Math.max(P.vy,1.5);combat.airDashUsed=true;}
  spawnBurst(P.pos.x,P.pos.y+0.15,P.pos.z,9,1,0.8,0xd8c49a);
  noiseBurst(0.14,900,0.045);
}
function bossAttack(kind){
  boss.state='windup';boss.t=0;boss.attackKind=kind;
  boss.flash=0.7;
  tone(196,0.5,0.06,'sawtooth');
}
function bossStrike(){
  var kind=boss.attackKind,d=bossDist();
  var gy=heightAt(boss.x,boss.z);
  combat.shake=Math.min(0.65,combat.shake+0.3);
  if(kind==='sweep'||kind==='lunge'){
    noiseBurst(0.35,260,0.13);
    spawnBurst(boss.x+Math.sin(boss.ry)*4,gy+1.2,boss.z+Math.cos(boss.ry)*4,26,3,2.4,0x39ff7a);
    spawnDebris(boss.x+Math.sin(boss.ry)*4.5,gy+0.6,boss.z+Math.cos(boss.ry)*4.5,9);
    var angTo=Math.atan2(P.pos.x-boss.x,P.pos.z-boss.z);
    var dAng=Math.abs(((angTo-boss.ry+Math.PI*3)%(Math.PI*2))-Math.PI);
    if(d<(kind==='lunge'?11:9.5)&&dAng<1.25&&P.pos.y<gy+4.5)
      damagePlayer(kind==='lunge'?30:24,boss.x,boss.z);
  }else if(kind==='flame'){
    var m=new THREE.Mesh(new THREE.SphereGeometry(0.55,14,11),
      new THREE.MeshBasicMaterial({color:0x39ff7a}));
    m.position.set(boss.x,gy+8.2,boss.z);
    /* no per-projectile light: adding/removing lights recompiles
       every shader mid-fight */
    scene.add(m);
    var tx=P.pos.x,tz=P.pos.z,ty=P.pos.y+1.2;
    var dx=tx-m.position.x,dy=ty-m.position.y,dz=tz-m.position.z;
    var dl=Math.hypot(dx,dy,dz)||1,spd=17+boss.phase*2.5;
    projectiles.push({m:m,vx:dx/dl*spd,vy:dy/dl*spd,vz:dz/dl*spd,life:4});
    noiseBurst(0.4,700,0.1);
  }else if(kind==='pillars'||kind==='eruption'){
    var n=kind==='eruption'?9:5;
    for(var i=0;i<n;i++){
      var px=i===0?P.pos.x:P.pos.x+rr(-9,9);
      var pz=i===0?P.pos.z:P.pos.z+rr(-9,9);
      var ring=new THREE.Mesh(new THREE.RingGeometry(1.25,1.55,26),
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
  if(show)document.getElementById('bossFill').style.width=
    Math.max(0,boss.hp/boss.maxHp*100)+'%';
  var blade=document.getElementById('swordHpFill');
  if(blade)blade.style.width=Math.max(0,P.hp)+'%';
  var combo=document.getElementById('comboCount');
  if(combo){
    combo.style.display=combat.comboCount>1?'block':'none';
    combo.textContent=combat.comboCount+' HITS';
  }
}
function updateCombat(dt,t){
  ensureSwordAttached();
  if(swordGroup)swordGroup.visible=combat.drawn;
  if(combat.hitStop>0){combat.hitStop-=dt;dt*=0.12;}
  combat.attack=Math.max(0,combat.attack-dt);
  combat.dodge=Math.max(0,combat.dodge-dt);
  combat.iframes=Math.max(0,combat.iframes-dt);
  combat.parryWindow=Math.max(0,combat.parryWindow-dt);
  combat.hurt=Math.max(0,combat.hurt-dt);
  combat.blockHit=Math.max(0,combat.blockHit-dt);
  combat.parryPose=Math.max(0,combat.parryPose-dt);
  combat.shake=Math.max(0,combat.shake-dt*1.9);
  if(combat.comboTimer>0){combat.comboTimer-=dt;
    if(combat.comboTimer<=0)combat.comboCount=0;}
  if(P.grounded)combat.airDashUsed=false;
  /* slash trail follows blade tip/base */
  var trailActive=combat.drawn&&combat.attack>0.08;
  trailMesh.visible=trailActive;
  if(trailActive){
    var tipW=new THREE.Vector3(),baseW=new THREE.Vector3();
    swordTip.getWorldPosition(tipW);
    swordGroup.getWorldPosition(baseW);
    trailPts.unshift({tip:tipW,base:baseW});
    if(trailPts.length>24)trailPts.pop();
    var pos=trailMesh.geometry.attributes.position;
    for(var i=0;i<24;i++){
      var pt=trailPts[Math.min(i,trailPts.length-1)]||{tip:tipW,base:baseW};
      pos.setXYZ(i*2,pt.base.x,pt.base.y,pt.base.z);
      pos.setXYZ(i*2+1,pt.tip.x,pt.tip.y,pt.tip.z);
    }
    pos.needsUpdate=true;
    trailMesh.material.opacity=0.55;
  }else trailPts.length=0;
  /* debris physics (runtime rigid-body principles) */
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
    var hitP=Math.hypot(pr.m.position.x-P.pos.x,pr.m.position.z-P.pos.z)<1.15&&
      Math.abs(pr.m.position.y-(P.pos.y+1.2))<1.5;
    if(hitP){damagePlayer(22,boss.x,boss.z);pr.life=0;}
    if(pr.m.position.y<heightAt(pr.m.position.x,pr.m.position.z)+0.3){
      if(window.AETHERIA_WATER&&heightAt(pr.m.position.x,pr.m.position.z)<-0.3)
        window.AETHERIA_WATER.impact({type:'projectile',
          x:pr.m.position.x,z:pr.m.position.z,speed:14,radius:2.4,strength:1});
      spawnBurst(pr.m.position.x,pr.m.position.y,pr.m.position.z,18,2,2.2,0x39ff7a);
      pr.life=0;
    }
    if(pr.life<=0){scene.remove(pr.m);projectiles.splice(pj,1);}
  }
  /* flame pillars: telegraph ring, then erupt */
  for(var pl=pillars.length-1;pl>=0;pl--){
    var pil=pillars[pl];pil.t+=dt;
    if(pil.t>0&&!pil.done){
      pil.ring.material.opacity=0.45+0.45*Math.sin(t*22);
      if(pil.t>0.75){
        pil.done=true;scene.remove(pil.ring);
        var cone=new THREE.Mesh(new THREE.ConeGeometry(1.45,6.5,12),
          new THREE.MeshBasicMaterial({color:0x2fe86a,transparent:true,opacity:0.82,
            blending:THREE.AdditiveBlending,depthWrite:false}));
        cone.position.set(pil.x,heightAt(pil.x,pil.z)+3.1,pil.z);
        scene.add(cone);pil.mesh=cone;
        spawnBurst(pil.x,heightAt(pil.x,pil.z)+0.5,pil.z,22,1.8,3.4,0x39ff7a);
        spawnDebris(pil.x,heightAt(pil.x,pil.z)+0.5,pil.z,6);
        noiseBurst(0.3,420,0.1);
        if(Math.hypot(P.pos.x-pil.x,P.pos.z-pil.z)<1.8&&P.pos.y<heightAt(pil.x,pil.z)+3.4)
          damagePlayer(26,pil.x,pil.z);
      }
    }else if(pil.done&&pil.mesh){
      pil.mesh.scale.y=Math.max(0.05,pil.mesh.scale.y-dt*2.6);
      pil.mesh.material.opacity-=dt*1.7;
      if(pil.mesh.material.opacity<=0){scene.remove(pil.mesh);pillars.splice(pl,1);}
    }
  }
  /* --- boss AI state machine --- */
  var bd=bossDist();
  boss.flash=Math.max(0,boss.flash-dt*3);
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
      if(bossGroup){bossGroup.rotation.x=0;bossGroup.position.y=heightAt(boss.x,boss.z);}
    }
    updateBossHUD();return;
  }
  if(boss.state==='sleep'){
    if(bossGroup)bossGroup.position.y=heightAt(boss.x,boss.z)+Math.sin(t*0.8)*0.08;
    if(bd<ARENA.r-2&&combat.drawn){
      if(!window.__realBoss){
        if(!boss.__waitToast||elapsed-boss.__waitToast>6){
          boss.__waitToast=elapsed;
          toast('EMBERFALL ARENA','The Giant is still taking shape — one moment');
        }
        return;
      }
      boss.state='chase';boss.t=0;
      toast('EMBERFALL GIANT','Lock on with Tab · dodge the telegraphs · parry with B');
      if(typeof showSubtitle==='function')showSubtitle('Emberfall Giant',
        'The green cracks open. The Giant wakes.',3.8);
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
    boss.x=ARENA.x;boss.z=ARENA.z-8;combat.lockOn=false;
    if(bossGroup){bossGroup.rotation.x=0;
      bossGroup.position.set(boss.x,heightAt(boss.x,boss.z),boss.z);}
    updateBossHUD();
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('frontier',
      {manual:true,holdMs:1200});
    return;
  }
  var gy=heightAt(boss.x,boss.z);
  var toPlayer=Math.atan2(P.pos.x-boss.x,P.pos.z-boss.z);
  var speedMul=boss.phase===3?1.45:boss.phase===2?1.22:1;
  /* arm pose targets by state */
  var armLX=0.25+Math.sin(t*1.7)*0.12,armRX=0.25+Math.cos(t*1.5)*0.12;
  if(boss.state==='chase'){
    boss.ry=angleLerp(boss.ry,toPlayer,dt*1.6*speedMul);
    if(bd>7.5){
      var bs=(boss.phase===3?4.6:3.4)*speedMul;
      boss.x+=Math.sin(boss.ry)*bs*dt;boss.z+=Math.cos(boss.ry)*bs*dt;
      armLX+=Math.sin(t*3.4)*0.35;armRX+=Math.cos(t*3.4)*0.35;
    }
    if(boss.t>1.15/speedMul){
      var roll=rnd();
      if(bd<10)bossAttack(roll<0.62?'sweep':'lunge');
      else if(bd<26)bossAttack(roll<0.45?'flame':roll<0.75?'lunge':'pillars');
      else bossAttack(roll<0.55?'flame':'pillars');
      if(boss.phase===3&&rnd()<0.3)bossAttack('eruption');
    }
  }else if(boss.state==='windup'){
    boss.ry=angleLerp(boss.ry,toPlayer,dt*2.2);
    var wind=boss.attackKind==='flame'?0.85:0.72;
    armRX=lerp(armRX,-2.5,clamp(boss.t/wind,0,1));
    armLX=lerp(armLX,-1.7,clamp(boss.t/wind,0,1));
    if(Math.random()<dt*26)
      spawnBurst(boss.x+Math.sin(boss.ry)*2.5,gy+7.5,boss.z+Math.cos(boss.ry)*2.5,2,1,1,0x39ff7a);
    if(boss.t>=wind){boss.state='strike';boss.t=0;bossStrike();}
  }else if(boss.state==='strike'){
    armRX=lerp(-2.5,0.9,clamp(boss.t*5.5,0,1));
    armLX=lerp(-1.7,0.6,clamp(boss.t*5.5,0,1));
    if(boss.attackKind==='lunge'&&boss.t<0.32){
      boss.x+=Math.sin(boss.ry)*15*dt;boss.z+=Math.cos(boss.ry)*15*dt;
    }
    if(boss.t>0.55){boss.state='recover';boss.t=0;}
  }else if(boss.state==='recover'){
    armLX=0.55;armRX=0.55;
    if(boss.t>(boss.phase===3?0.65:1.05)){boss.state='chase';boss.t=0;}
  }else if(boss.state==='stagger'){
    armLX=1.15;armRX=1.15;
    if(bossGroup)bossGroup.rotation.x=0.16;
    if(boss.t>2.6){boss.state='chase';boss.t=0;if(bossGroup)bossGroup.rotation.x=0;}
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
    spawnBurst(boss.x+rr(-2,2),gy+rr(3,8),boss.z+rr(-2,2),3,1.4,1.6,0xff3df0);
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
  /* 2.8 MB boss must not compete with Wade/Play: load after the
     player starts and either heads toward the arena or 25 s pass */
  var waitStart=Date.now();
  for(;;){
    var startedNow=(typeof started!=='undefined'&&started);
    var nearArena=startedNow&&typeof P!=='undefined'&&
      Math.hypot(P.pos.x-ARENA.x,P.pos.z-ARENA.z)<170;
    if(nearArena||(startedNow&&Date.now()-waitStart>45000))break;
    await new Promise(function(r){setTimeout(r,600);});
  }
  var glb=null;
  for(var attempt=0;attempt<8&&!glb;attempt++){
    glb=(typeof loadHeroGLB==='function')
      ?await loadHeroGLB((MAP_ARENA.boss&&MAP_ARENA.boss.model)||'assets/models/boss.glb',1)
      :await loadGLB((MAP_ARENA.boss&&MAP_ARENA.boss.model)||'assets/models/boss.glb',1);
    if(glb&&typeof validateHeroGLB==='function'&&!validateHeroGLB(glb,20000))glb=null;
    if(!glb&&attempt<7)
      await new Promise(function(r){setTimeout(r,4000);});
  }
  if(!glb){
    if(typeof showError==='function')
      showError('The Giant could not load — reload to retry.');
    return; /* boss stays hidden; no procedural stand-in */
  }
  var bu=makeUniforms(['uArmL','uArmR','uElbL','uElbR','uLegL','uLegR',
    'uTwist','uLean','uHeadYaw','uHeadPitch','uBreath','uCrouch']);
  var wrapped=wrapRealModel(glb,{kind:'boss',uniforms:bu,scale:8.8,
    rotY:-Math.PI/2,yOff:4.4,env:0.32});
  if(!wrapped)return;
  var mat=wrapped.mesh.material;
  if(mat&&mat.map){
    mat.emissive=new THREE.Color(0x2fe86a);
    mat.emissiveMap=mat.map;
    mat.emissiveIntensity=0.85;
  }
  bossGroup.children.slice().forEach(function(ch){
    if(!ch.isSprite)bossGroup.remove(ch);
  });
  /* flame sprites re-seated around the real model's shoulders/head */
  bossFlames.forEach(function(fs,i){
    var fa=i/bossFlames.length*6.283;
    fs.position.set(Math.cos(fa)*rr(2.2,3.6),rr(6.2,9.0),Math.sin(fa)*rr(1.8,3.0));
  });
  bossGroup.add(wrapped.bob);
  function dummyArm(){
    var sh=new THREE.Group();
    var el=new THREE.Group();sh.add(el);sh.userData.el=el;return sh;
  }
  bossArmL=dummyArm();bossArmR=dummyArm();
  bossHead=new THREE.Group();
  var glow=new THREE.PointLight(0x39ff7a,30,34,1.7);
  scene.add(glow);wrapped.glowLight=glow;
  var aoDisc=new THREE.Mesh(new THREE.CircleGeometry(3.4,28),
    new THREE.MeshBasicMaterial({color:0x050403,transparent:true,opacity:0.42,depthWrite:false}));
  aoDisc.rotation.x=-Math.PI/2;aoDisc.renderOrder=2;scene.add(aoDisc);
  wrapped.aoDisc=aoDisc;
  deformRigs.boss=wrapped;
  bossGroup.visible=true;
  window.__bossModelLoaded=true;
  window.__realBoss=true;
})();
