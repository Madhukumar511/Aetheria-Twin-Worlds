/* AETHERIA — Twin Worlds · assets/js/animation.js — per-frame animation, camera, main loop.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- per-frame animation ---------- */
var camTarget=new THREE.Vector3(),desiredCam=new THREE.Vector3();
function animateWorld(dt){
  var t=elapsed;
  if(typeof locoUpdate==='function')locoUpdate(dt);
  var playerOK=(typeof rigOK!=='function')||rigOK(player);
  /* player pose */
  player.root.position.copy(P.pos);
  if(riding)player.root.position.y+=riderLift;
  player.root.rotation.y=P.facing;
  if(activeChar==='city'){
    cityChar.root.position.copy(player.root.position);
    cityChar.root.rotation.y=P.facing;
    player.root.position.set(westernSlot.x,
      groundAt(westernSlot.x,westernSlot.z),westernSlot.z);
    player.root.rotation.y=westernSlot.ry;
  }else{
    cityChar.root.position.set(citySlot.x,
      groundAt(citySlot.x,citySlot.z),citySlot.z);
    cityChar.root.rotation.y=citySlot.ry;
  }
  chuteGroup.position.copy(activeChar==='city'
    ?cityChar.root.position:player.root.position);
  chuteGroup.rotation.y=P.facing;
  playerAO.position.set(P.pos.x,groundAt(P.pos.x,P.pos.z)+0.045,P.pos.z);
  playerAO.material.opacity=P.grounded?0.3:0.14;
  if(typeof locoUpdateFootAO==='function')locoUpdateFootAO();
  if(!playerOK){/* still pose until rig is whole */}
  else if(skydiving){
    if(typeof applyPoseBlend==='function'){
      var steer=P.skySteer||0,fwdIn=P.skyFwd||0;
      var skyId,skyU=(elapsed*0.7)%1;
      if(P.chuteDeployT>0){skyId='sky-chuteDeploy';
        skyU=1-P.chuteDeployT/0.9;}
      else if(chuteOut){
        skyId=Math.abs(steer)>0.35?(steer>0?'sky-chuteSteerR':'sky-chuteSteerL')
          :fwdIn<-0.35?'sky-chuteFlare':'sky-chuteDeploy';
        skyU=skyId==='sky-chuteDeploy'?1:(elapsed*0.5)%1;
      }else{
        skyId=fwdIn>0.45?'sky-dive':
          Math.abs(steer)>0.4?(steer>0?'sky-freefallSteerR':'sky-freefallSteerL')
          :'sky-freefall';
      }
      applyPoseBlend(player,sampleClip(skyId,skyU,{phase:skyU}),1);
      if(typeof ANIM!=='undefined')ANIM.current=skyId;
    }
  }else if(transitioning&&!transitioning.driveIn){
    player.legL.hip.rotation.z=0;player.legR.hip.rotation.z=0;
    player.armL.sh.rotation.z=-0.04;player.armR.sh.rotation.z=0.04;
    poseWalk(player,P.phase,clamp(P.speedNow/6.4,0.4,1.05),0.1);
    player.body.rotation.x=0.14;
  }else if(riding){
    var gallop=clamp(P.speedNow/15.6,0,1);
    var airT=P.grounded?0:1;
    var airPitch=P.grounded?0:clamp(P.vy*0.04,-0.22,0.28);
    var reinTurn=(typeof horseCtrl!=='undefined')?clamp(horseCtrl.turn,-1,1):0;
    /* Seated squarely in saddle, thighs gripping flanks, knees bent neatly down */
    player.legL.hip.rotation.set(-0.68-airT*0.18,0,-0.46);
    player.legR.hip.rotation.set(-0.68-airT*0.18,0,0.46);
    player.legL.knee.rotation.set(1.12+airT*0.2,0,0);
    player.legR.knee.rotation.set(1.12+airT*0.2,0,0);
    /* Both hands cleanly forward holding the reins (never sticking back) */
    player.armL.sh.rotation.set(-0.88-gallop*0.16+reinTurn*0.12,0.12,-0.14);
    player.armR.sh.rotation.set(-0.88-gallop*0.16-reinTurn*0.12,-0.12,0.14);
    player.armL.el.rotation.set(-0.56-gallop*0.08,0,0);
    player.armR.el.rotation.set(-0.56-gallop*0.08,0,0);
    /* Upright balanced torso leaning into gallop & jump arc */
    player.body.position.x=0;
    player.body.position.z=0;
    player.body.position.y=(P.grounded?
      Math.sin(horseState.phase*2)*0.028*clamp(P.speedNow/6,0,1)
      +Math.abs(Math.sin(horseState.phase))*0.022*gallop:0.06);
    player.body.rotation.x=0.06+gallop*0.22-airPitch*0.65
      +Math.sin(horseState.phase)*0.035*gallop;
    player.body.rotation.y=clamp(reinTurn*0.12,-0.16,0.16);
    player.body.rotation.z=clamp(horseLean*0.45,-0.22,0.22);
    player.head.rotation.x=-0.06-gallop*0.08+airPitch*0.25;
    player.head.rotation.y=clamp((typeof horseCtrl!=='undefined'?horseCtrl.headTurn*0.45:0),-0.35,0.35);
    if(typeof ANIM!=='undefined'){
      var gait=(typeof horseCtrl!=='undefined')?horseCtrl.gait:'idle';
      ANIM.current=!P.grounded?(P.vy>1?'ride-rideLeapTakeoff':'ride-rideLeapAir')
        :gait==='gallop'?'ride-rideGallop':gait==='canter'?'ride-rideCanter'
        :gait==='trot'?'ride-rideTrot':gait==='walk'?'ride-rideWalk':'ride-rideIdle';
    }
  }else{
    /* grounded locomotion + air pose + landing absorption:
       distance-driven IK foot planting (locomotion.js) */
    if(typeof locoPose==='function')locoPose(player,dt,t);
    else poseIdle(player,t,0);
  }
  /* sword combat poses: combo-specific arcs with windup/strike/
     recover curves, block + block-hit + parry, directional dodge
     rolls, directional hurt flinch (animlib.js Combat set) */
  if(playerOK&&combat.drawn&&!riding&&!driving&&!skydiving&&
     typeof applyPoseBlend==='function'){
    if(combat.attack>0){
      var atkU=1-combat.attack/Math.max(0.01,combat.attackDur);
      var atkId=combat.attackKind==='heavy'?'combat-heavy'
        :combat.attackKind==='airHeavy'?'combat-airHeavy'
        :combat.attackKind==='air'?'combat-airSlash'
        :combat.attackKind==='thrust'?'combat-thrust'
        :combat.attackKind==='uppercut'?'combat-uppercut'
        :combat.attackKind==='kick'?'combat-kick'
        :combat.combo===3?'combat-thrust'
        :'combat-light'+(combat.combo+1);
      applyPoseBlend(player,sampleClip(atkId,atkU),0.94);
      ANIM.current=atkId;
    }else if(combat.parryPose>0){
      applyPoseBlend(player,sampleClip('combat-parry',
        1-combat.parryPose/0.45),0.92);
      ANIM.current='combat-parry';
    }else if(combat.blockHit>0){
      applyPoseBlend(player,sampleClip('combat-blockHit',
        1-combat.blockHit/0.38),0.92);
      ANIM.current='combat-blockHit';
    }else if(combat.blocking){
      applyPoseBlend(player,sampleClip('combat-block',(elapsed*0.6)%1,
        {phase:(elapsed*0.6)%1}),0.9);
      ANIM.current='combat-block';
    }else if(combat.dodge>0){
      var dr=((combat.dodgeDirRel+Math.PI*3)%(Math.PI*2))-Math.PI;
      var dodgeId=combat.dodgeAir?'combat-airDash'
        :Math.abs(dr)>2.35?'combat-dodgeBack'
        :dr>0.8?'combat-dodgeRight':dr<-0.8?'combat-dodgeLeft'
        :'combat-dodgeFwd';
      applyPoseBlend(player,sampleClip(dodgeId,1-combat.dodge/0.42),0.96);
      ANIM.current=dodgeId;
    }else if(!(ANIM&&ANIM.oneShot)){
      var readyPose=sampleClip('combat-ready',(elapsed*0.55)%1,
        {phase:(elapsed*0.55)%1});
      if(P.speedNow>0.45&&typeof applyUpperBodyPoseBlend==='function')
        applyUpperBodyPoseBlend(player,readyPose,0.68);
      else applyPoseBlend(player,readyPose,0.55);
    }
    if(combat.hurt>0){
      var hd=((combat.hurtDir+Math.PI*3)%(Math.PI*2))-Math.PI;
      var hurtId=Math.abs(hd)>2.35?'combat-hurtBack'
        :hd>0.8?'combat-hurtRight':hd<-0.8?'combat-hurtLeft'
        :'combat-hurtFront';
      applyPoseBlend(player,sampleClip(hurtId,1-combat.hurt/0.45),0.85);
      ANIM.current=hurtId;
    }
  }
  /* animation-library overlay: emotes, interact one-shots, idle
     variants, death/getup, library preview (animlib.js) */
  if(playerOK&&typeof animOverlay==='function'&&!riding&&!driving){
    var moving=(P.inputMag||0)>0.2||Math.abs(joyVec.x)+Math.abs(joyVec.y)>0.25;
    if(ANIM.preview.on&&moving&&started)ANIM.preview.on=false;
    if(ANIM.oneShot&&moving&&P.grounded&&
       ANIM.oneShot.id.indexOf('emote-')===0)ANIM.oneShot=null;
    var overlay=animOverlay(dt,{grounded:P.grounded,speed:P.speedNow,
      riding:riding,driving:driving,skydiving:skydiving,
      combatDrawn:combat.drawn,started:started});
    if(overlay)applyPoseBlend(player,overlay.pose,overlay.weight);
    if(ANIM.pendingDrive>0){
      ANIM.pendingDrive-=dt;
      if(ANIM.pendingDrive<=0&&typeof enterCar==='function')enterCar();
    }
    if(ANIM.debugOn&&frameCount%8===0)animUpdateDebugHUD();
  }
  /* supercar / directly-driven world car: body pitch/roll from terrain, road-flush wheels */
  var activeCar=window.__activeDrivenCar;
  var altDriven=driving&&activeCar&&activeCar.kind&&activeCar.kind!=='primary'&&activeCar.g;
  var drivenObj=altDriven?activeCar.g:carGroup;
  var drivenWheels=altDriven?(activeCar.wheels||[]):carWheels;
  var drivenSteer=altDriven?(activeCar.steerWheels||[]):carSteerWheels;
  var suspension=driving?Math.sin(elapsed*23)*0.006*clamp(P.speedNow/20,0,1)
    +(pathDist(carState.x,carState.z)>4.2&&gameMode==='open'
      ?Math.sin(elapsed*31)*0.016*clamp(P.speedNow/16,0,1):0):0;
  var carLift=(altDriven&&activeCar.spec&&activeCar.spec.lift!=null)?activeCar.spec.lift:((window.__carSpec&&window.__carSpec.lift)||0);
  var baseGround=driving?P.pos.y:groundAt(carState.x,carState.z);
  drivenObj.position.set(carState.x,baseGround+carLift+suspension,carState.z);
  drivenObj.rotation.order='YXZ';
  drivenObj.rotation.y=carState.ry;
  var cSin=Math.sin(carState.ry),cCos=Math.cos(carState.ry);
  var gAhead=groundAt(carState.x+cSin*2.0,carState.z+cCos*2.0);
  var gBehind=groundAt(carState.x-cSin*2.0,carState.z-cCos*2.0);
  var gLeft=groundAt(carState.x+cCos*1.1,carState.z-cSin*1.1);
  var gRight=groundAt(carState.x-cCos*1.1,carState.z+cSin*1.1);
  var targetPitch=clamp(Math.atan2(gBehind-gAhead,4.0),-0.34,0.34);
  var targetRoll=clamp(Math.atan2(gLeft-gRight,2.2),-0.28,0.28);
  if(carState._spPitch===undefined){carState._spPitch=targetPitch;carState._spRoll=targetRoll;}
  var spK=Math.min(1,(dt||0.016)*9.5);
  carState._spPitch=lerp(carState._spPitch,targetPitch,spK);
  carState._spRoll=lerp(carState._spRoll,targetRoll,spK);
  /* Only add tiny underbody clearance on steep off-road slopes; zero hover on flat roads/streets */
  var slopeLift=Math.max(0,Math.abs(carState._spPitch)-0.08)*0.10+Math.max(0,Math.abs(carState._spRoll)-0.08)*0.08;
  drivenObj.position.y+=slopeLift;
  drivenObj.rotation.x=carState._spPitch+(driving?carDyn.pitch:0);
  drivenObj.rotation.z=carState._spRoll+(driving?carDyn.roll:0);
  if(altDriven&&activeCar.ref){
    activeCar.ref.x=carState.x;activeCar.ref.z=carState.z;activeCar.ref.ry=carState.ry;
    if(window.__primaryCarState){
      var pcs=window.__primaryCarState;
      var pLift=(window.__carSpec&&window.__carSpec.lift)||0;
      carGroup.position.set(pcs.x,groundAt(pcs.x,pcs.z)+pLift,pcs.z);
      carGroup.rotation.order='YXZ';
      carGroup.rotation.set(0,pcs.ry,0);
    }
  }
  if(!window.__carAO&&typeof actorAO==='function'){
    window.__carAO=actorAO(2.6);window.__carAO.material.opacity=0.48;}
  if(window.__carAO){
    window.__carAO.position.set(carState.x,
      groundAt(carState.x,carState.z)+0.025,carState.z);
    window.__carAO.rotation.y=carState.ry;
    window.__carAO.scale.set(1,1,1.9);
  }
  drivenWheels.forEach(function(w){w.rotation.x=carState.wheelSpin;});
  drivenSteer.forEach(function(w){w.rotation.y=-carState.steer*0.52;});
  /* GT rig: per-wheel suspension travel from ground under each
     corner + bounce spring; body lean/dive already in carDyn
     pitch/roll springs (physics.js). Doors/hood swing on their
     hinge pivots; interior LOD hides beyond 110 m. */
  if(window.__carRig){
    var rig=window.__carRig;
    carDyn.bounceV+=(-carDyn.bounce*55-carDyn.bounceV*7)*dt;
    carDyn.bounce+=carDyn.bounceV*dt;
    var corners=[[-0.99,1.52],[0.99,1.52],[-1.015,-1.55],[1.015,-1.55]];
    rig.suspension.forEach(function(nd,i){
      var lx=corners[i][0],lz=corners[i][1];
      var wx=carState.x+lx*cCos+lz*cSin;
      var wz=carState.z-lx*cSin+lz*cCos;
      var travel=clamp((groundAt(wx,wz)-
        groundAt(carState.x,carState.z))*0.55,-0.085,0.085)
        +carDyn.bounce*0.35
        +(driving?Math.sin(elapsed*19+i*1.7)*0.006*
          clamp(P.speedNow/18,0,1):0);
      nd.position.y+=(nd.userData.baseY+travel-nd.position.y)*
        Math.min(1,dt*14);
    });
    var doorT=window.__carDoorsOpen?0.72:0;
    var hoodT=window.__carHoodOpen?-0.62:0;
    if(rig.doorL)rig.doorL.rotation.y+=
      (-doorT-rig.doorL.rotation.y)*Math.min(1,dt*6);
    if(rig.doorR)rig.doorR.rotation.y+=
      (doorT-rig.doorR.rotation.y)*Math.min(1,dt*6);
    if(rig.hood)rig.hood.rotation.x+=
      (hoodT-rig.hood.rotation.x)*Math.min(1,dt*5);
    if(rig.interior)rig.interior.visible=
      Math.hypot(camera.position.x-carState.x,
                 camera.position.z-carState.z)<110;
  }
  var dark=1-dayFactor;
  if(carHeadlight)carHeadlight.intensity=dark*(driving?260:60);
  if(carHeadMat)carHeadMat.emissiveIntensity=0.55+dark*2.4;
  var braking=driving&&carState.speed>1&&(keys.KeyS||keys.ArrowDown);
  if(carTailMat)carTailMat.emissiveIntensity=2.3+dark*1.6+(braking?2.6:0);
  if(carTailGlow)carTailGlow.material.opacity=
    0.05+dark*0.42+(braking?0.34:0);
  if(carStreak)carStreak.material.opacity=
    (driving?(gameMode==='car'?0.34:0.16):0.02)+dark*0.24+(braking?0.3:0);
  /* exhaust flames on boost, throttle blips and backfire pops */
  var boostOn=driving&&(keys.ShiftLeft||keys.ShiftRight||runToggle)
    &&(keys.KeyW||keys.ArrowUp)&&P.speedNow>6;
  var backfire=driving&&P.speedNow>14&&!(keys.KeyW||keys.ArrowUp)
    &&Math.random()<dt*2.2;
  var flameOn=boostOn||backfire;
  carFlames.forEach(function(fl){
    fl.visible=!!flameOn;
    if(flameOn){
      var fs=rr(0.75,1.35)*(boostOn?1.25:0.9);
      fl.scale.set(fs,fs,fs*rr(0.9,1.5));
      fl.children[0].material.opacity=rr(0.5,0.85);
      fl.children[1].material.opacity=rr(0.6,0.95);
    }
  });
  if(carFlameLight){carFlameLight.intensity=flameOn?rr(14,30):0;carFlameLight.visible=!!flameOn;}
  if(backfire)noiseBurst(0.12,420,0.07);
  carLightCones.forEach(function(cone){
    cone.material.opacity=dark*(driving?0.13:0.05);
  });
  /* RDR2 / GTA pooled footprints & car tire skid/mud tracks */
  if(!window.__trackPool){
    var TMAX=IS_DESKTOP?180:72;
    var tGeo=new THREE.PlaneGeometry(0.28,0.52);tGeo.rotateX(-Math.PI/2);
    var tCan=document.createElement('canvas');tCan.width=64;tCan.height=64;
    var tg=tCan.getContext('2d');
    var tgr=tg.createRadialGradient(32,32,2,32,32,30);
    tgr.addColorStop(0,'rgba(22,18,13,0.75)');
    tgr.addColorStop(0.55,'rgba(22,18,13,0.32)');
    tgr.addColorStop(1,'rgba(22,18,13,0)');
    tg.fillStyle=tgr;tg.fillRect(0,0,64,64);
    var tTex=new THREE.CanvasTexture(tCan);
    var tMat=new THREE.MeshBasicMaterial({map:tTex,color:0x1b1712,transparent:true,opacity:0.22,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
    var tMesh=new THREE.InstancedMesh(tGeo,tMat,TMAX);
    tMesh.frustumCulled=false;
    var _td=new THREE.Object3D();_td.position.set(0,-999,0);_td.updateMatrix();
    for(var ti=0;ti<TMAX;ti++)tMesh.setMatrixAt(ti,_td.matrix);
    tMesh.instanceMatrix.needsUpdate=true;
    scene.add(tMesh);
    window.__trackPool={mesh:tMesh,max:TMAX,cur:0,lastStepX:0,lastStepZ:0,stepSide:1,lastCarX:0,lastCarZ:0,dummy:_td};
  }
  var tp=window.__trackPool;
  function stampTrack(x,z,ry,sx,sz){
    var y=groundAt(x,z)+0.025;
    if(y<(window.WATER_LEVEL!=null?window.WATER_LEVEL:-0.22)+0.05)return;
    tp.dummy.position.set(x,y,z);
    tp.dummy.rotation.set(0,ry,0);
    tp.dummy.scale.set(sx,1,sz);
    tp.dummy.updateMatrix();
    tp.mesh.setMatrixAt(tp.cur,tp.dummy.matrix);
    tp.cur=(tp.cur+1)%tp.max;
    tp.mesh.instanceMatrix.needsUpdate=true;
  }
  if(!driving&&!riding&&!skydiving&&P.grounded&&P.speedNow>1.2){
    if(Math.hypot(P.pos.x-tp.lastStepX,P.pos.z-tp.lastStepZ)>0.85){
      tp.lastStepX=P.pos.x;tp.lastStepZ=P.pos.z;
      tp.stepSide*=-1;
      var sF=Math.sin(P.facing),cF=Math.cos(P.facing);
      stampTrack(P.pos.x+cF*0.18*tp.stepSide,P.pos.z-sF*0.18*tp.stepSide,P.facing,0.65,0.62);
    }
  }
  if(driving&&Math.abs(carState.speed)>2.5){
    var drifting=typeof carDyn!=='undefined'&&carDyn.drift;
    var offroad=pathDist(carState.x,carState.z)>4.2;
    if((drifting||braking||offroad)&&Math.hypot(carState.x-tp.lastCarX,carState.z-tp.lastCarZ)>0.75){
      tp.lastCarX=carState.x;tp.lastCarZ=carState.z;
      stampTrack(carState.x-cCos*0.86-cSin*1.5,carState.z+cSin*0.86-cCos*1.5,carState.ry,1.0,1.65);
      stampTrack(carState.x+cCos*0.86-cSin*1.5,carState.z-cSin*0.86-cCos*1.5,carState.ry,1.0,1.65);
    }
  }
  /* Real GLB Wade normally; labelled temporary stand-in only
     while his load/retry is still in flight (never a dead-end). */
  player.root.visible=(!!window.__realWade||
    !!window.__wadeFallback)&&(activeChar==='west'
    ?(!driving||firstPerson):true);
  cityChar.root.visible=!!window.__realNova&&(activeChar==='city'
    ?(!driving||firstPerson):true);
  if(driving&&firstPerson&&playerOK&&typeof applyPoseBlend==='function'){
    var driveId=carState.speed<-0.5?'interact-driveReverse'
      :(keys.KeyS||keys.ArrowDown)&&carState.speed>2?'interact-driveBrake'
      :'interact-driveSteer';
    applyPoseBlend(player,sampleClip(driveId,
      driveId==='interact-driveSteer'
        ?clamp(0.5+carState.steer*0.45,0,1):0.55),1);
    if(typeof ANIM!=='undefined')ANIM.current=driveId;
  }
  capeCloth.mesh.visible=false; /* Wade's coat is in the GLB; the old cape cloth read as a fused blob on his shoulders */
  if(activeChar==='city'){copyPose(player,cityChar);poseIdle(player,t,1.2);}
  else poseIdle(cityChar,t,3.7);
  updateCharSwitch(dt);
  /* townsfolk */
  npcs.forEach(function(n,nIdx){
    if(!n.c||!n.c.root||typeof rigOK==='function'&&!rigOK(n.c))return;
    /* townsfolk stroll between spots near home, pause, look around */
    if(n.homeX===undefined){n.homeX=n.x;n.homeZ=n.z;n.wanderT=rr(2,7);
      n.tx=n.x;n.tz=n.z;n.walking=false;}
    n.wanderT-=dt;
    var pd0=Math.hypot(P.pos.x-n.x,P.pos.z-n.z);
    if(n.wanderT<=0&&pd0>5){
      n.walking=!n.walking;n.wanderT=n.walking?rr(4,9):rr(3,8);
      if(n.walking){n.tx=n.homeX+rr(-9,9);n.tz=n.homeZ+rr(-9,9);}
    }
    var ndx=n.tx-n.x,ndz=n.tz-n.z,ndist=Math.hypot(ndx,ndz);
    /* animation LOD: distant townsfolk pose at 1/3 rate (1/6 past
       80 m) — movement/phase still advance every frame, so they
       never freeze or slide, they just update joints less often */
    var poseEvery=pd0>80?4:pd0>38?2:1;
    var poseNow=(frameCount+nIdx)%poseEvery===0||n.wave>0;
    if(n.walking&&ndist>0.5&&pd0>3.2){
      var nsp=1.12;
      n.x+=ndx/ndist*nsp*dt;n.z+=ndz/ndist*nsp*dt;
      n.ry=Math.atan2(ndx,ndz);
      n.phase+=dt*nsp/0.72*Math.PI;   /* stride-matched cadence */
      n.c.root.position.set(n.x,heightAt(n.x,n.z),n.z);
      n.c.root.rotation.y=angleLerp(n.c.root.rotation.y,n.ry,dt*4);
      if(poseNow)poseWalk(n.c,n.phase,0.42,0.05);
    }else{
      n.c.root.position.set(n.x,heightAt(n.x,n.z),n.z);
      n.c.root.rotation.y=angleLerp(n.c.root.rotation.y,n.ry,dt*3);
      if(poseNow)poseIdle(n.c,t,n.phase);
    }
    var d=Math.hypot(n.x-P.pos.x,n.z-P.pos.z);
    if(d<9)n.c.head.rotation.y=clamp(angleLerp(0,
      Math.atan2(P.pos.x-n.x,P.pos.z-n.z)-n.c.root.rotation.y,1),-0.7,0.7);
    /* RDR2-style NPC reaction to nearby gunfire: duck/tremble & step back */
    if(n.scaredT>0){
      n.scaredT-=dt;
      var sx=n.x-P.pos.x,sz=n.z-P.pos.z,sl=Math.hypot(sx,sz)||1;
      n.x+=sx/sl*dt*1.9;n.z+=sz/sl*dt*1.9;
      n.ry=Math.atan2(sx,sz);
      n.c.root.position.set(n.x,heightAt(n.x,n.z),n.z);
      n.c.root.rotation.y=angleLerp(n.c.root.rotation.y,n.ry,dt*8);
    }
    /* Hero-clone NPC alive motion (gentle breath, stride bob & scared duck) */
    if(n.heroClone){
      var hc=n.heroClone;
      var breath=Math.sin(t*1.8+n.phase)*0.012;
      var bob=(n.walking&&ndist>0.5&&pd0>3.2)?Math.abs(Math.sin(n.phase*2))*0.045:0;
      var duck=(n.scaredT>0)?-0.14:0;
      hc.position.y=0.87+(nIdx%3)*0.025+breath+bob+duck;
      hc.rotation.x=(n.scaredT>0)?0.22:Math.sin(t*0.7+n.phase)*0.015;
      hc.rotation.z=(n.walking&&ndist>0.5&&pd0>3.2)?Math.sin(n.phase)*0.035:0;
    }
    /* viseme fallback: deterministic jaw/lip motion while this
       NPC's subtitle is up (no facial rig on Wade/Nova; NPC rigs
       have jaw+lips meshes). Restores base pose when done. */
    if(n.c.jaw&&n.c.lips){
      var talking=n.talkUntil&&n.talkUntil>elapsed;
      if(talking){
        var txt=n.talkText||n.line||'';
        var ph=elapsed*11+(nIdx*1.7);
        var ch=txt.length?txt.charCodeAt(
          Math.floor(elapsed*9)%txt.length):97;
        var open=0.35+0.65*Math.abs(Math.sin(ph))*
          (0.55+((ch%7)/10));
        n.c.jaw.position.y=n.c.jaw.userData.baseY-open*0.018;
        n.c.jaw.scale.y=n.c.jaw.userData.baseScaleY*(1+open*0.16);
        n.c.lips.position.y=n.c.lips.userData.baseY-open*0.006;
        n.c.lips.scale.y=n.c.lips.userData.baseScaleY*(1+open*0.55);
        n.c.lips.scale.x=1-open*0.12;
      }else{
        n.c.jaw.position.y=n.c.jaw.userData.baseY;
        n.c.jaw.scale.y=n.c.jaw.userData.baseScaleY;
        n.c.lips.position.y=n.c.lips.userData.baseY;
        n.c.lips.scale.y=n.c.lips.userData.baseScaleY;
        n.c.lips.scale.x=1;
      }
    }
    if(n.wave>0){
      n.wave-=dt;
      var npcClip=sampleClip(n.wave>1.3?'interact-wave':'interact-talk',
        (2.6-n.wave)/1.3);
      if(n.walking&&ndist>0.5&&typeof applyUpperBodyPoseBlend==='function')
        applyUpperBodyPoseBlend(n.c,npcClip,0.9);
      else if(typeof applyPoseBlend==='function')
        applyPoseBlend(n.c,npcClip,0.9);
    }else n.c.armR.sh.rotation.z=0.09;
  });
  /* Ember: rideable horse — gait, breathing, ear flicks, mane & tail flow */
  if(riding){
    horseState.x=P.pos.x;horseState.z=P.pos.z;horseState.ry=P.facing;
    horseState.speed=P.speedNow;
  }else horseState.speed=0;
  var hSpeed=horseState.speed;
  /* stride phase advances in horsePhysics (gait-tuned frequency) */
  var hPhase=horseState.phase;
  var hGallop=clamp((hSpeed-7)/8.6,0,1);
  var hAmp=clamp(hSpeed/7.4,0,1.15);
  var horseOK=!!(horse&&horse.g&&horse.body&&horse.neck&&horse.head&&
    horse.tail&&horse.legs&&horse.ears&&horse.maneStrands&&horse.tailStrands);
  if(horseOK){
  horse.g.visible=!!window.__realHorse;
  if(typeof horseAO!=='undefined')horseAO.visible=!!window.__realHorse;
  horse.g.position.set(horseState.x,
    (riding?P.pos.y:heightAt(horseState.x,horseState.z))+
    (hSpeed>0.3?Math.abs(Math.sin(hPhase))*0.09*hGallop:0),
    horseState.z);
  horse.g.rotation.y=horseState.ry;
  var hTurn=(typeof horseCtrl!=='undefined')?clamp(horseCtrl.turn,-1,1):0;
  horse.g.rotation.z=riding?clamp(horseLean*1.15-hTurn*0.09,-0.28,0.28):0;
  horseAO.position.set(horseState.x,groundAt(horseState.x,horseState.z)+0.04,horseState.z);
  var hAir=(riding&&!P.grounded);
  var hAirPitch=hAir?clamp(P.vy*0.055,-0.32,0.38):0;
  if(hAir){
    /* Airborne jump pose: nose pitches with vertical velocity, front legs tuck neatly, hind legs drive/tuck */
    var upT=clamp(P.vy/5.0,-1,1);
    horse.body.position.y=0.06;
    horse.body.rotation.x=-hAirPitch;
    horse.body.rotation.z=hTurn*0.08;
    horse.neck.rotation.x=lerp(0.32,-0.12,upT*0.5+0.5);
    horse.head.rotation.x=lerp(-0.18,0.18,upT*0.5+0.5);
    horse.neck.rotation.y=hTurn*0.32;
    horse.head.rotation.y=hTurn*0.18;
    horse.tail.rotation.x=0.95;
    horse.tail.rotation.z=-hTurn*0.28;
    horse.legs.forEach(function(l){
      if(!l.hind){
        l.hip.rotation.x=-0.92-upT*0.18;
        l.knee.rotation.x=1.45;
        l.fet.rotation.x=0.45;
      }else{
        l.hip.rotation.x=upT>0?0.68:-0.62;
        l.knee.rotation.x=upT>0?-0.45:-1.05;
        l.fet.rotation.x=upT>0?0.25:0.55;
      }
    });
  }else if(hSpeed>0.3&&typeof horseLegPose==='function'){
    /* Quadruped gaits with hoof planting (locomotion.js):
       walk 4-beat lateral sequence (LH LF RH RF), trot diagonal
       pairs, gallop hind pair -> fore pair -> suspension. Each
       hoof trajectory moves backward at ground speed in stance;
       front legs fold at the knee, hind legs drive through
       stifle/hock/fetlock sequence — no pendulum swing. */
    var wTrot=sstep(3.2,4.6,hSpeed)*(1-sstep(8.6,11,hSpeed));
    var wGal=sstep(8.6,11.5,hSpeed);
    var wWalk=Math.max(0,1-wTrot-wGal);
    var walkOff=[0.25,0.75,0,0.5];       /* FL FR HL HR */
    var trotOff=[0,0.5,0.5,0];
    var galOff=[0.45,0.55,0,0.1];
    var cycleU=((hPhase/(Math.PI*2))%1+1)%1;
    if(!horseState.prevHoof)horseState.prevHoof=[0,0,0,0];
    horse.legs.forEach(function(l,li){
      var cx=wWalk*Math.cos(walkOff[li]*6.283)+wTrot*Math.cos(trotOff[li]*6.283)
        +wGal*Math.cos(galOff[li]*6.283);
      var sx=wWalk*Math.sin(walkOff[li]*6.283)+wTrot*Math.sin(trotOff[li]*6.283)
        +wGal*Math.sin(galOff[li]*6.283);
      var off=((Math.atan2(sx,cx)/6.283)%1+1)%1;
      var lu=cycleU-off;
      var pose=horseLegPose(lu,hSpeed,l.hind,horseState._legPose||(horseState._legPose={}));
      /* blend to standing pose only while starting/stopping; at
         gait speeds angles are unscaled so hooves stay planted */
      var amp=sstep(0.12,0.85,hSpeed);
      l.hip.rotation.x=lerp(l.hind?0.05:0,pose.hip,amp);
      l.knee.rotation.x=lerp(l.hind?-0.16:0.03,pose.knee+(l.hind?-0.06:0.03),amp);
      l.fet.rotation.x=lerp(l.hind?0.14:0,pose.fet,amp);
      /* hoofbeat on actual footfall */
      var luN=((lu%1)+1)%1;
      if(riding&&P.grounded&&horseState.prevHoof[li]>0.82&&luN<0.18){
        var sideX=(li%2?0.34:-0.34),foreZ=l.hind?-0.95:0.95;
        var hx2=horseState.x+Math.cos(horseState.ry)*sideX
          +Math.sin(horseState.ry)*foreZ;
        var hz2=horseState.z-Math.sin(horseState.ry)*sideX
          +Math.cos(horseState.ry)*foreZ;
        noiseBurst(0.1,hGal>0.5?125:165,0.035+hGal*0.05);
        spawnBurst(hx2,P.pos.y+0.07,hz2,Math.round(2+hGal*6),0.75,0.8,
          P.inWater?0xbfe0e8:0xd8c49a);
        if(P.inWater){
          noiseBurst(0.18,820,0.05);
          if(window.__pushWaterRipple)window.__pushWaterRipple(hx2,hz2,0.75+hGal*0.5,true);
          if(window.AETHERIA_WATER)window.AETHERIA_WATER.impact({
            type:'horse-hoof',x:hx2,z:hz2,speed:hSpeed,
            radius:0.85,strength:0.45+hGal*0.5});
        }
      }
      horseState.prevHoof[li]=luN;
    });
    /* body pitch/roll + spine: gallop flexes, walk rolls, trot bounces */
    var landDip=(typeof horseCtrl!=='undefined')?horseCtrl.landDip:0;
    horse.body.position.y=
      wWalk*Math.sin(hPhase*2)*0.016
      +wTrot*Math.abs(Math.sin(hPhase))*0.045
      +wGal*(Math.sin(hPhase-0.7)*0.075+0.03)-landDip;
    horse.body.rotation.x=wGal*Math.sin(hPhase)*0.075
      +wWalk*Math.sin(hPhase)*0.012-0.02*hGallop;
    horse.body.rotation.z=wWalk*Math.sin(hPhase)*0.028
      +wTrot*Math.sin(hPhase)*0.01;
    /* neck/head counterphase to spine and turn-lead into curves */
    horse.neck.rotation.x=lerp(0.16,-0.16,hGallop)
      +Math.sin(hPhase-0.9)*(0.05*wWalk+0.13*wGal)+wTrot*Math.sin(hPhase*2)*0.02;
    horse.head.rotation.x=lerp(-0.08,0.24,hGallop)
      -Math.sin(hPhase-0.9)*(0.04*wWalk+0.09*wGal);
    var headLead=((typeof horseCtrl!=='undefined')?horseCtrl.headTurn*0.55:0)+hTurn*0.28;
    horse.neck.rotation.y=clamp(headLead,-0.58,0.58);
    horse.head.rotation.y=clamp(hTurn*0.22,-0.3,0.3);
    /* tail streams with lag spring, sways against roll */
    if(horseState.tailLagV===undefined){horseState.tailLag=0;horseState.tailLagV=0;}
    var tailTarget=0.22+hGallop*0.8;
    horseState.tailLagV+=((tailTarget-horseState.tailLag)*26-horseState.tailLagV*6.5)*dt;
    horseState.tailLag+=horseState.tailLagV*dt;
    horse.tail.rotation.x=horseState.tailLag;
    horse.tail.rotation.z=Math.sin(t*2.6)*0.13-Math.sin(hPhase)*0.1*wWalk-hTurn*0.38;
  }else{
    horse.body.position.y=Math.sin(t*1.35)*0.014;
    horse.body.rotation.x=0;
    horse.neck.rotation.x=0.22+Math.sin(t*0.42)*0.2;
    horse.head.rotation.x=-0.24+Math.sin(t*0.42+0.6)*0.16;
    horse.neck.rotation.y=Math.sin(t*0.31)*0.14+hTurn*0.32;
    horse.head.rotation.y=Math.sin(t*0.31+0.5)*0.2+hTurn*0.18;
    horse.tail.rotation.z=Math.sin(t*1.7)*0.38;
    horse.tail.rotation.x=0.16+Math.sin(t*0.9)*0.08;
    horse.legs.forEach(function(l,li){
      l.hip.rotation.x=li===0?Math.sin(t*0.5)*0.035:(l.hind?0.05:0);
      l.knee.rotation.x=l.hind?-0.16:0.03;
      l.fet.rotation.x=l.hind?0.14:0;
    });
  }
  horse.ears.forEach(function(ear,ei){
    if(!ear||!ear.rotation)return;
    ear.rotation.x=(ear.userData.baseX==null?-0.1:ear.userData.baseX)-hGallop*0.55+
      (Math.sin(t*0.9+ei*2.4)>0.96?Math.sin(t*34)*0.3:0);
  });
  horse.maneStrands.forEach(function(ms,mi2){
    if(!ms||!ms.rotation)return;
    ms.rotation.z=(ms.userData.baseZ==null?2.92:ms.userData.baseZ)+Math.sin(t*3.1+mi2*0.8)*0.05-hGallop*0.3;
  });
  horse.tailStrands.forEach(function(ts,ti2){
    if(!ts||!ts.rotation)return;
    ts.rotation.z=(ts.userData.baseZ||0)+Math.sin(t*2.2+ti2*0.9)*0.13;
  });
  }
  surrealUpdaters.forEach(function(fn){fn(dt,t);});
  if(typeof updateLivingWorld==='function')updateLivingWorld(dt,t);
  updateWaterFX(dt);
  if(window.AETHERIA_WATER)window.AETHERIA_WATER.update(dt);
  if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.update();
  updateVolumetricMist(dt,t);
  updateCombat(dt,t);
  if(window.__updateGrassCarpet)window.__updateGrassCarpet(P.pos.x,P.pos.z);
  if(window.__decayGrassWake)window.__decayGrassWake(dt);
  if(window.__grassInteractorXZ){
    window.__grassInteractorXZ.value.set(P.pos.x,P.pos.z);
    if(window.__grassInteractorR)window.__grassInteractorR.value=driving?0.1:1.75;
    if(window.__pushGrassWake){
      if(driving&&typeof carState!=='undefined'&&Math.abs(carState.speed)>0.8)
        window.__pushGrassWake(carState.x,carState.z,1.25,3.2);
      else if(riding&&typeof horseState!=='undefined'&&P.speedNow>0.4)
        window.__pushGrassWake(horseState.x,horseState.z,1.05,2.05);
      else if(P.speedNow>0.35)
        window.__pushGrassWake(P.pos.x,P.pos.z,clamp(P.speedNow/5.5,0.6,1.15),1.7);
    }
  }
  if(window.__grassCarXZ&&window.__grassCarDir&&typeof carState!=='undefined'){
    window.__grassCarXZ.value.set(carState.x,carState.z);
    window.__grassCarDir.value.set(Math.sin(carState.ry),Math.cos(carState.ry));
  }
  if(window.__grassSunDir&&typeof sunDir!=='undefined')window.__grassSunDir.value.copy(sunDir);
  if(window.__grassSunColor&&typeof sun!=='undefined')window.__grassSunColor.value.copy(sun.color);
  updateDeform(dt);
  if(window.__heroMixer&&window.__heroActions){
    var hActs=window.__heroActions;
    var hSpd=(driving||riding||skydiving)?0:(P.speedNow||0);
    var hasFull=!!window.__heroHasCombatClips;
    var nextKey=hSpd>4.1?'run':(hSpd>0.35?'walk':'idle');
    var wantFade=0.22;
    var wantScale=1;
    if(hasFull){
      if(P.hp<=0&&hActs.death){nextKey='death';wantFade=0.14;}
      else if(driving&&hActs.driving){nextKey='driving';wantFade=0.2;}
      else if(combat.dodge>0&&hActs.dodge_roll){
        nextKey='dodge_roll';wantFade=0.08;
        wantScale=clamp((hActs.dodge_roll.getClip().duration||1.0)/0.42,1.6,3.0);
      }else if(combat.hurt>0&&hActs.hit){nextKey='hit';wantFade=0.06;}
      else if(P.swimming&&hActs.swim){
        nextKey=hSpd>0.6?'swim':'swim_idle';wantFade=0.3;
        wantScale=hSpd>0.6?clamp(hSpd/2.25,0.8,1.4):1;
      }else if(window.weaponMode==='sword'&&combat.attack>0){
        var ak=combat.attackKind||'light';
        var cand=(ak==='airHeavy')?'sword_aerial':
          (ak==='heavy')?'sword_heavy':
          (combat.combo===1?'sword_light_b':combat.combo===2?'sword_light_c':combat.combo===3?'sword_light_d':'sword_light_a');
        if(!hActs[cand])cand='sword_light_a';
        if(hActs[cand]){
          nextKey=cand;wantFade=0.06;
          var cdur=hActs[cand].getClip().duration||0.32;
          wantScale=clamp(cdur/Math.max(0.24,combat.attackDur||0.32),0.85,1.85);
        }
      }else if(window.weaponMode==='sword'&&combat.blocking&&hActs.sword_block){
        nextKey='sword_block';wantFade=0.1;
      }else if(!P.grounded&&!riding&&!skydiving){
        nextKey=(P.vy>2.2&&hActs.jump_start)?'jump_start':(hActs.jump_loop?'jump_loop':nextKey);
        wantFade=0.12;
      }else if(typeof ANIM!=='undefined'&&ANIM.emote>0&&hActs.emote){
        nextKey='emote';wantFade=0.18;
      }else if(window.weaponMode&&window.weaponMode!=='sword'&&window.weaponMode!=='unarmed'&&hActs.pistol_idle){
        nextKey=(combat.shootTimer>0&&hActs.pistol_shoot)?'pistol_shoot':'pistol_idle';
        wantFade=0.14;
      }else if(hSpd>6.8&&hActs.sprint){
        nextKey='sprint';wantFade=0.2;wantScale=clamp(hSpd/7.2,0.85,1.38);
      }else if(hSpd>3.6&&hActs.run){
        nextKey='run';wantFade=0.2;wantScale=clamp(hSpd/5.0,0.78,1.35);
      }else if(hSpd>0.35&&hActs.walk){
        nextKey='walk';wantFade=0.2;wantScale=clamp(hSpd/1.85,0.72,1.55);
      }else{
        nextKey=(window.weaponMode==='sword'&&(combat.swordAlpha||0)>0.35&&hActs.sword_idle)?'sword_idle':'idle';
        wantFade=0.24;
      }
    }else{
      if(nextKey==='walk')wantScale=clamp(hSpd/1.75,0.72,1.55);
      else if(nextKey==='run')wantScale=clamp(hSpd/5.2,0.78,1.38);
    }
    if(nextKey==='idle'){var c=t%24;
      if(c>10&&c<16&&hActs.idle_look)nextKey='idle_look';else if(c>18&&hActs.idle_rest)nextKey='idle_rest';}
    if(!hActs[nextKey])nextKey='idle';
    /* Retrigger same attack clip cleanly when chaining combos back-to-back */
    var attackRestart=hasFull&&combat.attack>0&&combat.attack>(combat.attackDur||0.42)-0.10&&window.__heroAttackStamp!==combat.attackSeq;
    if((nextKey!==window.__heroActiveAnim||attackRestart)&&hActs[nextKey]){
      if(attackRestart)window.__heroAttackStamp=combat.attackSeq;
      var prevA=hActs[window.__heroActiveAnim],nextA=hActs[nextKey];
      nextA.reset().fadeIn(wantFade).play();
      if(prevA&&prevA!==nextA)prevA.fadeOut(wantFade);
      window.__heroActiveAnim=nextKey;
    }
    var curA=hActs[window.__heroActiveAnim];
    if(curA)curA.timeScale=wantScale;
    window.__heroMixer.update(Math.min(dt,0.05));
    if(window.__applyGenshinSword)window.__applyGenshinSword(Math.min(dt,0.05),t);
  }
  /* speed-based radial motion blur (toggleable, quality-gated) */
  var blurTarget=0;
  if(motionBlurOn&&gradePass){
    if(driving)blurTarget=clamp((P.speedNow-9)/24,0,1)*0.08;
    else if(riding)blurTarget=clamp((P.speedNow-9.5)/7,0,1)*0.04;
    else if(skydiving)blurTarget=0.045;
    if(combat.attack>0)blurTarget=Math.max(blurTarget,0.038);
    if(combat.dodge>0)blurTarget=Math.max(blurTarget,0.05);
  }
  blurAmt=lerp(blurAmt,blurTarget,clamp(dt*3.2,0,1));
  if(gradePass){
    gradePass.uniforms.uBlur.value=blurAmt;
    if(gradePass.uniforms.uDesat)
      gradePass.uniforms.uDesat.value=lerp(
        gradePass.uniforms.uDesat.value,gameMode==='car'?1:0,
        clamp(dt*1.8,0,1));
    if(gradePass.uniforms.uGolden)
      gradePass.uniforms.uGolden.value=
        typeof goldenFactor!=='undefined'?goldenFactor:0;
    if(gradePass.uniforms.uGrain){
      gradePass.uniforms.uTime.value=t;
      gradePass.uniforms.uGrain.value=0;
    }
  }
  updateModes(dt,t);
  /* deer */
  deer.forEach(function(d){
    if(!d.h||!d.h.g||!d.h.neck||!d.h.tail||!d.h.legs)return;
    d.timer-=dt;
    var pd=Math.hypot(d.x-P.pos.x,d.z-P.pos.z);
    if(pd<13&&d.state!=='flee'){d.state='flee';d.timer=2.6;
      var a=Math.atan2(d.x-P.pos.x,d.z-P.pos.z);
      d.tx=d.x+Math.sin(a)*46;d.tz=d.z+Math.cos(a)*46;}
    if(d.timer<=0){
      if(d.state==='graze'){d.state='walk';d.timer=rr(3,6);
        d.tx=d.x+rr(-34,34);d.tz=d.z+rr(-34,34);}
      else{d.state='graze';d.timer=rr(3,8);}
    }
    var moving=0;
    if(d.state!=='graze'){
      var dx=d.tx-d.x,dz=d.tz-d.z,dist=Math.hypot(dx,dz);
      if(dist>1.2){
        var sp=d.state==='flee'?7.4:1.7;
        d.x+=dx/dist*sp*dt;d.z+=dz/dist*sp*dt;moving=sp;
        d.ry=angleLerp(d.ry,Math.atan2(dx,dz),dt*4);
      }else if(d.state==='flee'){d.state='graze';d.timer=rr(2,5);}
    }
    d.phase+=dt*(moving?moving*1.9:0);
    d.h.g.position.set(d.x,heightAt(d.x,d.z),d.z);
    d.h.g.rotation.y=d.ry;
    d.h.neck.rotation.x=moving?0.08:0.72+Math.sin(t*0.6+d.phase)*0.16;
    d.h.tail.rotation.z=Math.sin(t*2.4+d.phase)*0.4;
    d.h.legs.forEach(function(l,i){
      l.hip.rotation.x=moving?Math.sin(d.phase+(i%2)*Math.PI+(i>1?0.5:0))*0.55:0;
      var kb=moving?Math.max(0,Math.cos(d.phase+(i%2)*Math.PI))*0.6:0;
      l.knee.rotation.x=i>1?-kb:kb;
      if(l.fet)l.fet.rotation.x=i>1?kb*0.4:-kb*0.3;
    });
  });
  /* birds */
  birds.forEach(function(b){
    if(!b.g||!b.pl||!b.pr)return;
    var a=t*b.sp+b.ph;
    b.g.position.set(b.cx+Math.cos(a)*b.r,b.h+Math.sin(t*0.5+b.ph)*2.4,b.cz+Math.sin(a)*b.r);
    b.g.rotation.y=-a+(b.sp>0?0:Math.PI);
    var flap=Math.sin(t*7+b.ph*3)*0.62;
    b.pl.rotation.z=flap;b.pr.rotation.z=-flap;
    b.g.visible=dayFactor>0.18;
  });
  butterflies.forEach(function(b){
    if(!b.g||!b.pl||!b.pr)return;
    var a=t*0.32+b.ph;
    var x=b.cx+Math.cos(a)*b.r,z=b.cz+Math.sin(a*1.3)*b.r;
    b.g.position.set(x,heightAt(x,z)+1+Math.sin(t*2.2+b.ph)*0.35,z);
    b.g.rotation.y=-a;
    var flap=Math.sin(t*17+b.ph*4)*0.95;
    b.pl.rotation.z=flap;b.pr.rotation.z=-flap;
    b.g.visible=dayFactor>0.3;
  });
  /* clouds, smoke, fire, water, grass */
  clouds.forEach(function(c){
    c.position.x+=c.userData.v*dt;
    /* wrap around the player so the sky stays full anywhere
       in the 2,560 m world */
    if(c.position.x-P.pos.x>1400)c.position.x-=2800;
    if(c.position.x-P.pos.x<-1400)c.position.x+=2800;
    if(c.position.z-P.pos.z>1400)c.position.z-=2800;
    if(c.position.z-P.pos.z<-1400)c.position.z+=2800;
  });
  smokePuffs.forEach(function(s){
    s.userData.t+=dt*0.14;
    if(s.userData.t>1)s.userData.t-=1;
    var k=s.userData.t,src=s.userData.src;
    s.position.set(src.x+k*k*4.5,src.y+k*5.2,src.z+k*1.1);
    var sc=0.7+k*3.4;s.scale.set(sc,sc,1);
    s.material.opacity=0.3*(1-k)*dayFactor+0.05;
  });
  var cf=window.__campfire;
  fireLight.intensity=7.5+Math.sin(t*11)*1.7+Math.sin(t*23.7)*1.1;
  fireLight.visible=Math.hypot(P.pos.x-fireLight.position.x,P.pos.z-fireLight.position.z)<(IS_DESKTOP?45:26);
  fireFlames.forEach(function(f,i){
    f.scale.set(1+Math.sin(t*13+i*2)*0.16,1+Math.sin(t*17+i*3.1)*0.3,1);
    f.rotation.y=t*(1.4+i*0.22);
    f.position.y=cf.y+0.36+Math.sin(t*9+i)*0.03;
  });
  if(Math.random()<dt*7)spawnBurst(cf.x,cf.y+0.55,cf.z,1,0.16,1.15,0xffa63e);
  /* water surface animation lives in the shader (water.js) */
  if(window.__grassUniform)window.__grassUniform.value=t;
  updateCloths(dt);
  nuggets.forEach(function(n){
    if(n.taken)return;
    n.g.rotation.y=t*1.5+n.phase;
    n.g.position.y=n.y+Math.sin(t*2.1+n.phase)*0.13;
  });
  if(windGain&&soundOn)windGain.gain.value=0.12+Math.sin(t*0.23)*0.05+Math.sin(t*0.071)*0.04;
  if(dayFactor>0.55&&Math.random()<dt*0.14)chirp();
  if(window.__vfx)window.__vfx.update(dt);
  if(window.__updateNPC20)window.__updateNPC20(dt);
}

/* ---------- camera & HUD ---------- */
function updateCamera(dt){
  if(!started){
    /* close orbit so the real 2D-to-3D Wade reads front and back
       on the start screen, matching the model renders */
    var a=Math.PI+elapsed*0.2; /* start on Wade's FRONT (matches wade-front render), orbit to his back */
    camTarget.set(P.pos.x,P.pos.y+1.32,P.pos.z);
    desiredCam.set(P.pos.x+Math.sin(a)*5.1,P.pos.y+2.35,P.pos.z+Math.cos(a)*5.1);
    /* place directly on the orbit: lerping toward a moving orbit
       point cuts chords through trees/slopes on slow frames and
       the start screen filled with a grey slope plane */
    camera.position.copy(desiredCam);
    var preFloor=Math.max(groundAt(camera.position.x,
      camera.position.z),-0.22)+0.6;
    if(camera.position.y<preFloor)camera.position.y=preFloor;
    camera.lookAt(camTarget);
    return;
  }
  if(driving&&P.speedNow>2.5&&!dragging)
    camYaw=angleLerp(camYaw,P.facing+Math.PI,dt*1.7);
  if(riding&&P.speedNow>3.5&&!dragging)
    camYaw=angleLerp(camYaw,P.facing+Math.PI,dt*0.85);
  camTarget.set(P.pos.x,P.pos.y+(skydiving?0.9:riding?riderLift+1.68:driving?1.35:1.62)
    +((typeof LOCO!=='undefined'&&!riding&&!driving)?LOCO.camBob:0),P.pos.z);
  if(firstPerson){
    desiredCam.copy(camTarget);
    desiredCam.x+=-Math.sin(camYaw)*0.14;
    desiredCam.z+=-Math.cos(camYaw)*0.14;
    camera.position.copy(desiredCam);
    if(combat.shake>0.01){
      desiredCam.x+=rr(-1,1)*combat.shake*0.14;
      desiredCam.y+=rr(-1,1)*combat.shake*0.11;
      desiredCam.z+=rr(-1,1)*combat.shake*0.14;
    }
    camera.lookAt(desiredCam.x-Math.sin(camYaw)*Math.cos(camPitch),
      desiredCam.y-Math.sin(camPitch)*2.2,
      desiredCam.z-Math.cos(camYaw)*Math.cos(camPitch));
    return;
  }
  var cd=camDist*Math.cos(camPitch);
  desiredCam.set(
    P.pos.x+Math.sin(camYaw)*cd,
    P.pos.y+(skydiving?2.6:riding?riderLift+1.68:driving?1.35:1.62)+camDist*Math.sin(camPitch),
    P.pos.z+Math.cos(camYaw)*cd);
  /* ---- camera collision (the blue-slope bug) ----
     The old code only lifted the DESIRED point above ground, then
     lerped toward it: while rotating, the lerped path cut through
     hillsides and under the terrain, so the screen filled with a
     blue/grey slope plane (terrain backface + sky/fog from below)
     and only the hat poked out. Now the whole head->camera segment
     is tested against terrain, water level, building boxes, tree
     trunks and canopies, and the camera pulls in before the first
     obstruction. Pull-in is fast, release is slow, so it never
     pops or jitters. This was a game bug, not the phone. */
  var camFree=1; /* fraction of the segment that is unobstructed */
  if(!skydiving&&!(typeof charSwitch!=='undefined'&&charSwitch)&&
     !(typeof transitioning!=='undefined'&&transitioning)){
    var segX=desiredCam.x-camTarget.x,segY=desiredCam.y-camTarget.y,
        segZ=desiredCam.z-camTarget.z;
    var segLen=Math.hypot(segX,segY,segZ)||0.001;
    var steps=16;
    for(var si=2;si<=steps;si++){
      var tt=si/steps;
      var px=camTarget.x+segX*tt,py=camTarget.y+segY*tt,
          pz=camTarget.z+segZ*tt;
      var gy=groundAt(px,pz);
      var floorY=Math.max(gy,-0.22)+0.48; /* above land AND water */
      if(py<floorY){camFree=Math.max(0.14,(si-1.4)/steps);break;}
      var blocked=false;
      var near=(typeof collidersNear==='function')
        ?collidersNear(px,pz):[];
      for(var ci=0;ci<near.length&&!blocked;ci++){
        var c=near[ci];
        if(c.hw!==undefined){ /* building box, expanded a touch */
          var lx=px-c.x,lz=pz-c.z;
          var cs=Math.cos(-(c.rot||0)),sn=Math.sin(-(c.rot||0));
          var bx=lx*cs-lz*sn,bz=lx*sn+lz*cs;
          if(Math.abs(bx)<c.hw+0.32&&Math.abs(bz)<c.hd+0.32&&
             py<gy+9)blocked=true;
        }else if(c.r>=0.42){
          var dx=px-c.x,dz=pz-c.z,rr2=c.r+0.3;
          if(dx*dx+dz*dz<rr2*rr2&&py<gy+7)blocked=true;
        }
      }
      if(blocked){camFree=Math.max(0.14,(si-1.4)/steps);break;}
    }
    /* tree canopies: a bush/canopy filling the lens is the same
       bug in green — pull in before entering the crown sphere */
    /* bushes: the big green spheres near spawn filled the lens the
       same way canopies did — pull in before entering one */
    if(typeof bushPts!=='undefined'){
      for(var bi=0;bi<bushPts.length;bi++){
        var bu=bushPts[bi];
        var bdx=bu.x-camTarget.x,bdz=bu.z-camTarget.z;
        if(bdx*bdx+bdz*bdz>(segLen+3)*(segLen+3))continue;
        var bcy=heightAt(bu.x,bu.z)+0.55*bu.s,br=1.05*bu.s;
        var bwx=bu.x-camTarget.x,bwy=bcy-camTarget.y,bwz=bu.z-camTarget.z;
        var bproj=(bwx*segX+bwy*segY+bwz*segZ)/(segLen*segLen);
        if(bproj<0.1||bproj>camFree)continue;
        var bqx=camTarget.x+segX*bproj-bu.x,
            bqy=camTarget.y+segY*bproj-bcy,
            bqz=camTarget.z+segZ*bproj-bu.z;
        if(bqx*bqx+bqy*bqy+bqz*bqz<br*br)
          camFree=Math.max(0.14,bproj-0.45/segLen);
      }
    }
    if(typeof treePts!=='undefined'){
      for(var ti=0;ti<treePts.length;ti++){
        var tr=treePts[ti];
        var tdx=tr.x-camTarget.x,tdz=tr.z-camTarget.z;
        if(tdx*tdx+tdz*tdz>(segLen+5)*(segLen+5))continue;
        var cy=heightAt(tr.x,tr.z)+4.3*tr.s*(tr.hs||1);
        var cr2=2.35*tr.s;
        /* closest approach of the segment to the crown centre */
        var wx=tr.x-camTarget.x,wy=cy-camTarget.y,wz=tr.z-camTarget.z;
        var proj=(wx*segX+wy*segY+wz*segZ)/(segLen*segLen);
        if(proj<0.1||proj>camFree)continue;
        var qx=camTarget.x+segX*proj-tr.x,
            qy=camTarget.y+segY*proj-cy,
            qz=camTarget.z+segZ*proj-tr.z;
        if(qx*qx+qy*qy+qz*qz<cr2*cr2)
          camFree=Math.max(0.14,proj-0.55/segLen);
      }
    }
  }
  if(updateCamera.camFree===undefined)updateCamera.camFree=1;
  var freeLambda=camFree<updateCamera.camFree?22:3.2;
  updateCamera.camFree+=(camFree-updateCamera.camFree)*
    (1-Math.exp(-freeLambda*dt));
  var useFree=Math.min(updateCamera.camFree,camFree+0.04);
  desiredCam.set(
    camTarget.x+(desiredCam.x-camTarget.x)*useFree,
    camTarget.y+(desiredCam.y-camTarget.y)*useFree,
    camTarget.z+(desiredCam.z-camTarget.z)*useFree);
  var minY=Math.max(groundAt(desiredCam.x,desiredCam.z),-0.22)+0.5;
  if(desiredCam.y<minY)desiredCam.y=minY;
  /* follow lag: soft on foot (weight), tighter driving; the look
     target is damped separately so steps never jitter the view */
  var followLambda=driving?11:riding?8.5:7.2;
  camera.position.lerp(desiredCam,1-Math.exp(-followLambda*dt));
  /* hard floor on the FINAL position too: the lerp path itself
     must never dip under terrain or water mid-swing */
  var camFloor=Math.max(groundAt(camera.position.x,camera.position.z),
    -0.22)+0.45;
  if(camera.position.y<camFloor)camera.position.y=camFloor;
  if(!updateCamera.smoothTarget)updateCamera.smoothTarget=camTarget.clone();
  updateCamera.smoothTarget.lerp(camTarget,1-Math.exp(-16*dt));
  camera.lookAt(updateCamera.smoothTarget);
}
var markerV=new THREE.Vector3();
var lastActLabel='';
var __hudEls=null;
function hudEls(){
  if(!__hudEls)__hudEls={
    st:document.querySelector('#stBar i'),
    hp:document.querySelector('#hpBar i'),
    rpm:document.querySelector('#rpmBar i'),
    map:$('minimap')};
  return __hudEls;
}
var __hudCache={};
function hudWrite(key,el,prop,value){
  if(!el||__hudCache[key]===value)return;
  __hudCache[key]=value;
  if(prop==='text')el.textContent=value;
  else el.style[prop]=value;
}
function updateHUD(){
  var nearCar=(!window.__isOverlappingDynamic||!window.__isOverlappingDynamic(P.pos.x,P.pos.z,0.12,'horse'))&&Math.hypot(carState.x-P.pos.x,carState.z-P.pos.z)<3.9;
  var nearHorse=(!window.__isOverlappingDynamic||!window.__isOverlappingDynamic(P.pos.x,P.pos.z,0.12,'car'))&&Math.hypot(horseState.x-P.pos.x,horseState.z-P.pos.z)<3.4;
  var actLabel=skydiving?(chuteOut?'STEER':'DEPLOY<br>CHUTE'):driving?'EXIT<br>CAR':riding?'DISMOUNT':
    (nearCar?'DRIVE<br>CAR':nearHorse?'RIDE<br>EMBER':'TALK /<br>USE');
  if(driving||riding){
    var kmh=Math.round(P.speedNow*3.6);
    hudWrite('speed',$('speedVal'),'text',String(kmh));
    hudWrite('unit',$('speedUnit'),'text',
      riding&&typeof horseCtrl!=='undefined'
      ?horseCtrl.gait.toUpperCase()+' · KM/H':'KM/H');
    var gearEl=$('gearVal'),rpmFill=hudEls().rpm;
    if(riding){
      hudWrite('gear',gearEl,'text','🐴');
      hudWrite('rpm',rpmFill,'width','0%');
    }else if(carState.speed<-0.4){
      hudWrite('gear',gearEl,'text','R');
      hudWrite('rpm',rpmFill,'width',
        Math.round(clamp(kmh/32,0.12,1)*100)+'%');
    }else if(kmh<2){
      hudWrite('gear',gearEl,'text','N');
      hudWrite('rpm',rpmFill,'width','12%');
    }else{
      var gears=[0,28,52,80,112,148,188,999],gi=1;
      while(kmh>gears[gi])gi++;
      hudWrite('gear',gearEl,'text',String(gi));
      var rpmFrac=(kmh-gears[gi-1])/(gears[gi]-gears[gi-1]);
      hudWrite('rpm',rpmFill,'width',
        Math.round(clamp(0.18+rpmFrac*0.82,0,1)*100)+'%');
    }
  }
  if(actLabel!==lastActLabel){lastActLabel=actLabel;$('actBtn').innerHTML=actLabel;}
  var __he=hudEls();
  hudWrite('st',__he.st,'width',Math.round(P.stamina)+'%');
  hudWrite('hp',__he.hp,'width',Math.round(P.hp)+'%');
  var heading=Math.atan2(-Math.sin(camYaw),Math.cos(camYaw));
  var deg=((heading*180/Math.PI)%360+360)%360;
  hudWrite('compass',$('compassStrip'),'transform',
    'translateX('+Math.round(-deg*2-90)+'px)');
  var n=nearestNugget(),marker=$('marker');
  if(n&&started&&gameMode==='open'){
    markerV.set(n.x,n.y+1.5,n.z).project(camera);
    var dist=Math.hypot(n.x-P.pos.x,n.z-P.pos.z);
    if(markerV.z<1&&Math.abs(markerV.x)<1.06&&Math.abs(markerV.y)<1.06){
      hudWrite('markerDisp',marker,'display','block');
      hudWrite('markerL',marker,'left',
        Math.round((markerV.x*0.5+0.5)*innerWidth)+'px');
      hudWrite('markerT',marker,'top',
        Math.round((-markerV.y*0.5+0.5)*innerHeight)+'px');
      hudWrite('markerLab',$('markerLab'),'text',Math.round(dist)+' m');
    }else hudWrite('markerDisp',marker,'display','none');
  }else hudWrite('markerDisp',marker,'display','none');
  if(elapsed>objOverrideUntil&&started)refreshObjective();
}
/* drawMinimap lives in minimap.js — drawn from the land grids */

/* ---------- main loop (fixed-step physics + render interpolation) ----------
   Physics runs at a fixed 60 Hz; rendering interpolates between
   the last two physics states by the accumulator fraction. The
   old loop posed the hero straight from physics state, so on a
   120 Hz screen alternate frames repeated the same pose and at
   40-55 fps steps landed unevenly — the gait juddered even when
   the average frame rate looked fine. Locomotion phase is
   distance-driven from the interpolated position, so footfalls
   advance evenly at any refresh rate. */
var lastTs=performance.now(),acc=0,mapTimer=0,sliderEl=$('timeSlider');
var frameCount=0,lastRawTs=0;
var lastRenderTs=0;
var __frameErrCount=0,__composerFailed=false;
var __prevPhys={x:0,y:0,z:0,facing:0,horsePhase:0,wheelSpin:0,valid:false};
var __perf={fps:0,ms:16.7,cpuMs:0,gpuMs:'N/A',p95Ms:0,worstMs:0,spikes:0,draws:0,
  tris:0,grassCount:0,scale:1,emaMs:0,evalAt:100,cooldownUntil:0,readoutAt:0,
  texMB:0,texCount:0,geoCount:0,width:0,height:0,quality:'auto',
  audio:'menu',water:null,texAt:0,heapMB:null,chunks:0,
  visibleObjects:0,objectsAt:0,showOverlay:false,goodEvals:0,
  thermalActive:false,thermalBreachCount:0,thermalRecoverCount:0,thermalEvents:0,
  thermalFloor:SOFTWARE_GL?0.5:0.85,
  /* hard mobile budgets: reported next to measured actuals */
  budget:{draws:200,tris:1000000,frameMs:16.7,p95Ms:33,
    texMB:120,waterDraws:12}};
/* frame-time ring buffer for p95 (preallocated, no per-frame alloc) */
var __frameRing=new Float32Array(240),__frameRingN=0,__frameRingI=0;
var __frameSort=new Float32Array(240);
function estimateTextureMB(){
  var seen={},bytes=0,count=0;
  function addTex(tex){
    if(!tex||!tex.isTexture||seen[tex.uuid])return;
    seen[tex.uuid]=1;count++;
    var img=tex.image;
    var w=img&&(img.width||img.videoWidth)||0;
    var h=img&&(img.height||img.videoHeight)||0;
    if(w&&h)bytes+=w*h*4*1.33; /* RGBA + mip chain estimate */
  }
  scene.traverse(function(o){
    var mats=Array.isArray(o.material)?o.material:
      (o.material?[o.material]:[]);
    mats.forEach(function(m){
      Object.keys(m).forEach(function(k){addTex(m[k]);});
      if(m.uniforms)Object.keys(m.uniforms).forEach(function(k){
        addTex(m.uniforms[k]&&m.uniforms[k].value);
      });
    });
  });
  /* render targets: composer + reflection + water sim approx */
  bytes+=innerWidth*innerHeight*renderScale*renderScale*8;
  return{mb:bytes/1048576,count:count};
}
window.__perf=__perf;
function _stepDynamicRes(ema){
  /* Dynamic resolution governor with thermal emergency floor (0.85).
     Normal floor stays 1.0 (sharp native pixels). Thermal floor 0.85
     engages ONLY after 4 consecutive severe evals (>26 ms EMA) while
     already at qualityFloor, and releases ONLY after 5 consecutive
     cool evals (<14.5 ms EMA) so it never oscillates. */
  var thFloor=(typeof qualityThermalFloor==='number')?qualityThermalFloor:qualityFloor;
  __perf.thermalFloor=thFloor;
  if(__perf.thermalActive){
    if(ema>0&&ema<14.5){
      __perf.thermalRecoverCount=(__perf.thermalRecoverCount||0)+1;
      if(__perf.thermalRecoverCount>=5){
        __perf.thermalActive=false;
        __perf.thermalRecoverCount=0;
        __perf.thermalBreachCount=0;
        if(renderScale<qualityFloor){
          renderScale=qualityFloor;
          renderer.setPixelRatio(renderScale);
          if(composer)composer.setPixelRatio(renderScale);
          if(composer)onResize();
        }
        if(renderScale>0.98){useBloom=IS_DESKTOP&&composer&&!__composerFailed;setGrass(IS_PHONE?0.60:1);}
        console.info('[Aetheria] Thermal emergency cleared; normal floor restored ('+qualityFloor.toFixed(2)+')');
        return 110;
      }
    }else __perf.thermalRecoverCount=0;
  }else if(ema>26.0&&thFloor<qualityFloor&&renderScale<=qualityFloor+0.01){
    __perf.thermalBreachCount=(__perf.thermalBreachCount||0)+1;
    if(__perf.thermalBreachCount>=4){
      __perf.thermalActive=true;
      __perf.thermalEvents=(__perf.thermalEvents||0)+1;
      __perf.thermalBreachCount=0;
      __perf.thermalRecoverCount=0;
      console.warn('[Aetheria] Thermal emergency floor engaged ('+thFloor.toFixed(2)+') after sustained '+ema.toFixed(1)+' ms EMA');
      if(typeof toast==='function')toast('Thermal safeguard','Render scale may dip to '+thFloor.toFixed(2)+' while hot');
    }
  }else __perf.thermalBreachCount=0;
  var effFloor=__perf.thermalActive?Math.min(qualityFloor,thFloor):qualityFloor;
  __perf.targetFps=IS_DESKTOP?60:30;
  var dropMs=IS_DESKTOP?16.5:18.5;
  var climbMs=IS_DESKTOP?14.8:17.2;
  if(ema>dropMs&&renderScale>effFloor){
    __perf.goodEvals=0;
    __perf.slowEvals=(__perf.slowEvals||0)+1;
    if(__perf.slowEvals>=2){
      __perf.slowEvals=0;
      renderScale=Math.max(effFloor,+(renderScale-0.06).toFixed(2));
      renderer.setPixelRatio(renderScale);
      if(composer)composer.setPixelRatio(renderScale);
      if(composer)onResize();
      if(renderScale<=0.85){useBloom=false;setGrass(0.45);}
      return 75;
    }
  }else if(ema>0&&ema<climbMs&&renderScale<qualityMaxScale&&
      ++__perf.goodEvals>=(IS_DESKTOP?2:8)){
    __perf.goodEvals=0;
    __perf.slowEvals=0;
    renderScale=Math.min(qualityMaxScale,+(renderScale+(IS_DESKTOP?0.06:0.05)).toFixed(2));
    renderer.setPixelRatio(renderScale);
    if(composer)composer.setPixelRatio(renderScale);
    if(composer)onResize();
    if(renderScale>0.98&&composer&&!__composerFailed){
      useBloom=IS_DESKTOP;setGrass(IS_PHONE?0.60:1);}
    return 110;
  }else if(ema>=climbMs){__perf.goodEvals=0;__perf.slowEvals=0;}
  return 0;
}
window.__stepDynamicRes=_stepDynamicRes;
if(renderer.info)renderer.info.autoReset=false;
function snapshotPhys(){
  __prevPhys.x=P.pos.x;__prevPhys.y=P.pos.y;__prevPhys.z=P.pos.z;
  __prevPhys.facing=P.facing;
  __prevPhys.horsePhase=(typeof horseState!=='undefined')?horseState.phase:0;
  __prevPhys.wheelSpin=(typeof carState!=='undefined')?carState.wheelSpin:0;
  __prevPhys.valid=true;
}
function applyRenderInterpolation(alpha){
  if(!__prevPhys.valid||alpha>=1)return null;
  var dx=P.pos.x-__prevPhys.x,dz=P.pos.z-__prevPhys.z;
  if(dx*dx+dz*dz>6.25)return null; /* teleport: snap, never smear */
  var saved={x:P.pos.x,y:P.pos.y,z:P.pos.z,facing:P.facing,
    horsePhase:horseState.phase,wheelSpin:carState.wheelSpin,
    carX:carState.x,carZ:carState.z};
  P.pos.x=__prevPhys.x+dx*alpha;
  P.pos.y=__prevPhys.y+(P.pos.y-__prevPhys.y)*alpha;
  P.pos.z=__prevPhys.z+dz*alpha;
  P.facing=angleLerp(__prevPhys.facing,P.facing,alpha);
  horseState.phase=__prevPhys.horsePhase+
    (horseState.phase-__prevPhys.horsePhase)*alpha;
  carState.wheelSpin=__prevPhys.wheelSpin+
    (carState.wheelSpin-__prevPhys.wheelSpin)*alpha;
  if(driving){carState.x=P.pos.x;carState.z=P.pos.z;}
  return saved;
}
function restorePhys(saved){
  if(!saved)return;
  P.pos.x=saved.x;P.pos.y=saved.y;P.pos.z=saved.z;
  P.facing=saved.facing;
  horseState.phase=saved.horsePhase;
  carState.wheelSpin=saved.wheelSpin;
  carState.x=saved.carX;carState.z=saved.carZ;
}
function frame(ts){
  requestAnimationFrame(frame);
  /* software-GL (audit/low-end): cap render rate so the main thread
     stays responsive; desktop GPU path is untouched. Before
     modules finish (studio is last), render even less often:
     first title frames were queueing seconds ahead of the final
     module's onload and Wade's parse. */
  /* software GL: no title renders while loading — each 900-draw
     software frame blocked the main thread for seconds and
     starved Wade parse/verify (verify waited 24.8 s with 64 ms
     of actual upload). The painted backdrop covers loading;
     the living title scene starts at Ready. Real GPUs keep it. */
  if(SOFTWARE_GL&&!started&&
     !(window.__modulesReady&&!window.__heroesPending))return;
  if(SOFTWARE_GL&&ts-lastRenderTs<(started?550:1500))return;
  lastRenderTs=ts;
  frameCount++;
  /* Shadow cadence (honest policy): desktop refreshes every frame (1).
     Mobile auto/high/ultra refreshes every 2nd frame while moving,
     driving, orbiting camera, or in combat (was 5th / 3rd driving),
     and caches every 4th frame when fully idle. med/low use 3 active
     / 4 idle. Software GL uses 14. Static/dynamic split-pass caching
     is deferred until after Group 1-3 phone measurement. */
  if(!window.__shadowStats)window.__shadowStats={shEvery:1,mode:'init',updates:0,skips:0,lastTexel:0,snapU:0,snapV:0};
  if(!window.__shLastCamPos)window.__shLastCamPos=new THREE.Vector3();
  var _shCamMoved=camera.position.distanceToSquared(window.__shLastCamPos)>0.0004;
  window.__shLastCamPos.copy(camera.position);
  var _shDriving=(typeof driving!=='undefined'&&driving);
  var _shCombat=(typeof combat!=='undefined'&&((combat.attack||0)>0||(combat.dodge||0)>0||(combat.blocking&&true)))||(typeof boss!=='undefined'&&boss.state!=='sleep'&&!boss.defeated&&Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z)<42);
  var _shActive=_shDriving||P.speedNow>0.08||_shCombat||_shCamMoved;
  var _shPreset=window.__qualityPreset||'auto';
  var shEvery=1;
  if(!SOFTWARE_GL){
    if(!started)shEvery=20;
    else if(IS_DESKTOP)shEvery=1;
    else if(_shPreset==='med'||_shPreset==='low')shEvery=_shActive?3:4;
    else shEvery=_shActive?2:4;
    var _shDo=(frameCount%shEvery===0);
    renderer.shadowMap.needsUpdate=_shDo;
    window.__shadowStats.shEvery=shEvery;
    window.__shadowStats.mode=IS_DESKTOP?'desktop':(_shActive?'mobile-active':'mobile-idle');
    if(_shDo)window.__shadowStats.updates++;else window.__shadowStats.skips++;
  }else{
    shEvery=14;
    var _shSw=(frameCount%14===0);
    if(_shSw){renderer.shadowMap.needsUpdate=true;window.__shadowStats.updates++;}
    else window.__shadowStats.skips++;
    window.__shadowStats.shEvery=shEvery;
    window.__shadowStats.mode='software-gl';
  }
  var _stEvery=!started?1:(driving?5:(IS_DESKTOP?10:12));
  if(frameCount%_stEvery===0)updateStreaming(); /* pre-stream faster when driving */
  /* terrain chunk LOD (world.js): throttled inside, hysteresis so
     chunks never flicker between detail levels */
  if(typeof updateWorldLOD==='function')
    updateWorldLOD(camera.position.x,camera.position.z,P.pos.x,P.pos.z,ts);
  if(typeof updateOuterWorld==='function')
    updateOuterWorld(P.pos.x,P.pos.z,ts);
  if(window.updateForest)window.updateForest(ts);
  /* dynamic resolution from an EMA of real frame intervals:
     react within ~0.5 s, small steps, cooldown so it never
     oscillates. Target: hold 60 fps; scale up only with clear
     headroom (high-refresh displays / light scenes). */
  if(lastRawTs&&started){
    var frameMs=ts-lastRawTs;
    if(frameMs>0&&frameMs<250){
      __frameRing[__frameRingI]=frameMs;
      __frameRingI=(__frameRingI+1)%240;
      if(__frameRingN<240)__frameRingN++;
      if(frameMs>25)__perf.spikes++;
    }
  }
  if(lastRawTs&&started&&!SOFTWARE_GL){
    var frameMs=ts-lastRawTs;
    /* ignore compile/GC hitches (>50 ms) and initial startup */
    var warmup=IS_DESKTOP?140:70;
    if(frameMs>0&&frameMs<50&&frameCount>warmup)
      __perf.emaMs=__perf.emaMs?__perf.emaMs*0.95+frameMs*0.05:frameMs;
    if(frameCount>=__perf.evalAt&&frameCount>=__perf.cooldownUntil&&
       frameCount>(IS_DESKTOP?200:95)&&!window.__modelsStreaming){
      __perf.evalAt=frameCount+(IS_DESKTOP?45:30);
      var ema=__perf.emaMs;
      var tRes=_stepDynamicRes(ema);
      if(tRes)__perf.cooldownUntil=frameCount+tRes;
    }
  }
  lastRawTs=ts;
  /* Update and render are isolated: if any per-frame update throws
     (e.g. a model joint that failed to load), the scene still
     renders that frame. The old single try/catch skipped rendering
     forever after one null, leaving a black view under a live HUD. */
  var savedPhys=null;
  try{
    var rawDt=(ts-lastTs)/1000;
    var dt=Math.min(0.05,rawDt)*(window.__wwSlowMo?0.25:1);
    lastTs=ts;
    elapsed+=dt;
    var _wMode=(typeof weatherState!=='undefined'&&weatherState.active)||'clear';
    var _wTarget=_wMode==='storm'?3.4:(_wMode==='rain'?2.3:(_wMode==='snow'?1.65:(_wMode==='cloudy'||_wMode==='fog'?1.45:1.0)));
    if(window.__windStrength)window.__windStrength.value=lerp(window.__windStrength.value,_wTarget,Math.min(1,dt*1.2));
    if(window.__windUniform)window.__windUniform.value+=dt*(0.75+(window.__windStrength?window.__windStrength.value:1.0)*0.45);
    if(started){
      pollGamepad();
      if(rawDt>0.25){acc=0;__prevPhys.valid=false;}
      acc+=dt;
      var steps=0;
      while(acc>=1/60&&steps<4){
        snapshotPhys();
        physics(1/60);acc-=1/60;steps++;
      }
      if(steps===4)acc=0;
      savedPhys=applyRenderInterpolation(clamp(acc*60,0,1));
      timeHours=(timeHours+dt*24/2700)%24; /* slow curated light: golden hour lasts minutes, T/slider still jump */
      if(document.activeElement!==sliderEl)sliderEl.value=timeHours;
    }
    if(SOFTWARE_GL&&!started){
      /* title screen on a software rasterizer: the start panel
         covers the scene, so per-frame world/HUD/minimap updates
         only starve Wade's parse/verify and module completion.
         Render the static backdrop (capped above); full updates
         begin at Play. Real GPUs keep the living title scene. */
    }else{
      animateWorld(dt);
      updateParticles(dt);
      if(typeof updateCarWaterSpray==='function')updateCarWaterSpray(dt);
      updateCamera(dt);
      updateSun();
      updateHUD();
      mapTimer-=dt;
      if(mapTimer<=0&&!document.body.classList.contains('minimal-hud')){
        mapTimer=0.14;drawMinimap();}
    }
  }catch(e){
    __frameErrCount++;
    if(__frameErrCount<=3&&window.console)
      console.warn('Aetheria frame update recovered',e);
    lastTs=ts;
  }
  var __cpuT0=performance.now();
  restorePhys(savedPhys);
  if(renderer.info)renderer.info.reset();
  /* planar water reflection pass (water.js), then the real frame.
     Draw breakdown is measured per pass (info deltas), not
     estimated: reflection / main+shadow+post / total. */
  try{if(typeof updateWaterReflection==='function')updateWaterReflection();}
  catch(e4){if(window.console)console.warn('water reflection',e4);}
  __perf.reflDraws=renderer.info?renderer.info.render.calls:0;
  try{
    if(composer&&useBloom&&started&&!__composerFailed){
      composer.render();
      if(!window.__composerVerified&&__framesRendered>4){
        window.__composerVerified=true;
        try{
          var _pgl=renderer.getContext();
          var _px=new Uint8Array(4);
          var _cx=Math.floor(_pgl.drawingBufferWidth/2),_cy=Math.floor(_pgl.drawingBufferHeight/2);
          _pgl.readPixels(_cx,_cy,1,1,_pgl.RGBA,_pgl.UNSIGNED_BYTE,_px);
          if(_px[0]===0&&_px[1]===0&&_px[2]===0){
            var _px2=new Uint8Array(4);
            _pgl.readPixels(_cx,Math.floor(_pgl.drawingBufferHeight*0.82),1,1,_pgl.RGBA,_pgl.UNSIGNED_BYTE,_px2);
            if(_px2[0]===0&&_px2[1]===0&&_px2[2]===0){
              console.warn('[Aetheria] Desktop composer produced black frame, switching to direct render');
              __composerFailed=true;useBloom=false;
              renderer.setRenderTarget(null);
              renderer.render(scene,camera);
            }
          }
        }catch(_eC){}
      }
    }else{
      renderer.setRenderTarget(null);
      renderer.render(scene,camera);
    }
  }catch(e2){
    if(!__composerFailed&&composer){
      __composerFailed=true;useBloom=false;
      if(window.console)console.warn('Composer failed, direct render',e2);
      try{renderer.setRenderTarget(null);renderer.render(scene,camera);}catch(e3){}
    }
  }
  __perf.cpuMs=+(performance.now()-__cpuT0).toFixed(2);
  /* count AFTER the fallback too: software-GL composer throws every
     frame, and the hero gate waits on this counter */
  window.__framesRendered=(window.__framesRendered||0)+1;
  /* perf stats: real measured frame interval + submitted draws/
     triangles across shadow + composer passes (info.autoReset
     is off; reset happens above). Readout lives in the menu + F3 overlay. */
  if(renderer.info&&ts-__perf.readoutAt>500){
    __perf.readoutAt=ts;
    __perf.ms=__perf.emaMs||16.7;
    __perf.fps=__perf.ms>0?Math.round(1000/__perf.ms):0;
    __perf.draws=renderer.info.render.calls;
    if(ts-(__perf.govAt||0)>(started?1200:750)){
      __perf.govAt=ts;
      if(started&&!__perf.govReset){__perf.govReset=true;
        if(__drawScale<0.85){__drawScale=0.85;
          window.__drawScale=__drawScale;updateStreaming();}}
      var maxDS=IS_DESKTOP?1.25:1.0;
      var drawHi=IS_DESKTOP?260:180;
      var drawLo=IS_DESKTOP?220:150;
      var slowMS=(IS_DESKTOP&&__perf.ms>16.5);
      var fastMS=(!IS_DESKTOP||__perf.ms<14.8);
      if((__perf.draws>drawHi||slowMS)&&
         __drawScale>(started?0.50:0.65)){
        __drawScale=Math.max(started?0.50:0.65,__drawScale*(IS_DESKTOP?0.90:0.84));
        window.__drawScale=__drawScale;
        updateStreaming();
      }else if(__perf.draws<drawLo&&fastMS&&__drawScale<maxDS){
        __drawScale=Math.min(maxDS,__drawScale*1.08);
        window.__drawScale=__drawScale;
        updateStreaming();
      }
    }
    __perf.drawScale=__drawScale;
    __perf.tris=renderer.info.render.triangles;
    __perf.scale=renderScale;
    __perf.width=Math.round(innerWidth*renderScale);
    __perf.height=Math.round(innerHeight*renderScale);
    __perf.quality=window.__qualityPreset||'auto';
    var gCnt=0;
    if(window.__grassA&&window.__grassA.visible)gCnt+=window.__grassA.count||0;
    if(window.__grassCarpet&&window.__grassCarpet.visible)gCnt+=window.__grassCarpet.count||0;
    if(typeof __instChunks!=='undefined'){
      for(var gi=0;gi<__instChunks.length;gi++){
        var gm=__instChunks[gi];
        if(gm.visible&&gm.userData.chunk&&gm.userData.chunk.grass)gCnt+=gm.count||0;
      }
    }
    __perf.grassCount=gCnt;
    __perf.audio=window.AETHERIA_AUDIO?
      window.AETHERIA_AUDIO.getState():'off';
    __perf.water=window.AETHERIA_WATER?
      window.AETHERIA_WATER.stats:null;
    if(__frameRingN>20){
      var sView=__frameSort.subarray(0,__frameRingN);
      sView.set(__frameRing.subarray(0,__frameRingN));
      sView.sort();
      __perf.p95Ms=+sView[Math.min(__frameRingN-1,
        Math.floor(__frameRingN*0.95))].toFixed(1);
      __perf.worstMs=+sView[__frameRingN-1].toFixed(1);
    }
    var po=document.getElementById('perfOverlay');
    if(po&&__perf.showOverlay){
      var mainD=__perf.draws-(__perf.reflDraws||0);
      var dcTag=__perf.draws<=__perf.budget.draws?'PASS':'OVER';
      var triK=Math.round(__perf.tris/1000);
      var triTag=__perf.tris<=__perf.budget.tris?'PASS':'OVER';
      po.textContent=
        'PERF '+__perf.quality.toUpperCase()+'  ['+dcTag+'/'+triTag+']\n'+
        'FPS  '+(__frameRingN>20?__perf.fps:'n/a')+'  CPU '+__perf.cpuMs+'ms\n'+
        'GPU  '+__perf.gpuMs+' (WebGL)\n'+
        'DC   '+__perf.draws+'/'+__perf.budget.draws+' (R:'+(__perf.reflDraws||0)+' M+S:'+mainD+')\n'+
        'TRIS '+triK+'K / 1000K\n'+
        'GRASS '+__perf.grassCount+'\n'+
        'SCALE '+__perf.scale.toFixed(2)+'  D:'+__drawScale.toFixed(2)+
        '  CLD:'+(window.__cloudTier||'?').toUpperCase()+
        (__perf.thermalActive?'\nTHERMAL ACTIVE (floor '+__perf.thermalFloor.toFixed(2)+', events '+__perf.thermalEvents+')':'');
      po.style.borderColor=__perf.draws<=__perf.budget.draws?'rgba(110,231,183,0.65)':'rgba(248,113,113,0.75)';
    }
    __perf.heapMB=(performance&&performance.memory)?
      +(performance.memory.usedJSHeapSize/1048576).toFixed(1):null;
    __perf.chunks=(typeof terrainChunks!=='undefined')?
      terrainChunks.length:0;
    if(!__perf.farSpritesAt||ts-__perf.farSpritesAt>15000){
      __perf.farSpritesAt=ts;
      collectFarSprites();
    }
    if((!IS_PHONE||__perf.showOverlay)&&ts-__perf.objectsAt>4000){
      __perf.objectsAt=ts;
      var vis=0,inst=0,meshN=0,pts=0,spr=0,casters=0;
      (function walk(o,parentVis){
        var v=parentVis&&o.visible;
        if(v){
          if(o.isInstancedMesh){vis++;inst++;}
          else if(o.isMesh){vis++;meshN++;}
          else if(o.isPoints){vis++;pts++;}
          else if(o.isSprite){vis++;spr++;}
          if((o.isMesh||o.isInstancedMesh)&&o.castShadow)casters++;
        }
        for(var ci=0;ci<o.children.length;ci++)
          walk(o.children[ci],v);
      })(scene,true);
      __perf.visibleObjects=vis;
      var byTop=IS_PHONE?[]:scene.children.map(function(child,idx){
        var n=0,nm=0,ni=0,ns=0,sample=[];
        if(child.visible)(function walk2(o,pv){
          var v=pv&&o.visible;
          if(v){
            if(o.isInstancedMesh){n++;ni++;}
            else if(o.isMesh){n++;nm++;
              if(sample.length<3&&o.material&&o.material.name)
                sample.push(o.material.name);}
            else if(o.isSprite||o.isPoints){n++;ns++;}
          }
          for(var ci2=0;ci2<o.children.length;ci2++)
            walk2(o.children[ci2],v);
        })(child,true);
        child.userData.__sample=sample.join('/');
        var sc=child.userData.streamCenter;
        child.userData.__diag=sc?(' c'+Math.round(sc.x)+','+
          Math.round(sc.z)+' r'+Math.round(child.userData.streamRadius||0)):' UNREG';
        child.userData.__topSplit='m'+nm+'/i'+ni+'/s'+ns;
        return{name:(child.name||('#'+idx))+'@'+Math.round(child.position.x)+','+Math.round(child.position.z)+' '+child.userData.__topSplit+(child.userData.__diag||'')+(child.userData.__sample?' ['+child.userData.__sample+']':''),n:n};
      }).filter(function(g){return g.n>25;})
        .sort(function(a,b){return b.n-a.n;}).slice(0,7);
      __perf.drawBreakdown={instanced:inst,mesh:meshN,points:pts,
        topGroups:byTop,
        sprites:spr,shadowCasters:casters,
        streamables:__streamables.length,
        streamablesHidden:__streamables.filter(function(c){
          return !c.visible;}).length,
        chunksVisible:(typeof __instChunks!=='undefined')?
          __instChunks.filter(function(m){return m.visible;}).length:0,
        chunksTotal:(typeof __instChunks!=='undefined')?
          __instChunks.length:0};
    }
    if(renderer.info.memory){
      __perf.geoCount=renderer.info.memory.geometries;
      __perf.texCount=renderer.info.memory.textures;
    }
    if((!IS_PHONE||__perf.texMB===0)&&ts-__perf.texAt>8000){
      __perf.texAt=ts;
      var est=estimateTextureMB();
      __perf.texMB=+est.mb.toFixed(1);
      __perf.texEstimateCount=est.count;
    }
    var pl=document.getElementById('perfLine');
    if(pl){
      var w=__perf.water;
      /* no fake smoothness: until real frame samples exist (after
         Play), fps/avg/p95/worst/spikes read n/a with the reason,
         never 60/16.7/0. Avg comes from the sampled ring itself
         (the EMA excludes software GL and pre-Play frames). */
      var measured=__frameRingN>20;
      var avgMs=0;
      if(measured){
        var ringSum=0;
        for(var ri2=0;ri2<__frameRingN;ri2++)ringSum+=__frameRing[ri2];
        avgMs=ringSum/__frameRingN;
        __perf.ms=+avgMs.toFixed(1);
        __perf.fps=Math.round(1000/avgMs);
      }
      var fBadge=document.getElementById('fpsBadge');
      if(fBadge&&window.__liveFpsOn){
        fBadge.textContent=measured?(__perf.fps+' FPS · '+avgMs.toFixed(0)+'ms'):'FPS …';
      }
      pl.textContent=(measured?__perf.fps+' fps · '+
        avgMs.toFixed(1)+' ms avg · p95 '+__perf.p95Ms+
        ' ms · worst '+__perf.worstMs+' ms · spikes '+
        __perf.spikes+' ('+__frameRingN+' frames sampled)':
        'fps n/a · avg n/a · p95 n/a · worst n/a · spikes n/a'+
        ' ('+(started?'sampling frames':'pre-Play, no frame sampling')+')')+
        ' · '+
        __perf.draws+'/'+__perf.budget.draws+' draws ('+
        (started?'in-game':'title/pre-Play')+', '+
        (__perf.draws<=__perf.budget.draws?'within budget':
          'OVER BUDGET')+', draw governor scale '+
        __drawScale.toFixed(2)+'; main+shadow+post '+
        (__perf.draws-(__perf.reflDraws||0))+
        ' + reflection '+(__perf.reflDraws||0)+
        (__perf.drawBreakdown?'; visible inst '+
          __perf.drawBreakdown.instanced+' mesh '+
          __perf.drawBreakdown.mesh+' pts '+
          __perf.drawBreakdown.points+' spr '+
          __perf.drawBreakdown.sprites+'; shadow casters '+
          __perf.drawBreakdown.shadowCasters+
          '; batched '+(window.__batchedMeshes||0)+' meshes into '+
          (window.__batchDraws||0)+' draws (pending '+
          (window.__batchPending||0)+'); merged '+
          (window.__mergedGroups||0)+' groups/'+
          (window.__mergedMeshes||0)+' meshes, stream pending '+
          (window.__streamablesPending||0)+'; car '+(window.__carDraws?window.__carDraws.before+'->'+window.__carDraws.after+' prims, interior '+window.__carDraws.interior:'procedural')+'; shadow pass '+(SOFTWARE_GL?'off (software GL)':'on, casters above, draws in main+shadow+post')+'; stream culled '+
          __perf.drawBreakdown.streamablesHidden+'/'+
          __perf.drawBreakdown.streamables+'; vegChunks '+
          __perf.drawBreakdown.chunksVisible+'/'+
          __perf.drawBreakdown.chunksTotal+'; top '+
          (__perf.drawBreakdown.topGroups||[]).map(function(g){
            return g.name+' '+g.n;}).join(', '):'')+') · '+
        (window.__wadeProfile?('wade cache '+
          window.__wadeProfile.cache+' dl '+
          (window.__wadeProfile.downloadMs==null?'n/a':
            (window.__wadeProfile.downloadMs/1000).toFixed(1)+'s')+
          ' parse '+
          (window.__wadeProfile.parseMs==null?'n/a':
            window.__wadeProfile.parseMs+'ms')+' ('+
          (window.__wadeProfile.parsePath||'?')+') verify '+
          (window.__wadeProfile.verifyMs==null?'n/a':
            window.__wadeProfile.verifyMs+'ms')+' upload '+
          (window.__wadeProfile.uploadMs==null?'n/a':
            window.__wadeProfile.uploadMs+'ms')+' · '):'')+
        (__perf.tris/1000000).toFixed(2)+'M tris · scale '+
        renderScale.toFixed(2)+' · render '+__perf.width+'×'+
        __perf.height+' of '+innerWidth+'×'+innerHeight+' css ('+
        (SOFTWARE_GL?'software-GL capture, not laptop':
          IS_DESKTOP?'laptop':'phone')+')'+
        ' · tex ~'+__perf.texMB+' MB ('+__perf.texCount+' tex/'+
        __perf.geoCount+' geo) · heap '+
        (__perf.heapMB==null?'n/a':__perf.heapMB+' MB')+
        ' · terrainChunks '+__perf.chunks+' · visible '+
        __perf.visibleObjects+' · '+__perf.quality+
        ' · cloud:'+(window.__cloudTier||'?')+
        ' · thermal:'+(__perf.thermalActive?'ACTIVE ('+__perf.thermalFloor.toFixed(2)+', events '+__perf.thermalEvents+')':'ok')+
        ' · audio '+
        __perf.audio+(w?(' · water '+w.effective+' sim '+
        w.simRes+'/'+w.simExtent+'m '+w.simMs+'ms draws~'+
        w.drawCalls+' splash '+w.activeSplash+'/'+w.particleBudget+
        ' hero '+(w.activeVolume||'spawn-lake')+
        ' actual '+Math.round((w.actualLiquidParticles||0)/1000)+
        'k liquid + '+
        Math.round((w.actualWhitewaterParticles||0)/1000)+
        'k whitewater · planned '+
        Math.round((w.plannedLiquidParticles||0)/1000)+'k+'+
        Math.round((w.plannedWhitewaterParticles||0)/1000)+
        'k ('+w.effective+' tier)'+
        (w.effective!=='med'?' · Medium tier planned '+
          Math.round((w.mediumPlannedLiquid||262144)/1000)+'k+'+
          Math.round((w.mediumPlannedWhitewater||65536)/1000)+'k':'')+
        ' · Nina spec target ('+w.effective+' tier) '+
        Math.round(w.targetLiquid/1000)+'k liquid+'+
        Math.round(w.targetWhitewater/1000)+'k whitewater · gpu '+
        (w.gpuMs==null?'n/a':w.gpuMs+'ms')+
        ' · '+(w.particleActive?w.fallbackLabel:
          'Surface water (compatibility), particle hero '+
          (w.particleState||'dormant')+
          (w.particleState==='deferred'?
            ' ('+(w.deferredReason||'pre-play')+
            '; seeds at spawn lake after Play)':'')+
          (w.particleState==='seeding'?
            ' '+Math.round((w.seedProgress||0)*100)+'%':'')))+
        (w.seedMaxSliceMs?' · seed max slice '+
          w.seedMaxSliceMs+'ms':''):'')+
        (typeof window.__forestDetail==='function'?
          ' · '+window.__forestDetail():'')+
        (typeof window.__minimapDetail==='function'?
          ' · minimap '+window.__minimapDetail():'');
    }
  }
}
function onResize(){
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
  if(composer)composer.setSize(innerWidth,innerHeight);
  if(gradePass)gradePass.uniforms.uTexel.value.set(1/innerWidth,1/innerHeight);
  if(window.__aetheriaFX)window.__aetheriaFX.resize();
}
window.addEventListener('resize',onResize);
/* seamless streaming: distant districts/actors stop rendering,
   no loading screens anywhere in the world */
var __streamables=[];
/* Draw governor: measured draws (main+shadow+post+reflection)
   over the 350 budget tighten streaming/chunk/sprite distances
   stepwise; headroom relaxes them. This is what holds the
   in-game Medium budget on the laptop, where shadow+bloom+
   reflection passes add to the main pass. */
var __drawScale=1;
window.__drawScale=1;
/* Static-group merging: procedural buildings/town/city/district
   groups carried 67-102 meshes each (2,007 visible meshes,
   895 submitted draws at title). Merge a static group's meshes
   by material (models.js mergeTemplate) so it draws in a
   handful of calls. Animated/live groups (NPCs, deer), groups
   with sprites/points/lights/instancing/transparent materials,
   and small groups are left exactly as built. */
function mergeStaticGroup(child,directOnly){
  if(child.userData.__merged||child.userData.streamLive||
     child.userData.noMerge)return;
  var utils=THREE.BufferGeometryUtils;
  if(!utils||!utils.mergeGeometries)return;
  /* eligible: opaque single-material static meshes. Sprites,
     points, lights, instanced chunks and transparent/alpha
     meshes inside the same group stay exactly as built (the
     old all-or-nothing merge was blocked by one such child in
     every big group: city, districts, town). */
  var meshes=[];
  var collect=function(o){
    if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh)return;
    if(Array.isArray(o.material)||!o.material)return;
    if(o.material.transparent||o.material.alphaTest>0)return;
    if(o.geometry&&o.geometry.morphAttributes&&
       Object.keys(o.geometry.morphAttributes).length)return;
    var node=o;
    while(node&&node!==child){
      if(/wheel|door|hood|interior|steer|suspension/i
         .test(node.name||''))return;
      node=node.parent;
    }
    meshes.push(o);
  };
  if(directOnly)child.children.forEach(collect);
  else child.traverse(collect);
  if(meshes.length<(child.userData.mergeMin||(directOnly?12:25)))return;
  try{
    child.updateMatrixWorld(true);
    var inv=new THREE.Matrix4().copy(child.matrixWorld).invert();
    var byMat=new Map(),order=[];
    meshes.forEach(function(o){
      var mat=o.material;
      if(!byMat.has(mat.uuid)){
        byMat.set(mat.uuid,{mat:mat,geos:[],cast:false,recv:false});
        order.push(mat.uuid);
      }
      var entry=byMat.get(mat.uuid);
      if(o.castShadow)entry.cast=true;
      if(o.receiveShadow)entry.recv=true;
      var geo=o.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4()
        .multiplyMatrices(inv,o.matrixWorld));
      Object.keys(geo.attributes).forEach(function(k){
        if(k!=='position'&&k!=='normal'&&k!=='uv'&&k!=='color')
          geo.deleteAttribute(k);
      });
      if(!geo.attributes.normal)geo.computeVertexNormals();
      if(!geo.attributes.uv){
        var n=geo.attributes.position.count;
        geo.setAttribute('uv',
          new THREE.BufferAttribute(new Float32Array(n*2),2));
      }
      entry.geos.push(geo);
    });
    var mergedMeshes=[];
    order.forEach(function(k){
      var entry=byMat.get(k);
      /* consistent attribute sets or mergeGeometries refuses */
      var common=null;
      entry.geos.forEach(function(g){
        var names=Object.keys(g.attributes);
        common=common?common.filter(function(nm){
          return names.indexOf(nm)>=0;}):names;
      });
      entry.geos.forEach(function(g){
        Object.keys(g.attributes).forEach(function(nm){
          if(common.indexOf(nm)<0)g.deleteAttribute(nm);
        });
      });
      var anyNonIndexed=entry.geos.some(function(g){return !g.index;});
      if(anyNonIndexed)entry.geos=entry.geos.map(function(g){
        return g.index?g.toNonIndexed():g;});
      var merged=entry.geos.length===1?entry.geos[0]
        :utils.mergeGeometries(entry.geos,false);
      if(!merged)throw new Error('merge failed');
      var mesh=new THREE.Mesh(merged,entry.mat);
      mesh.castShadow=entry.cast&&!SOFTWARE_GL;
      mesh.receiveShadow=entry.recv;
      mergedMeshes.push(mesh);
    });
    meshes.forEach(function(m){
      if(m.parent)m.parent.remove(m);
    });
    mergedMeshes.forEach(function(m){child.add(m);});
    child.userData.__merged=meshes.length;
    window.__mergedGroups=(window.__mergedGroups||0)+1;
    window.__mergedMeshes=(window.__mergedMeshes||0)+meshes.length;
  }catch(e){
    if(window.console)console.warn('static merge skipped',e&&e.message);
  }
}

/* GT car merge: each articulated pivot (root body, doors, hood,
   wheel suspension/steer/spin) keeps its motion, but its opaque
   trim prims (Carbon/TrimBlack/Chrome/Tire/...) bake their
   material colour into vertex colours and merge into ONE mesh.
   Paint (toolbar colour/dust), Glass, head/tail lights and the
   plate stay separate materials. 62 prims -> ~30 draws, and the
   interior (5 prims) only draws within 25 m / doors open /
   driving. Shadow casters: merged body + wheels only. */
var __carInterior=null;
window.__mergeCarGT=function(root){
  var utils=THREE.BufferGeometryUtils;
  if(!utils||!utils.mergeGeometries)return;
  var KEEP={Paint:1,Glass:1,HeadLight:1,TailLight:1,Plate:1,
    ScreenGlow:1,Chrome:1,RimDark:1,Caliper:1,MirrorGlass:1,ExhaustDark:1};
  var trimMat=new THREE.MeshStandardMaterial({vertexColors:true,
    metalness:0.55,roughness:0.42,envMapIntensity:1.25});
  trimMat.name='GTTrimMerged';
  var before=0,after=0;
  root.traverse(function(o){if(o.isMesh)before++;});
  function mergePivot(group){
    var bake=[],keep=[];
    group.children.slice().forEach(function(o){
      if(!o.isMesh||o.isInstancedMesh)return;
      var m=Array.isArray(o.material)?null:o.material;
      if(!m||KEEP[m.name]||m.transparent||m.map||
         (m.emissiveIntensity>0.6&&m.emissive&&
          m.emissive.getHex()!==0))keep.push(o);
      else bake.push(o);
    });
    if(bake.length<2)return;
    try{
      var geos=bake.map(function(o){
        o.updateMatrix();
        var geo=o.geometry.clone();
        geo.applyMatrix4(o.matrix);
        Object.keys(geo.attributes).forEach(function(k){
          if(k!=='position'&&k!=='normal'&&k!=='uv')
            geo.deleteAttribute(k);
        });
        if(!geo.attributes.normal)geo.computeVertexNormals();
        if(!geo.attributes.uv){
          var n0=geo.attributes.position.count;
          geo.setAttribute('uv',new THREE.BufferAttribute(
            new Float32Array(n0*2),2));
        }
        var n=geo.attributes.position.count;
        var col=new Float32Array(n*3),c=o.material.color;
        for(var i=0;i<n;i++){
          col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b;
        }
        geo.setAttribute('color',
          new THREE.BufferAttribute(col,3));
        return geo;
      });
      if(geos.some(function(g){return !g.index;}))
        geos=geos.map(function(g){
          return g.index?g.toNonIndexed():g;});
      var merged=utils.mergeGeometries(geos,false);
      if(!merged)return;
      var mesh=new THREE.Mesh(merged,trimMat);
      mesh.name='gtTrim';
      mesh.castShadow=!SOFTWARE_GL;
      mesh.receiveShadow=true;
      bake.forEach(function(o){group.remove(o);});
      group.add(mesh);
    }catch(e){
      if(window.console)console.warn('GT merge skipped',e&&e.message);
    }
  }
  var pivots=[];
  root.traverse(function(o){if(o.isGroup)pivots.push(o);});
  pivots.forEach(function(g){
    if(g.name==='interior'){__carInterior=g;g.visible=false;return;}
    mergePivot(g);
  });
  /* small trim never casts: only merged body/wheels + paint */
  root.traverse(function(o){
    if(o.isMesh){
      after++;
      if(o.material&&o.material.name!=='Paint'&&
         o.name!=='gtTrim')o.castShadow=false;
    }
  });
  window.__carDraws={before:before,after:after,
    interior:'lod25m'};
};


/* Live-group merge: deer/NPCs are articulated (legs, neck, head)
   so whole-group merging would freeze them, but each joint
   group carries many same-material meshes (a simple deer was
   83 draws: spots, strands, leg segments). Merge direct-child
   meshes by material inside every subgroup; joints keep moving. */
function mergeLiveGroup(root){
  var utils=THREE.BufferGeometryUtils;
  if(!utils||!utils.mergeGeometries)return;
  var groups=[];
  root.traverse(function(o){if(o.isGroup)groups.push(o);});
  groups.forEach(function(group){
    var byMat=new Map();
    group.children.slice().forEach(function(o){
      if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh)return;
      if(Array.isArray(o.material)||!o.material)return;
      if(o.material.transparent||o.material.alphaTest>0)return;
      if(o.material.emissive&&o.material.emissive.getHex()!==0&&
         o.material.emissiveIntensity>0.6)return;
      var k=o.material.map?o.material.uuid:'__vc';
      if(!byMat.has(k))byMat.set(k,[]);
      byMat.get(k).push(o);
    });
    byMat.forEach(function(meshes){
      if(meshes.length<2)return;
      try{
        var vc=meshes[0].material&&!meshes[0].material.map;
        var geos=meshes.map(function(o){
          o.updateMatrix();
          var geo=o.geometry.clone();
          geo.applyMatrix4(o.matrix);
          if(vc){
            var nn=geo.attributes.position.count;
            var col=new Float32Array(nn*3),cc=o.material.color;
            for(var ii=0;ii<nn;ii++){
              col[ii*3]=cc.r;col[ii*3+1]=cc.g;col[ii*3+2]=cc.b;
            }
            geo.setAttribute('color',
              new THREE.BufferAttribute(col,3));
          }
          Object.keys(geo.attributes).forEach(function(k){
            if(k!=='position'&&k!=='normal'&&k!=='uv'&&k!=='color')
              geo.deleteAttribute(k);
          });
          if(!geo.attributes.normal)geo.computeVertexNormals();
          if(!geo.attributes.uv){
            var n=geo.attributes.position.count;
            geo.setAttribute('uv',new THREE.BufferAttribute(
              new Float32Array(n*2),2));
          }
          return geo;
        });
        var common=null;
        geos.forEach(function(g){
          var names=Object.keys(g.attributes);
          common=common?common.filter(function(nm){
            return names.indexOf(nm)>=0;}):names;
        });
        geos.forEach(function(g){
          Object.keys(g.attributes).forEach(function(nm){
            if(common.indexOf(nm)<0)g.deleteAttribute(nm);
          });
        });
        if(geos.some(function(g){return !g.index;}))
          geos=geos.map(function(g){
            return g.index?g.toNonIndexed():g;});
        var merged=utils.mergeGeometries(geos,false);
        if(!merged)return;
        var mesh=new THREE.Mesh(merged,vc?
          mergeLiveGroup.vcMat||(mergeLiveGroup.vcMat=
            new THREE.MeshStandardMaterial({vertexColors:true,
              roughness:0.85,metalness:0})):meshes[0].material);
        mesh.castShadow=meshes.some(function(o){
          return o.castShadow;})&&!SOFTWARE_GL;
        mesh.receiveShadow=meshes.some(function(o){
          return o.receiveShadow;});
        meshes.forEach(function(o){group.remove(o);});
        group.add(mesh);
      }catch(e){}
    });
  });
}

function registerStreamable(child){
  if(!child||__streamables.indexOf(child)>=0)return;
  try{
    if(child.userData.streamLive)mergeLiveGroup(child);
    else{
      if((child.userData.__meshCount||0)>40)
        child.userData.mergeMin=4;
      mergeStaticGroup(child);
    }
    var bb=new THREE.Box3().setFromObject(child);
    if(bb.isEmpty())return;
    var center=child.userData.streamCenter||
      bb.getCenter(new THREE.Vector3());
    var radius=child.userData.streamRadius||
      bb.getSize(new THREE.Vector3()).length()/2;
    if(center.z>300)radius=60; /* car circuit island */
    if(radius<0.65)return;
    /* huge groups (neon-city, world-spanning dressing) were
       REJECTED here, so they never culled at title or in-game.
       Register them with a clamped radius; the edge cap in
       updateStreaming keeps the hide test honest. */
    if(radius>260)radius=260;
    child.userData.streamCenter=center;
    child.userData.streamRadius=radius;
    /* per-group view distance by size: the old flat 340 m +
       radius hid nothing in a 292 m-radius world, so every
       cabin, NPC and prop drew every frame (~1390 draws).
       Tiers tightened again for the 350-draw budget: small props
       110 m, buildings 165 m, districts 230 m. */
    if(!child.userData.streamDist)
      child.userData.streamDist=radius<7?110:radius<22?165:
        radius<60?230:300;
    /* shadow casters cached once: updateStreaming disables them
       past 95 m so the shadow pass stops re-drawing the town */
    var casters=[];
    child.traverse(function(o){
      if((o.isMesh||o.isInstancedMesh)&&o.castShadow)casters.push(o);
    });
    child.userData.casters=casters;
    __streamables.push(child);
  }catch(e){}
}
/* Initial registration is time-sliced (<=8 ms): Box3.setFromObject
   over every scene group synchronously in this module was a long
   main-thread block before Ready, worst on mobile/software GL.
   Groups simply stay visible until their slice registers them;
   updateStreaming culls from then on. */
(function registerStreamables(){
  var exempt=[portalGroup,jumpPlane,chuteGroup,carGroup,horse.g,
    player.root,cityChar.root];
  if(typeof bossGroup!=='undefined'&&bossGroup)exempt.push(bossGroup);
  var _tc=scene.getObjectByName('terrainChunks'),_wc=scene.getObjectByName('waterChunks');
  if(_tc)exempt.push(_tc);
  if(_wc)exempt.push(_wc);
  /* exempt from streaming, not from merging: car body panels are
     direct children (wheels/flames live in pivot groups and stay
     articulated); portal/plane/chute merge eligible meshes only */
  /* buildings.js mergeStatic is the proven merger (city/town);
     car wheels/flames stay articulated via exclusion */
  if(typeof mergeStatic==='function'){
    mergeStatic(carGroup,function(o){
      var n=o;
      while(n&&n!==carGroup){
        if(n===carFlames[0]||n===carFlames[1])return true;
        n=n.parent;
      }
      return carWheels.some(function(w){
        var m=o;while(m){if(m===w)return true;m=m.parent;}
        return false;
      });
    });
    mergeStatic(portalGroup);
    mergeStatic(jumpPlane);
    mergeStatic(chuteGroup);
  }
  var queue=scene.children.filter(function(child){
    return child.isGroup&&exempt.indexOf(child)<0;
  });
  /* biggest draw floods merge/cull first, so title frames get
     cheaper as registration proceeds instead of last */
  queue.forEach(function(child){
    var n=0;
    child.traverse(function(o){if(o.isMesh)n++;});
    child.userData.__meshCount=n;
  });
  queue.sort(function(a,b){
    return b.userData.__meshCount-a.userData.__meshCount;
  });
  window.__streamablesPending=queue.length;
  var t0=performance.now();
  (function slice(){
    var budgetEnd=performance.now()+(started?5:24);
    var processed=0;
    while(queue.length){
      registerStreamable(queue.shift());
      processed++;
      if(processed>=(started?2:6)&&performance.now()>budgetEnd)break;
    }
    window.__streamablesPending=queue.length;
    if(queue.length){setTimeout(slice,started?16:0);return;}
    window.__streamablesMs=Math.round(performance.now()-t0);
    updateStreaming();
    batchStaticScene(exempt);
  })();
})();

/* Global static batching: the remaining draw flood was ~1,700
   visible meshes spread over hundreds of small static groups
   (props, fences, stalls, camp, town dressing) — per-group
   merging cannot fix groups of 3-20 meshes. Batch eligible
   opaque static meshes by material x 160 m spatial cell into
   single draws (frustum + shadow culling still per cell).
   Excluded: exempt/live actors, boss, car, portal/plane/chute,
   small groups containing sprites/points (nuggets, campfire,
   boat — they animate/hide as groups), transparent/alpha
   materials, instanced chunks. */
function batchStaticScene(exempt){
  var utils=THREE.BufferGeometryUtils;
  if(!utils||!utils.mergeGeometries)return;
  scene.updateMatrixWorld(true);
  var cells=new Map(),order=[],batched=0;
  var wp=new THREE.Vector3();
  scene.children.slice().forEach(function(top){
    if(exempt.indexOf(top)>=0||top.userData.streamLive||
       top.userData.noMerge||top.name==='terrainChunks'||
       top.name==='waterChunks'||/^outer_/.test(top.name||''))return;
    if(typeof bossGroup!=='undefined'&&top===bossGroup)return;
    var meshCount=0,hasSprite=false;
    top.traverse(function(o){
      if(o.isMesh)meshCount++;
      if(o.isSprite||o.isPoints)hasSprite=true;
    });
    if(hasSprite&&meshCount<25)return;
    top.traverse(function(o){
      if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh)return;
      if(Array.isArray(o.material)||!o.material)return;
      if(o.material.transparent||o.material.alphaTest>0)return;
      if(o.geometry&&o.geometry.morphAttributes&&
         Object.keys(o.geometry.morphAttributes).length)return;
      /* live/animated subtrees inside a static group */
      var node=o,blocked=false;
      while(node&&node!==top){
        if(node.userData&&(node.userData.streamLive||
           node.userData.noMerge)){blocked=true;break;}
        node=node.parent;
      }
      if(blocked)return;
      o.getWorldPosition(wp);
      var key=Math.floor(wp.x/240)+','+Math.floor(wp.z/240)+
        '|'+o.material.uuid;
      if(!cells.has(key)){
        cells.set(key,{mat:o.material,items:[],cast:false,recv:false});
        order.push(key);
      }
      var entry=cells.get(key);
      entry.items.push(o);
      if(o.castShadow)entry.cast=true;
      if(o.receiveShadow)entry.recv=true;
    });
  });
  var batchGroup=new THREE.Group();
  batchGroup.name='staticBatch';
  scene.add(batchGroup);
  var idx=0;
  (function slice(){
    var budgetEnd=performance.now()+(started?4:12);
    while(idx<order.length){
      var entry=cells.get(order[idx++]);
      if(entry.items.length>=2){
        try{
          var geos=entry.items.map(function(o){
            var geo=o.geometry.clone();
            geo.applyMatrix4(o.matrixWorld);
            Object.keys(geo.attributes).forEach(function(k){
              if(k!=='position'&&k!=='normal'&&k!=='uv'&&k!=='color')
                geo.deleteAttribute(k);
            });
            if(!geo.attributes.normal)geo.computeVertexNormals();
            if(!geo.attributes.uv){
              var n=geo.attributes.position.count;
              geo.setAttribute('uv',new THREE.BufferAttribute(
                new Float32Array(n*2),2));
            }
            return geo;
          });
          var common=null;
          geos.forEach(function(g){
            var names=Object.keys(g.attributes);
            common=common?common.filter(function(nm){
              return names.indexOf(nm)>=0;}):names;
          });
          geos.forEach(function(g){
            Object.keys(g.attributes).forEach(function(nm){
              if(common.indexOf(nm)<0)g.deleteAttribute(nm);
            });
          });
          if(geos.some(function(g){return !g.index;}))
            geos=geos.map(function(g){
              return g.index?g.toNonIndexed():g;});
          var merged=utils.mergeGeometries(geos,false);
          if(merged){
            var mesh=new THREE.Mesh(merged,entry.mat);
            mesh.castShadow=entry.cast&&!SOFTWARE_GL;
            mesh.receiveShadow=entry.recv;
            batchGroup.add(mesh);
            /* batch cells were UNREG: 47 draws at title with only
               frustum culling. Stream-cull them by cell centre. */
            merged.computeBoundingSphere();
            var bs=merged.boundingSphere;
            if(bs){
              mesh.userData.streamCenter=bs.center.clone();
              mesh.userData.streamRadius=Math.min(bs.radius,60);
              mesh.userData.streamDist=175;
              mesh.userData.casters=mesh.castShadow?[mesh]:[];
              __streamables.push(mesh);
            }
            entry.items.forEach(function(o){
              if(o.parent)o.parent.remove(o);
              batched++;
            });
          }
        }catch(e){
          if(window.console)console.warn('static batch skipped',
            e&&e.message);
        }
      }
      if(performance.now()>budgetEnd)break;
    }
    window.__batchedMeshes=batched;
    window.__batchPending=order.length-idx;
    if(idx<order.length){setTimeout(slice,started?16:0);return;}
    window.__batchDraws=batchGroup.children.length;
    collectFarSprites();
  })();
}
/* glow/lantern sprites: 142 sprite draws at title. Cache the
   small low ones and distance-cull them in updateStreaming;
   sky sprites (clouds/sun, high or huge) always draw. */
var __farSprites=[];
function collectFarSprites(){
  __farSprites=[];
  var wp=new THREE.Vector3();
  scene.traverse(function(o){
    if(!o.isSprite)return;
    o.getWorldPosition(wp);
    if(wp.y>32||o.scale.x>38)return;
    __farSprites.push({o:o,x:wp.x,z:wp.z});
  });
  window.__farSpriteCount=__farSprites.length;
}
window.__registerStreamable=registerStreamable;
function updateStreaming(){
  if(window.__pendingStreamables&&window.__pendingStreamables.length){
    /* a few per streaming tick: Box3 over a fresh building group
       must not become a frame hitch when models stream in */
    window.__pendingStreamables.splice(0,4)
      .forEach(registerStreamable);
  }
  var cx=camera.position.x,cz=camera.position.z;
  var _stFwd=updateStreaming._fwd||(updateStreaming._fwd=new THREE.Vector3());
  camera.getWorldDirection(_stFwd);
  var _sfx=_stFwd.x,_sfz=_stFwd.z,_sfl=Math.hypot(_sfx,_sfz)||1;
  _sfx/=_sfl;_sfz/=_sfl;
  /* Genshin/Where Winds Meet style forward velocity prediction:
     when blasting down roads in the car, pre-stream objects ahead along
     velocity and cull behind-the-car geometry tightly to hold <= 200 DC. */
  var _isDriving=typeof driving!=='undefined'&&driving;
  var _spd=(typeof P!=='undefined'&&P.speedNow)||0;
  var _fast=_isDriving&&_spd>10;
  var _lead=_fast?Math.min(28,_spd*0.72):0;
  var _px=_isDriving&&P.vel?P.vel.x:0,_pz=_isDriving&&P.vel?P.vel.z:0;
  var _pl=Math.hypot(_px,_pz)||1;
  var lx=cx+(_lead>0?(_px/_pl)*_lead:0);
  var lz=cz+(_lead>0?(_pz/_pl)*_lead:0);
  var _spdScale=_fast?clamp(1.0-(_spd-10)*0.0085,0.74,1.0):1.0;
  var _effScale=__drawScale*_spdScale;
  /* Cap shadow-caster toggles per tick so driving into town never hitches */
  var castBudget=!started?16:(_fast?2:3);
  for(var i=0;i<__streamables.length;i++){
    var child=__streamables[i];
    var c=child.userData.streamCenter;
    if(child.userData.streamLive){c.x=child.position.x;c.z=child.position.z;}
    var dxS=c.x-lx,dzS=c.z-lz,d=Math.hypot(dxS,dzS);
    var dCam=Math.hypot(c.x-cx,c.z-cz);
    var dotS=dCam>1?((c.x-cx)*_sfx+(c.z-cz)*_sfz)/dCam:1;
    var limit=(child.userData.streamDist||300)*_effScale;
    if(SOFTWARE_GL)limit=Math.min(limit,150);
    if(!started)limit=Math.min(limit,IS_DESKTOP?72:64);
    var edge=limit+Math.min(child.userData.streamRadius,30);
    var coneMin=_fast?-0.10:-0.22;
    var keepNear=_fast?32:48;
    var inCone=IS_DESKTOP||dCam-child.userData.streamRadius<keepNear||dotS>coneMin;
    child.visible=inCone&&(child.visible?d<edge+14:d<edge);
    /* shadow pass budget: tighter caster radius when driving fast */
    var casters=child.userData.casters;
    if(casters&&casters.length){
      var shLim=(_fast?38:52)*_effScale;
      var cast=child.visible&&dCam-child.userData.streamRadius<shLim;
      if(child.userData.casting!==cast&&castBudget>0){
        castBudget--;
        child.userData.casting=cast;
        for(var ci=0;ci<casters.length;ci++)
          casters[ci].castShadow=cast;
      }
    }
  }
  /* GT interior: only near / doors open / driving */
  if(__carInterior){
    var carD=Math.hypot(cx-carGroup.position.x,
      cz-carGroup.position.z);
    __carInterior.visible=started&&(carD<25||
      window.__carDoorsOpen||driving);
  }
  for(var si=0;si<__farSprites.length;si++){
    var sp=__farSprites[si];
    var sd=Math.hypot(cx-sp.x,cz-sp.z);
    var sLim=(started?(_fast?44:58):34)*_effScale;
    var svis=sp.o.visible?sd<sLim+10:sd<sLim;
    if(sp.o.visible!==svis)sp.o.visible=svis;
  }
  /* instanced chunks: distance + view-cone culling & cast-shadow distance */
  if(typeof __instChunks!=='undefined'){
    var px=P.pos.x,pz=P.pos.z;
    for(var j=0;j<__instChunks.length;j++){
      var m=__instChunks[j],ch=m.userData.chunk;
      if(!ch)continue;
      if(ch.maxDist){
        var dcx=ch.x-lx,dcz=ch.z-lz,dcRaw=Math.hypot(ch.x-cx,ch.z-cz);
        var dc=Math.hypot(dcx,dcz)-ch.r*0.35;
        var dotC=dcRaw>1?((ch.x-cx)*_sfx+(ch.z-cz)*_sfz)/dcRaw:1;
        var lim=started?ch.maxDist*_effScale:Math.min(ch.maxDist,84);
        var inConeC=IS_DESKTOP||dcRaw-ch.r<(_fast?30:44)||dotC>(_fast?-0.12:-0.25);
        var vis=inConeC&&(m.visible?dc<lim+12:dc<lim);
        if(m.visible!==vis)m.visible=vis;
        if(!vis)continue;
      }
      if(ch.shadow&&castBudget>0){
        var dp=Math.hypot(px-ch.x,pz-ch.z)-ch.r;
        var cast=dp<ch.castDist*_effScale;
        if(m.castShadow!==cast){castBudget--;m.castShadow=cast;}
      }
    }
  }
}
if(SOFTWARE_GL){
  setGrass(0.15);
  renderTier.mist=false;
  /* software rasterizer: fewer fragments beats a prettier title
     that blocks the main thread for seconds per frame */
  renderer.setPixelRatio(0.22);
  scene.traverse(function(o){
    if(o.isInstancedMesh&&o.count>90){
      o.castShadow=false;
      if(o.count>400&&o.name!=='offroad-grass-carpet')o.count=Math.floor(o.count*0.35);
    }
  });
  var spriteIdx=0;
  scene.traverse(function(o){
    if(o.isSprite&&o.scale.x>38&&o!==sunGlare&&o!==sunCore){
      spriteIdx++;if(spriteIdx%2===0)o.visible=false;
    }
  });
}

/* ---------- placement validation ----------
   Systematic audit of the built world: floating/sunk buildings,
   trees on roads/river/water/steep slopes, trunk spacing, road
   bench flatness, city towers vs streets, colliders in water or
   on the road, nugget/landmark grounding, spawn grounding.
   Runs once after async model loading; report is on
   window.__placementReport and in the console. */
function runPlacementAudit(){
  var checks=[];
  function check(name,fail,total,detail){
    checks.push({name:name,fail:fail,total:total,detail:detail||''});
  }
  /* buildings: skirt bottom must reach the lowest corner,
     highest corner must not bury the floor */
  var bFail=0,bTotal=0,bWorst='';
  boxes.forEach(function(b){
    if(b.y===undefined)return;
    bTotal++;
    var fh=(typeof footprintHeights==='function')
      ?footprintHeights(b.x,b.z,b.hw,b.hd,b.rot||0)
      :{min:heightAt(b.x,b.z),max:heightAt(b.x,b.z)};
    var skirtBottom=b.y-(b.skirt||0);
    if(skirtBottom>fh.min+0.08||fh.max>b.y+0.4){
      bFail++;
      if(!bWorst)bWorst='at '+Math.round(b.x)+','+Math.round(b.z)+
        ' corners '+fh.min.toFixed(2)+'..'+fh.max.toFixed(2)+
        ' floor '+b.y.toFixed(2);
    }
  });
  check('buildings grounded (no float / no buried floor)',bFail,bTotal,bWorst);
  /* trees */
  var tRoad=0,tRiver=0,tWater=0,tSlope=0;
  treePts.forEach(function(t){
    if(pathDist(t.x,t.z)<3.2)tRoad++;
    if(Math.abs(t.x-riverX(t.z))<6)tRiver++;
    if(heightAt(t.x,t.z)<0.35)tWater++;
    if(typeof slopeAt==='function'&&slopeAt(t.x,t.z)>0.95)tSlope++;
  });
  check('trees clear of road',tRoad,treePts.length);
  check('trees clear of river channel',tRiver,treePts.length);
  check('trees out of water',tWater,treePts.length);
  check('trees off cliffs (slope<=0.95)',tSlope,treePts.length);
  var grid={},spacingFail=0;
  treePts.forEach(function(t){
    var cx=Math.floor(t.x/3),cz=Math.floor(t.z/3);
    for(var ix=cx-1;ix<=cx+1;ix++)for(var iz=cz-1;iz<=cz+1;iz++){
      var cell=grid[ix+','+iz];
      if(cell)cell.forEach(function(o){
        if(Math.hypot(o.x-t.x,o.z-t.z)<2.4)spacingFail++;
      });
    }
    var k=cx+','+cz;(grid[k]||(grid[k]=[])).push(t);
  });
  check('tree trunk spacing >=2.4m',spacingFail,treePts.length);
  /* road bench: centre vs edges, bridge clearance */
  var rFail=0,rTotal=0;
  for(var si=0;si<PATH.length-1;si++){
    var ax=PATH[si][0],az=PATH[si][1],bx=PATH[si+1][0],bz=PATH[si+1][1];
    var segLen=Math.hypot(bx-ax,bz-az),steps=Math.max(1,Math.floor(segLen/4));
    for(var st=0;st<=steps;st++){
      var tt=st/steps,x=lerp(ax,bx,tt),z=lerp(az,bz,tt);
      if(Math.abs(x-riverX(0))<18&&Math.abs(z)<6)continue; /* bridge */
      var nx=-(bz-az)/segLen,nz=(bx-ax)/segLen;
      var hc=heightAt(x,z);
      var he=Math.max(Math.abs(heightAt(x+nx*2.75,z+nz*2.75)-hc),
        Math.abs(heightAt(x-nx*2.75,z-nz*2.75)-hc));
      rTotal++;if(he>0.6)rFail++;
    }
  }
  check('road bench flat across width (<=0.6m)',rFail,rTotal);
  var deckClear=bridgeDeckY(riverX(0))-(-0.22);
  check('bridge deck above water',deckClear>1.5?0:1,1,
    'clearance '+deckClear.toFixed(2)+'m');
  /* city towers vs streets + plateau */
  var cFail=0,cTotal=0;
  boxes.forEach(function(b){
    if(!b.city)return;
    cTotal++;
    [105,145,185].forEach(function(ax){
      if(Math.abs(b.x-ax)<b.hw+5.5)cFail++;});
    [55,95,135].forEach(function(sz){
      if(Math.abs(b.z-sz)<b.hd+5.5)cFail++;});
    if(b.x-b.hw<79||b.x+b.hw>219||b.z-b.hd<33||b.z+b.hd>169)cFail++;
  });
  check('city towers clear of streets/plateau edge',cFail,cTotal);
  /* colliders in water / on road (bridge rails excluded) */
  var colWater=0,colRoad=0;
  colliders.forEach(function(c){
    var onBridge=Math.abs(c.z)<3&&Math.abs(c.x-riverX(0))<18;
    if(onBridge)return;
    if(heightAt(c.x,c.z)<-0.35)colWater++;
    if(pathDist(c.x,c.z)<1.1)colRoad++;
  });
  check('colliders out of water',colWater,colliders.length);
  check('colliders off road centre',colRoad,colliders.length);
  /* nuggets + landmarks grounded */
  var nFail=0;
  nuggets.forEach(function(n){
    if(Math.abs(n.y-(groundAt(n.x,n.z)+0.9))>1.6)nFail++;
  });
  check('nuggets at reachable height',nFail,nuggets.length);
  /* blue-ground audit: no biome that paints dry land may be
     blue-dominant, and no dry cell may sit below water level
     outside the river/lake/pool (the "blue slope" class of bug) */
  var dryBelow=0,dryTotal=0;
  for(var gz=-240;gz<=240;gz+=4)for(var gx=-240;gx<=240;gx+=4){
    dryTotal++;
    if(heightAt(gx,gz)<-0.18&&Math.abs(gx-riverX(gz))>14&&
       (typeof lakeDist!=='function'||lakeDist(gx,gz)>34)&&
       Math.hypot(gx-62,gz-14)>12)dryBelow++;
  }
  check('no below-water land outside river/lake/pool',dryBelow,dryTotal);
  /* walk route spawn -> town -> lake: grounded, no cliff steps */
  var route=[[0,58],[-14,34],[-30,8],[-40,-14],[-20,80],[-37,103],[-44,106]];
  var rStep=0,rN=0;
  for(var ri=0;ri<route.length-1;ri++){
    var rax=route[ri][0],raz=route[ri][1],rbx=route[ri+1][0],rbz=route[ri+1][1];
    var rLen=Math.hypot(rbx-rax,rbz-raz),rSteps=Math.ceil(rLen/2);
    for(var rs=1;rs<=rSteps;rs++){
      var rx2=lerp(rax,rbx,rs/rSteps),rz2=lerp(raz,rbz,rs/rSteps);
      var rpx=lerp(rax,rbx,(rs-1)/rSteps),rpz=lerp(raz,rbz,(rs-1)/rSteps);
      rN++;
      if(Math.abs(heightAt(rx2,rz2)-heightAt(rpx,rpz))>1.9)rStep++;
    }
  }
  check('spawn/town/lake route has no cliff steps',rStep,rN);
  /* map/world separation checks: the minimap and terrain chunks
     must be built from the same land grids as collision */
  if(window.__mapReport)
    check('map validation (land.js: river/lake/road carved)',
      window.__mapReport.totalFails,window.__mapReport.checks.length);
  if(typeof terrainChunks!=='undefined'){
    var tcs=window.__terrainChunkSize||160;
    var pcx=Math.floor(P.pos.x/tcs),pcz=Math.floor(P.pos.z/tcs);
    var nearBad=0,nearN=0;
    terrainChunks.forEach(function(m){
      if(Math.abs(m.userData.cx-pcx)<=1&&Math.abs(m.userData.cz-pcz)<=1){
        nearN++;if(m.userData.lod!==0)nearBad++;
      }
    });
    check('terrain full detail around player (mesh == collision)',
      nearBad,nearN);
    check('big world streamed terrain chunks exist',
      terrainChunks.length>4?0:1,1,
      terrainChunks.length+' chunks, world '+
      ((window.WORLD_EXTENT||0)*2)+'m, playable radius '+
      (window.PLAY_RADIUS||0)+'m');
    check('outer districts registered',
      (window.DISTRICTS&&window.DISTRICTS.length===8)?0:1,1,
      window.DISTRICTS?window.DISTRICTS.map(function(d){return d.name;})
        .join(', '):'none');
  }
  if(typeof window.__minimapBaseReady==='function'){
    /* base generation is deferred past Play (idle slices): before
       Play the honest state is 'placeholder', after Play a base
       must exist or be building */
    var mmDetail=typeof window.__minimapDetail==='function'?
      window.__minimapDetail():'unknown';
    check('minimap base from land grids (deferred past Play)',
      (!started&&mmDetail==='placeholder')||
      window.__minimapBaseReady()?0:1,1,'detail '+mmDetail);
  }
  /* authored map design: path continuity, village lots, forest
     spacing/clearance (mapdesign.js) */
  if(window.runMapDesignAudit){
    var design=window.runMapDesignAudit();
    design.checks.forEach(function(c){
      check('map design: '+c.name,c.fail,c.total,c.detail);});
  }
  var fails=checks.reduce(function(a,c){return a+c.fail;},0);
  var report={checks:checks,totalFails:fails,
    trees:treePts.length,colliders:colliders.length,
    boxes:boxes.length,at:new Date().toISOString()};
  window.__placementReport=report;
  if(window.console){
    console.info('Aetheria placement audit: '+fails+' failures');
    checks.forEach(function(c){
      console.info('  '+(c.fail?'FAIL':'ok  ')+' '+c.name+': '+
        c.fail+'/'+c.total+(c.detail?' ('+c.detail+')':''));
    });
  }
  return report;
}
window.runPlacementAudit=runPlacementAudit;

resetGame(true);
player.root.position.copy(P.pos);
player.root.rotation.y=P.facing;
camera.position.set(P.pos.x+7,P.pos.y+3.2,P.pos.z+8);
updateSun();
drawMinimap();
if(window.__wadeLoadFailed){
  /* fallback Play, never Try-again dead-end */
  if(window.__releasePlayFallback)
    window.__releasePlayFallback('wade failed before animation');
  __enterBtn.disabled=false;
  __enterBtn.textContent='Play';
}else if(window.__heroesPending){
  __enterBtn.disabled=true;
  __enterBtn.textContent='Play';
}else{__enterBtn.disabled=false;__enterBtn.textContent='Play';}
window.__togglePerfOverlay=function(){
  __perf.showOverlay=!__perf.showOverlay;
  var el=document.getElementById('perfOverlay');
  if(el)el.hidden=!__perf.showOverlay;
  return __perf.showOverlay;
};
window.addEventListener('keydown',function(ev){
  if(ev.key==='F3'){ev.preventDefault();window.__togglePerfOverlay();}
});
(function(){
  var plEl=document.getElementById('perfLine');
  if(plEl){
    plEl.style.cursor='pointer';
    plEl.addEventListener('click',function(){window.__togglePerfOverlay();});
  }
})();
requestAnimationFrame(frame);
