/* AETHERIA — Twin Worlds · assets/js/boss-pack.js
   Unified 49-bone skeletal animator & multi-boss encounter manager for:
   1. Emberfall Giant (boss.glb — 49 bones)
   2. Lava Golem     (lava-golem.glb — 49 bones)
   3. Frost Wyvern   (frost-wyvern.glb — 49 bones, articulated wings & tail)
   4. Swamp Brute    (swamp-brute.glb — 49 bones)
   Zero per-frame allocations: reusable scratch quaternions & eulers. */
(function(){
  'use strict';
  var _q=new THREE.Quaternion(),_q2=new THREE.Quaternion();
  var _e=new THREE.Euler(0,0,0,'YXZ');
  var BONE_NAMES=[
    'Hips','Spine','Spine1','Spine2','Neck','Head','Jaw','Crest',
    'LeftShoulder','LeftArm','LeftForeArm','LeftHand',
    'RightShoulder','RightArm','RightForeArm','RightHand',
    'LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot',
    'Tail1','Tail2','Tail3','TailTip','LeftArmor','RightArmor','CoreNode',
    'LeftDigit1A','LeftDigit2A','LeftDigit3A','LeftDigit4A',
    'RightDigit1A','RightDigit2A','RightDigit3A','RightDigit4A'
  ];

  function extract49Rig(root){
    var map={},base={};
    BONE_NAMES.forEach(function(nm){
      var nd=root.getObjectByName(nm);
      if(nd){
        map[nm]=nd;
        base[nm]=nd.quaternion.clone();
      }
    });
    return {map:map,base:base};
  }
  function setRot(rig,nm,rx,ry,rz,w){
    var b=rig.map[nm],bq=rig.base[nm];
    if(!b||!bq)return;
    _e.set(rx,ry,rz,'XYZ');
    _q.setFromEuler(_e);
    if(w>=0.999){
      _q2.copy(bq).multiply(_q);
    }else{
      _q2.copy(bq).multiply(_q);
      b.quaternion.slerp(_q2,clamp(w,0,1));
      return;
    }
    b.quaternion.slerp(_q2,0.28);
  }
  function applyBase(rig,s){
    for(var k in rig.map){
      if(rig.base[k])rig.map[k].quaternion.slerp(rig.base[k],s);
    }
  }

  /* Smooth 49-bone procedural animation shared by all 4 bosses */
  function animate49Boss(rig,kind,state,t,dt,phase,atkU,defeated,hitFlash){
    if(!rig||!rig.map.Hips)return;
    var kDt=clamp(dt*11,0.08,0.45);
    var isWyv=(kind==='wyvern');
    var isGiant=(kind==='giant');
    var zAxis=isGiant?1:0; /* Emberfall Giant arms swing on X because arms span Z */

    /* Soft reset toward rest pose so transitions never snap or drift */
    applyBase(rig,defeated?0.12:kDt*0.55);

    if(defeated){
      setRot(rig,'Hips',0.25,0,0,0.18);
      setRot(rig,'Spine1',0.38,0,0,0.18);
      setRot(rig,'Head',0.42,0,0,0.18);
      return;
    }

    var breath=Math.sin(t*(state==='chase'?2.6:1.45));
    var stride=state==='chase'?Math.sin(phase):0;
    var strideOpp=state==='chase'?Math.sin(phase+Math.PI):0;
    var sway=Math.sin(phase*0.5)*(state==='chase'?0.09:0.02);

    /* Breathing torso + head + jaw roar */
    setRot(rig,'Spine',breath*0.04+(state==='windup'?-0.18:state==='strike'?0.28:0.04),sway,0,kDt);
    setRot(rig,'Spine1',breath*0.05+(state==='windup'?-0.22:state==='strike'?0.24:0),0,0,kDt);
    setRot(rig,'Spine2',breath*0.04,state==='windup'?-0.28*atkU:state==='strike'?0.34*atkU:0,0,kDt);
    setRot(rig,'Neck',breath*0.03+(state==='windup'?-0.16:0.06),Math.sin(t*0.7)*0.08,0,kDt);
    setRot(rig,'Head',state==='stagger'?0.32:-breath*0.04,Math.sin(t*0.55)*0.12,0,kDt);
    setRot(rig,'Jaw',state==='windup'?0.42*atkU:(state==='strike'?0.52*(1-atkU):0.06+breath*0.04),0,0,kDt);

    if(isWyv){
      /* Real articulated 49-bone Frost Wyvern wing flap & tail wave */
      var flapSpd=state==='chase'?5.8:(state==='windup'?7.5:3.2);
      var flap=Math.sin(t*flapSpd);
      var wingLift=state==='windup'?0.65:state==='strike'?-0.52:0.12;
      var wAng=wingLift+flap*0.58;
      setRot(rig,'LeftArm',0.08,0.12,-wAng,0.34);
      setRot(rig,'LeftForeArm',0.0,0.0,-wAng*0.55+0.18,0.34);
      setRot(rig,'LeftHand',0.0,0.0,-Math.cos(t*flapSpd)*0.32,0.32);
      setRot(rig,'RightArm',0.08,-0.12,wAng,0.34);
      setRot(rig,'RightForeArm',0.0,0.0,wAng*0.55-0.18,0.34);
      setRot(rig,'RightHand',0.0,0.0,Math.cos(t*flapSpd)*0.32,0.32);
      ['1A','2A','3A','4A'].forEach(function(d,i){
        var wf=flap*0.22*(i*0.18+0.4);
        setRot(rig,'LeftDigit'+d,0,0,-wf,0.28);
        setRot(rig,'RightDigit'+d,0,0,wf,0.28);
      });
      /* 4-bone undulating tail whip */
      var tSpd=state==='strike'?9.0:2.8;
      setRot(rig,'Tail1',0.08,Math.sin(t*tSpd)*0.22,0,0.3);
      setRot(rig,'Tail2',0.06,Math.sin(t*tSpd-0.8)*0.30,0,0.3);
      setRot(rig,'Tail3',0.05,Math.sin(t*tSpd-1.6)*0.38,0,0.3);
      setRot(rig,'TailTip',0.04,Math.sin(t*tSpd-2.3)*0.45,0,0.3);
      setRot(rig,'LeftUpLeg',0.25+stride*0.16,0,0,kDt);
      setRot(rig,'RightUpLeg',0.25+strideOpp*0.16,0,0,kDt);
      return;
    }

    /* Heavy Humanoid Bosses (Emberfall Giant, Lava Golem, Swamp Brute) */
    var armSwing=(state==='chase'?0.42*stride:0.06*breath);
    var lArm=armSwing,rArm=-armSwing,lElb=0.35,rElb=0.35,lOut=0.14,rOut=-0.14;
    if(state==='windup'){
      lArm=lerp(0.2,isGiant?1.65:1.95,atkU);
      rArm=lerp(0.2,isGiant?1.65:1.95,atkU);
      lElb=lerp(0.35,0.65,atkU);rElb=lerp(0.35,0.65,atkU);
      lOut=0.28*atkU;rOut=-0.28*atkU;
    }else if(state==='strike'){
      lArm=lerp(isGiant?1.65:1.95,-0.82,atkU);
      rArm=lerp(isGiant?1.65:1.95,-0.82,atkU);
      lElb=0.15;rElb=0.15;
    }else if(state==='stagger'){
      lArm=-0.45;rArm=-0.45;lOut=0.35;rOut=-0.35;lElb=0.75;rElb=0.75;
    }else if(state==='recover'){
      lArm=0.12;rArm=0.12;lElb=0.55;rElb=0.55;
    }
    if(zAxis){
      /* Emberfall Giant faces +X, so arms flex around Z axis */
      setRot(rig,'LeftArm',lOut,0,-lArm,0.34);
      setRot(rig,'LeftForeArm',0,0,-lElb,0.32);
      setRot(rig,'RightArm',rOut,0,-rArm,0.34);
      setRot(rig,'RightForeArm',0,0,-rElb,0.32);
      setRot(rig,'LeftUpLeg',0,0,stride*0.44,0.32);
      setRot(rig,'LeftLeg',0,0,-Math.max(0,-stride)*0.52,0.32);
      setRot(rig,'RightUpLeg',0,0,strideOpp*0.44,0.32);
      setRot(rig,'RightLeg',0,0,-Math.max(0,-strideOpp)*0.52,0.32);
    }else{
      setRot(rig,'LeftArm',-lArm,0,-lOut,0.34);
      setRot(rig,'LeftForeArm',-lElb,0,0,0.32);
      setRot(rig,'RightArm',-rArm,0,-rOut,0.34);
      setRot(rig,'RightForeArm',-rElb,0,0,0.32);
      setRot(rig,'LeftUpLeg',stride*0.44,0,0,0.32);
      setRot(rig,'LeftLeg',Math.max(0,-stride)*0.55,0,0,0.32);
      setRot(rig,'RightUpLeg',strideOpp*0.44,0,0,0.32);
      setRot(rig,'RightLeg',Math.max(0,-strideOpp)*0.55,0,0,0.32);
    }
    if(hitFlash>0.2){
      setRot(rig,'Spine1',-0.18*hitFlash,0.12*hitFlash,0,0.45);
    }
  }
  window.__animate49Boss=animate49Boss;
  window.__extract49Rig=extract49Rig;

  /* 3 additional 49-bone bosses scattered across Aetheria (close enough to discover fast!) */
  var EXTRA_DEFS=[
    {id:'swamp-brute',name:'SWAMP BRUTE',file:'assets/models/swamp-brute.glb',kind:'brute',
      x:-36,z:14,scale:4.8,rotY:Math.PI,hp:920,posture:140,color:0x34d399,dmg:24,reach:5.9,speed:4.3,aggro:28,yOff:2.25,
      combos:[['slam','sweep'],['slam','slam','sweep'],['sweep','lunge']]},
    {id:'lava-golem',name:'LAVA GOLEM',file:'assets/models/lava-golem.glb',kind:'golem',
      x:-74,z:-56,scale:5.8,rotY:Math.PI,hp:1280,posture:165,color:0xff6a1a,dmg:30,reach:6.4,speed:3.6,aggro:30,yOff:2.75,
      combos:[['crush','eruption'],['slam','sweep','crush'],['eruption','slam']]},
    {id:'frost-wyvern',name:'FROST WYVERN',file:'assets/models/frost-wyvern.glb',kind:'wyvern',
      x:34,z:-46,scale:5.4,rotY:0,hp:1150,posture:150,color:0x5ce1ff,dmg:27,reach:6.8,speed:5.1,aggro:32,yOff:3.8,
      combos:[['dive','sweep'],['sweep','dive'],['dive','sweep','dive']]}
  ];
  window.__extraBosses=[];
  window.__activeExtraBoss=null;

  function makeTelegraphRing(color,radius){
    var m=new THREE.Mesh(
      new THREE.RingGeometry(radius*0.80,radius,36),
      new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0,
        side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    m.rotation.x=-Math.PI/2;m.renderOrder=4;scene.add(m);return m;
  }

  function makeBossMixer(glb){
    var anims=glb.userData&&glb.userData.__animations;
    if(!anims||!anims.length)return null;
    var mixer=new THREE.AnimationMixer(glb),acts={};
    var once={attack:1,heavyslam:1,hit:1,roar:1,death:1};
    anims.forEach(function(cl){
      var k=String(cl.name||'').toLowerCase();
      var ac=mixer.clipAction(cl);
      if(once[k]){ac.setLoop(THREE.LoopOnce,1);ac.clampWhenFinished=true;}
      acts[k]=ac;
    });
    if(acts.idle)acts.idle.play();
    return {mixer:mixer,acts:acts,cur:'idle'};
  }
  function stepBossMixer(bm,state,hitFlash,defeated,dt){
    if(!bm||!bm.acts)return;
    var want='idle',fade=0.22,scale=1.0;
    if(defeated&&bm.acts.death){want='death';fade=0.18;}
    else if(hitFlash>0.35&&bm.acts.hit){want='hit';fade=0.06;scale=1.15;}
    else if(state==='windup'){want=bm.acts.roar?'roar':'heavyslam';fade=0.16;scale=1.35;}
    else if(state==='strike'){want=bm.acts.heavyslam?'heavyslam':'attack';fade=0.08;scale=1.55;}
    else if(state==='chase'){want=bm.acts.walk?'walk':'run';fade=0.22;}
    else if(state==='stagger'){want=bm.acts.hit?'hit':'idle';fade=0.12;}
    if(!bm.acts[want])want='idle';
    if(want!==bm.cur&&bm.acts[want]){
      var pa=bm.acts[bm.cur],na=bm.acts[want];
      na.reset().fadeIn(fade).play();
      if(pa&&pa!==na)pa.fadeOut(fade);
      bm.cur=want;
    }
    if(bm.acts[bm.cur])bm.acts[bm.cur].timeScale=scale;
    bm.mixer.update(dt);
  }

  /* Sequential, idle-spaced background streaming: NEVER stalls Play or spawns 3 bosses at once! */
  async function loadExtraBosses(){
    if(!THREE.GLTFLoader||typeof loadGLB!=='function')return;
    while(!(typeof started!=='undefined'&&started)){
      await new Promise(function(r){setTimeout(r,500);});
    }
    await new Promise(function(r){setTimeout(r,650);});
    for(var i=0;i<EXTRA_DEFS.length;i++){
      var def=EXTRA_DEFS[i];
      try{
        var glb=await loadGLB(def.file,1);
        if(!glb)continue;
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
            if(o.material&&o.material.map)o.material.map.anisotropy=MAX_ANISO;
          }
        });
        glb.scale.setScalar(def.scale);
        glb.rotation.y=def.rotY||0;
        var rig=extract49Rig(glb);
        var bm=makeBossMixer(glb);
        var g=new THREE.Group();g.name='boss-'+def.id;
        glb.position.y=def.yOff;
        g.add(glb);
        var gy=heightAt(def.x,def.z);
        g.position.set(def.x,gy,def.z);
        scene.add(g);
        try{if(typeof renderer!=='undefined'&&renderer.compile)renderer.compile(g,camera,scene);}catch(ce){}
        var ring=makeTelegraphRing(def.color,def.reach);
        ring.position.set(def.x,gy+0.12,def.z);
        var ao=new THREE.Mesh(new THREE.CircleGeometry(2.1,20),
          new THREE.MeshBasicMaterial({color:0x050403,transparent:true,opacity:0.44,depthWrite:false}));
        ao.rotation.x=-Math.PI/2;ao.position.set(def.x,gy+0.06,def.z);scene.add(ao);
        var rec={
          id:def.id,name:def.name,kind:def.kind,def:def,g:g,model:glb,rig:rig,bm:bm,ring:ring,ao:ao,
          x:def.x,z:def.z,ry:0,hp:def.hp,maxHp:def.hp,posture:0,maxPosture:def.posture,
          state:'idle',t:0,phase:0,flash:0,defeated:false,hitDone:false,staggerT:0,
          bones:rig.map.Hips?49:0
        };
        window.__extraBosses.push(rec);
        if(window.console)console.info('Streamed 49-bone boss:',def.name,'clips=',bm?Object.keys(bm.acts).length:0);
      }catch(e){}
      /* Yield brief breathing room between boss GLB parses & GPU uploads */
      await new Promise(function(r){setTimeout(r,450);});
    }
  }
  loadExtraBosses();

  /* Returns the nearest LIVE boss (Emberfall Giant or one of the 3 new 49-bone bosses) */
  window.__nearestLiveBoss=function(maxDist){
    var best=null,bd=maxDist||999;
    if(typeof boss!=='undefined'&&!boss.defeated){
      var gd=Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z);
      if(gd<bd){bd=gd;best={isMain:true,x:boss.x,z:boss.z,d:gd,ref:boss};}
    }
    var list=window.__extraBosses;
    for(var i=0;i<list.length;i++){
      var eb=list[i];if(eb.defeated)continue;
      var ed=Math.hypot(eb.x-P.pos.x,eb.z-P.pos.z);
      if(ed<bd){bd=ed;best={isMain:false,x:eb.x,z:eb.z,d:ed,ref:eb};}
    }
    return best;
  };

  window.__damageExtraBoss=function(eb,amount,heavy){
    if(!eb||eb.defeated)return;
    var dealt=Math.round(amount*(combat.swordDmg||1)*(eb.state==='stagger'?1.65:1));
    eb.hp-=dealt;eb.flash=1;
    eb.posture=Math.min(eb.maxPosture,eb.posture+(heavy?28:15));
    var gy=heightAt(eb.x,eb.z);
    if(typeof spawnBurst==='function')spawnBurst(eb.x,gy+2.8,eb.z,heavy?20:12,2.2,2.0,heavy?0xffd447:eb.def.color);
    if(typeof spawnDamageNumber==='function')spawnDamageNumber(String(dealt)+(heavy?'!':''),eb.x,gy+4.4,eb.z,heavy?'#ffdf6b':'#ffffff',heavy?1.35:1.0);
    if(typeof spawnShockwave==='function')spawnShockwave(eb.x,gy+0.15,eb.z,eb.def.color,heavy?4.4:2.8,0.28);
    if(typeof tone==='function')tone(heavy?195:340,0.1,0.07,'sawtooth');
    combat.hitStop=heavy?0.06:0.032;
    combat.shake=Math.min(0.45,combat.shake+(heavy?0.24:0.11));
    combat.comboCount++;combat.comboTimer=3.2;
    if(eb.posture>=eb.maxPosture&&eb.state!=='stagger'){
      eb.state='stagger';eb.t=0;eb.posture=0;eb.ring.material.opacity=0;
      if(typeof toast==='function')toast('POSTURE BROKEN',eb.name+' staggered — strike!');
    }
    if(eb.hp<=0){
      eb.hp=0;eb.defeated=true;eb.state='defeated';eb.ring.material.opacity=0;
      if(typeof spawnBurst==='function')spawnBurst(eb.x,gy+3.0,eb.z,42,3.8,3.2,eb.def.color);
      if(typeof toast==='function')toast(eb.name+' DEFEATED','Victory!');
      if(typeof tone==='function')tone(260,0.45,0.1,'triangle');
      window.__activeExtraBoss=null;
    }
  };

  /* Per-frame update for all 4 bosses' 49-bone skeletons & extra boss AI */
  window.updateBossPack=function(dt,t){
    var cDt=Math.min(dt||0.016,0.05);
    /* Drive Emberfall Giant's 8 real CC0 clips via AnimationMixer (fallback: 49-bone procedural) */
    if(typeof boss!=='undefined'){
      var gd=Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z);
      if(gd<95||boss.defeated){
        if(window.__bossMixer&&window.__bossActions){
          if(!window.__bossBM){window.__bossBM={mixer:window.__bossMixer,acts:window.__bossActions,cur:window.__bossActiveAnim||'idle'};}
          stepBossMixer(window.__bossBM,boss.state,boss.flash||0,boss.defeated,cDt);
          window.__bossActiveAnim=window.__bossBM.cur;
        }else if(window.__boss49Rig){
          var windDur=boss.attackKind==='flame'?0.85:boss.attackKind==='eruption'?0.95:0.72;
          var bAtkU=boss.state==='windup'?clamp(boss.t/windDur,0,1):
            boss.state==='strike'?clamp(boss.t/0.35,0,1):0;
          var bSpd=boss.state==='chase'?2.6:0;
          boss.__p49=(boss.__p49||0)+cDt*bSpd;
          animate49Boss(window.__boss49Rig,'giant',boss.state,t,cDt,boss.__p49,bAtkU,boss.defeated,boss.flash||0);
        }
      }
    }

    var list=window.__extraBosses,closest=null,cd=36;
    for(var i=0;i<list.length;i++){
      var eb=list[i];
      if(!eb.g)continue;
      var dx=P.pos.x-eb.x,dz=P.pos.z-eb.z,dist=Math.hypot(dx,dz);
      eb.g.visible=dist<(IS_DESKTOP?165:115);
      if(eb.ao)eb.ao.visible=eb.g.visible&&!eb.defeated;
      if(!eb.g.visible)continue;
      eb.flash=Math.max(0,eb.flash-cDt*4.5);

      if(!eb.defeated){
        eb.t+=cDt;
        var wantRy=Math.atan2(dx,dz);
        if(eb.state==='idle'){
          eb.posture=Math.max(0,eb.posture-cDt*8);
          if(dist<eb.def.aggro){eb.state='chase';eb.t=0;}
        }else if(eb.state==='chase'){
          eb.ry=angleLerp(eb.ry,wantRy,cDt*4.5);
          if(dist>eb.def.reach*0.78){
            var sp=eb.def.speed*cDt;
            eb.x+=Math.sin(eb.ry)*sp;eb.z+=Math.cos(eb.ry)*sp;
            eb.phase+=cDt*3.4;
          }else{
            var cPool=eb.def.combos||[['slam','sweep']];
            var cSeq=cPool[Math.floor(Math.random()*cPool.length)].slice();
            eb.curMove=cSeq.shift();
            eb.comboQueue=cSeq;
            eb.state='windup';eb.t=0;eb.hitDone=false;eb._chained=false;
          }
          if(dist>eb.def.aggro+20){eb.state='idle';eb.t=0;eb.comboQueue=[];}
        }else if(eb.state==='windup'){
          eb.ry=angleLerp(eb.ry,wantRy,cDt*4.0);
          var wDur=eb._chained?0.50:0.68;
          var wu=clamp(eb.t/wDur,0,1);
          eb.ring.material.opacity=0.22+0.55*wu;
          eb.ring.scale.setScalar(lerp(0.6,1.0,wu));
          if(eb.t>=wDur){eb.state='strike';eb.t=0;eb.hitDone=false;}
        }else if(eb.state==='strike'){
          eb.ring.material.opacity=0.85*(1-clamp(eb.t/0.30,0,1));
          if(!eb.hitDone&&eb.t>=0.09){
            eb.hitDone=true;
            var mvReach=eb.curMove==='sweep'?eb.def.reach*1.12:(eb.curMove==='eruption'?eb.def.reach*1.25:eb.def.reach);
            var mvDmg=Math.round(eb.def.dmg*(eb.curMove==='crush'||eb.curMove==='eruption'?1.25:1.0));
            if(typeof spawnShockwave==='function')
              spawnShockwave(eb.x,heightAt(eb.x,eb.z)+0.15,eb.z,eb.def.color,mvReach,0.3);
            if(dist<mvReach+0.6&&typeof damagePlayer==='function'){
              damagePlayer(mvDmg,eb.x,eb.z);
            }
          }
          if(eb.t>=0.34){
            if(eb.comboQueue&&eb.comboQueue.length>0){
              eb.curMove=eb.comboQueue.shift();
              eb._chained=true;
              eb.state='windup';eb.t=0;eb.hitDone=false;
            }else{
              eb._chained=false;
              eb.state='recover';eb.t=0;eb.ring.material.opacity=0;
            }
          }
        }else if(eb.state==='recover'){
          if(eb.t>=0.74){eb.state='chase';eb.t=0;}
        }else if(eb.state==='stagger'){
          eb.ring.material.opacity=0;
          if(eb.t>=2.2){eb.state='chase';eb.t=0;eb.comboQueue=[];}
        }
        if(dist<cd){cd=dist;closest=eb;}
      }

      var gy=heightAt(eb.x,eb.z);
      var hover=eb.kind==='wyvern'?Math.sin(t*3.2)*0.45+0.95:0;
      eb.g.position.set(eb.x,gy+hover,eb.z);
      eb.g.rotation.y=eb.ry;
      if(eb.ao)eb.ao.position.set(eb.x,gy+0.06,eb.z);
      if(eb.ring)eb.ring.position.set(eb.x,gy+0.12,eb.z);
      /* Animate real CC0 clips (or articulated 49-bone wings for wyvern) within 75m */
      if(dist<75){
        if(eb.bm){
          stepBossMixer(eb.bm,eb.state,eb.flash||0,eb.defeated,cDt);
        }else{
          var au=eb.state==='windup'?clamp(eb.t/0.78,0,1):
            eb.state==='strike'?clamp(eb.t/0.38,0,1):0;
          animate49Boss(eb.rig,eb.kind,eb.state,t,cDt,eb.phase,au,eb.defeated,eb.flash);
        }
      }
    }

    /* Bind top Boss HP / Posture bar automatically to whichever extra boss you're fighting */
    window.__activeExtraBoss=closest;
    var mainDist=(typeof boss!=='undefined'&&!boss.defeated)?Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z):999;
    var bb=document.getElementById('bossBar');
    var bf=document.getElementById('bossFill');
    var bp=document.getElementById('bossPostureFill');
    var bn=bb?bb.querySelector('.bossName'):null;
    if(closest&&cd<mainDist&&mainDist>34){
      if(bb&&bf){
        bb.style.display='block';
        if(bn)bn.textContent=closest.name;
        bf.style.width=clamp((closest.hp/closest.maxHp)*100,0,100)+'%';
        if(bp)bp.style.width=clamp((closest.posture/closest.maxPosture)*100,0,100)+'%';
      }
    }else if(bn&&mainDist<=36){
      bn.textContent='EMBERFALL GIANT';
    }
  };
})();
