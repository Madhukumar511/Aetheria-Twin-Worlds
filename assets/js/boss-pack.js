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

  /* 3 additional 49-bone bosses placed on FLAT, DRY biome plateaus far from ALL villages & river */
  var EXTRA_DEFS=[
    {id:'swamp-brute',name:'SWAMP BRUTE',file:'assets/models/swamp-brute.glb',kind:'brute',
      x:-136,z:-136,scale:5.0,rotY:Math.PI,hp:1350,posture:170,color:0x34d399,dmg:30,reach:6.4,speed:5.0,aggro:32,arenaR:18,colR:1.6,
      combos:[['slam','sweep'],['slam','lunge','sweep'],['sweep','slam','eruption']]},
    {id:'lava-golem',name:'LAVA GOLEM',file:'assets/models/lava-golem.glb',kind:'golem',
      x:-238,z:-72,scale:6.0,rotY:Math.PI,hp:1850,posture:200,color:0xff6a1a,dmg:36,reach:6.9,speed:4.2,aggro:34,arenaR:20,colR:1.9,
      combos:[['crush','eruption'],['slam','sweep','crush'],['eruption','volley','crush']]},
    {id:'frost-wyvern',name:'FROST WYVERN',file:'assets/models/frost-wyvern.glb',kind:'wyvern',
      x:152,z:-132,scale:5.6,rotY:0,hp:1620,posture:185,color:0x5ce1ff,dmg:33,reach:7.2,speed:5.8,aggro:36,arenaR:20,colR:1.7,
      combos:[['dive','sweep'],['volley','dive','sweep'],['dive','eruption','dive']]}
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

  function conformRingGeo(geo,cx,cz,yOff){
    var pos=geo.attributes.position;
    for(var vi=0;vi<pos.count;vi++){
      var lx=pos.getX(vi),lz=pos.getZ(vi);
      pos.setY(vi,heightAt(cx+lx,cz+lz)+yOff);
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
  }
  function makeArenaFloorTex(kind,hexColor){
    var c=document.createElement('canvas');c.width=512;c.height=512;
    var g=c.getContext('2d');
    var base=kind==='brute'?['#4c5c48','#3c4939','#2d372b']:
      (kind==='golem'?['#614338','#4e342b','#39251f']:['#5c7890','#476075','#35495a']);
    var gr=g.createRadialGradient(256,256,16,256,256,256);
    gr.addColorStop(0,base[0]);gr.addColorStop(0.6,base[1]);gr.addColorStop(1,base[2]);
    g.fillStyle=gr;g.fillRect(0,0,512,512);
    g.strokeStyle='rgba(0,0,0,0.45)';g.lineWidth=3;
    for(var si=0;si<16;si++){
      var sa=si/16*Math.PI*2;
      g.beginPath();g.moveTo(256+Math.cos(sa)*40,256+Math.sin(sa)*40);
      g.lineTo(256+Math.cos(sa)*252,256+Math.sin(sa)*252);g.stroke();
    }
    var col='#'+('000000'+hexColor.toString(16)).slice(-6);
    g.strokeStyle=col;g.globalAlpha=0.38;g.lineWidth=3;
    [68,136,204,238].forEach(function(r,idx){
      g.beginPath();g.arc(256,256,r,0,Math.PI*2);
      g.globalAlpha=idx%2===0?0.42:0.18;g.stroke();
    });
    g.globalAlpha=0.32;g.lineWidth=2.5;
    for(var k=0;k<8;k++){
      var a=k/8*Math.PI*2;
      g.beginPath();g.moveTo(256+Math.cos(a)*68,256+Math.sin(a)*68);
      g.lineTo(256+Math.cos(a+0.39)*136,256+Math.sin(a+0.39)*136);
      g.lineTo(256+Math.cos(a+0.78)*68,256+Math.sin(a+0.78)*68);g.stroke();
    }
    g.globalAlpha=1;
    for(var ni=0;ni<1100;ni++){
      g.fillStyle=Math.random()<0.44?'rgba(255,255,255,0.12)':'rgba(0,0,0,0.20)';
      g.fillRect(Math.random()*512,Math.random()*512,2.2,2.2);
    }
    var tex=new THREE.CanvasTexture(c);
    tex.encoding=THREE.sRGBEncoding;
    tex.anisotropy=Math.min(4,MAX_ANISO||4);
    return tex;
  }
  function buildExtraArena(def){
    var R=def.arenaR||18;
    var grp=new THREE.Group();grp.name='arena-'+def.id;
    var dm=new THREE.Object3D();
    var isSwamp=def.kind==='brute',isLava=def.kind==='golem',isFrost=def.kind==='wyvern';
    var runeCol=def.color;
    var rimCol=isSwamp?0x46563e:(isLava?0x50352a:0x7ba6c4);
    /* Subdivided terrain-conforming elemental rune dais with rock normal detail */
    var daisGeo=new THREE.RingGeometry(0.01,R,48,8);
    daisGeo.rotateX(-Math.PI/2);
    conformRingGeo(daisGeo,def.x,def.z,0.14);
    var daisTex=makeArenaFloorTex(def.kind,runeCol);
    var rockN=(window.SCAN_PBR&&window.SCAN_PBR.rock&&window.SCAN_PBR.rock.normalMap)?window.SCAN_PBR.rock.normalMap:null;
    var daisMat=std({map:daisTex,normalMap:isFrost?null:rockN,normalScale:new THREE.Vector2(0.65,0.65),
      roughness:isFrost?0.26:0.84,metalness:isFrost?0.26:0.06,
      emissive:isFrost?0x182b3a:(isLava?0x22120c:0x141d12),emissiveIntensity:0.28});
    daisMat.envMapIntensity=0.52;
    var dais=new THREE.Mesh(daisGeo,daisMat);
    dais.position.set(def.x,0,def.z);
    dais.receiveShadow=true;grp.add(dais);
    /* Glowing elemental inner sigil ring (soft additive <=0.45) */
    var sigilGeo=new THREE.RingGeometry(R*0.48,R*0.52,48,2);
    sigilGeo.rotateX(-Math.PI/2);
    conformRingGeo(sigilGeo,def.x,def.z,0.19);
    var sigil=new THREE.Mesh(sigilGeo,
      new THREE.MeshBasicMaterial({color:runeCol,transparent:true,opacity:0.42,
        side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    sigil.position.set(def.x,0,def.z);grp.add(sigil);
    /* Instanced elemental fissure cracks radiating out */
    var crackMat=new THREE.MeshBasicMaterial({color:runeCol,transparent:true,opacity:0.45,
      blending:THREE.AdditiveBlending,depthWrite:false});
    var crackGeo=new THREE.PlaneGeometry(1,1);crackGeo.rotateX(-Math.PI/2);
    var crackIM=new THREE.InstancedMesh(crackGeo,crackMat,26);
    for(var ci=0;ci<26;ci++){
      var ca=rr(0,6.283),cr=rr(3,R-2.5);
      var cx=def.x+Math.cos(ca)*cr,cz=def.z+Math.sin(ca)*cr;
      dm.position.set(cx,heightAt(cx,cz)+0.20,cz);
      dm.rotation.set(0,ca+rr(-0.45,0.45),0);
      dm.scale.set(rr(1.6,4.0),1,rr(0.08,0.18));
      dm.updateMatrix();crackIM.setMatrixAt(ci,dm.matrix);
    }
    crackIM.instanceMatrix.needsUpdate=true;crackIM.computeBoundingSphere();grp.add(crackIM);
    /* Perimeter boulders / ice spires seated firmly into ground */
    var rGeo=isFrost?new THREE.ConeGeometry(1.05,4.6,6):
      (window.SCAN_ROCK&&window.SCAN_ROCK.lod1?window.SCAN_ROCK.lod1:new THREE.DodecahedronGeometry(1.0,1));
    var rMat=isFrost?std({color:0x9ae9ff,emissive:0x1b6d96,emissiveIntensity:0.5,roughness:0.16,metalness:0.28,transparent:true,opacity:0.9}):
      std({color:isLava?0x4a3228:0x4a5940,roughness:0.9,metalness:0.06});
    var rockN=16;
    var rIM=new THREE.InstancedMesh(rGeo,rMat,rockN);
    for(var ri=0;ri<rockN;ri++){
      var ra=ri/rockN*Math.PI*2+0.18;
      var rx=def.x+Math.cos(ra)*(R+0.8),rz=def.z+Math.sin(ra)*(R+0.8);
      var ry=heightAt(rx,rz);
      var sc=rr(1.3,2.3);
      if(isFrost){
        dm.position.set(rx,ry+sc*1.0,rz);
        dm.rotation.set(rr(-0.18,0.18),ra,rr(-0.18,0.18));
        dm.scale.set(sc*0.76,sc*1.0,sc*0.76);
      }else{
        dm.position.set(rx,ry-sc*0.60,rz);
        dm.rotation.set(rr(-0.16,0.16),rr(0,6.28),rr(-0.16,0.16));
        dm.scale.set(sc*1.25,sc*0.95,sc*1.1);
      }
      dm.updateMatrix();rIM.setMatrixAt(ri,dm.matrix);
      if(typeof colliders!=='undefined')colliders.push({x:rx,z:rz,r:sc*0.65});
    }
    rIM.castShadow=IS_DESKTOP;rIM.receiveShadow=true;rIM.instanceMatrix.needsUpdate=true;
    rIM.computeBoundingSphere();grp.add(rIM);
    /* Soft radial additive elemental pools (zero hard sticker discs, <=0.48 opacity) */
    if(isSwamp||isLava){
      var pTex=window.__makeSoftPoolTex?window.__makeSoftPoolTex(
        isSwamp?'rgba(110,255,155,1.0)':'rgba(255,180,90,1.0)',
        isSwamp?'rgba(38,215,104,0.48)':'rgba(255,95,28,0.52)'
      ):null;
      var pMat=new THREE.MeshBasicMaterial({
        map:pTex,color:isSwamp?0xffffff:0xffccaa,transparent:true,opacity:0.38,
        depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide
      });
      pMat.userData.baseOp=0.38;pMat.userData.ph=isSwamp?1.7:3.4;
      window.__bossPoolMats=window.__bossPoolMats||[];
      window.__bossPoolMats.push(pMat);
      var pGeo=new THREE.CircleGeometry(1,22);pGeo.rotateX(-Math.PI/2);
      var pIM=new THREE.InstancedMesh(pGeo,pMat,5);
      for(var pi=0;pi<5;pi++){
        var pa=pi/5*Math.PI*2+0.4,prad=rr(R*0.38,R*0.72),pr=rr(1.6,2.8);
        var px=def.x+Math.cos(pa)*prad,pz=def.z+Math.sin(pa)*prad;
        var py=heightAt(px,pz);
        dm.position.set(px,py+0.185,pz);dm.rotation.set(0,0,0);dm.scale.set(pr,1,pr);
        dm.updateMatrix();pIM.setMatrixAt(pi,dm.matrix);
        if(isSwamp&&window.__registerSmallWater)window.__registerSmallWater(px,py+0.19,pz,pr,'pool');
      }
      pIM.instanceMatrix.needsUpdate=true;pIM.computeBoundingSphere();grp.add(pIM);
    }
    /* Monolith pillars with plinth bases + glowing brazier flames */
    var mGeo=new THREE.CylinderGeometry(isLava?0.48:0.56,isLava?0.82:0.74,1,isLava?6:8);
    var plGeo=new THREE.CylinderGeometry(0.95,1.12,0.58,8);
    var mMat=std({color:rimCol,roughness:isFrost?0.24:0.86});
    var mIM=new THREE.InstancedMesh(mGeo,mMat,6);
    var plIM=new THREE.InstancedMesh(plGeo,mMat,6);
    var brMat=new THREE.SpriteMaterial({map:texPuff,color:runeCol,transparent:true,
      opacity:0.78,depthWrite:false,blending:THREE.AdditiveBlending});
    for(var mi=0;mi<6;mi++){
      var ma=mi/6*Math.PI*2+0.52;
      var mx=def.x+Math.cos(ma)*(R-2.2),mz=def.z+Math.sin(ma)*(R-2.2);
      var my=heightAt(mx,mz),mh=rr(3.8,5.6);
      dm.position.set(mx,my+0.28,mz);dm.rotation.set(0,0,0);dm.scale.set(1,1,1);
      dm.updateMatrix();plIM.setMatrixAt(mi,dm.matrix);
      dm.position.set(mx,my+mh*0.5,mz);dm.rotation.set(rr(-0.04,0.04),ma,rr(-0.04,0.04));
      dm.scale.set(1,mh,1);dm.updateMatrix();mIM.setMatrixAt(mi,dm.matrix);
      var sp=new THREE.Sprite(brMat);
      sp.position.set(mx,my+mh+0.75,mz);sp.scale.set(2.2,2.8,1);grp.add(sp);
      if(typeof colliders!=='undefined')colliders.push({x:mx,z:mz,r:0.9});
    }
    plIM.receiveShadow=true;plIM.instanceMatrix.needsUpdate=true;plIM.computeBoundingSphere();grp.add(plIM);
    mIM.castShadow=IS_DESKTOP;mIM.receiveShadow=true;mIM.instanceMatrix.needsUpdate=true;
    mIM.computeBoundingSphere();grp.add(mIM);
    /* Ambient drifting elemental motes (spores / embers / frost dust) */
    var mN=IS_DESKTOP?48:24;
    var mPos=new Float32Array(mN*3);
    for(var ei=0;ei<mN;ei++){
      var ea=Math.random()*6.283,er=Math.random()*R;
      mPos[ei*3]=def.x+Math.cos(ea)*er;
      mPos[ei*3+1]=heightAt(def.x+Math.cos(ea)*er,def.z+Math.sin(ea)*er)+0.4+Math.random()*5.5;
      mPos[ei*3+2]=def.z+Math.sin(ea)*er;
    }
    var moteGeo=new THREE.BufferGeometry();
    moteGeo.setAttribute('position',new THREE.BufferAttribute(mPos,3));
    var motes=new THREE.Points(moteGeo,new THREE.PointsMaterial({
      color:runeCol,size:isFrost?0.26:0.32,transparent:true,opacity:0.75,
      depthWrite:false,blending:THREE.AdditiveBlending
    }));
    motes.userData.base=new Float32Array(mPos);
    grp.userData.motes=motes;
    grp.add(motes);
    /* Register landmark so player can locate all 3 boss arenas on map/compass */
    if(typeof landmarks!=='undefined'){
      landmarks.push({x:def.x,z:def.z,r:R+4,name:def.name+' Arena',
        sub:'Challenge the '+def.name+' on its ritual dais.',found:false});
    }
    scene.add(grp);
    return grp;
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
        glb.updateMatrixWorld(true);
        /* Exact Box3 grounding: feet rest flush on terrain with zero float/sink */
        var _bb=new THREE.Box3().setFromObject(glb);
        var minY=isFinite(_bb.min.y)?_bb.min.y:0;
        glb.position.y=-minY;
        var rig=extract49Rig(glb);
        var bm=makeBossMixer(glb);
        var arenaGrp=buildExtraArena(def);
        var g=new THREE.Group();g.name='boss-'+def.id;
        g.add(glb);
        var gy=heightAt(def.x,def.z);
        g.position.set(def.x,gy,def.z);
        scene.add(g);
        try{if(typeof renderer!=='undefined'&&renderer.compile)renderer.compile(g,camera,scene);}catch(ce){}
        var ring=makeTelegraphRing(def.color,def.reach);
        ring.position.set(def.x,gy+0.12,def.z);
        var ao=new THREE.Mesh(new THREE.CircleGeometry(def.colR*1.4,20),
          new THREE.MeshBasicMaterial({color:0x050403,transparent:true,opacity:0.46,depthWrite:false}));
        ao.rotation.x=-Math.PI/2;ao.position.set(def.x,gy+0.06,def.z);scene.add(ao);
        var dCol={x:def.x,z:def.z,r:def.colR||1.6,active:true,tag:'boss-'+def.id};
        window.__dynamicColliders=window.__dynamicColliders||[];
        window.__dynamicColliders.push(dCol);
        var rec={
          id:def.id,name:def.name,kind:def.kind,def:def,g:g,model:glb,rig:rig,bm:bm,ring:ring,ao:ao,arena:arenaGrp,col:dCol,
          x:def.x,z:def.z,ry:0,hp:def.hp,maxHp:def.hp,posture:0,maxPosture:def.posture,
          state:'idle',t:0,phase:0,flash:0,defeated:false,hitDone:false,staggerT:0,comboQueue:[],
          bones:rig.map.Hips?49:0
        };
        window.__extraBosses.push(rec);
        if(window.console)console.info('Streamed 49-bone boss + arena:',def.name,'minY='+minY.toFixed(2),'clips=',bm?Object.keys(bm.acts).length:0);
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
      if(eb.col)eb.col.active=false;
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
      if(eb.col){eb.col.x=eb.x;eb.col.z=eb.z;eb.col.active=!eb.defeated;}
      if(!eb.g.visible)continue;
      eb.flash=Math.max(0,eb.flash-cDt*4.5);

      if(!eb.defeated){
        eb.t+=cDt;
        var enraged=(eb.hp<eb.maxHp*0.5);
        if(enraged&&!eb._enraged){
          eb._enraged=true;
          var eGy=heightAt(eb.x,eb.z);
          if(typeof toast==='function')toast(eb.name+' ENRAGED','Phase 2 — faster combos & elemental bursts!');
          if(typeof spawnShockwave==='function')spawnShockwave(eb.x,eGy+0.2,eb.z,eb.def.color,eb.def.arenaR*0.85,0.55);
          if(typeof spawnBurst==='function')spawnBurst(eb.x,eGy+2.6,eb.z,36,4.0,3.2,eb.def.color);
          if(typeof tone==='function')tone(98,0.55,0.11,'sawtooth');
        }
        var spdMul=enraged?1.28:1.0;
        var wantRy=Math.atan2(dx,dz);
        if(eb.state==='idle'){
          eb.posture=Math.max(0,eb.posture-cDt*10);
          if(dist<eb.def.aggro){eb.state='chase';eb.t=0;}
        }else if(eb.state==='chase'){
          eb.ry=angleLerp(eb.ry,wantRy,cDt*(enraged?6.0:4.8));
          /* Ranged volley trigger when player tries to kite outside melee range */
          if(enraged&&dist>eb.def.reach*1.45&&dist<eb.def.aggro-4&&eb.t>2.2&&(eb.kind==='golem'||eb.kind==='wyvern')){
            eb.curMove='volley';eb.comboQueue=[];eb.state='windup';eb.t=0;eb.hitDone=false;eb._chained=false;
          }else if(dist>eb.def.reach*0.78){
            var sp=eb.def.speed*spdMul*cDt;
            eb.x+=Math.sin(eb.ry)*sp;eb.z+=Math.cos(eb.ry)*sp;
            eb.phase+=cDt*3.8*spdMul;
          }else{
            var cPool=eb.def.combos||[['slam','sweep']];
            var cSeq=cPool[Math.floor(Math.random()*cPool.length)].slice();
            if(enraged&&cSeq.length<3)cSeq.push(eb.kind==='wyvern'?'dive':'eruption');
            eb.curMove=cSeq.shift();
            eb.comboQueue=cSeq;
            eb.state='windup';eb.t=0;eb.hitDone=false;eb._chained=false;
            if(window.__vfx)window.__vfx.ring(eb.x,heightAt(eb.x,eb.z),eb.z,eb.def.reach,0.58/(enraged?1.18:1.0),0xff4020);
            if(eb.curMove==='crush'||eb.curMove==='eruption'||eb.curMove==='dive'){
              if(typeof showPeril==='function')showPeril(eb.name+' '+eb.curMove.toUpperCase(),0.58);
            }
          }
          /* Clean leash reset if player flees the elemental arena */
          if(dist>eb.def.aggro+28){
            eb.state='idle';eb.t=0;eb.comboQueue=[];eb._enraged=false;
            eb.x=eb.def.x;eb.z=eb.def.z;eb.hp=eb.maxHp;eb.posture=0;
            eb.ring.material.opacity=0;
          }
        }else if(eb.state==='windup'){
          eb.ry=angleLerp(eb.ry,wantRy,cDt*4.5);
          var wDur=(eb._chained?0.42:0.58)/(enraged?1.18:1.0);
          var wu=clamp(eb.t/wDur,0,1);
          eb.ring.material.opacity=0.28+0.62*wu;
          eb.ring.scale.setScalar(lerp(0.50,1.08,wu));
          if(eb.t>=wDur){eb.state='strike';eb.t=0;eb.hitDone=false;}
        }else if(eb.state==='strike'){
          /* Gap-closing lunge/dive dash on aggressive moves */
          if((eb.curMove==='lunge'||eb.curMove==='dive'||eb.curMove==='crush')&&eb.t<0.24){
            var dashSpd=(eb.curMove==='dive'?15.5:11.5)*spdMul;
            eb.x+=Math.sin(eb.ry)*dashSpd*cDt;
            eb.z+=Math.cos(eb.ry)*dashSpd*cDt;
          }
          eb.ring.material.opacity=0.92*(1-clamp(eb.t/0.28,0,1));
          if(!eb.hitDone&&eb.t>=0.08){
            eb.hitDone=true;
            var strikeGy=heightAt(eb.x,eb.z);
            if(eb.curMove==='volley'&&typeof projectiles!=='undefined'){
              var nP=enraged?5:3;
              var pMat=new THREE.MeshBasicMaterial({color:eb.def.color});
              for(var vi=0;vi<nP;vi++){
                var pm=new THREE.Mesh(new THREE.SphereGeometry(0.46,10,8),pMat);
                pm.position.set(eb.x,strikeGy+3.6,eb.z);scene.add(pm);
                var pdx=P.pos.x-eb.x,pdy=(P.pos.y+1.1)-(strikeGy+3.6),pdz=P.pos.z-eb.z;
                var pdl=Math.hypot(pdx,pdy,pdz)||1,pspd=enraged?20:16;
                var sa=(vi-(nP-1)*0.5)*0.20,cs=Math.cos(sa),sn=Math.sin(sa);
                var vx0=pdx/pdl*pspd,vz0=pdz/pdl*pspd;
                projectiles.push({m:pm,vx:vx0*cs-vz0*sn,vy:pdy/pdl*pspd,vz:vx0*sn+vz0*cs,life:3.2});
              }
              if(typeof noiseBurst==='function')noiseBurst(0.32,680,0.09);
            }else{
              var mvReach=eb.curMove==='sweep'?eb.def.reach*1.16:(eb.curMove==='eruption'?eb.def.reach*1.32:eb.def.reach);
              var mvDmg=Math.round(eb.def.dmg*(enraged?1.15:1.0)*(eb.curMove==='crush'||eb.curMove==='eruption'||eb.curMove==='dive'?1.28:1.0));
              if(window.__vfx)window.__vfx.slam(eb.x,strikeGy,eb.z,mvReach);
              if(typeof spawnShockwave==='function')
                spawnShockwave(eb.x,strikeGy+0.15,eb.z,eb.def.color,mvReach,0.34);
              if(typeof spawnBurst==='function')
                spawnBurst(eb.x,strikeGy+1.4,eb.z,enraged?26:18,3.2,2.2,eb.def.color);
              var angTo=Math.atan2(P.pos.x-eb.x,P.pos.z-eb.z);
              var dAng=Math.abs(((angTo-eb.ry+Math.PI*3)%(Math.PI*2))-Math.PI);
              var hitCone=(eb.curMove==='sweep')?(dAng<1.45):true;
              if(hitCone&&dist<mvReach+0.65&&typeof damagePlayer==='function'){
                damagePlayer(mvDmg,eb.x,eb.z);
              }
            }
          }
          if(eb.t>=0.30){
            if(eb.comboQueue&&eb.comboQueue.length>0){
              eb.curMove=eb.comboQueue.shift();
              eb._chained=true;
              eb.state='windup';eb.t=0;eb.hitDone=false;
              if(window.__vfx)window.__vfx.ring(eb.x,heightAt(eb.x,eb.z),eb.z,eb.def.reach,0.42/(enraged?1.18:1.0),0xff4020);
            }else{
              eb._chained=false;
              eb.state='recover';eb.t=0;eb.ring.material.opacity=0;
            }
          }
        }else if(eb.state==='recover'){
          if(eb.t>=(enraged?0.48:0.64)){eb.state='chase';eb.t=0;}
        }else if(eb.state==='stagger'){
          eb.ring.material.opacity=0;
          if(eb.t>=1.9){eb.state='chase';eb.t=0;eb.comboQueue=[];}
        }
        /* Keep extra boss inside its elemental ritual arena radius */
        var aRad=Math.hypot(eb.x-eb.def.x,eb.z-eb.def.z);
        var maxR=(eb.def.arenaR||18)-1.8;
        if(aRad>maxR){
          eb.x=eb.def.x+(eb.x-eb.def.x)/aRad*maxR;
          eb.z=eb.def.z+(eb.z-eb.def.z)/aRad*maxR;
        }
        if(eb.state!=='idle'&&!eb.defeated&&dist<=(eb.def.aggro+8)&&dist<cd){cd=dist;closest=eb;}
      }
      /* Animate ambient elemental motes in each boss arena when nearby */
      if(eb.arena&&eb.arena.userData&&eb.arena.userData.motes&&dist<75){
        var mo=eb.arena.userData.motes,mArr=mo.geometry.attributes.position.array,mBase=mo.userData.base;
        var mRise=eb.kind==='golem'?1.2:(eb.kind==='wyvern'?-0.7:0.45);
        for(var mi=0;mi<mArr.length;mi+=3){
          mArr[mi]=mBase[mi]+Math.sin(t*0.9+mi)*0.65;
          mArr[mi+1]=mBase[mi+1]+((t*mRise+mi*0.37)%4.2+4.2)%4.2-1.2;
          mArr[mi+2]=mBase[mi+2]+Math.cos(t*0.75+mi)*0.65;
        }
        mo.geometry.attributes.position.needsUpdate=true;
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

    /* Bind top Boss HP / Posture bar ONLY while actively engaged in range */
    window.__activeExtraBoss=closest;
    var mainActive=(typeof boss!=='undefined'&&boss.state!=='sleep'&&!boss.defeated);
    var mainDist=(typeof boss!=='undefined'&&!boss.defeated)?Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z):999;
    var bb=document.getElementById('bossBar');
    var bf=document.getElementById('bossFill');
    var bp=document.getElementById('bossPostureFill');
    var bn=bb?bb.querySelector('.bossName'):null;
    if(closest&&(!mainActive||cd<mainDist)){
      if(bb&&bf){
        bb.style.display='block';
        document.body.classList.add('boss-bar-on');
        if(bn)bn.textContent=closest.name;
        bf.style.width=clamp((closest.hp/closest.maxHp)*100,0,100)+'%';
        if(bp)bp.style.width=clamp((closest.posture/closest.maxPosture)*100,0,100)+'%';
      }
    }else if(bn&&mainActive){
      bn.textContent='EMBERFALL GIANT';
    }else if(!mainActive&&bb){
      bb.style.display='none';
      document.body.classList.remove('boss-bar-on');
    }
  };
})();
