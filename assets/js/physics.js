/* AETHERIA — Twin Worlds · assets/js/physics.js — physics & movement (car/horse heavy feel).
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- physics & movement ---------- */
function angleLerp(a,b,t){
  var d=(b-a)%(Math.PI*2);
  if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;
  return a+d*clamp(t,0,1);
}
var stepTimer=0,lastStepPhase=0,splashTimer=0,landCrouch=0,horseExhausted=false,horseLean=0,lastHoofBeat=0;
/* Spatial hash over colliders + boxes. The old collideBody
   scanned all ~1,800 colliders and every box, 3 iterations x
   body circles x physics substeps — tens of thousands of checks
   per step at driving speed. The hash rebuilds lazily whenever
   async model loading adds colliders/boxes. */
var __colHash=null,__colHashN=-1,__boxHashN=-1;
var __HASH_CELL=10;
function hashKey(cx,cz){return cx+','+cz;}
function rebuildColliderHash(){
  __colHash={};
  for(var i=0;i<colliders.length;i++){
    var c=colliders[i];
    var key=hashKey(Math.floor(c.x/__HASH_CELL),
      Math.floor(c.z/__HASH_CELL));
    (__colHash[key]||(__colHash[key]=[])).push(c);
  }
  for(var j=0;j<boxes.length;j++){
    var b=boxes[j];
    var reach=Math.max(b.hw,b.hd)+2;
    var x0=Math.floor((b.x-reach)/__HASH_CELL),
        x1=Math.floor((b.x+reach)/__HASH_CELL),
        z0=Math.floor((b.z-reach)/__HASH_CELL),
        z1=Math.floor((b.z+reach)/__HASH_CELL);
    for(var cx=x0;cx<=x1;cx++)for(var cz=z0;cz<=z1;cz++){
      var k2=hashKey(cx,cz);
      (__colHash[k2]||(__colHash[k2]=[])).push(b);
    }
  }
  __colHashN=colliders.length;__boxHashN=boxes.length;
}
/* Dynamic colliders (active car OBB, horse 2-circle pair, parked fleet
   OBBs, NPCs): ~10 objects checked EVERY physics step OUTSIDE the static
   spatial hash so moving objects never leave ghost collisions or allow
   pass-through at their new position. */
window.__dynamicColliders=window.__dynamicColliders||[];
window.__syncDynamicColliders=function(){
  if(typeof carCollider!=='undefined'&&carCollider&&typeof carState!=='undefined'){
    var ac=window.__activeDrivenCar;
    if(ac&&ac.kind&&ac.kind!=='primary'&&window.__primaryCarState){
      carCollider.x=window.__primaryCarState.x;
      carCollider.z=window.__primaryCarState.z;
      carCollider.rot=window.__primaryCarState.ry;
      carCollider.active=true;
    }else{
      carCollider.x=carState.x;
      carCollider.z=carState.z;
      carCollider.rot=carState.ry;
      carCollider.active=(typeof driving==='undefined'||!driving);
    }
    carCollider.hw=1.0;
    carCollider.hd=2.4;
  }
  if(typeof horseState!=='undefined'){
    var hs=Math.sin(horseState.ry),hc=Math.cos(horseState.ry);
    var hActive=(typeof riding==='undefined'||!riding);
    if(typeof horseCollider!=='undefined'&&horseCollider){
      horseCollider.x=horseState.x;
      horseCollider.z=horseState.z;
      horseCollider.r=hActive?0:0;
    }
    if(typeof horseColliderFore!=='undefined'&&horseColliderFore){
      horseColliderFore.x=horseState.x+hs*0.68;
      horseColliderFore.z=horseState.z+hc*0.68;
      horseColliderFore.r=0.58;
      horseColliderFore.active=hActive;
    }
    if(typeof horseColliderRear!=='undefined'&&horseColliderRear){
      horseColliderRear.x=horseState.x-hs*0.68;
      horseColliderRear.z=horseState.z-hc*0.68;
      horseColliderRear.r=0.58;
      horseColliderRear.active=hActive;
    }
  }
};
function __pointHitsCollider(px,pz,rad,item){
  if(!item||item.active===false)return false;
  if(item.r!==undefined&&item.r>0){
    var dx=px-item.x,dz=pz-item.z,rr=item.r+rad;
    return dx*dx+dz*dz<rr*rr;
  }
  if(item.hw!==undefined){
    var lx=px-item.x,lz=pz-item.z;
    var c=Math.cos(item.rot),s=Math.sin(item.rot);
    var qx=lx*c-lz*s,qz=lx*s+lz*c;
    return Math.abs(qx)<item.hw+rad&&Math.abs(qz)<item.hd+rad;
  }
  return false;
}
window.__isOverlappingDynamic=function(x,z,rad,excludeTag){
  rad=rad||0.42;
  var dyns=window.__dynamicColliders;
  for(var i=0;i<dyns.length;i++){
    var d=dyns[i];
    if(excludeTag&&d.tag===excludeTag)continue;
    if(__pointHitsCollider(x,z,rad,d))return true;
  }
  return false;
};
window.__findSafeExit=function(cx,cz,ry,sideDist){
  sideDist=sideDist||2.05;
  var sinF=Math.sin(ry),cosF=Math.cos(ry);
  var cands=[
    [cosF*sideDist,-sinF*sideDist],
    [-cosF*sideDist,sinF*sideDist],
    [-sinF*(sideDist+1.4),-cosF*(sideDist+1.4)],
    [sinF*(sideDist+1.4),cosF*(sideDist+1.4)],
    [cosF*(sideDist+1.1),-sinF*(sideDist+1.1)],
    [-cosF*(sideDist+1.1),sinF*(sideDist+1.1)]
  ];
  for(var ci=0;ci<cands.length;ci++){
    var tx=cx+cands[ci][0],tz=cz+cands[ci][1];
    var near=collidersNear(tx,tz),blocked=false;
    for(var ni=0;ni<near.length;ni++){
      if(__pointHitsCollider(tx,tz,0.48,near[ni])){blocked=true;break;}
    }
    if(!blocked)return{x:tx,z:tz};
  }
  return{x:cx+cosF*(sideDist+1.2),z:cz-sinF*(sideDist+1.2)};
};
window.__assertSpawnNoOverlap=function(){
  if(typeof carState==='undefined'||typeof horseState==='undefined')return{ok:true};
  var dCH=Math.hypot(carState.x-horseState.x,carState.z-horseState.z);
  var dCW=Math.hypot(carState.x-P.pos.x,carState.z-P.pos.z);
  var dHW=Math.hypot(horseState.x-P.pos.x,horseState.z-P.pos.z);
  var pDistC=typeof pathDist==='function'?pathDist(carState.x,carState.z):99;
  var pDistH=typeof pathDist==='function'?pathDist(horseState.x,horseState.z):99;
  var ok=dCH>=6.0&&dCW>=3.0&&dHW>=3.0;
  var info={ok:ok,carHorseDist:+dCH.toFixed(2),carWadeDist:+dCW.toFixed(2),horseWadeDist:+dHW.toFixed(2),carPathDist:+pDistC.toFixed(2),horsePathDist:+pDistH.toFixed(2)};
  if(!ok)console.warn('[SPAWN OVERLAP ASSERT FAILED]',info);
  else console.log('[SPAWN CHECK OK]',info);
  return info;
};
function collidersNear(x,z){
  if(!__colHash||__colHashN!==colliders.length||
     __boxHashN!==boxes.length)rebuildColliderHash();
  /* 3x3 cells cover radius <= ~7 m bodies (largest collider
     r ~2.6 + car circle 0.92); boxes are inserted into every
     cell they overlap, so one cell would do for them */
  var cx=Math.floor(x/__HASH_CELL),cz=Math.floor(z/__HASH_CELL);
  var out=collidersNear._out||(collidersNear._out=[]);
  out.length=0;
  for(var ix=cx-1;ix<=cx+1;ix++)for(var iz=cz-1;iz<=cz+1;iz++){
    var cell=__colHash[hashKey(ix,iz)];
    if(cell)for(var i=0;i<cell.length;i++)out.push(cell[i]);
  }
  /* Always check dynamic colliders live (never stale in static hash) */
  var dyns=window.__dynamicColliders;
  for(var di=0;di<dyns.length;di++){
    var dc=dyns[di];
    if(dc&&dc.active!==false)out.push(dc);
  }
  /* forest trunks live in their own hash (forest.js): ~30k records
     must not force a full collider-hash rebuild whenever outer
     scatter streams a chunk in */
  if(window.__forestCollidersNear)window.__forestCollidersNear(x,z,out);
  return out;
}
/* Multi-circle swept collision: body is tested as several circles
   along its length so noses/tails cannot clip through objects. */
function collideBody(offsets,radius){
  var maxPen=0,sinF=Math.sin(P.facing),cosF=Math.cos(P.facing);
  for(var iter=0;iter<3;iter++){
    var moved=false;
    for(var oi=0;oi<offsets.length;oi++){
      var ox=P.pos.x+sinF*offsets[oi],oz=P.pos.z+cosF*offsets[oi];
      var near=collidersNear(ox,oz);
      for(var i=0;i<near.length;i++){
        var c=near[i];if(!c||c.active===false||c.r===undefined||c.r<=0)continue;
        var dx=ox-c.x,dz=oz-c.z,rr2=c.r+radius,d2=dx*dx+dz*dz;
        if(d2<rr2*rr2){
          var d=Math.sqrt(d2);
          if(d<0.0001){dx=sinF;dz=cosF;d=1;}
          var pen=rr2-d;
          P.pos.x+=dx/d*pen;P.pos.z+=dz/d*pen;
          ox+=dx/d*pen;oz+=dz/d*pen;
          if(pen>maxPen)maxPen=pen;
          moved=true;
        }
      }
      for(var j=0;j<near.length;j++){
        var b=near[j];if(!b||b.active===false||b.hw===undefined)continue;
        var lx=ox-b.x,lz=oz-b.z;
        /* Match Three.js rotation.y = b.rot: world->local uses -b.rot,
           local->world uses +b.rot: wx = px*c + pz*s, wz = -px*s + pz*c */
        var c2=Math.cos(b.rot),s2=Math.sin(b.rot);
        var px=lx*c2-lz*s2,pz=lx*s2+lz*c2;
        var hw=b.hw+radius,hd=b.hd+radius;
        if(Math.abs(px)<hw&&Math.abs(pz)<hd){
          var pushX=hw-Math.abs(px),pushZ=hd-Math.abs(pz);
          var pen2;
          if(pushX<pushZ){pen2=pushX;px=(px>0?hw:-hw);}
          else{pen2=pushZ;pz=(pz>0?hd:-hd);}
          var nx=b.x+px*c2+pz*s2,nz=b.z-px*s2+pz*c2;
          P.pos.x+=nx-ox;P.pos.z+=nz-oz;
          ox=nx;oz=nz;
          if(pen2>maxPen)maxPen=pen2;
          moved=true;
        }
      }
    }
    if(!moved)break;
  }
  return maxPen;
}
var carDyn={pitch:0,roll:0,bounce:0,pitchV:0,rollV:0,bounceV:0,prevSpeed:0,slip:0,drift:false};
function __evalWetState(x,z,y,groundHere){
  var wl=(typeof window.WATER_LEVEL==='number')?window.WATER_LEVEL:-0.22;
  var sw=window.__smallWaterAt?window.__smallWaterAt(x,z):null;
  var shallow=(groundHere<wl+0.02&&y<wl+0.35);
  P.isWet=shallow||!!sw;
  P.wetY=sw?sw.y:wl+0.04;
  P.wetKind=sw?sw.kind:(shallow?'water':'none');
  P.inWater=(groundHere<-0.32&&y<0.05);
}
function drivePhysics(dt){
  var fwd=0,str=0;
  if(keys.KeyW||keys.ArrowUp)fwd+=1;
  if(keys.KeyS||keys.ArrowDown)fwd-=1;
  if(keys.KeyD||keys.ArrowRight)str+=1;
  if(keys.KeyA||keys.ArrowLeft)str-=1;
  fwd+=joyVec.y+gpVec.y;str+=joyVec.x+gpVec.x;
  if(autoWalk)fwd+=1;
  fwd=clamp(fwd,-1,1);str=clamp(str,-1,1);
  var boost=(keys.ShiftLeft||keys.ShiftRight||runToggle||gpShift)&&fwd>0;
  var handbrake=jumpQueued;jumpQueued=false;
  var groundHere=groundAt(P.pos.x,P.pos.z);
  __evalWetState(P.pos.x,P.pos.z,P.pos.y,groundHere);
  var strCurved=Math.sign(str)*Math.pow(Math.abs(str),1.3);
  var offroad=pathDist(P.pos.x,P.pos.z)>4.2&&gameMode==='open';
  var _cs=(window.__activeDrivenCar&&window.__activeDrivenCar.spec)||window.__carSpec||{maxSpeed:38,torque:14.2,offroad:0.68,drift:0.32};
  var gripBase=P.inWater?2.8:offroad?(6.4*(_cs.offroad/0.68)):10.2;
  var sinF=Math.sin(P.facing),cosF=Math.cos(P.facing);
  var vFwd=P.vel.x*sinF+P.vel.z*cosF;
  var vLat=P.vel.x*cosF-P.vel.z*sinF;
  var maxSpeed=(boost?_cs.maxSpeed:_cs.maxSpeed*0.76)*(P.inWater?0.46:offroad?Math.max(0.76,_cs.offroad):1);
  if(fwd>0){
    var torque=(boost?_cs.torque*1.12:_cs.torque*0.86)*(1-clamp(vFwd/maxSpeed,0,1)*0.76);
    if(vFwd<0)torque+=22;
    vFwd+=torque*dt*fwd;
  }else if(fwd<0){
    if(vFwd>0.6)vFwd-=25*dt;
    else vFwd=Math.max(vFwd-9.5*dt,-11);
  }
  vFwd-=vFwd*dt*(offroad?0.42:0.14)+Math.sign(vFwd)*Math.min(Math.abs(vFwd),dt*(offroad?1.8:0.58));
  if(handbrake)vFwd-=vFwd*dt*2.4;
  vFwd=clamp(vFwd,-11,maxSpeed+3);
  var speedFrac=clamp(Math.abs(vFwd)/36,0,1);
  var steerMax=lerp(1.05,0.48,speedFrac);
  var steerTarget=strCurved*steerMax;
  var centering=Math.abs(str)<0.05;
  var steerResp=handbrake?11.5:(centering?12.0:8.5);
  carState.steer=damp(carState.steer,steerTarget,steerResp,dt);
  if(centering&&Math.abs(carState.steer)<0.004)carState.steer=0;
  var yawRate=0;
  if(Math.abs(vFwd)>0.12){
    var effSpd=Math.sign(vFwd)*lerp(Math.abs(vFwd),12+Math.abs(vFwd)*0.45,speedFrac*0.55);
    effSpd=clamp(effSpd,-14,24);
    yawRate=-carState.steer*effSpd*0.165*(handbrake?1.75:1);
    P.facing+=yawRate*dt;
  }
  carState.ry=P.facing;
  sinF=Math.sin(P.facing);cosF=Math.cos(P.facing);
  var grip=handbrake?Math.max(1.8,gripBase*Math.max(0.28,_cs.drift)):gripBase*(1+Math.abs(carState.steer)*0.45);
  vLat*=Math.exp(-grip*dt);
  carDyn.slip=Math.abs(vLat);
  carDyn.drift=carDyn.slip>2.2&&Math.abs(vFwd)>5.5;
  P.vel.x=sinF*vFwd+cosF*vLat;
  P.vel.z=cosF*vFwd-sinF*vLat;
  carState.speed=vFwd;
  var accel=(vFwd-carDyn.prevSpeed)/Math.max(dt,0.001);
  carDyn.prevSpeed=vFwd;
  var pitchT=clamp(-accel*0.0052,-0.065,0.08);
  var rollT=clamp(yawRate*vFwd*0.0034,-0.095,0.095);
  carDyn.pitchV+=((pitchT-carDyn.pitch)*44-carDyn.pitchV*10)*dt;
  carDyn.pitch+=carDyn.pitchV*dt;
  carDyn.rollV+=((rollT-carDyn.roll)*40-carDyn.rollV*9.5)*dt;
  carDyn.roll+=carDyn.rollV*dt;
  var spd=Math.hypot(P.vel.x,P.vel.z);
  var subSteps=Math.max(1,Math.ceil(spd*dt/0.26));
  var subDt=dt/subSteps,hitPen=0;
  for(var ss=0;ss<subSteps;ss++){
    var prevX=P.pos.x,prevZ=P.pos.z;
    P.pos.x+=P.vel.x*subDt;P.pos.z+=P.vel.z*subDt;
    var pen=collideBody([-1.55,0,1.55],0.92);
    if(pen>hitPen)hitPen=pen;
    if(pen>0.015){
      var pushX=P.pos.x-(prevX+P.vel.x*subDt),pushZ=P.pos.z-(prevZ+P.vel.z*subDt);
      var pLen=Math.hypot(pushX,pushZ);
      if(pLen>0.0001){
        var nx=pushX/pLen,nz=pushZ/pLen;
        var vn=P.vel.x*nx+P.vel.z*nz;
        if(vn<0){
          var hardHit=-vn;
          P.vel.x-=nx*vn*1.08;P.vel.z-=nz*vn*1.08;
          var dampFactor=clamp(1-hardHit*0.018,0.58,0.96);
          P.vel.x*=dampFactor;P.vel.z*=dampFactor;
          carState.speed=P.vel.x*sinF+P.vel.z*cosF;
          carDyn.prevSpeed=carState.speed;
          if(hardHit>4.2&&ss===0){
            var launchV=clamp(hardHit*0.58,3.6,11.6);
            carDyn.bounceV=Math.max(carDyn.bounceV,launchV);
            carDyn.pitchV+=clamp(hardHit*0.13,0.7,2.4);
            var sideSign=((nx*cosF-nz*sinF)>=0)?1:-1;
            carDyn.rollV+=sideSign*clamp(hardHit*0.10,0.4,1.8);
            noiseBurst(0.24,145,Math.min(0.16,0.06+hardHit*0.006));
            spawnBurst(P.pos.x,P.pos.y+0.45,P.pos.z,Math.min(20,Math.round(8+hardHit*0.6)),1.45,1.8,0xd8c49a);
            spawnBurst(P.pos.x,P.pos.y+0.55,P.pos.z,Math.min(10,Math.round(hardHit*0.5)),1.2,2.2,0xffd078);
          }
        }
      }
    }
  }
  var rad=gameMode==='car'?Math.hypot(P.pos.x-CM.x,P.pos.z-CM.z)
    :Math.hypot(P.pos.x,P.pos.z);
  var radMax=gameMode==='car'?168:(window.PLAY_RADIUS||1140);
  if(rad>radMax){
    if(gameMode==='car'){
      P.pos.x=CM.x+(P.pos.x-CM.x)*radMax/rad;
      P.pos.z=CM.z+(P.pos.z-CM.z)*radMax/rad;
    }else{var pr=window.PLAY_RADIUS||1140;P.pos.x*=pr/rad;P.pos.z*=pr/rad;}
    P.vel.x*=0.6;P.vel.z*=0.6;carState.speed*=0.6;
    if(elapsed-boundToastAt>7){boundToastAt=elapsed;toast('The high peaks','Too steep to drive — turn back');}
  }
  var g=groundAt(P.pos.x,P.pos.z);
  if(g<-0.32)g=Math.max(g,-0.62);
  /* GTA-style airborne jump arc when launched off rocks/bumps; suspension spring on ground */
  if(P.pos.y>g+0.14||carDyn.bounceV>2.2){
    carDyn.bounceV-=19.5*dt;
    P.pos.y+=carDyn.bounceV*dt;
    if(P.pos.y<=g){
      P.pos.y=g;
      if(carDyn.bounceV<-3.5){
        spawnBurst(P.pos.x,g+0.18,P.pos.z,10,1.4,0.9,P.inWater?0xcfeef8:0xd8c49a);
        noiseBurst(0.18,120,0.09);
      }
      carDyn.bounceV=-carDyn.bounceV*0.24;
      if(Math.abs(carDyn.bounceV)<0.6)carDyn.bounceV=0;
    }
    P.grounded=(P.pos.y<=g+0.18);
  }else{
    carDyn.bounceV+=((g-P.pos.y)*55-carDyn.bounceV*9)*dt;
    P.pos.y+=carDyn.bounceV*dt;
    if(Math.abs(P.pos.y-g)<0.01&&Math.abs(carDyn.bounceV)<0.05)P.pos.y=g;
    P.grounded=true;
  }
  carDyn.bounce=P.pos.y-g;
  P.vy=carDyn.bounceV;
  P.speedNow=Math.hypot(P.vel.x,P.vel.z);
  P.phase+=dt*P.speedNow*0.6;
  carState.x=P.pos.x;carState.z=P.pos.z;
  if(window.__syncDynamicColliders)window.__syncDynamicColliders();
  carState.wheelSpin+=vFwd*dt/0.37;
  if(P.speedNow>6&&Math.random()<dt*22)
    spawnBurst(P.pos.x-Math.sin(P.facing)*1.6,P.pos.y+0.18,
      P.pos.z-Math.cos(P.facing)*1.6,2,0.7,0.8,P.inWater?0xbfe0e8:0xd8c49a);
  if(carDyn.drift&&Math.random()<dt*40)
    spawnBurst(P.pos.x-Math.sin(P.facing)*1.5,P.pos.y+0.22,
      P.pos.z-Math.cos(P.facing)*1.5,3,0.9,0.7,0xcfc8bc);
  if(window.__engineOsc&&soundOn){
    window.__engineOsc.frequency.value=52+P.speedNow*6.4+(boost?26:0);
    window.__engineGain.gain.value=0.028+clamp(P.speedNow/34,0,1)*0.045;
  }
  checkPickups();
}

/* ---------- Ember: proper horse controls ----------
   W walk/trot (light stick = walk), Shift gallop, A/D rein turn
   (turns in place slowly, wider + banked at gallop, head/neck bend
   into the turn), S brake then back up, Space leap, E dismount.
   Gaits blend through acceleration, never snap. */
var horseCtrl={speed:0,gait:'idle',turn:0,headTurn:0,landDip:0};
function horsePhysics(dt){
  var fwdIn=0,turnIn=0,backIn=0;
  if(keys.KeyW||keys.ArrowUp)fwdIn+=1;
  if(keys.KeyS||keys.ArrowDown)backIn+=1;
  if(keys.KeyD||keys.ArrowRight)turnIn+=1;
  if(keys.KeyA||keys.ArrowLeft)turnIn-=1;
  fwdIn+=Math.max(0,joyVec.y)+Math.max(0,gpVec.y);
  backIn+=Math.max(0,-joyVec.y)+Math.max(0,-gpVec.y);
  turnIn+=joyVec.x+gpVec.x;
  if(autoWalk)fwdIn+=1;
  fwdIn=clamp(fwdIn,0,1);backIn=clamp(backIn,0,1);turnIn=clamp(turnIn,-1,1);
  var gallopKey=(keys.ShiftLeft||keys.ShiftRight||runToggle||gpShift);
  if(P.stamina<=0.5)horseExhausted=true;
  if(horseExhausted&&P.stamina>30)horseExhausted=false;
  var groundHere=groundAt(P.pos.x,P.pos.z);
  __evalWetState(P.pos.x,P.pos.z,P.pos.y,groundHere);
  /* target speed by gait */
  var target=0;
  if(backIn>0.1)target=horseCtrl.speed>0.6?0:-1.7*backIn;
  else if(fwdIn>0.08){
    if(gallopKey&&!horseExhausted)target=15.6;
    else if(fwdIn<0.45)target=2.3;          /* walk */
    else target=horseCtrl.speed>7.2?8.8:5.6; /* canter holds, else trot */
  }
  if(P.inWater)target=clamp(target,-1,3.2);
  /* slope: climbs slow her, descents stretch the stride */
  if(P.grounded&&Math.abs(horseCtrl.speed)>0.5){
    var aheadG=groundAt(P.pos.x+Math.sin(P.facing)*2.2,P.pos.z+Math.cos(P.facing)*2.2);
    var slope=(aheadG-groundHere)/2.2;
    if(target>0)target*=clamp(1-slope*0.42,0.42,1.12);
  }
  /* gait acceleration: heavy animal, long brakes */
  var accel;
  if(target>horseCtrl.speed)
    accel=horseCtrl.speed<2.4?1.9:horseCtrl.speed<6?2.7:3.6;
  else accel=backIn>0.1&&horseCtrl.speed>0.6?6.2:2.3;
  horseCtrl.speed+=clamp(target-horseCtrl.speed,-accel*dt,accel*dt);
  if(Math.abs(horseCtrl.speed)<0.03&&target===0)horseCtrl.speed=0;
  /* stamina: only the gallop spends it */
  if(horseCtrl.speed>10.5)P.stamina=Math.max(0,P.stamina-dt*7.5);
  else P.stamina=Math.min(100,P.stamina+dt*(Math.abs(horseCtrl.speed)>0.5?4.5:13));
  if(P.hp<100)P.hp=Math.min(100,P.hp+dt*1.1);
  /* rein turning: rate shrinks with speed, lean + head bend follow */
  var spd=Math.abs(horseCtrl.speed);
  var turnRate=lerp(1.7,0.6,clamp(spd/15.6,0,1))*(spd<0.35?0.62:1);
  if(horseCtrl.speed<-0.1)turnRate*=-0.65;
  P.facing-=turnIn*turnRate*dt;
  horseCtrl.turn=damp(horseCtrl.turn,turnIn,8,dt);
  horseCtrl.headTurn=damp(horseCtrl.headTurn,turnIn*0.62,6.5,dt);
  horseLean=damp(horseLean,-turnIn*clamp(spd/12.5,0,1)*0.3,5.5,dt);
  horseCtrl.gait=horseCtrl.speed<-0.25?'backing':spd<0.35?'idle':
    spd<3.4?'walk':spd<7.2?'trot':spd<11.5?'canter':'gallop';
  /* velocity along facing, swept body collision */
  P.vel.x=Math.sin(P.facing)*horseCtrl.speed;
  P.vel.z=Math.cos(P.facing)*horseCtrl.speed;
  P.pos.x+=P.vel.x*dt;P.pos.z+=P.vel.z*dt;
  var pen=collideBody([-0.9,0.9],0.55);
  if(pen>0.06)horseCtrl.speed*=Math.max(0,1-pen*2.2);
  var rad=Math.hypot(P.pos.x,P.pos.z);
  var playR=window.PLAY_RADIUS||1140;
  if(rad>playR){
    P.pos.x*=playR/rad;P.pos.z*=playR/rad;horseCtrl.speed*=0.6;
    if(elapsed-boundToastAt>7){boundToastAt=elapsed;toast('The high peaks','Too steep to ride — turn back');}
  }
  /* leap + gravity + landing dip */
  var g=groundHere;
  if(g<-0.32)g=Math.max(g,-0.78);
  if(jumpQueued){
    jumpQueued=false;
    if(P.grounded&&!P.inWater){
      P.vy=spd>2?9.2:6.4;P.grounded=false;
      spawnBurst(P.pos.x,P.pos.y+0.1,P.pos.z,10,0.9,1,0xd8c49a);
      noiseBurst(0.16,300,0.06);
    }
  }
  if(!P.grounded||P.pos.y>g+0.02){
    P.vy-=22*dt;P.pos.y+=P.vy*dt;
    if(P.pos.y<=g){
      var impact=-P.vy;
      P.pos.y=g;P.grounded=true;
      if(window.AETHERIA_WATER&&g<window.AETHERIA_WATER.level&&impact>1.2)
        window.AETHERIA_WATER.impact({type:riding?'horse':'actor',
          x:P.pos.x,z:P.pos.z,speed:impact,radius:riding?2.4:1.5,
          strength:clamp(impact/11,0.3,1.25)});P.vy=0;
      horseCtrl.landDip=Math.min(0.22,impact*0.02);
      spawnBurst(P.pos.x,g+0.1,P.pos.z,14,1.1,1.1,P.inWater?0xbfe0e8:0xd8c49a);
      noiseBurst(0.2,170,0.09);
    }
  }else{
    P.pos.y=lerp(P.pos.y,g,clamp(dt*17,0,1));
    if(Math.abs(P.pos.y-g)<0.02)P.pos.y=g;
    P.vy=0;P.grounded=true;
  }
  horseCtrl.landDip*=Math.pow(0.001,dt);
  P.strafe=turnIn;
  P.speedNow=spd;
  /* stride phase from distance travelled / stride length, so
     hooves plant instead of skating at every gait; hoofbeat dust
     and sound fire on actual footfalls in animation.js */
  if(spd>0.25&&P.grounded&&typeof horseLegPose==='function'){
    var cycleLen=horseLegPose(0,spd,false).cycleLen;
    horseState.phase+=Math.sign(horseCtrl.speed||1)*spd*dt/cycleLen*Math.PI*2;
    P.phase=horseState.phase;
  }
  if(P.inWater&&spd>0.8&&Math.random()<dt*9)
    spawnBurst(P.pos.x,P.pos.y+0.05,P.pos.z,6,0.8,1,0xbfe0e8);
  horseState.x=P.pos.x;horseState.z=P.pos.z;horseState.ry=P.facing;
  if(window.__syncDynamicColliders)window.__syncDynamicColliders();
  checkPickups();
}

function physics(dt){
  if(typeof ANIM!=='undefined'&&ANIM.dead>0){
    ANIM.dead-=dt;P.vel.x*=0.9;P.vel.z*=0.9;P.speedNow=0;
    if(ANIM.dead<=0&&typeof respawnAfterDeath==='function')
      respawnAfterDeath();
    return;
  }
  if(charSwitch)return;
  if(transitioning){transitionPhysics(dt);return;}
  if(skydiving){skyPhysics(dt);return;}
  if(driving){drivePhysics(dt);return;}
  if(riding){horsePhysics(dt);return;}
  var fwd=0,str=0;
  if(keys.KeyW||keys.ArrowUp)fwd+=1;
  if(keys.KeyS||keys.ArrowDown)fwd-=1;
  if(keys.KeyD||keys.ArrowRight)str+=1;
  if(keys.KeyA||keys.ArrowLeft)str-=1;
  fwd+=joyVec.y+gpVec.y;str+=joyVec.x+gpVec.x;
  if(autoWalk)fwd+=1;
  var mag=Math.hypot(fwd,str);
  if(mag>1){fwd/=mag;str/=mag;mag=1;}
  P.inputMag=mag;
  var wantRun=(keys.ShiftLeft||keys.ShiftRight||runToggle||gpShift)&&mag>0.1;
  if(riding&&P.stamina<=0.5)horseExhausted=true;
  if(horseExhausted&&P.stamina>28)horseExhausted=false;
  var sprinting=wantRun&&P.stamina>1&&!P.inWater&&!(riding&&horseExhausted);
  if(sprinting)P.stamina=Math.max(0,P.stamina-dt*(riding?7.5:17));
  else P.stamina=Math.min(100,P.stamina+dt*(mag>0.1?(riding?5.5:8):15));
  if(P.hp<100)P.hp=Math.min(100,P.hp+dt*1.1);

  var fx=-Math.sin(camYaw),fz=-Math.cos(camYaw);
  var rx=-fz,rz=fx;
  var wishX=fx*fwd+rx*str,wishZ=fz*fwd+rz*str;
  var groundHere=groundAt(P.pos.x,P.pos.z);
  __evalWetState(P.pos.x,P.pos.z,P.pos.y,groundHere);
  /* on-foot speeds a human gait can actually match: 3.1 m/s brisk
     walk / 6.7 sprint (4.25 forced a 3-steps/sec penguin shuffle) */
  var speed=(riding?(sprinting?15.6:7.4):(sprinting?6.7:3.1))*(P.inWater?(riding?0.42:0.48):1);
  P.swimming=!riding&&groundHere<-1.05;
  if(P.swimming)speed=sprinting?3.1:2.25;
  if(typeof LOCO!=='undefined'&&LOCO.crouchW>0.5&&!riding)
    speed=Math.min(speed,1.7);
  /* uphill slows you; a true cliff face (slope > ~0.95, 44 deg)
     cannot be walked up at all — you slide along the contour
     instead of strolling up a rock wall. Space into it climbs. */
  if(mag>0.1&&P.grounded){
    var ahead=groundAt(P.pos.x+wishX*1.4,P.pos.z+wishZ*1.4);
    var slope=(ahead-groundHere)/1.4;
    if(slope>0.25)speed*=clamp(1-(slope-0.25)*0.55,0.32,1);
    if(slope>0.95&&!(typeof LOCO!=='undefined'&&LOCO.climb)){
      var gx=(groundAt(P.pos.x+1.2,P.pos.z)-groundAt(P.pos.x-1.2,P.pos.z))/2.4;
      var gz=(groundAt(P.pos.x,P.pos.z+1.2)-groundAt(P.pos.x,P.pos.z-1.2))/2.4;
      var gl=Math.hypot(gx,gz);
      if(gl>0.01){
        var upDot=(wishX*gx+wishZ*gz)/gl;
        if(upDot>0){
          wishX-=gx/gl*upDot;wishZ-=gz/gl*upDot;
          var wl=Math.hypot(wishX,wishZ);
          if(wl>0.01){wishX/=wl;wishZ/=wl;}else{wishX=0;wishZ=0;}
          speed*=0.55;
        }
      }
    }
  }
  var accel=P.grounded?(riding?2.6:11):3.2;
  if(riding&&P.grounded){
    /* heavy animal: slow to launch, strong through the gaits, long stop */
    var curSp=Math.hypot(P.vel.x,P.vel.z);
    var gaitAccel=curSp<2?1.7:curSp<6?2.4:curSp<10?2.9:2.2;
    var targetSp=mag>0.1?speed:0;
    accel=targetSp>curSp?gaitAccel:2.0;
    /* turning inertia: wish direction bends instead of snapping at speed */
    if(curSp>3&&mag>0.1){
      var curA=Math.atan2(P.vel.x,P.vel.z),wishA=Math.atan2(wishX,wishZ);
      var maxTurn=dt*clamp(2.6-curSp*0.11,0.75,2.6);
      var dA=((wishA-curA+Math.PI*3)%(Math.PI*2))-Math.PI;
      var turnA=clamp(dA,-maxTurn,maxTurn);
      horseLean=lerp(horseLean,clamp(-turnA/Math.max(dt,0.001)*0.045,-0.24,0.24),clamp(dt*5,0,1));
      var na=curA+turnA;
      wishX=Math.sin(na);wishZ=Math.cos(na);
    }else horseLean=lerp(horseLean,0,clamp(dt*4,0,1));
  }
  if(P.grounded&&!riding){
    var curSp2=Math.hypot(P.vel.x,P.vel.z);
    if(keys.__joySprint&&speed>0.5&&P.stamina>6)speed=Math.max(speed,6.7);
    var dvx=wishX*speed-P.vel.x,dvz=wishZ*speed-P.vel.z;
    var dvLen=Math.hypot(dvx,dvz);
    var maxAccel=mag>0.1?lerp(12.0,6.2,sstep(0,7.6,curSp2)):14.5;
    if(P.inWater)maxAccel*=0.58;
    var dvMax=maxAccel*dt;
    if(dvLen>dvMax){dvx*=dvMax/dvLen;dvz*=dvMax/dvLen;}
    P.vel.x+=dvx;P.vel.z+=dvz;
  }else{
    P.vel.x=lerp(P.vel.x,wishX*speed,clamp(accel*dt,0,1));
    P.vel.z=lerp(P.vel.z,wishZ*speed,clamp(accel*dt,0,1));
  }
  P.pos.x+=P.vel.x*dt;
  P.pos.z+=P.vel.z*dt;

  /* body collision: horse uses two circles along its length */
  if(riding)collideBody([-0.85,0.85],0.55);
  else collideBody([0],0.36);
  /* valley bounds */
  var rad=gameMode==='car'?Math.hypot(P.pos.x-CM.x,P.pos.z-CM.z)
    :Math.hypot(P.pos.x,P.pos.z);
  var radMax=gameMode==='car'?168:(window.PLAY_RADIUS||1140);
  if(rad>radMax){
    if(gameMode==='car'){
      P.pos.x=CM.x+(P.pos.x-CM.x)*radMax/rad;
      P.pos.z=CM.z+(P.pos.z-CM.z)*radMax/rad;
    }else{var pr=window.PLAY_RADIUS||1140;P.pos.x*=pr/rad;P.pos.z*=pr/rad;}
    if(elapsed-boundToastAt>7){boundToastAt=elapsed;toast('The high peaks','Too steep to climb — turn back');}
  }
  /* wall/slope climb: Space into a steep slope grabs on; W climbs
     up, S down, A/D traverse, no input hangs idle, Space jumps off */
  if(typeof LOCO!=='undefined'&&LOCO.climb){
    var cl=LOCO.climb;cl.t+=dt;
    var cFwd=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)
      +joyVec.y+gpVec.y;
    var cLat=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)
      +joyVec.x+gpVec.x;
    LOCO.climbDir=Math.abs(cLat)>0.35?(cLat>0?'climb-climbRight':'climb-climbLeft')
      :cFwd>0.25?'climb-climbUp':cFwd<-0.25?'climb-climbDown':'climb-climbIdle';
    var cSin=Math.sin(P.facing),cCos=Math.cos(P.facing);
    P.pos.x+=(cSin*clamp(cFwd,-1,1)*0.95+cCos*clamp(cLat,-1,1)*0.8)*dt;
    P.pos.z+=(cCos*clamp(cFwd,-1,1)*0.95-cSin*clamp(cLat,-1,1)*0.8)*dt;
    P.pos.y=groundAt(P.pos.x,P.pos.z);
    P.vel.set(0,0,0);P.vy=0;P.speedNow=0;P.grounded=true;
    var slopeNow=(groundAt(P.pos.x+cSin*1.6,P.pos.z+cCos*1.6)
      -groundAt(P.pos.x-cSin*1.6,P.pos.z-cCos*1.6))/3.2;
    if(jumpQueued){jumpQueued=false;LOCO.climb=null;
      P.vy=6.8;P.grounded=false;LOCO.airT=0.02;
      P.vel.x=-cSin*2.2;P.vel.z=-cCos*2.2;}
    else if(cl.t>6||slopeNow<0.42&&cl.t>0.8)LOCO.climb=null;
    checkPickups();return;
  }
  /* mantle / climb: jump toward a rock, fence or crate with W held
     and Wade hangs, then mantles on top (climb-hang -> climb-mantle) */
  if(typeof LOCO!=='undefined'&&LOCO.mantle){
    var mt=LOCO.mantle;mt.t+=dt/0.72;
    var mk=clamp(mt.t,0,1),me=mk*mk*(3-2*mk);
    P.pos.x=lerp(mt.fx,mt.tx,me);P.pos.z=lerp(mt.fz,mt.tz,me);
    P.pos.y=lerp(mt.fy,mt.ty,me)+Math.sin(mk*Math.PI)*0.22;
    P.vel.set(0,0,0);P.vy=0;P.speedNow=0;
    if(mk>=1){LOCO.mantle=null;P.grounded=true;
      if(typeof animPlay==='function')animPlay('climb-climbUp',0.7,0.6);}
    checkPickups();return;
  }
  if(typeof LOCO!=='undefined'&&!P.grounded&&P.vy<2.6&&mag>0.25&&
     !P.swimming&&elapsed-(LOCO.mantleAt||-9)>1.2){
    var nearMantle=collidersNear(P.pos.x,P.pos.z);
    for(var ci2=0;ci2<nearMantle.length;ci2++){
      var cc=nearMantle[ci2];if(cc.r===undefined)continue;
      if(cc.r<0.28||cc.r>1.25)continue;
      var cdx=cc.x-P.pos.x,cdz=cc.z-P.pos.z;
      var cdist=Math.hypot(cdx,cdz);
      if(cdist<cc.r+0.85&&cdist>0.01&&
         (cdx*Math.sin(P.facing)+cdz*Math.cos(P.facing))/cdist>0.55){
        var topY=groundAt(cc.x,cc.z)+1.02;
        if(P.pos.y>topY-1.35&&P.pos.y<topY+0.25){
          LOCO.mantleAt=elapsed;
          LOCO.mantle={t:0,fx:P.pos.x,fy:P.pos.y,fz:P.pos.z,
            tx:cc.x+cdx/cdist*(cc.r+0.42),ty:topY,
            tz:cc.z+cdz/cdist*(cc.r+0.42)};
          if(typeof animPlay==='function'){
            animPlay('climb-hang',0.95,0.45);
            setTimeout(function(){
              if(typeof animPlay==='function')
                animPlay('climb-mantle',0.95,0.8);
            },260);
          }
          noiseBurst(0.12,500,0.04);
          break;
        }
      }
    }
    if(LOCO.mantle){checkPickups();return;}
  }
  /* gravity / ground */
  var g=groundAt(P.pos.x,P.pos.z);
  if(g<-0.32)g=Math.max(g,-0.78);           /* wade / swim surface */
  /* jump: press buffers, crouch anticipation (0.12 s standing,
     0.07 s running) sells the launch, coyote time forgives ledge
     edges, releasing Space early cuts the rise (variable height) */
  if(jumpQueued){
    jumpQueued=false;
    if(typeof LOCO!=='undefined')LOCO.jumpBuffer=0.16;
  }
  if(typeof LOCO!=='undefined'&&LOCO.jumpBuffer>0&&LOCO.antT<=0){
    if(P.swimming){
      LOCO.jumpBuffer=0;P.vy=5.6;P.grounded=false;LOCO.airT=0;
      spawnBurst(P.pos.x,-0.1,P.pos.z,16,1,1.2,0xbfe0e8);
      noiseBurst(0.2,800,0.07);
    }else if(P.grounded&&!P.inWater){
      LOCO.jumpBuffer=0;
      var slopeTrig=(groundAt(P.pos.x+Math.sin(P.facing)*1.6,
          P.pos.z+Math.cos(P.facing)*1.6)
        -groundAt(P.pos.x-Math.sin(P.facing)*1.6,
          P.pos.z-Math.cos(P.facing)*1.6))/3.2;
      if(slopeTrig>0.8&&mag>0.2){
        LOCO.climb={t:0};LOCO.climbDir='climb-climbUp';
        toast('Climbing','W up · S down · A/D traverse · Space jump off');
        noiseBurst(0.14,460,0.05);
        checkPickups();return;
      }
      LOCO.antRunning=P.speedNow>2.2;
      LOCO.antDur=LOCO.antRunning?0.07:0.12;
      LOCO.antT=LOCO.antDur;
    }else if(!P.grounded&&LOCO.coyote>0&&P.vy<1.5){
      LOCO.jumpBuffer=0;LOCO.coyote=0;
      P.vy=7.9;P.grounded=false;LOCO.airT=0.02;
      noiseBurst(0.14,420,0.05);
    }
  }
  if(typeof LOCO!=='undefined'&&LOCO.antT>0){
    LOCO.antT-=dt;
    P.vel.x*=Math.pow(0.25,dt);P.vel.z*=Math.pow(0.25,dt);
    if(LOCO.antT<=0&&P.grounded){
      var launchSpd=Math.hypot(P.vel.x,P.vel.z);
      P.vy=7.7+Math.min(launchSpd,7.6)*0.2;
      P.grounded=false;LOCO.airT=0;
      LOCO.vaultT=launchSpd>5.4?0.55:0;
      spawnBurst(P.pos.x,P.pos.y+0.08,P.pos.z,8,0.75,0.9,0xd8c49a);
      noiseBurst(0.14,420,0.05);
    }
  }
  if(!P.grounded&&!keys.Space&&P.vy>3.4&&typeof LOCO!=='undefined'&&
     LOCO.airT>0.05&&LOCO.airT<0.4&&!riding)
    P.vy=3.4; /* short hop when Space is tapped */
  if(P.swimming&&P.vy<=0.5&&P.pos.y<-0.35){
    /* buoyancy: chest at the surface with gentle wave bob */
    var bob=Math.sin((typeof elapsed==='number'?elapsed:0)*2.4)*0.065;
    P.pos.y=lerp(P.pos.y,-0.72+bob,clamp(dt*4.5,0,1));
    P.vy=0;P.grounded=true;
  }else if(!P.grounded||P.pos.y>g+0.02){
    P.vy-=22*dt;
    P.pos.y+=P.vy*dt;
    if(P.pos.y<=g){
      var impact=-P.vy;
      P.pos.y=g;P.grounded=true;
      if(window.AETHERIA_WATER&&g<window.AETHERIA_WATER.level&&impact>1.2)
        window.AETHERIA_WATER.impact({type:riding?'horse':'actor',
          x:P.pos.x,z:P.pos.z,speed:impact,radius:riding?2.4:1.5,
          strength:clamp(impact/11,0.3,1.25)});
      if(impact>2.2&&typeof locoLand==='function')locoLand(impact);
      if(impact>=12){P.vel.x*=0.35;P.vel.z*=0.35;} /* stagger stop */
      if(impact>3.5)landCrouch=Math.min(0.32,impact*0.022);
      if(impact>6){
        spawnBurst(P.pos.x,g+0.1,P.pos.z,Math.min(22,impact*1.6),1.1,1.2,0xd8c49a);
        noiseBurst(0.2,240,Math.min(0.16,impact*0.012));
      }
      if(impact>13.5){
        P.hp=Math.max(8,P.hp-(impact-13.5)*4.5);
        toast('Hard landing','Rest at the campfire to recover');
      }
      P.vy=0;
    }
  }else{
    P.pos.y=lerp(P.pos.y,g,clamp(dt*17,0,1));
    if(Math.abs(P.pos.y-g)<0.02)P.pos.y=g;
    P.vy=0;P.grounded=true;
  }
  P.strafe=str;
  P.speedNow=Math.hypot(P.vel.x,P.vel.z);
  if(P.speedNow>0.35){
    /* facing turns at a human rate: quick at walk, carving at
       sprint — the plant foot and lean sell the direction change */
    var targetFacing=Math.atan2(P.vel.x,P.vel.z);
    var dFace=((targetFacing-P.facing+Math.PI*3)%(Math.PI*2))-Math.PI;
    var maxTurnRate=lerp(7.5,2.6,sstep(0.5,7.6,P.speedNow));
    P.facing+=clamp(dFace,-maxTurnRate*dt,maxTurnRate*dt);
  }else if(mag>0.15&&P.grounded){
    /* turn in place toward input with shuffle steps (locomotion) */
    var wishFacing=Math.atan2(wishX,wishZ);
    var dWish=((wishFacing-P.facing+Math.PI*3)%(Math.PI*2))-Math.PI;
    P.facing+=clamp(dWish,-2.7*dt,2.7*dt);
  }
  if(P.inWater&&P.speedNow>0.6){
    splashTimer-=dt;
    if(splashTimer<=0){splashTimer=0.24;
      spawnBurst(P.pos.x,0.03,P.pos.z,5,0.7,0.9,0xbfe0e8);}
  }
  checkPickups();
}
function checkPickups(){
  nuggets.forEach(function(n){
    if(n.taken)return;
    if(Math.hypot(n.x-P.pos.x,n.z-P.pos.z)<1.75&&Math.abs(n.y-(P.pos.y+0.9))<2.3){
      n.taken=true;n.g.visible=false;P.gold++;
      if(P.speedNow<2.6&&typeof animPlay==='function')
        animPlay('interact-pickup',0.85);
      spawnBurst(n.x,n.y,n.z,26,1.3,2.2,0xffd75e);
      tone(880,0.35,0.07,'sine');tone(1318,0.5,0.06,'sine',0.1);tone(1760,0.65,0.045,'sine',0.2);
      if(P.gold>=8){
        $('winText').textContent='All eight nuggets recovered, with '+P.found+' of '+landmarks.length+' landmarks discovered. Aetheria remembers your name.';
        setTimeout(function(){$('win').style.display='flex';},850);
        toast('Valley Legend','All eight nuggets recovered');
        if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.sting('nuggets');
        if(typeof showSubtitle==='function')showSubtitle('Wade',
          'All eight. Valley Legend — that has a ring to it.',4.5);
      }else{
        toast('Gold nugget '+P.gold+' of 8','Recovered near '+n.label);
      }
      refreshObjective();
    }
  });
  landmarks.forEach(function(l){
    if(l.found)return;
    if(Math.hypot(l.x-P.pos.x,l.z-P.pos.z)<l.r){
      l.found=true;P.found++;
      toast(l.name,l.sub+' · Landmark '+P.found+' of 6');
      tone(523,0.5,0.05,'triangle');tone(784,0.7,0.04,'triangle',0.16);
      refreshObjective();
    }
  });
}

