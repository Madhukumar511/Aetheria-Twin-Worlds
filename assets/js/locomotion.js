/* AETHERIA — Twin Worlds · assets/js/locomotion.js
   Grounded locomotion: the walk/run cycle is driven by DISTANCE
   TRAVELLED, not time, and each foot is placed by 2-bone IK on a
   trajectory whose stance phase moves backward at exactly ground
   speed — so a planted foot does not skate, at any speed, while
   accelerating, or while turning. Stride length, cadence, stance
   fraction, clearance, pelvis bob/sway/roll, shoulder-girdle
   counter-rotation, arm swing and ankle heel-to-toe roll all blend
   continuously with speed (idle -> walk -> jog -> sprint).

   Honest limit: Wade is an unrigged single-mesh image-to-3D model;
   these joint angles drive the GPU vertex-deformation rig in
   deform.js (soft anatomical bend weights), not a true skeleton
   with skin weights, and there is no motion-capture data. Nova
   (jointed GLB) and the sculpted fallback use the same angles on
   real joint nodes. Verified numerically: mid-stance foot speed
   vs ground speed (see tools note in summary) — near zero at
   walk/jog/sprint, vs 0.7-3.7 m/s of skating in the old sine-swing
   cycle whose stride length was fixed regardless of speed. */

/*PURE-BEGIN*/
/* Gait parameters from ground speed (m/s). Leg: hip height 0.98,
   thigh 0.44, shin 0.44, ankle rest height ~0.10. */
function gaitParams(speed,out){
  /* Long stride, low cadence — the anti-penguin numbers. The old
     tuning (walk speed 4.25 m/s, step 1.42 m) forced ~3 short
     steps/sec with the pelvis rocking side to side: a waddle.
     Now walk 3.1 m/s takes 1.27 m steps at 2.4 steps/sec and
     sprint 6.7 m/s takes 2.2 m steps at 3.0/sec, while foot
     travel relative to the pelvis stays inside what the leg can
     actually reach (~1.25 m), so IK never clamps mid-stride. */
  var stepLen=clamp(0.46+0.26*speed,0.48,2.3);            /* m per step */
  var stance=clamp(0.64-0.04*speed-0.002*speed*speed,0.24,0.62);
  var travel=stance*2*stepLen;                            /* foot travel rel. pelvis in stance */
  var frontFrac=lerp(0.38,0.42,sstep(2,6.7,speed));
  out=out||{};
  out.stepLen=stepLen;out.stance=stance;out.travel=travel;
  out.Afront=travel*frontFrac;out.Aback=travel*(1-frontFrac);
  out.clearance=lerp(0.1,0.46,sstep(2.0,6.7,speed));
  out.crouch=lerp(0.012,0.06,sstep(0.8,6.7,speed));
  out.bobAmp=lerp(0.011,0.028,sstep(0.8,6.7,speed));
  out.flight=sstep(2.6,5.2,speed);
  out.cycleLen=2*stepLen;
  return out;
}
/* cosine-interpolated keyframe curve, u wraps in [0,1) */
function keyCurve(keys,u){
  u=((u%1)+1)%1;
  for(var i=0;i<keys.length;i++){
    var a=keys[i],b=keys[(i+1)%keys.length];
    var bu=b[0];if(bu<=a[0])bu+=1;
    var uu=u;if(uu<a[0])uu+=1;
    if(uu>=a[0]&&uu<=bu){
      var t=(uu-a[0])/Math.max(1e-6,bu-a[0]);
      return lerp(a[1],b[1],0.5-0.5*Math.cos(t*Math.PI));
    }
  }
  return keys[0][1];
}
/* Foot trajectory for one foot. u: cycle phase, 0 = heel strike.
   x forward rel. pelvis, y ankle height, ankle pitch (+ = toe down).
   Stance x is LINEAR in u and u advances with distance travelled,
   which is exactly the no-skate condition. */
function footTarget(u,p,speed,out){
  u=((u%1)+1)%1;
  var fs=p.stance;
  var toeY=lerp(0.24,0.34,sstep(1.5,6,speed));
  if(u<fs){
    var s=u/fs;
    var push=lerp(0.5,0.85,sstep(2,6.7,speed));
    out=out||{};
    out.x=lerp(p.Afront,-p.Aback,s);
    out.y=keyCurve([[0,0.12],[0.14,0.095],[0.5,0.092],[0.72,0.165],[0.88,0.235],[1,toeY]],s);
    out.ankle=keyCurve([[0,-0.32],[0.16,0.02],[0.5,0.1],[0.78,0.32],[1,push]],s);
    out.stance=true;out.load=Math.sin(Math.PI*Math.pow(s,0.85));out.s=s;
    return out;
  }
  var sw=(u-fs)/(1-fs);
  var pk=Math.max(p.clearance,toeY+0.04);
  out=out||{};
  /* cycloid swing: foot velocity matches ground at strike */
  out.x=lerp(-p.Aback,p.Afront,sw-Math.sin(2*Math.PI*sw)/(2*Math.PI));
  /* knee lifts through mid-swing (peak at 0.3), foot dorsiflexed,
     then extends down to the strike — not a straight-leg shuffle */
  out.y=keyCurve([[0,toeY],[0.3,pk],[0.62,Math.max(p.clearance*0.88,0.14)],
    [0.86,0.15],[1,0.12]],sw);
  out.ankle=keyCurve([[0,0.55],[0.18,-0.05],[0.55,-0.18],[0.85,-0.3],[1,-0.32]],sw);
  out.stance=false;out.load=0;out.s=sw;
  return out;
}
/* 2-bone IK, sagittal plane. hip.rotation.x>0 = leg back,
   knee.rotation.x>0 = shin back (bend). */
function legIK(x,y,hipY,out){
  var L1=0.48,L2=0.48; /* Wade is tall: 0.44+0.44 clamped every stride */
  var dx=x,dy=hipY-y,d=Math.hypot(dx,dy),maxD=L1+L2-0.004,clamped=0;
  if(d>maxD){clamped=d-maxD;dx*=maxD/d;dy*=maxD/d;d=maxD;}
  if(d<0.12)d=0.12;
  var cosK=clamp((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1);
  var kneeBend=Math.PI-Math.acos(cosK);
  var angToFoot=Math.atan2(dx,dy);
  var cosA=clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1);
  var thighAng=angToFoot+Math.acos(cosA);   /* knee forward of hip-ankle line */
  out=out||{};out.hip=-thighAng;out.knee=kneeBend;out.clamped=clamped;
  return out;
}
function legFK(hip,knee,hipY){
  var thighAng=-hip,shinAng=thighAng-knee;
  var kx=Math.sin(thighAng)*0.48,ky=hipY-Math.cos(thighAng)*0.48;
  return{x:kx+Math.sin(shinAng)*0.48,y:ky-Math.cos(shinAng)*0.48};
}
/* pelvis height over the cycle: lowest at double support (walk),
   shifting to mid-stance compression + flight rise (run) */
function pelvisYAt(u,p){
  var shift=0.10*p.flight;
  var bob=-p.bobAmp*(0.5+0.5*Math.cos(4*Math.PI*(u-shift)));
  var flightLift=p.flight*0.035*
    Math.pow(Math.max(0,Math.sin(4*Math.PI*u-0.6)),1.5);
  return 0.95-p.crouch+bob+flightLift; /* slight athletic crouch: knees stay bent, never locked stilts */
}
/* Horse leg trajectory: same planting principle, longer leg.
   Returns hip/knee/fet angles; hind legs bend the other way. */
function horseLegPose(u,speed,hind,out){
  var stance=clamp(0.62-0.03*speed,0.18,0.6);
  var cycleLen=clamp(0.95+0.32*speed,1.25,6.2);
  var travel=stance*cycleLen;
  var Afront=travel*0.42,Aback=travel*0.58;
  u=((u%1)+1)%1;
  var x,y,ankle;
  if(u<stance){
    var s=u/stance;
    x=lerp(Afront,-Aback,s);
    y=keyCurve([[0,0.17],[0.2,0.11],[0.6,0.1],[0.85,0.2],[1,0.37]],s);
    ankle=keyCurve([[0,-0.25],[0.3,0.05],[0.8,0.3],[1,0.62]],s);
  }else{
    var sw=(u-stance)/(1-stance);
    var clear=lerp(0.3,0.85,sstep(2,15,speed));
    x=lerp(-Aback,Afront,sw-Math.sin(2*Math.PI*sw)/(2*Math.PI));
    y=keyCurve([[0,0.37],[0.2,clear],[0.6,clear*0.85],[0.88,0.22],[1,0.17]],sw);
    ankle=keyCurve([[0,0.6],[0.25,-0.1],[0.7,-0.2],[1,-0.25]],sw);
  }
  /* 2-bone IK: hip height 1.18, upper 0.62, lower 0.46 */
  var L1=0.62,L2=0.46,hipY=1.09;
  var dx=x,dy=hipY-y,d=Math.hypot(dx,dy),maxD=L1+L2-0.005;
  if(d>maxD){dx*=maxD/d;dy*=maxD/d;d=maxD;}
  if(d<0.2)d=0.2;
  var cosK=clamp((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1);
  var bend=Math.PI-Math.acos(cosK);
  var angToFoot=Math.atan2(dx,dy);
  var cosA=clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1);
  var thighAng=hind?angToFoot-Math.acos(cosA):angToFoot+Math.acos(cosA);
  out=out||{};
  out.hip=-thighAng;
  out.knee=hind?-bend*0.85:bend;
  out.fet=ankle+(hind?bend*0.4:-bend*0.35);
  out.stance=u<stance;out.cycleLen=cycleLen;out.x=x;out.y=y;
  return out;
}
/*PURE-END*/

/* ---------- locomotion state ---------- */
var LOCO={
  u:0.25,                 /* cycle phase; left strike at 0 */
  animSpeed:0,moveWeight:0,airWeight:0,
  prevX:null,prevZ:null,prevFacing:0,turnVel:0,
  accelSmooth:0,prevSpeed:0,
  landY:0,landV:0,leanPulse:0,
  chestLag:0,chestLagV:0,coatLag:0,coatLagV:0,
  plantBoost:0,settle:0,
  feet:[{x:0,y:0,z:0,load:0,stance:false,side:-1,relY:0,prevU:0.25},
        {x:0,y:0,z:0,load:0,stance:false,side:1,relY:0,prevU:0.75}],
  camBob:0,camSway:0,pelvisBobY:0,shoulderYaw:0,pelvisYaw:0,
  stepSide:1,lastStrikeAt:-9,
  /* jump state machine (animlib.js poses): anticipation crouch ->
     takeoff extension -> rise -> apex -> fall -> land absorb */
  antT:0,antDur:0.12,antRunning:false,coyote:0,jumpBuffer:0,
  airT:0,jumpPhase:'none',jumpK:0,vaultT:0,landTier:'soft',
  crouchW:0,coatPose:0,swimPhase:0,prevMoveW:0,turnClipAt:-9
};
function locoLand(impact){
  LOCO.landV-=clamp(impact*0.16,0.25,2.1);
  LOCO.leanPulse=Math.min(0.3,impact*0.02);
  LOCO.airT=0;LOCO.jumpPhase='none';LOCO.vaultT=0;
  if(typeof animLandClip==='function'&&typeof animPlay==='function'){
    var id=animLandClip(impact,P.speedNow);
    LOCO.landTier=id.replace('jump-land-','');
    animPlay(id,impact>=8.5?0.95:0.8);
  }
}
function locoStrike(side,footX,footZ,footY,speed){
  var now=elapsed;
  if(now-LOCO.lastStrikeAt<0.09)return;
  LOCO.lastStrikeAt=now;
  LOCO.stepSide=side;
  var run=sstep(2.2,6.5,speed);
  if(P.inWater){
    noiseBurst(0.22,900,0.055);
    spawnBurst(footX,0.04,footZ,9,0.85,1.15,0xbfe0e8);
    if(window.AETHERIA_WATER)
      window.AETHERIA_WATER.impact({type:'footstep',x:footX,z:footZ,
        speed:speed,radius:0.85,strength:clamp(0.28+speed*0.07,0.3,0.8)});
    return;
  }
  var onPath=pathDist(footX,footZ)<2.6;
  /* heel strike thud + toe scuff, surface dependent */
  noiseBurst(0.09,onPath?210:150,0.028+run*0.04+LOCO.plantBoost*0.03);
  noiseBurst(0.13,onPath?640:420,0.016+run*0.022);
  var dustN=Math.round(2+run*6+LOCO.plantBoost*8);
  if(dustN>0)spawnBurst(footX,footY+0.05,footZ,dustN,0.5+run*0.5,0.55+run*0.5,0xd8c49a);
  LOCO.plantBoost*=0.35;
}
/* Advance phase by distance, update weights/springs. Called every
   frame from animateWorld before posing. */
function locoUpdate(dt){
  LOCO.coatPose*=Math.pow(0.01,dt);
  var speed=P.speedNow;
  /* signed distance travelled along facing since last frame */
  var dist=0;
  if(LOCO.prevX!==null){
    var dx=P.pos.x-LOCO.prevX,dz=P.pos.z-LOCO.prevZ;
    if(Math.hypot(dx,dz)<2.5)
      dist=dx*Math.sin(P.facing)+dz*Math.cos(P.facing);
  }
  LOCO.prevX=P.pos.x;LOCO.prevZ=P.pos.z;
  var onFoot=!riding&&!driving&&!skydiving&&!transitioning;
  /* turn velocity (for lean / plant steps / head look-ahead) */
  var dF=((P.facing-LOCO.prevFacing+Math.PI*3)%(Math.PI*2))-Math.PI;
  LOCO.prevFacing=P.facing;
  LOCO.turnVel=damp(LOCO.turnVel,dt>0?clamp(dF/Math.max(dt,0.001),-4,4):0,8,dt);
  /* acceleration estimate for lean-in */
  var accel=dt>0?(speed-LOCO.prevSpeed)/dt:0;
  LOCO.prevSpeed=speed;
  LOCO.accelSmooth=damp(LOCO.accelSmooth,clamp(accel,-14,14),5,dt);
  /* smoothed speed drives gait parameters; phase uses real distance */
  LOCO.animSpeed=damp(LOCO.animSpeed,onFoot?speed:0,6.5,dt);
  var p=gaitParams(Math.max(LOCO.animSpeed,0.001),LOCO._gait||(LOCO._gait={}));
  var inputMag=P.inputMag||0;
  var targetW=onFoot&&P.grounded?sstep(0.1,1.05,speed):0;
  if(onFoot&&P.grounded&&inputMag>0.15&&speed<1.05)
    targetW=Math.max(targetW,0.55*inputMag);        /* start step */
  LOCO.moveWeight=damp(LOCO.moveWeight,targetW,
    targetW>LOCO.moveWeight?9:4.2,dt);
  LOCO.airWeight=damp(LOCO.airWeight,onFoot&&!P.grounded?1:0,
    onFoot&&!P.grounded?13:9,dt);
  /* crouch (Ctrl / X) blend weight */
  var crouchKey=(typeof keys!=='undefined')&&
    (keys.ControlLeft||keys.ControlRight||keys.KeyX);
  LOCO.crouchW=damp(LOCO.crouchW,
    crouchKey&&onFoot&&P.grounded&&!P.swimming?1:0,10,dt);
  if(P.grounded)LOCO.coyote=0.12;else LOCO.coyote=Math.max(0,LOCO.coyote-dt);
  LOCO.jumpBuffer=Math.max(0,LOCO.jumpBuffer-dt);
  /* jump phase from vertical velocity */
  if(onFoot&&!P.grounded){
    LOCO.airT+=dt;
    if(LOCO.vaultT>0)LOCO.vaultT-=dt;
    if(LOCO.airT<0.16){LOCO.jumpPhase='takeoff';LOCO.jumpK=LOCO.airT/0.16;}
    else if(P.vy>2.2){LOCO.jumpPhase='rise';
      LOCO.jumpK=clamp(1-P.vy/8.6,0,1);}
    else if(P.vy>-2.2){LOCO.jumpPhase='apex';
      LOCO.jumpK=clamp(0.5-P.vy/4.4,0,1);}
    else if(P.vy>-11){LOCO.jumpPhase='fall';
      LOCO.jumpK=clamp(-P.vy/9.5,0,1);}
    else{LOCO.jumpPhase='fallFast';LOCO.jumpK=(LOCO.airT*1.7)%1;}
  }else if(P.grounded&&LOCO.antT<=0)LOCO.jumpPhase='none';
  LOCO.swimPhase+=dt*(P.swimming?0.55:0.3);
  /* start / stop / turn-in-place lean clips (low weight, IK stays) */
  if(typeof animPlay==='function'&&onFoot&&P.grounded){
    if(LOCO.prevMoveW<0.25&&LOCO.moveWeight>=0.25&&speed>1.2)
      animPlay(speed>4.5?'loco-startRun':'loco-startWalk',0.4);
    if(LOCO.prevMoveW>0.55&&LOCO.moveWeight<=0.55&&inputMag<0.1)
      animPlay(speed>3.5?'loco-stopRun':'loco-stopWalk',0.45);
    if(Math.abs(LOCO.turnVel)>2.2&&speed<0.8&&elapsed-LOCO.turnClipAt>0.8){
      LOCO.turnClipAt=elapsed;
      animPlay('loco-turn90'+(LOCO.turnVel>0?'R':'L'),0.4);
    }
  }
  LOCO.prevMoveW=LOCO.moveWeight;
  if(onFoot&&P.grounded){
    LOCO.u+=dist/p.cycleLen;
    /* stop: closing steps bring feet together instead of freezing
       mid-stride — advance phase to the next neutral (legs passing)
       while the blend weight falls */
    if(inputMag<0.1&&speed<0.9&&LOCO.moveWeight>0.03){
      var neutrals=[p.stance/2,0.5+p.stance/2];
      var uu=((LOCO.u%1)+1)%1,best=null;
      neutrals.forEach(function(n){
        var d=((n-uu)%1+1)%1;
        if(best===null||d<best)best=d;
      });
      if(best!==null&&best>0.004)
        LOCO.u+=Math.min(best,dt*1.35*(0.35+LOCO.moveWeight));
      LOCO.settle=damp(LOCO.settle,1,6,dt);
    }else LOCO.settle=damp(LOCO.settle,0,6,dt);
    /* turn in place: shuffle steps while facing catches input */
    if(inputMag>0.15&&speed<0.65&&Math.abs(LOCO.turnVel)>0.5){
      LOCO.u+=Math.abs(dF)*0.42;
      LOCO.moveWeight=Math.max(LOCO.moveWeight,0.42);
    }
    /* sharp direction change at speed: next foot plants wide */
    if(speed>2.4&&Math.abs(LOCO.turnVel)>1.5)
      LOCO.plantBoost=Math.min(1,LOCO.plantBoost+dt*5);
  }
  LOCO.u=((LOCO.u%1)+1)%1;
  P.phase=LOCO.u*Math.PI*2;   /* legacy consumers (breath, coat) */
  /* landing spring (critically damped-ish, slight overshoot) */
  LOCO.landV+=(-LOCO.landY*95-LOCO.landV*11.5)*dt;
  LOCO.landY+=LOCO.landV*dt;
  LOCO.landY=clamp(LOCO.landY,-0.34,0.06);
  LOCO.leanPulse*=Math.pow(0.02,dt);
  /* chest/coat secondary lag springs */
  var chestTarget=LOCO.shoulderYaw;
  LOCO.chestLagV+=((chestTarget-LOCO.chestLag)*64-LOCO.chestLagV*9)*dt;
  LOCO.chestLag+=LOCO.chestLagV*dt;
  var coatTarget=clamp(speed*0.012,0,0.09)+(riding?0.02:0)
    +(!P.grounded&&onFoot?0.055+clamp(-P.vy*0.005,0,0.06):0)
    +(LOCO.antT>0?-0.015:0)-LOCO.accelSmooth*0.004;
  LOCO.coatLagV+=((coatTarget-LOCO.coatLag)*42-LOCO.coatLagV*7.5)*dt;
  LOCO.coatLag+=LOCO.coatLagV*dt;
  LOCO.plantBoost*=Math.pow(0.08,dt);
}
/* Pose the player rig (Wade dummy / Nova joints / sculpted).
   Blends idle <-> gait by moveWeight, air pose by airWeight.
   Combat arm overrides are applied after this in animateWorld. */
function locoPose(c,dt,t){
  if(!rigOK(c))return;
  var speed=LOCO.animSpeed,w=LOCO.moveWeight,air=LOCO.airWeight;
  var p=gaitParams(Math.max(speed,0.001),LOCO._gait2||(LOCO._gait2={}));
  var u=LOCO.u;
  var sinF=Math.sin(P.facing),cosF=Math.cos(P.facing);
  var runK=sstep(2.2,6.4,speed);                    /* jog->sprint amount */
  var walkK=sstep(0.5,2.4,speed);
  /* --- pelvis: quiet. A walking pelvis shifts ~2 cm laterally
     and rolls ~2 degrees; the old 3.2 cm sway PLUS sin(roll)*0.9
     stacked to ~8 cm of side-to-side rock — the penguin waddle.
     Rotation now comes from pelvis/shoulder yaw (stride reach),
     not from rocking. --- */
  var pelvisY=pelvisYAt(u,p);
  var swayAmp=lerp(0.013,0.007,runK)*w;
  var sway=-swayAmp*Math.sin(2*Math.PI*u);
  var rollAmp=lerp(0.021,0.013,runK)*w;
  var roll=-rollAmp*Math.sin(2*Math.PI*u)
    +clamp(-LOCO.turnVel*0.045,-0.14,0.14)*sstep(1.5,5,speed); /* lean into turn */
  var yawAmp=lerp(0.075,0.12,runK)*w;
  LOCO.pelvisYaw=yawAmp*Math.sin(2*Math.PI*u);
  LOCO.shoulderYaw=-lerp(0.095,0.17,runK)*w*Math.sin(2*Math.PI*u);
  var lean=(0.035+0.075*walkK+0.06*runK)*w
    +clamp(LOCO.accelSmooth*0.014,-0.05,0.11)*w
    +LOCO.leanPulse;
  /* slope lean: pitch with the hill, feet adapt below */
  var slopeAhead=(groundAt(P.pos.x+sinF*1.6,P.pos.z+cosF*1.6)
    -groundAt(P.pos.x-sinF*1.6,P.pos.z-cosF*1.6))/3.2;
  lean+=clamp(Math.atan(slopeAhead)*0.45,-0.16,0.16)*w;
  /* idle breathing / weight shift (blended out as gait takes over) */
  var idleW=1-w;
  var breath=Math.sin(t*1.6)*0.012;
  var idleSway=Math.sin(t*0.52)*0.014;
  var bodyY=lerp(breath,pelvisY-0.98,w)+LOCO.landY*(1-air);
  LOCO.pelvisBobY=bodyY;
  c.body.position.y=bodyY;
  c.body.position.x=sway+idleSway*idleW;
  c.body.rotation.x=lerp(0.01,lean,w);
  c.body.rotation.z=roll*(1-air);
  c.body.rotation.y=LOCO.shoulderYaw+(LOCO.chestLag-LOCO.shoulderYaw)*0.55;
  /* --- legs: IK foot placement --- */
  /* narrow base: feet land under the hips (hip width 0.23), the
     old 0.21 m stance + wide sway read as waddling */
  var stepWidth=lerp(0.165,0.11,runK)+LOCO.plantBoost*0.1;
  var hipY=0.98+bodyY;
  var legs=[c.legL,c.legR];
  for(var li=0;li<2;li++){
    var side=li===0?-1:1;
    var fu=u+li*0.5;
    var ft=footTarget(fu,p,Math.max(speed,0.001),LOCO._ft||(LOCO._ft={}));
    var foot=LOCO.feet[li];
    /* slope adaptation: sample ground under the foot */
    var fx=ft.x*w, fz=side*stepWidth/2;
    var wx=P.pos.x+sinF*fx+cosF*fz;
    var wz=P.pos.z+cosF*fx-sinF*fz;
    var relY=clamp(groundAt(wx,wz)-P.pos.y,-0.42,0.48);
    foot.relY=damp(foot.relY,relY,ft.stance?14:7,dt);
    var ankleY=lerp(0.1,ft.y+(P.inWater?0.05:0),w)
      +foot.relY*w*(ft.stance?1:0.65);
    var ankleX=ft.x*w;
    var ik=legIK(ankleX,ankleY,hipY,LOCO._ik||(LOCO._ik={}));
    var leg=legs[li];
    leg.hip.rotation.x=lerp(0,ik.hip,w);
    leg.knee.rotation.x=lerp(0.03,ik.knee,w)-LOCO.landY*0.9*(1-air);
    /* lateral placement + pelvis yaw contribution */
    leg.hip.rotation.z=clamp((fz-side*0.115)/0.92,-0.3,0.3)*w
      +LOCO.plantBoost*side*0.12*(ft.stance?1:0);
    leg.hip.rotation.y=LOCO.pelvisYaw*0.7;
    if(leg.ankle)leg.ankle.rotation.x=
      lerp(0,ft.ankle,w)-LOCO.landY*0.7*(1-air);
    /* foot world state for contact AO / dust / sound */
    foot.x=wx;foot.z=wz;
    foot.y=P.pos.y+ankleY-0.09;
    foot.load=ft.load*w*(1-air);
    foot.stance=ft.stance&&w>0.25&&P.grounded;
    var fuN=((fu%1)+1)%1;
    if(foot.stance&&foot.prevU>0.8&&fuN<0.2&&speed>0.55)
      locoStrike(side,wx,wz,groundAt(wx,wz),speed);
    foot.prevU=fuN;
  }
  /* --- arms: counter-swing, elbow pump, shoulder dip --- */
  /* contained amplitudes: hands stay beside the hips/ribs, never
     flung past the torso — 0.46 rad shoulder swing and a 0.78 rad
     elbow at sprint reads clearly without tearing the sleeve */
  var swingAmp=lerp(0.31,0.52,Math.max(walkK*0.55,runK))*w;
  var elbowBase=lerp(0.34,0.82,runK);
  var elbowPump=lerp(0.16,0.28,runK)*w;
  var cosU=Math.cos(2*Math.PI*u);
  /* forearm lags shoulder swing ~0.065 cycle for natural pendulum follow-through */
  var cosLag=Math.cos(2*Math.PI*(u-0.065));
  var dipAmp=lerp(0.017,0.04,runK)*w; /* shoulder rock was penguin cue #3 */
  c.armL.sh.rotation.x=lerp(Math.sin(t*1.6)*0.05,swingAmp*cosU,w);
  c.armR.sh.rotation.x=lerp(-Math.sin(t*1.6)*0.05,-swingAmp*cosU,w);
  c.armL.el.rotation.x=-(elbowBase*w+0.16*idleW)
    -elbowPump*Math.max(0,-cosLag);
  c.armR.el.rotation.x=-(elbowBase*w+0.16*idleW)
    -elbowPump*Math.max(0,cosLag);
  /* arms hang close to the body (0.035 rad, not flipper-out 0.09),
     hands drift inward at sprint */
  c.armL.sh.rotation.z=-0.035-dipAmp*Math.sin(2*Math.PI*u)+runK*w*0.06;
  c.armR.sh.rotation.z=0.035+dipAmp*Math.sin(2*Math.PI*u)-runK*w*0.06;
  c.armL.sh.rotation.y=LOCO.shoulderYaw*0.4;
  c.armR.sh.rotation.y=LOCO.shoulderYaw*0.4;
  /* --- head stabilization & turn look-ahead: counter pelvis/shoulder motion --- */
  c.head.rotation.y=lerp(Math.sin(t*0.37)*0.22,
    -LOCO.shoulderYaw*0.55+clamp(LOCO.turnVel*0.14,-0.36,0.36),w);
  c.head.rotation.x=lerp(Math.sin(t*0.55)*0.025,-lean*0.62
    +Math.sin(4*Math.PI*u)*0.02*w,Math.max(w,air))
    -LOCO.leanPulse*0.5;
  c.head.rotation.z=-roll*0.55+clamp(-LOCO.turnVel*0.035*w,-0.1,0.1)
    +Math.sin(t*0.43)*0.02*idleW;
  /* --- animation library layers (animlib.js) --- */
  if(typeof applyPoseBlend==='function'){
    var phaseCtx=LOCO._ctx||(LOCO._ctx={phase:0,speed:0});
    phaseCtx.phase=u;phaseCtx.speed=speed;
    /* directional gait: upper-body lean/yaw/arms + gentle hip abduction,
       keeping 2-bone IK foot placement planted on the ground */
    if(P.grounded&&speed>0.6){
      var lvF=P.vel.x*sinF+P.vel.z*cosF;
      var lvL=P.vel.x*cosF-P.vel.z*sinF;
      var dirAng=Math.atan2(lvL,lvF);
      if(Math.abs(dirAng)>0.42){
        var tier=speed>5.6?'sprint':speed>3.4?'run':speed>2?'jog':'walk';
        var dirName=Math.abs(dirAng)>2.6?'back':
          dirAng>1.15?'right':dirAng<-1.15?'left':
          dirAng>0?'fwdR':'fwdL';
        var dirPose=sampleClip('loco-'+tier+'-'+dirName,u,phaseCtx);
        if(typeof applyUpperBodyPoseBlend==='function'){
          applyUpperBodyPoseBlend(c,dirPose,0.5*w);
          c.legL.hip.rotation.z=lerp(c.legL.hip.rotation.z,dirPose.hipLz,0.35*w);
          c.legR.hip.rotation.z=lerp(c.legR.hip.rotation.z,dirPose.hipRz,0.35*w);
        }else{
          applyPoseBlend(c,dirPose,0.5*w);
        }
      }
    }
    /* crouch walk / stealth */
    if(LOCO.crouchW>0.02&&P.grounded)
      applyPoseBlend(c,sampleClip(
        speed>0.5?'loco-crouch-fwd':'loco-stealthWalk',u,phaseCtx),
        0.78*LOCO.crouchW);
    /* injured limp / exhausted: tired uses upper-body slump so feet don't skate */
    if(P.grounded&&speed>0.5&&P.hp<38)
      applyPoseBlend(c,sampleClip(speed>3.4?'loco-limpRun':'loco-limpWalk',
        u,phaseCtx),0.55*w);
    else if(P.grounded&&speed>0.5&&P.stamina<16){
      var tiredPose=sampleClip('loco-tiredWalk',u,phaseCtx);
      if(typeof applyUpperBodyPoseBlend==='function')
        applyUpperBodyPoseBlend(c,tiredPose,0.6*w);
      else applyPoseBlend(c,tiredPose,0.45*w);
    }
    /* swim / wade */
    if(P.swimming)
      applyPoseBlend(c,sampleClip(speed>1.5?'swim-swimStroke':'swim-swimIdle',
        LOCO.swimPhase%1,{phase:LOCO.swimPhase%1}),0.96);
    else if(P.inWater&&P.grounded&&speed>0.4)
      applyPoseBlend(c,sampleClip('swim-wade',u,phaseCtx),0.5*w);
    /* slope climb mode poses by input direction */
    if(LOCO.climb)
      applyPoseBlend(c,sampleClip(LOCO.climbDir||'climb-climbIdle',
        (elapsed*0.85)%1,{phase:(elapsed*0.85)%1}),0.94);
    /* scramble up steep slopes */
    if(P.grounded&&slopeAhead>0.72&&(P.inputMag||0)>0.2&&speed<2.6)
      applyPoseBlend(c,sampleClip('climb-scramble',u,phaseCtx),0.72);
    /* jump anticipation crouch (feet stay planted, arms swing back) */
    if(LOCO.antT>0&&P.grounded){
      var antK=1-LOCO.antT/Math.max(0.01,LOCO.antDur);
      applyPoseBlend(c,animJumpPose('anticipation',antK,LOCO.antRunning),
        0.92*easeIO(antK));
      if(typeof ANIM!=='undefined')ANIM.current='jump-anticipation';
    }
    /* airborne: takeoff / rise / apex / fall / vault poses.
       Arms go UP AND OUT to the sides, legs scissor/tuck
       moderately — hands never grab at the waist. */
    if(air>0.02&&LOCO.jumpPhase!=='none'){
      var diveIn=P.vy<-3.5&&P.pos.y<2.4&&
        groundAt(P.pos.x,P.pos.z)<-1.05;
      var jp=diveIn?sampleClip('swim-swimDive',0.65)
        :LOCO.vaultT>0&&LOCO.airT<0.55
        ?sampleClip('jump-vault',clamp(LOCO.airT/0.55,0,1))
        :animJumpPose(LOCO.jumpPhase,LOCO.jumpK,speed>2.2);
      applyPoseBlend(c,jp,air);
      if(typeof ANIM!=='undefined')
        ANIM.current=LOCO.vaultT>0&&LOCO.airT<0.55?'jump-vault'
          :'jump-'+LOCO.jumpPhase;
    }
  }
  /* camera bob follows pelvis, heavily damped (no jitter) */
  LOCO.camBob=damp(LOCO.camBob,bodyY*0.32+LOCO.landY*0.25,9,dt);
  LOCO.camSway=damp(LOCO.camSway,sway*0.4,7,dt);
}
/* Contact AO discs under each foot, opacity by load. Created lazily
   once actorAO exists (realism.js loads before locomotion). */
var footAO=[null,null];
function locoUpdateFootAO(){
  if(!footAO[0]&&typeof actorAO==='function'){
    footAO[0]=actorAO(0.24);footAO[1]=actorAO(0.24);
  }
  for(var i=0;i<2;i++){
    if(!footAO[i])continue;
    var f=LOCO.feet[i];
    var show=!riding&&!driving&&!skydiving&&LOCO.moveWeight>0.04;
    footAO[i].visible=show;
    if(!show)continue;
    footAO[i].position.set(f.x,groundAt(f.x,f.z)+0.035,f.z);
    footAO[i].material.opacity=0.1+f.load*0.42;
    var sc=0.85+f.load*0.4;
    footAO[i].scale.set(sc,1,sc*1.35);
    footAO[i].rotation.y=P.facing;
  }
}
window.__loco=LOCO;
