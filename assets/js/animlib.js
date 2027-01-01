/* AETHERIA — Twin Worlds · assets/js/animlib.js
   Procedural animation library.

   Wade is an unrigged single-mesh image-to-3D model (0 skins,
   0 clips in the GLB), so there is no skeleton to play mocap on.
   Instead every animation here is a parametric pose function over
   the shared joint channels (body/head/shoulders/elbows/hips/
   knees/ankles/coat). The same pose drives Wade's GPU deformation
   rig (deform.js), Nova's jointed GLB and the sculpted fallback.

   Clips are generated parametrically — direction x speed x side x
   tier variants are distinct poses from one generator, the way a
   real locomotion set is built — and every clip in the registry
   can be previewed in game (backquote opens the library panel,
   , and . cycle clips). assets/ANIMATIONS.md lists the full set
   and which ones fire contextually vs preview/emote only. */

/* ---------- pose channels ---------- */
/* Signs: shoulder/hip x negative = limb forward/up, positive =
   back. Elbow x negative = forearm folds forward. Knee x positive
   = shin folds back. Body pitch positive = lean forward. */
var POSE_DEF={by:0,bx:0,pitch:0.01,yaw:0,roll:0,hyaw:0,hpitch:0,hroll:0,
  sLx:0,sLz:-0.09,eL:-0.16,sRx:0,sRz:0.09,eR:-0.16,
  hipLx:0,hipLz:0,kneeL:0.03,ankL:0,hipRx:0,hipRz:0,kneeR:0.03,ankR:0,
  coat:0,pelvisYaw:0};
var POSE_KEYS=Object.keys(POSE_DEF);
function poseFull(partial){
  var p={},i,k;
  for(i=0;i<POSE_KEYS.length;i++){k=POSE_KEYS[i];
    p[k]=(partial&&partial[k]!=null)?partial[k]:POSE_DEF[k];}
  return p;
}
function poseLerp(a,b,t){
  var p={},i,k;
  for(i=0;i<POSE_KEYS.length;i++){k=POSE_KEYS[i];
    p[k]=a[k]+(b[k]-a[k])*t;}
  return p;
}
function poseScale(partial,k){ /* scale deviation from neutral */
  var p={},key;
  for(key in partial)p[key]=POSE_DEF[key]+(partial[key]-POSE_DEF[key])*k;
  return p;
}
function poseMirror(partial){
  var p={},key;
  var swap={sLx:'sRx',sRx:'sLx',eL:'eR',eR:'eL',
    hipLx:'hipRx',hipRx:'hipLx',kneeL:'kneeR',kneeR:'kneeL',
    ankL:'ankR',ankR:'ankL'};
  var neg={bx:1,yaw:1,roll:1,hyaw:1,hroll:1,pelvisYaw:1,
    hipLz:1,hipRz:1};
  for(key in partial){
    if(key==='sLz')p.sRz=-partial.sLz;
    else if(key==='sRz')p.sLz=-partial.sRz;
    else if(swap[key])p[swap[key]]=partial[key];
    else if(neg[key])p[key]=-partial[key];
    else p[key]=partial[key];
  }
  return p;
}
function easeIO(t){t=clamp(t,0,1);return t*t*(3-2*t);}
function easeOut(t){t=clamp(t,0,1);return 1-(1-t)*(1-t)*(1-t);}
/* keyframed clip body: keys = [[t,partialPose],...] t in 0..1 */
function keyed(keys,loop){
  var full=keys.map(function(k){return[k[0],poseFull(k[1])];});
  return function(u){
    u=loop?((u%1)+1)%1:clamp(u,0,1);
    var i,a,b;
    for(i=0;i<full.length;i++){
      a=full[i];b=full[(i+1)%full.length];
      var bu=b[0];if(bu<=a[0])bu+=1;
      var uu=u;if(uu<a[0])uu+=1;
      if(uu>=a[0]&&uu<=bu){
        var t=(uu-a[0])/Math.max(1e-6,bu-a[0]);
        return poseLerp(a[1],b[1],easeIO(t));
      }
    }
    return full[0][1];
  };
}
/* cyclic gait pose: amp = stride size, dir = movement direction
   relative to facing (0 fwd, +PI/2 right strafe, PI backward) */
function gaitPose(amp,dir,crouch){
  return function(u,ctx){
    var ph=(ctx&&ctx.phase!=null)?ctx.phase:u;
    var s=Math.sin(ph*Math.PI*2),c=Math.cos(ph*Math.PI*2);
    var fwd=Math.cos(dir),lat=Math.sin(dir);
    var a=amp*(0.25+0.75*Math.abs(fwd));
    var p=poseFull({
      by:-Math.abs(c)*0.022*amp-(crouch?0.3:0),
      pitch:0.04+amp*0.09+(crouch?0.34:0)-Math.max(0,-fwd)*0.06,
      yaw:-dir*0.32+s*0.07*amp*fwd,
      roll:lat*0.1-s*0.018*amp,
      hyaw:dir*0.45-s*0.04*amp,hpitch:(crouch?0.12:-amp*0.05),
      sLx:s*0.54*a*fwd,sRx:-s*0.54*a*fwd,
      sLz:-0.035-Math.abs(lat)*0.4-lat*0.25,
      sRz:0.035+Math.abs(lat)*0.4-lat*0.25,
      eL:-0.28-amp*0.42-Math.max(0,-s)*0.28*amp,
      eR:-0.28-amp*0.42-Math.max(0,s)*0.28*amp,
      hipLx:-s*0.62*a-(crouch?0.66:0),hipRx:s*0.62*a-(crouch?0.66:0),
      hipLz:lat*0.22+s*lat*0.18,hipRz:lat*0.22-s*lat*0.18,
      kneeL:Math.max(0,-c)*0.85*amp+0.05+(crouch?0.88:0),
      kneeR:Math.max(0,c)*0.85*amp+0.05+(crouch?0.88:0),
      ankL:Math.sin(ph*Math.PI*2+0.9)*0.38*amp+(crouch?0.3:0),
      ankR:Math.sin(ph*Math.PI*2+Math.PI+0.9)*0.38*amp+(crouch?0.3:0),
      coat:amp*0.05,pelvisYaw:s*0.09*amp*fwd
    });
    return p;
  };
}

/* ---------- clip registry ---------- */
var ANIM_CLIPS=[],ANIM_BY_ID={};
function addClip(id,name,cat,dur,loop,poseFn,ctx){
  var clip={id:id,name:name,cat:cat,dur:dur,loop:!!loop,
    pose:poseFn,ctx:ctx||'both'};
  ANIM_CLIPS.push(clip);ANIM_BY_ID[id]=clip;return clip;
}
function addKeyed(id,name,cat,dur,loop,keys,ctx){
  return addClip(id,name,cat,dur,loop,keyed(keys,loop),ctx);
}
var DIRS=[['fwd','Forward',0],['fwdR','Forward-Right',Math.PI/4],
  ['right','Strafe Right',Math.PI/2],['backR','Backward-Right',3*Math.PI/4],
  ['back','Backward',Math.PI],['backL','Backward-Left',-3*Math.PI/4],
  ['left','Strafe Left',-Math.PI/2],['fwdL','Forward-Left',-Math.PI/4]];

(function buildLibrary(){
  var i,j;
  /* ===== idle variants (fire after standing still) ===== */
  var idleDefs=[
    ['breathe','Idle Breathe',[[0,{}],[0.5,{by:0.014,sLx:0.05,sRx:-0.05,pitch:0.02}],[1,{}]]],
    ['lookL','Look Left',[[0,{}],[0.3,{hyaw:0.65,yaw:0.14}],[0.7,{hyaw:0.65,yaw:0.14}],[1,{}]]],
    ['lookR','Look Right',[[0,{}],[0.3,{hyaw:-0.65,yaw:-0.14}],[0.7,{hyaw:-0.65,yaw:-0.14}],[1,{}]]],
    ['lookUp','Look Up (sky check)',[[0,{}],[0.35,{hpitch:-0.42,sRx:-0.5,eR:-0.9}],[0.75,{hpitch:-0.42}],[1,{}]]],
    ['lookDown','Look Down (tracks)',[[0,{}],[0.35,{hpitch:0.48,pitch:0.16,by:-0.03}],[0.75,{hpitch:0.48,pitch:0.16}],[1,{}]]],
    ['shiftL','Weight Shift Left',[[0,{}],[0.4,{bx:-0.055,roll:0.07,hipLz:-0.06,kneeR:0.16}],[1,{}]]],
    ['shiftR','Weight Shift Right',[[0,{}],[0.4,{bx:0.055,roll:-0.07,hipRz:0.06,kneeL:0.16}],[1,{}]]],
    ['handsHips','Hands on Hips',[[0,{}],[0.3,{sLz:-0.62,sRz:0.62,eL:-1.15,eR:-1.15,pitch:-0.03,hyaw:0.2}],[0.8,{sLz:-0.62,sRz:0.62,eL:-1.15,eR:-1.15,pitch:-0.03}],[1,{}]]],
    ['armsCross','Arms Crossed',[[0,{}],[0.3,{sLx:-0.55,sRx:-0.62,eL:-2.05,eR:-1.9,sLz:0.18,sRz:-0.14,pitch:0.05}],[0.85,{sLx:-0.55,sRx:-0.62,eL:-2.05,eR:-1.9,sLz:0.18,sRz:-0.14}],[1,{}]]],
    ['hatTip','Hat Tip',[[0,{}],[0.35,{sRx:-2.25,eR:-0.7,hpitch:0.24,pitch:0.12}],[0.6,{sRx:-2.25,eR:-0.7,hpitch:0.24,pitch:0.12}],[1,{}]]],
    ['adjustHat','Adjust Hat',[[0,{}],[0.3,{sRx:-2.5,eR:-0.95,hpitch:0.1,roll:0.05}],[0.55,{sRx:-2.42,eR:-1.1,roll:-0.04}],[1,{}]]],
    ['stretch','Stretch (arms overhead)',[[0,{}],[0.4,{sLx:-2.95,sRx:-2.95,eL:-0.12,eR:-0.12,pitch:-0.1,by:0.035,hpitch:-0.3}],[0.7,{sLx:-2.95,sRx:-2.95,pitch:-0.1,by:0.035}],[1,{}]]],
    ['neckRoll','Neck Roll',[[0,{}],[0.3,{hroll:0.34,hpitch:0.14}],[0.6,{hroll:-0.34,hpitch:0.14}],[1,{}]]],
    ['shoulderRoll','Shoulder Roll',[[0,{}],[0.3,{sLx:-0.5,sRx:0.4,roll:0.06}],[0.6,{sLx:0.4,sRx:-0.5,roll:-0.06}],[1,{}]]],
    ['toeTapL','Impatient Toe Tap L',[[0,{}],[0.25,{ankL:-0.42,kneeL:0.12,sLz:-0.5,eL:-1.1,sRz:0.5,eR:-1.1}],[0.5,{ankL:0.1,sLz:-0.5,eL:-1.1,sRz:0.5,eR:-1.1}],[0.75,{ankL:-0.42,sLz:-0.5,eL:-1.1,sRz:0.5,eR:-1.1}],[1,{}]]],
    ['toeTapR','Impatient Toe Tap R',[[0,{}],[0.25,{ankR:-0.42,kneeR:0.12,sLz:-0.5,eL:-1.1,sRz:0.5,eR:-1.1}],[0.5,{ankR:0.1,sLz:-0.5,eL:-1.1,sRz:0.5,eR:-1.1}],[0.75,{ankR:-0.42,sLz:-0.5,eL:-1.1,sRz:0.5,eR:-1.1}],[1,{}]]],
    ['shiver','Shiver (cold)',[[0,{by:-0.02,pitch:0.14,sLx:-0.5,sRx:-0.5,eL:-1.7,eR:-1.7}],[0.25,{by:-0.028,roll:0.03,pitch:0.15,sLx:-0.52,sRx:-0.48,eL:-1.75,eR:-1.65}],[0.5,{by:-0.02,roll:-0.03,pitch:0.14,sLx:-0.48,sRx:-0.52,eL:-1.65,eR:-1.75}],[0.75,{by:-0.028,roll:0.03,pitch:0.15}],[1,{by:-0.02,pitch:0.14,sLx:-0.5,sRx:-0.5,eL:-1.7,eR:-1.7}]]],
    ['warmHands','Warm Hands (rub)',[[0,{}],[0.3,{sLx:-0.72,sRx:-0.72,eL:-0.85,eR:-0.85,sLz:0.12,sRz:-0.12,hpitch:0.22}],[0.5,{sLx:-0.66,sRx:-0.78,eL:-0.95,eR:-0.75,hpitch:0.22}],[0.7,{sLx:-0.78,sRx:-0.66,eL:-0.75,eR:-0.95,hpitch:0.22}],[1,{}]]],
    ['scan','Scan Horizon (hand shade)',[[0,{}],[0.3,{sRx:-1.95,eR:-1.55,hyaw:0.45,yaw:0.16}],[0.65,{sRx:-1.95,eR:-1.55,hyaw:-0.45,yaw:-0.16}],[1,{}]]],
    ['sigh','Sigh (shoulders drop)',[[0,{}],[0.35,{by:0.02,pitch:-0.02,hpitch:-0.12}],[0.65,{by:-0.025,pitch:0.1,hpitch:0.26,sLx:0.14,sRx:0.14}],[1,{}]]],
    ['dustCoat','Dust Off Coat',[[0,{}],[0.3,{sRx:-0.45,eR:-0.4,pitch:0.18,hpitch:0.3}],[0.5,{sRx:-0.2,eR:-0.9,sLx:-0.4,eL:-0.4,hpitch:0.3}],[0.7,{sLx:-0.15,eL:-0.9,sRx:-0.4,eR:-0.4,hpitch:0.3}],[1,{}]]],
    ['yawn','Yawn (cover mouth)',[[0,{}],[0.35,{sRx:-1.75,eR:-2.15,hpitch:-0.16,pitch:-0.04}],[0.7,{sRx:-1.75,eR:-2.15,hpitch:-0.1}],[1,{}]]],
    ['leanBack','Lean Back (relaxed)',[[0,{}],[0.4,{pitch:-0.11,by:0.012,sLx:0.22,sRx:0.22,hipLx:-0.14,kneeL:0.2,hyaw:-0.25}],[0.85,{pitch:-0.11,sLx:0.22,sRx:0.22,hipLx:-0.14,kneeL:0.2}],[1,{}]]],
    ['crouchRest','Crouch Rest',[[0,{}],[0.35,{by:-0.42,pitch:0.34,hipLx:-1.05,hipRx:-0.9,kneeL:1.75,kneeR:1.6,ankL:0.55,ankR:0.5,sLx:-0.5,sRx:-0.5,eL:-0.35,eR:-0.35,hpitch:-0.18}],[0.85,{by:-0.42,pitch:0.34,hipLx:-1.05,hipRx:-0.9,kneeL:1.75,kneeR:1.6,ankL:0.55,ankR:0.5,sLx:-0.5,sRx:-0.5,hpitch:-0.18}],[1,{}]]]
  ];
  idleDefs.forEach(function(d){
    addKeyed('idle-'+d[0],d[1],'Idle',3.2,true,d[2],'both');
  });

  /* ===== locomotion: speed tier x direction ===== */
  var tiers=[['walk','Walk',0.55],['jog','Jog',0.78],
    ['run','Run',0.95],['sprint','Sprint',1.12]];
  tiers.forEach(function(tier){
    DIRS.forEach(function(d){
      addClip('loco-'+tier[0]+'-'+d[0],tier[1]+' '+d[1],'Locomotion',
        1.1-tier[2]*0.45,true,gaitPose(tier[2],d[2],false),'both');
    });
  });
  DIRS.forEach(function(d){
    addClip('loco-crouch-'+d[0],'Crouch Walk '+d[1],'Locomotion',
      1.3,true,gaitPose(0.42,d[2],true),'both');
  });
  /* starts, stops, turns */
  [['startWalk','Start Step (walk)',0.5,0.55],['startRun','Start Step (run)',1.0,0.42],
   ['stopWalk','Stop Steps (walk)',-0.5,0.55],['stopRun','Stop Skid (run)',-1.15,0.5]
  ].forEach(function(s){
    addKeyed('loco-'+s[0],s[1],'Locomotion',s[3],false,[
      [0,{pitch:0.02}],[0.35,{pitch:s[2]*0.16,by:-0.045,
        hipLx:-0.62*Math.sign(s[2]),kneeL:0.72,hipRx:0.4*Math.sign(s[2]),
        sLx:0.55*Math.sign(s[2]),sRx:-0.55*Math.sign(s[2]),coat:0.05}],
      [0.75,{pitch:s[2]*0.07,by:-0.015,hipLx:-0.2*Math.sign(s[2]),kneeL:0.3}],
      [1,{}]],'both');
  });
  [45,90,180].forEach(function(deg){
    [-1,1].forEach(function(sd){
      var side=sd<0?'L':'R';
      addKeyed('loco-turn'+deg+side,'Turn In Place '+deg+'° '+
        (sd<0?'Left':'Right'),'Locomotion',0.32+deg/220,false,[
        [0,{}],[0.4,{yaw:sd*deg*Math.PI/360,roll:sd*0.09,by:-0.035,
          hipLx:sd<0?-0.42:0.3,kneeL:0.62,hipRx:sd<0?0.3:-0.42,kneeR:0.62,
          sLx:sd*0.4,sRx:-sd*0.4,hyaw:sd*0.3}],
        [0.8,{yaw:sd*deg*Math.PI/180*0.92,by:-0.01}],[1,{yaw:0}]],'both');
    });
  });
  /* slope / condition gaits */
  [['uphillWalk','Uphill Walk',0.5,0.24],['uphillRun','Uphill Run',0.9,0.3],
   ['downhillWalk','Downhill Walk',0.5,-0.14],['downhillRun','Downhill Run',0.95,-0.2]
  ].forEach(function(s){
    var base=gaitPose(s[2],0,false);
    addClip('loco-'+s[0],s[1],'Locomotion',1-s[2]*0.4,true,function(u,ctx){
      var p=base(u,ctx);p.pitch+=s[3];p.hpitch-=s[3]*0.7;
      p.ankL+=s[3]*0.8;p.ankR+=s[3]*0.8;return p;},'both');
  });
  [['limpWalk','Injured Limp Walk',0.45],['limpRun','Injured Limp Run',0.8],
   ['tiredWalk','Exhausted Walk',0.42],['stealthWalk','Stealth Walk',0.4]
  ].forEach(function(s){
    var base=gaitPose(s[2],0,s[0]==='stealthWalk');
    addClip('loco-'+s[0],s[1],'Locomotion',1.15,true,function(u,ctx){
      var p=base(u,ctx),ph=(ctx&&ctx.phase!=null)?ctx.phase:u;
      var sn=Math.sin(ph*Math.PI*2);
      if(s[0].indexOf('limp')===0){
        p.by-=Math.max(0,sn)*0.07;p.roll+=sn*0.09;p.kneeR*=0.35;
        p.sRx=-0.62;p.eR=-1.5;p.pitch+=0.14;p.hpitch+=0.16;
      }else if(s[0]==='tiredWalk'){
        p.pitch+=0.2;p.hpitch+=0.3;p.sLx*=0.4;p.sRx*=0.4;p.by-=0.03;
      }else{p.sLx*=0.35;p.sRx*=0.35;p.hyaw+=Math.sin(ph*3.1)*0.3;}
      return p;},'both');
  });

  /* ===== jump / fall / land (the fixed set) ===== */
  addKeyed('jump-anticipation','Jump Anticipation (crouch)','Jump',0.24,false,[
    [0,{}],[0.7,{by:-0.17,pitch:0.2,hipLx:-0.58,hipRx:-0.58,kneeL:0.88,kneeR:0.88,
      ankL:0.38,ankR:0.38,sLx:0.58,sRx:0.58,eL:-0.28,eR:-0.28,hpitch:-0.14,coat:0.02}],
    [1,{by:-0.185,pitch:0.22,hipLx:-0.62,hipRx:-0.62,kneeL:0.94,kneeR:0.94,
      ankL:0.4,ankR:0.4,sLx:0.64,sRx:0.64,hpitch:-0.16}]],'game');
  addKeyed('jump-anticipation-run','Jump Anticipation (running)','Jump',0.16,false,[
    [0,{pitch:0.14}],[1,{by:-0.1,pitch:0.24,hipLx:-0.85,kneeL:1.0,hipRx:0.42,kneeR:0.5,
      ankL:0.35,sLx:0.7,sRx:-0.5,eL:-0.5,eR:-0.9,hpitch:-0.1}]],'game');
  addKeyed('jump-takeoff','Jump Takeoff (extension)','Jump',0.18,false,[
    [0,{by:-0.16,pitch:0.2,hipLx:-0.6,hipRx:-0.6,kneeL:0.9,kneeR:0.9,sLx:0.6,sRx:0.6}],
    [0.55,{by:0.03,pitch:0.02,hipLx:0.3,hipRx:0.34,kneeL:0.1,kneeR:0.12,
      ankL:0.62,ankR:0.62,sLx:-1.15,sRx:-1.05,sLz:-0.55,sRz:0.55,eL:-0.35,eR:-0.35,
      hpitch:-0.12,coat:0.09}],
    [1,{by:0.02,pitch:0.06,hipLx:-0.3,hipRx:0.3,kneeL:0.55,kneeR:0.45,
      ankL:0.3,ankR:0.5,sLx:-0.95,sRx:-0.8,sLz:-0.72,sRz:0.72,eL:-0.45,eR:-0.45,coat:0.1}]],'game');
  addKeyed('jump-rise','Jump Rise (tuck, arms out)','Jump',0.5,false,[
    [0,{pitch:0.06,hipLx:-0.42,kneeL:0.72,hipRx:0.3,kneeR:0.5,ankL:0.25,ankR:0.55,
      sLx:-0.9,sRx:-0.75,sLz:-0.78,sRz:0.78,eL:-0.5,eR:-0.5,hpitch:-0.06,coat:0.11}],
    [1,{pitch:0.1,hipLx:-0.58,kneeL:0.92,hipRx:0.36,kneeR:0.62,ankL:0.2,ankR:0.6,
      sLx:-0.72,sRx:-0.6,sLz:-0.92,sRz:0.92,eL:-0.55,eR:-0.55,coat:0.13}]],'game');
  addKeyed('jump-rise-standing','Jump Rise (standing, symmetric)','Jump',0.5,false,[
    [0,{hipLx:-0.4,hipRx:-0.4,kneeL:0.7,kneeR:0.7,sLx:-0.95,sRx:-0.95,sLz:-0.6,sRz:0.6,eL:-0.4,eR:-0.4,coat:0.1}],
    [1,{hipLx:-0.66,hipRx:-0.66,kneeL:1.0,kneeR:1.0,ankL:0.3,ankR:0.3,
      sLx:-0.8,sRx:-0.8,sLz:-0.85,sRz:0.85,eL:-0.5,eR:-0.5,pitch:0.08,coat:0.13}]],'game');
  addKeyed('jump-apex','Jump Apex (float)','Jump',0.4,false,[
    [0,{pitch:0.08,hipLx:-0.55,kneeL:0.85,hipRx:0.32,kneeR:0.58,
      sLx:-0.62,sRx:-0.52,sLz:-1.0,sRz:1.0,eL:-0.6,eR:-0.6,coat:0.14}],
    [1,{pitch:0.12,hipLx:-0.42,kneeL:0.7,hipRx:0.2,kneeR:0.5,
      sLx:-0.5,sRx:-0.42,sLz:-1.02,sRz:1.02,eL:-0.55,eR:-0.55,coat:0.15}]],'game');
  addKeyed('jump-fall','Fall (prepare landing)','Jump',0.5,false,[
    [0,{pitch:0.14,hipLx:-0.38,kneeL:0.62,hipRx:-0.1,kneeR:0.55,ankL:-0.15,ankR:-0.15,
      sLx:-0.42,sRx:-0.36,sLz:-0.95,sRz:0.95,eL:-0.5,eR:-0.5,hpitch:0.14,coat:0.17}],
    [1,{pitch:0.18,hipLx:-0.3,kneeL:0.55,hipRx:-0.24,kneeR:0.5,ankL:-0.28,ankR:-0.28,
      sLx:-0.3,sRx:-0.26,sLz:-0.85,sRz:0.85,eL:-0.45,eR:-0.45,hpitch:0.2,coat:0.19}]],'game');
  addKeyed('jump-fall-fast','Fall Fast (windmill balance)','Jump',0.6,true,[
    [0,{pitch:0.1,hipLx:-0.5,kneeL:0.8,hipRx:0.35,kneeR:0.6,
      sLx:-1.5,sRx:0.3,sLz:-0.7,sRz:0.7,eL:-0.4,eR:-0.4,coat:0.22}],
    [0.5,{pitch:0.14,hipLx:0.3,kneeL:0.55,hipRx:-0.45,kneeR:0.75,
      sLx:0.3,sRx:-1.5,sLz:-0.7,sRz:0.7,eL:-0.4,eR:-0.4,coat:0.22}],
    [1,{pitch:0.1,hipLx:-0.5,kneeL:0.8,hipRx:0.35,kneeR:0.6,
      sLx:-1.5,sRx:0.3,sLz:-0.7,sRz:0.7,coat:0.22}]],'both');
  [['land-soft','Land Soft',0.45,0.38],['land-firm','Land Firm',0.8,0.5],
   ['land-hard','Land Hard (deep absorb)',1.25,0.72],
   ['land-stagger','Land Stagger',1.5,0.95]].forEach(function(s){
    var k=s[2];
    addKeyed('jump-'+s[0],s[1],'Jump',s[3],false,[
      [0,{pitch:0.16,hipLx:-0.3,kneeL:0.5,hipRx:-0.24,kneeR:0.45,ankL:-0.25,ankR:-0.25,
        sLx:-0.35,sRx:-0.3,sLz:-0.8,sRz:0.8,coat:0.16}],
      [0.32,{by:-0.2*k,pitch:0.2+0.16*k,hipLx:-0.78*k,hipRx:-0.68*k,
        kneeL:1.15*k,kneeR:1.0*k,ankL:0.42*k,ankR:0.38*k,
        sLx:-0.85*k,sRx:-0.75*k,sLz:-0.45,sRz:0.45,eL:-0.3,eR:-0.3,
        hpitch:0.22*k,coat:0.1}],
      [0.68,{by:-0.09*k,pitch:0.12*k,hipLx:-0.38*k,kneeL:0.55*k,hipRx:-0.3*k,kneeR:0.48*k,
        sLx:0.25*k,sRx:0.2*k,hpitch:0.08*k}],
      [1,{}]],'game');
  });
  addKeyed('jump-land-roll','Land Roll (forward)','Jump',0.62,false,[
    [0,{pitch:0.3,hipLx:-0.7,kneeL:1.1,hipRx:-0.5,kneeR:0.9,sLx:-0.9,sRx:-0.9}],
    [0.35,{by:-0.34,pitch:1.5,hipLx:-1.5,hipRx:-1.4,kneeL:1.9,kneeR:1.85,
      sLx:-1.2,sRx:-1.2,eL:-0.7,eR:-0.7,hpitch:0.5,coat:0.16}],
    [0.7,{by:-0.2,pitch:3.4,hipLx:-1.2,hipRx:-0.7,kneeL:1.5,kneeR:1.0,sLx:-0.6,sRx:-0.4}],
    [1,{by:-0.05,pitch:6.2,hipLx:-0.45,kneeL:0.7,hipRx:0.25,kneeR:0.4,sLx:-0.4,sRx:-0.3}]],'game');
  addKeyed('jump-vault','Vault (sprint hurdle)','Jump',0.55,false,[
    [0,{pitch:0.22,hipLx:-0.9,kneeL:0.7,hipRx:0.5,kneeR:0.9,sLx:-0.8,sRx:0.5,coat:0.12}],
    [0.5,{by:0.04,pitch:0.34,hipLx:-1.25,kneeL:0.45,hipRx:-0.25,kneeR:1.55,hipRz:0.5,
      sLx:-0.3,sRx:0.75,sLz:-0.9,sRz:0.35,eR:-0.25,coat:0.17}],
    [1,{pitch:0.16,hipLx:-0.35,kneeL:0.55,hipRx:0.4,kneeR:0.6,sLx:0.4,sRx:-0.6,coat:0.12}]],'game');
  /* climb / mantle / hang */
  [['climbIdle','Climb Idle (grip)',0],['climbUp','Climb Up',1],
   ['climbDown','Climb Down',-1],['climbLeft','Climb Left',2],
   ['climbRight','Climb Right',3],['hang','Hang (ledge)',4],
   ['mantle','Mantle Up',5],['scramble','Scramble (steep slope)',6]
  ].forEach(function(s){
    addClip('climb-'+s[0],s[1],'Climb',1.1,true,function(u,ctx){
      var ph=((ctx&&ctx.phase!=null)?ctx.phase:u)*Math.PI*2;
      var sn=Math.sin(ph),cs=Math.cos(ph);
      var base={pitch:0.28,by:-0.06,sLx:-2.6,sRx:-2.6,eL:-0.55,eR:-0.55,
        hipLx:-0.85,kneeL:1.15,hipRx:-0.45,kneeR:0.8,ankL:0.4,ankR:0.35,
        hpitch:-0.22,coat:0.05};
      if(s[2]===1){base.sLx=-2.6+sn*0.55;base.sRx=-2.6-sn*0.55;
        base.hipLx=-0.85+cs*0.4;base.hipRx=-0.85-cs*0.4;
        base.kneeL=1.15+Math.max(0,cs)*0.5;base.kneeR=1.15+Math.max(0,-cs)*0.5;
        base.by=-0.06+Math.abs(sn)*0.05;}
      if(s[2]===-1){base.sLx=-2.6-sn*0.5;base.sRx=-2.6+sn*0.5;
        base.hipLx=-0.7-cs*0.35;base.hipRx=-0.7+cs*0.35;base.pitch=0.2;}
      if(s[2]===2||s[2]===3){var sd=s[2]===2?-1:1;
        base.roll=sd*0.16;base.bx=sd*0.05;base.sLx=-2.6+sn*0.4*sd;
        base.sRx=-2.6-sn*0.4*sd;base.hipLz=sd*0.3;base.hipRz=sd*0.3;}
      if(s[2]===4){base.by=-0.3;base.pitch=0.08;base.sLx=-2.95;base.sRx=-2.95;
        base.eL=-0.18;base.eR=-0.18;base.hipLx=-0.25;base.hipRx=-0.18;
        base.kneeL=0.5;base.kneeR=0.42;base.roll=sn*0.05;}
      if(s[2]===5){var k=easeIO(u);base.by=-0.25+k*0.3;base.pitch=0.42-k*0.3;
        base.sLx=-2.4+k*1.7;base.sRx=-2.4+k*1.5;base.hipLx=-1.35+k*0.9;
        base.kneeL=1.7-k*1.1;base.hipRx=-0.5+k*0.4;}
      if(s[2]===6){base.pitch=0.52;base.sLx=-1.7+sn*0.85;base.sRx=-1.7-sn*0.85;
        base.eL=-0.7;base.eR=-0.7;base.hipLx=-1.05+cs*0.5;
        base.hipRx=-1.05-cs*0.5;base.kneeL=1.45;base.kneeR=1.45;
        base.by=-0.16+Math.abs(sn)*0.04;base.hpitch=-0.3;}
      return poseFull(base);
    },s[2]===6?'game':'both');
  });
  /* swim / wade */
  [['swimIdle','Swim Idle (tread water)',0],['swimStroke','Swim Stroke',1],
   ['swimFast','Swim Fast',2],['wade','Wade (shallow)',3],
   ['swimDive','Dive In',4],['swimExit','Climb Out of Water',5]
  ].forEach(function(s){
    addClip('swim-'+s[0],s[1],'Swim',1.4,true,function(u,ctx){
      var ph=((ctx&&ctx.phase!=null)?ctx.phase:u)*Math.PI*2;
      var sn=Math.sin(ph),cs=Math.cos(ph);
      if(s[2]===3){var g=gaitPose(0.5,0,false)(u,ctx);
        g.sLz=-0.85;g.sRz=0.85;g.sLx*=0.4;g.sRx*=0.4;
        g.kneeL+=0.45;g.kneeR+=0.45;g.pitch+=0.08;return g;}
      var base={pitch:0.36,by:-0.36+sn*0.03,hpitch:-0.12,coat:0.02,
        hipLx:-0.20+sn*0.36,hipRx:-0.20-sn*0.36,
        kneeL:0.42+Math.max(0,cs)*0.40,kneeR:0.42+Math.max(0,-cs)*0.40,
        ankL:0.45,ankR:0.45};
      if(s[2]===0){base.sLx=-0.65+sn*0.35;base.sRx=-0.65-sn*0.35;
        base.sLz=-0.75;base.sRz=0.75;base.eL=-0.72;base.eR=-0.72;base.pitch=0.24;base.hpitch=-0.06;}
      if(s[2]===1||s[2]===2){var amp=s[2]===2?1.18:1;
        base.pitch=0.42;base.hpitch=-0.14;
        base.sLx=-1.45+sn*1.35*amp;base.sRx=-1.45-sn*1.35*amp;
        base.sLz=-0.28-Math.max(0,cs)*0.32;base.sRz=0.28+Math.max(0,-cs)*0.32;
        base.eL=-0.42-Math.max(0,cs)*0.55;base.eR=-0.42-Math.max(0,-cs)*0.55;
        base.roll=sn*0.10;base.by=-0.36+Math.abs(cs)*0.035;}
      if(s[2]===4){var k=easeIO(u);base.pitch=0.16+k*0.32;base.hpitch=-0.08;base.by=-k*0.36;
        base.sLx=-2.6;base.sRx=-2.6;base.eL=-0.12;base.eR=-0.12;
        base.hipLx=0.2;base.hipRx=0.2;base.kneeL=0.08;base.kneeR=0.08;}
      if(s[2]===5){var k2=easeIO(u);base.pitch=0.38-k2*0.32;base.hpitch=-0.10+k2*0.10;base.by=-0.36+k2*0.36;
        base.sLx=-1.9+k2*1.4;base.sRx=-1.9+k2*1.4;
        base.hipLx=-0.9+k2*0.7;base.kneeL=1.3-k2*1.0;}
      return poseFull(base);
    },'both');
  });

  /* ===== combat ===== */
  function slashKeys(dirn,height,spin){
    return [
      [0,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}],
      [0.3,{sRx:-2.55,sRz:dirn*-1.05,eR:-0.55,sLx:0.55,yaw:dirn*-0.5,
        pitch:0.02+height*0.1,by:0.02,hipLx:-0.3,kneeL:0.45}],
      [0.52,{sRx:-1.15+height*0.5,sRz:dirn*0.25,eR:-0.22,sLx:-0.35,
        yaw:dirn*0.28,pitch:0.2+height*0.14,by:-0.05,hipLx:-0.62,kneeL:0.8,
        hipRx:0.42,kneeR:0.4,coat:0.13}],
      [0.72,{sRx:0.45,sRz:dirn*0.95,eR:-0.35,sLx:-0.75,yaw:dirn*(spin?2.6:0.55),
        pitch:0.24+height*0.12,by:-0.07,coat:0.16}],
      [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}]];
  }
  [['light1','Light Slash 1 (forehand)',slashKeys(1,0,false)],
   ['light2','Light Slash 2 (backhand)',slashKeys(-1,0.25,false)],
   ['light3','Light Slash 3 (spin finisher)',slashKeys(1,0.45,true)],
   ['heavy','Heavy Overhead Slam',[
     [0,{sRx:-0.42,sRz:0.42,eR:-0.38}],
     [0.42,{sRx:-3.0,sRz:0.15,eR:-0.5,sLx:-2.7,eL:-0.6,pitch:-0.14,by:0.045,
       hipLx:-0.35,kneeL:0.5,hipRx:0.3,hpitch:-0.2}],
     [0.62,{sRx:-0.5,sRz:0.1,eR:-0.15,sLx:-0.9,eL:-0.4,pitch:0.48,by:-0.13,
       hipLx:-0.95,kneeL:1.15,hipRx:0.5,kneeR:0.55,coat:0.18,hpitch:0.25}],
     [0.82,{sRx:0.35,eR:-0.3,pitch:0.52,by:-0.15,hipLx:-1.0,kneeL:1.2,coat:0.15}],
     [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}]]],
   ['thrust','Thrust',[
     [0,{sRx:-0.42,sRz:0.42,eR:-0.38}],
     [0.35,{sRx:0.65,eR:-1.5,yaw:-0.42,pitch:0.05,hipRx:0.5,kneeR:0.7,sLx:-0.85}],
     [0.55,{sRx:-1.52,eR:-0.06,yaw:0.3,pitch:0.3,by:-0.08,hipLx:-1.05,kneeL:1.05,
       hipRx:0.72,kneeR:0.25,ankR:0.6,sLx:0.65,coat:0.14}],
     [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}]]],
   ['uppercut','Rising Uppercut',[
     [0,{sRx:-0.42,sRz:0.42,eR:-0.38,by:-0.06,pitch:0.22,hipLx:-0.7,kneeL:0.95}],
     [0.45,{sRx:-2.85,sRz:-0.2,eR:-0.25,pitch:-0.12,by:0.05,hipLx:-0.15,kneeL:0.2,
       hipRx:0.35,ankL:0.55,sLx:0.6,hpitch:-0.25,coat:0.15}],
     [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}]]],
   ['airSlash','Air Slash',slashKeys(1,0.6,false)],
   ['airHeavy','Air Heavy Dive Slam',[
     [0,{pitch:0.3,hipLx:-0.6,kneeL:0.9,sRx:-2.9,eR:-0.5,sLx:-2.5,eL:-0.6,coat:0.18}],
     [0.55,{pitch:0.85,hipLx:-0.35,kneeL:0.6,hipRx:0.4,kneeR:0.5,
       sRx:-0.6,eR:-0.1,sLx:-1.1,coat:0.22,hpitch:0.2}],
     [1,{pitch:0.45,by:-0.12,hipLx:-0.95,kneeL:1.2,hipRx:0.45,kneeR:0.6,
       sRx:0.3,eR:-0.3,coat:0.16}]]],
   ['draw','Draw Sword',[
     [0,{sRx:0.42,eR:-0.9,yaw:-0.25}],
     [0.45,{sRx:-1.9,eR:-0.35,sRz:0.75,yaw:0.3,pitch:0.1,coat:0.1}],
     [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}]]],
   ['sheath','Sheathe Sword',[
     [0,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}],
     [0.5,{sRx:-1.6,eR:-0.5,sRz:0.8,yaw:0.28}],
     [1,{sRx:0.42,eR:-0.9,yaw:-0.1}]]],
   ['ready','Combat Ready Stance',[
     [0,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.1,by:-0.045,hipLx:-0.42,kneeL:0.62,
       hipRx:0.3,kneeR:0.45,sLx:-0.55,eL:-0.7,yaw:0.18}],
     [0.5,{sRx:-0.5,sRz:0.46,eR:-0.42,pitch:0.12,by:-0.055,hipLx:-0.45,kneeL:0.66,
       hipRx:0.32,kneeR:0.48,sLx:-0.6,eL:-0.75,yaw:0.2}],
     [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.1,by:-0.045,hipLx:-0.42,kneeL:0.62,
       hipRx:0.3,kneeR:0.45,sLx:-0.55,eL:-0.7,yaw:0.18}]]],
   ['block','Block Guard',[
     [0,{sRx:-1.25,sRz:0.35,eR:-0.55,sLx:-0.9,eL:-0.8,pitch:0.14,by:-0.06,
       hipLx:-0.5,kneeL:0.72,hipRx:0.35,kneeR:0.5,yaw:0.22}],
     [0.5,{sRx:-1.3,sRz:0.38,eR:-0.58,sLx:-0.95,eL:-0.85,pitch:0.15,by:-0.07,
       hipLx:-0.52,kneeL:0.75,hipRx:0.37,kneeR:0.52,yaw:0.22}],
     [1,{sRx:-1.25,sRz:0.35,eR:-0.55,sLx:-0.9,eL:-0.8,pitch:0.14,by:-0.06,
       hipLx:-0.5,kneeL:0.72,hipRx:0.35,kneeR:0.5,yaw:0.22}]]],
   ['blockHit','Block Hit Reaction',[
     [0,{sRx:-1.25,sRz:0.35,eR:-0.55,pitch:0.14,by:-0.06}],
     [0.3,{sRx:-0.85,eR:-0.95,pitch:-0.12,by:-0.02,yaw:0.4,roll:0.1,
       hipLx:-0.25,kneeL:0.5,hipRx:0.55,kneeR:0.65,hpitch:-0.2,coat:0.1}],
     [1,{sRx:-1.25,sRz:0.35,eR:-0.55,pitch:0.14,by:-0.06}]]],
   ['parry','Parry Deflect',[
     [0,{sRx:-1.25,sRz:0.35,eR:-0.55,pitch:0.14}],
     [0.35,{sRx:-1.7,sRz:-0.85,eR:-0.3,yaw:-0.55,pitch:0.05,by:-0.03,
       hipLx:-0.55,kneeL:0.7,sLx:0.5,coat:0.12}],
     [1,{sRx:-0.42,sRz:0.42,eR:-0.38,pitch:0.08}]]],
   ['kick','Front Kick',[
     [0,{pitch:0.08,hipRx:-0.5,kneeR:1.1}],
     [0.45,{pitch:-0.08,hipRx:-1.45,kneeR:0.12,ankR:-0.2,sLx:-0.8,sRx:0.6,
       hipLx:0.1,kneeL:0.25,coat:0.12}],
     [1,{}]]]
  ].forEach(function(s){
    var loop=s[0]==='ready'||s[0]==='block';
    addKeyed('combat-'+s[0],s[1],'Combat',loop?1.6:0.55,loop,s[2],'both');
  });
  /* dodge directions + air dash */
  [['dodgeFwd','Dodge Roll Forward',0],['dodgeBack','Dodge Roll Backward',Math.PI],
   ['dodgeLeft','Dodge Roll Left',-Math.PI/2],['dodgeRight','Dodge Roll Right',Math.PI/2],
   ['airDash','Air Dash',0]].forEach(function(s){
    addClip('combat-'+s[0],s[1],'Combat',0.45,false,function(u){
      var dir=s[2],k=u;
      if(s[0]==='airDash')return poseFull({pitch:0.55,hipLx:-0.8,kneeL:1.2,
        hipRx:0.55,kneeR:0.7,sLx:0.75,sRx:-0.42,sRz:0.42,eR:-0.38,coat:0.2});
      var rollA=k*Math.PI*2;
      return poseFull({
        by:-Math.sin(k*Math.PI)*0.36,
        pitch:Math.cos(dir)*rollA*0.92,
        roll:-Math.sin(dir)*rollA*0.92,
        hipLx:-1.25,hipRx:-1.15,kneeL:1.85,kneeR:1.75,ankL:0.4,ankR:0.4,
        sLx:-1.1,sRx:-1.0,eL:-0.8,eR:-0.8,hpitch:0.45,coat:0.15});
    },'both');
  });
  /* hit reactions by direction + stagger / knockdown / death / getup */
  [['hurtFront','Hit Reaction Front',0],['hurtBack','Hit Reaction Back',Math.PI],
   ['hurtLeft','Hit Reaction Left',-Math.PI/2],['hurtRight','Hit Reaction Right',Math.PI/2]
  ].forEach(function(s){
    var d=s[2];
    addKeyed('combat-'+s[0],s[1],'Combat',0.5,false,[
      [0,{}],
      [0.28,{pitch:-Math.cos(d)*0.34,roll:Math.sin(d)*0.3,by:-0.05,
        hpitch:-Math.cos(d)*0.3,hroll:Math.sin(d)*0.25,
        sLx:0.65,sRx:0.65,sLz:-0.65,sRz:0.65,eL:-0.5,eR:-0.5,
        hipLx:-0.35,kneeL:0.6,hipRx:0.4,kneeR:0.55,coat:0.1}],
      [0.7,{pitch:-Math.cos(d)*0.12,roll:Math.sin(d)*0.1,by:-0.02}],
      [1,{}]],'both');
  });
  addKeyed('combat-stagger','Stagger','Combat',0.9,false,[
    [0,{pitch:-0.3,by:-0.04,sLx:0.7,sRx:0.7,sLz:-0.8,sRz:0.8}],
    [0.4,{pitch:0.28,roll:0.18,by:-0.09,hipLx:-0.6,kneeL:0.9,hipRx:0.45,
      sLx:-0.9,sRx:-0.4,hpitch:0.3}],
    [0.75,{pitch:-0.1,roll:-0.12,by:-0.04,hipRx:-0.5,kneeR:0.8}],
    [1,{}]],'both');
  addKeyed('combat-knockdown','Knockdown','Combat',1.1,false,[
    [0,{pitch:-0.35,sLx:0.8,sRx:0.8,sLz:-0.9,sRz:0.9}],
    [0.45,{by:-0.55,pitch:-1.35,hipLx:-0.5,kneeL:0.7,hipRx:-0.2,kneeR:0.4,
      sLx:-0.6,sRx:-0.4,sLz:-1.1,sRz:1.1,coat:0.14}],
    [1,{by:-0.82,pitch:-1.52,hipLx:-0.35,kneeL:0.55,hipRx:-0.12,kneeR:0.3,
      sLx:0.3,sRx:0.5,sLz:-1.25,sRz:1.25,hpitch:-0.2}]],'both');
  addKeyed('combat-death','Death Fall','Combat',1.6,false,[
    [0,{pitch:-0.2,by:-0.03,sLx:0.5,sRx:0.5}],
    [0.3,{pitch:0.32,by:-0.18,hipLx:-0.85,kneeL:1.25,hipRx:-0.6,kneeR:1.0,
      sLx:-0.7,sRx:-0.42,sRz:0.42,eR:-0.38,hpitch:0.35}],
    [0.62,{by:-0.62,pitch:1.25,hipLx:-0.9,kneeL:1.4,hipRx:-0.45,kneeR:0.8,
      sLx:-1.3,sRx:-0.8,sLz:-0.9,sRz:0.7,coat:0.14}],
    [1,{by:-0.84,pitch:1.54,hipLx:-0.55,kneeL:0.85,hipRx:-0.25,kneeR:0.5,
      sLx:-1.6,sRx:-0.5,sLz:-1.2,sRz:1.05,hroll:0.35}]],'game');
  addKeyed('combat-getup','Get Up','Combat',1.2,false,[
    [0,{by:-0.84,pitch:1.54,hipLx:-0.55,kneeL:0.85,sLx:-1.6,sLz:-1.2,sRz:1.05}],
    [0.4,{by:-0.5,pitch:0.75,hipLx:-1.2,kneeL:1.7,hipRx:-0.7,kneeR:1.2,
      sLx:-0.9,sRx:-0.9,hpitch:0.3}],
    [0.75,{by:-0.22,pitch:0.35,hipLx:-0.8,kneeL:1.0,hipRx:0.3,kneeR:0.5,sLx:-0.5,sRx:-0.4}],
    [1,{}]],'game');
  addKeyed('combat-victory','Victory Pose','Combat',2.2,false,[
    [0,{sRx:-0.42,sRz:0.42,eR:-0.38}],
    [0.35,{sRx:-3.0,eR:-0.15,pitch:-0.1,by:0.04,sLz:-0.7,eL:-1.1,hpitch:-0.28,coat:0.1}],
    [0.8,{sRx:-3.0,eR:-0.15,pitch:-0.08,by:0.035,sLz:-0.7,eL:-1.1,hpitch:-0.24}],
    [1,{}]],'both');

  /* ===== interact ===== */
  [['talk','Talk Gesture',[[0,{}],[0.3,{sRx:-0.75,eR:-0.65,hyaw:0.15,hpitch:0.1}],[0.55,{sRx:-0.55,eR:-1.05,hyaw:-0.12}],[0.8,{sLx:-0.7,eL:-0.7,sRx:-0.4,eR:-0.5}],[1,{}]]],
   ['wave','Wave',[[0,{}],[0.25,{sRz:2.55,sRx:-0.15,eR:-0.3}],[0.45,{sRz:2.3,eR:-0.65}],[0.65,{sRz:2.6,eR:-0.25}],[0.85,{sRz:2.35,eR:-0.6}],[1,{}]]],
   ['nod','Nod Yes',[[0,{}],[0.3,{hpitch:0.34,pitch:0.08}],[0.55,{hpitch:0.05}],[0.8,{hpitch:0.3,pitch:0.07}],[1,{}]]],
   ['shakeHead','Shake Head No',[[0,{}],[0.25,{hyaw:0.42}],[0.5,{hyaw:-0.42}],[0.75,{hyaw:0.35}],[1,{}]]],
   ['point','Point',[[0,{}],[0.35,{sRx:-1.52,eR:-0.08,yaw:-0.2,hyaw:-0.15,sLz:-0.45,eL:-1.0}],[0.8,{sRx:-1.52,eR:-0.08,yaw:-0.2}],[1,{}]]],
   ['pickup','Pickup (bend)',[[0,{}],[0.4,{by:-0.3,pitch:0.62,hipLx:-0.75,kneeL:0.95,hipRx:0.35,kneeR:0.4,sRx:-0.95,eR:-0.15,sLx:0.3,hpitch:0.25}],[0.65,{by:-0.32,pitch:0.66,sRx:-1.0,eR:-0.3}],[1,{}]]],
   ['pickupKneel','Pickup (kneel)',[[0,{}],[0.4,{by:-0.52,pitch:0.3,hipLx:-1.35,kneeL:1.95,hipRx:-0.25,kneeR:1.85,sRx:-0.85,eR:-0.2,hpitch:0.3}],[0.7,{by:-0.54,pitch:0.34,sRx:-0.9}],[1,{}]]],
   ['openDoor','Open / Push',[[0,{}],[0.35,{sRx:-1.35,eR:-0.55,pitch:0.12,hipLx:-0.4,kneeL:0.55}],[0.6,{sRx:-1.5,eR:-0.08,pitch:0.22,hipLx:-0.65,kneeL:0.8,hipRx:0.4}],[1,{}]]],
   ['pull','Pull (heavy)',[[0,{sLx:-1.3,sRx:-1.3,eL:-0.4,eR:-0.4,pitch:0.15}],[0.5,{sLx:-0.7,sRx:-0.7,eL:-1.25,eR:-1.25,pitch:-0.22,by:-0.08,hipLx:-0.55,kneeL:0.8,hipRx:0.5}],[1,{}]]],
   ['pushHeavy','Push (heavy)',[[0,{sLx:-1.45,sRx:-1.45,eL:-0.9,eR:-0.9,pitch:0.1}],[0.5,{sLx:-1.55,sRx:-1.55,eL:-0.12,eR:-0.12,pitch:0.38,by:-0.1,hipLx:-0.85,kneeL:1.0,hipRx:0.65,kneeR:0.3}],[1,{}]]],
   ['sit','Sit Down',[[0,{}],[0.6,{by:-0.48,pitch:0.18,hipLx:-1.5,hipRx:-1.5,kneeL:1.45,kneeR:1.45,sLx:-0.45,sRx:-0.45,eL:-0.4,eR:-0.4}],[1,{by:-0.5,pitch:0.14,hipLx:-1.52,hipRx:-1.52,kneeL:1.48,kneeR:1.48,sLx:-0.4,sRx:-0.4}]]],
   ['standUp','Stand Up',[[0,{by:-0.5,pitch:0.14,hipLx:-1.52,hipRx:-1.52,kneeL:1.48,kneeR:1.48}],[0.55,{by:-0.28,pitch:0.42,hipLx:-0.9,hipRx:-0.85,kneeL:1.1,kneeR:1.05,sLx:-0.7,sRx:-0.7}],[1,{}]]],
   ['restFire','Rest at Campfire',[[0,{}],[0.35,{by:-0.5,pitch:0.2,hipLx:-1.45,hipRx:-1.35,kneeL:1.5,kneeR:1.35,sLx:-0.55,sRx:-0.55,eL:-0.5,eR:-0.5,hpitch:0.18}],[0.8,{by:-0.5,pitch:0.24,hipLx:-1.45,hipRx:-1.35,kneeL:1.5,kneeR:1.35,sRx:-0.75,eR:-0.35,hpitch:0.22}],[1,{by:-0.5,pitch:0.2,hipLx:-1.45,hipRx:-1.35,kneeL:1.5,kneeR:1.35}]]],
   ['drink','Drink',[[0,{}],[0.35,{sRx:-0.85,eR:-1.95,hpitch:-0.28,pitch:-0.05}],[0.7,{sRx:-0.85,eR:-2.05,hpitch:-0.34}],[1,{}]]],
   ['eat','Eat',[[0,{}],[0.3,{sRx:-0.8,eR:-1.9,hpitch:0.18}],[0.55,{sRx:-0.65,eR:-1.5,hpitch:0.1}],[0.8,{sRx:-0.8,eR:-1.9,hpitch:0.2}],[1,{}]]],
   ['whistle','Whistle for Ember',[[0,{}],[0.3,{sRx:-1.7,eR:-2.0,hpitch:-0.12,pitch:-0.04}],[0.75,{sRx:-1.7,eR:-2.0,hpitch:-0.1}],[1,{}]]],
   ['petHorse','Pet Horse',[[0,{}],[0.35,{sRx:-1.15,eR:-0.25,pitch:0.14,hyaw:-0.2}],[0.55,{sRx:-1.3,eR:-0.45,pitch:0.16}],[0.75,{sRx:-1.1,eR:-0.2,pitch:0.13}],[1,{}]]],
   ['feedHorse','Feed Horse (open palm)',[[0,{}],[0.4,{sRx:-1.05,eR:-0.12,pitch:0.1,hipLx:-0.25,kneeL:0.4,hpitch:0.2}],[0.85,{sRx:-1.05,eR:-0.12,pitch:0.1,hpitch:0.18}],[1,{}]]],
   ['mountL','Mount Horse (left)',[[0,{}],[0.4,{by:0.12,pitch:0.18,hipRx:-1.15,kneeR:1.25,hipRz:0.65,sLx:-0.95,eL:-0.5,sRx:-0.7,coat:0.12}],[0.75,{by:0.2,hipLx:-0.62,hipLz:-0.52,kneeL:1.02,hipRx:-0.62,hipRz:0.52,kneeR:1.02,sLx:-0.78,sRx:-0.78,eL:-0.42,eR:-0.42}],[1,{hipLx:-0.62,hipLz:-0.52,kneeL:1.02,hipRx:-0.62,hipRz:0.52,kneeR:1.02,sLx:-0.78,sRx:-0.78,eL:-0.42,eR:-0.42}]]],
   ['dismountL','Dismount Horse (left)',[[0,{hipLx:-0.62,hipLz:-0.52,kneeL:1.02,hipRx:-0.62,hipRz:0.52,kneeR:1.02,sLx:-0.78,sRx:-0.78}],[0.45,{by:0.14,pitch:0.16,hipRx:-1.2,kneeR:1.3,hipRz:0.7,sLx:-0.9,eL:-0.5,coat:0.12}],[0.8,{by:-0.14,pitch:0.2,hipLx:-0.55,kneeL:0.85,hipRx:-0.4,kneeR:0.7,sLx:-0.7,sRx:-0.6,sLz:-0.7,sRz:0.7}],[1,{}]]],
   ['carEnter','Enter Car',[[0,{}],[0.4,{by:-0.22,pitch:0.3,yaw:0.45,hipLx:-1.1,kneeL:1.5,hipRx:-0.5,kneeR:0.9,sRx:-0.8,eR:-0.6,coat:0.08}],[0.8,{by:-0.42,pitch:0.22,yaw:0.15,hipLx:-1.5,hipRx:-1.45,kneeL:1.5,kneeR:1.45,sLx:-0.95,sRx:-0.95,eL:-0.55,eR:-0.55}],[1,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}]]],
   ['carExit','Exit Car',[[0,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98}],[0.45,{by:-0.24,pitch:0.32,yaw:-0.4,hipLx:-1.15,kneeL:1.55,hipRx:-0.45,kneeR:0.85,sLx:-0.75,coat:0.08}],[0.8,{by:-0.1,pitch:0.16,hipLx:-0.55,kneeL:0.8,sLx:-0.6,sRx:-0.5,sLz:-0.6,sRz:0.6}],[1,{}]]],
   ['driveSteer','Drive (steer)',[[0,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}],[0.3,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-1.25,eL:-0.25,sRx:-0.72,eR:-0.95,yaw:0.14,roll:0.06}],[0.7,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.72,eL:-0.95,sRx:-1.25,eR:-0.25,yaw:-0.14,roll:-0.06}],[1,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}]]],
   ['driveBrake','Drive (brake brace)',[[0,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}],[0.4,{by:-0.42,pitch:0.34,hipLx:-1.35,hipRx:-1.2,kneeL:1.25,kneeR:1.0,ankR:-0.4,sLx:-1.3,sRx:-1.3,eL:-0.15,eR:-0.15,hpitch:0.2}],[1,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}]]],
   ['driveReverse','Drive (look back)',[[0,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}],[0.4,{by:-0.42,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,yaw:0.85,hyaw:0.9,sRx:0.35,eR:-0.4,sLx:-1.15,eL:-0.35}],[0.85,{by:-0.42,yaw:0.85,hyaw:0.9,sRx:0.35,sLx:-1.15}],[1,{by:-0.44,hipLx:-1.52,hipRx:-1.48,kneeL:1.5,kneeR:1.48,sLx:-0.98,sRx:-0.98,eL:-0.55,eR:-0.55}]]]
  ].forEach(function(s){
    addKeyed('interact-'+s[0],s[1],'Interact',1.6,false,s[2],'both');
  });
  /* mirrored mount/dismount right side */
  ['mountL','dismountL'].forEach(function(id){
    var src=ANIM_BY_ID['interact-'+id];
    addClip('interact-'+id.replace('L','R'),
      src.name.replace('left','right'),'Interact',src.dur,false,
      function(u,ctx){
        var p=src.pose(u,ctx),m=poseMirror(p);
        return poseFull(m);
      },'both');
  });

  /* ===== ride (rider poses by gait) ===== */
  [['rideIdle','Ride Idle Sit',0],['rideWalk','Ride Walk Sway',1],
   ['rideTrot','Ride Trot (posting)',2],['rideCanter','Ride Canter Rock',3],
   ['rideGallop','Ride Gallop Crouch',4],['rideTurnL','Ride Turn Left',5],
   ['rideTurnR','Ride Turn Right',6],['rideLeapTakeoff','Ride Leap Takeoff',7],
   ['rideLeapAir','Ride Leap Air',8],['rideLeapLand','Ride Leap Land',9],
   ['rideStop','Ride Rein Stop (lean back)',10],['ridePat','Ride Pat Neck',11],
   ['rideLookBack','Ride Look Back',12],['rideDuck','Ride Duck (branch)',13],
   ['rideBacking','Ride Backing Up',14]
  ].forEach(function(s){
    addClip('ride-'+s[0],s[1],'Ride',1.2,true,function(u,ctx){
      var ph=((ctx&&ctx.phase!=null)?ctx.phase:u)*Math.PI*2;
      var sn=Math.sin(ph),cs=Math.cos(ph);
      var base={hipLx:-0.62,hipLz:-0.52,kneeL:1.02,hipRx:-0.62,hipRz:0.52,
        kneeR:1.02,sLx:-0.78,sRx:-0.78,eL:-0.42,eR:-0.42,pitch:0.1,coat:0.06};
      if(s[2]===1){base.by=sn*0.025;base.roll=sn*0.045;base.pitch=0.1+cs*0.03;}
      if(s[2]===2){base.by=Math.abs(sn)*0.075;base.pitch=0.16+sn*0.05;
        base.sLx=-0.85;base.sRx=-0.85;}
      if(s[2]===3){base.by=sn*0.05;base.pitch=0.22+cs*0.09;base.coat=0.1;}
      if(s[2]===4){base.by=Math.abs(sn)*0.045;base.pitch=0.42+cs*0.07;
        base.sLx=-1.05;base.sRx=-1.05;base.eL=-0.3;base.eR=-0.3;
        base.hpitch=-0.18;base.coat=0.16;}
      if(s[2]===5||s[2]===6){var sd=s[2]===5?1:-1;
        base.roll=sd*0.17;base.yaw=sd*0.2;base.hyaw=sd*0.35;
        base.sLx=-0.78+sd*0.22;base.sRx=-0.78-sd*0.22;base.by=sn*0.03;}
      if(s[2]===7){base.pitch=0.38;base.by=0.05;base.sLx=-1.0;base.sRx=-1.0;
        base.hipLx=-0.75;base.hipRx=-0.75;base.kneeL=1.15;base.kneeR=1.15;}
      if(s[2]===8){base.pitch=0.3;base.by=0.07;base.sLx=-0.95;base.sRx=-0.95;
        base.coat=0.17;base.hpitch=-0.12;}
      if(s[2]===9){base.pitch=0.12;base.by=-0.05;base.sLx=-0.7;base.sRx=-0.7;
        base.hipLx=-0.55;base.hipRx=-0.55;base.kneeL=0.92;base.kneeR=0.92;}
      if(s[2]===10){base.pitch=-0.16;base.sLx=-0.45;base.sRx=-0.45;
        base.eL=-0.85;base.eR=-0.85;base.hpitch=0.1;}
      if(s[2]===11){base.sRx=-1.25+sn*0.18;base.eR=-0.25;base.pitch=0.2;
        base.hyaw=-0.25;}
      if(s[2]===12){base.yaw=0.75;base.hyaw=0.85;base.sRx=0.2;base.pitch=0.14;}
      if(s[2]===13){base.pitch=0.62;base.by=-0.09;base.hpitch=0.3;
        base.sLx=-0.6;base.sRx=-0.6;}
      if(s[2]===14){base.pitch=-0.06;base.by=sn*0.02;base.roll=cs*0.04;
        base.hyaw=0.55;}
      return poseFull(base);
    },'both');
  });

  /* ===== sky dive ===== */
  [['freefall','Freefall Arch',0],['dive','Dive (head down)',1],
   ['freefallSteerL','Freefall Steer Left',2],['freefallSteerR','Freefall Steer Right',3],
   ['freefallSpin','Freefall Spin',4],['chuteDeploy','Parachute Deploy',5],
   ['chuteSteerL','Chute Steer Left',6],['chuteSteerR','Chute Steer Right',7],
   ['chuteFlare','Chute Flare',8],['chuteLand','Chute Landing Roll',9]
  ].forEach(function(s){
    addClip('sky-'+s[0],s[1],'Sky Dive',1.4,s[2]<5,function(u,ctx){
      var ph=((ctx&&ctx.phase!=null)?ctx.phase:u)*Math.PI*2;
      var sn=Math.sin(ph);
      var base={pitch:1.28,by:0.4,hipLx:-0.55,hipLz:-0.42,kneeL:0.85,
        hipRx:-0.55,hipRz:0.42,kneeR:0.85,sLx:-0.5,sLz:-1.25,eL:-0.3,
        sRx:-0.5,sRz:1.25,eR:-0.3,hpitch:-0.9,coat:0.2};
      if(s[2]===1){base.pitch=1.62;base.sLx=0.55;base.sRx=0.55;
        base.sLz=-0.25;base.sRz=0.25;base.hipLx=0.15;base.hipRx=0.15;
        base.kneeL=0.25;base.kneeR=0.25;}
      if(s[2]===2||s[2]===3){var sd=s[2]===2?1:-1;
        base.roll=sd*0.42;base.yaw=sd*0.3;
        base.sLz=-1.25+sd*0.55;base.sRz=1.25+sd*0.55;}
      if(s[2]===4){base.yaw=u*Math.PI*2;base.roll=sn*0.3;}
      if(s[2]>=5){base={pitch:0.14,by:0,hipLx:-0.25,hipLz:-0.3,kneeL:0.35,
        hipRx:-0.25,hipRz:0.3,kneeR:0.35,sLx:-2.65,sLz:-0.35,eL:-0.3,
        sRx:-2.65,sRz:0.35,eR:-0.3,hpitch:0.05,coat:0.08};}
      if(s[2]===5){var k=easeOut(u);base.pitch=1.28-k*1.14;
        base.by=0.4-k*0.4;base.sLx=-0.5-k*2.15;base.sRx=-0.5-k*2.15;
        base.sLz=-1.25+k*0.9;base.sRz=1.25-k*0.9;base.hpitch=-0.9+k*0.95;
        base.hipLx=-0.55+k*0.3;base.hipRx=-0.55+k*0.3;}
      if(s[2]===6||s[2]===7){var sd2=s[2]===6?1:-1;
        base.roll=sd2*0.3;base.yaw=sd2*0.22;
        if(sd2>0){base.sLx=-1.7;base.eL=-0.9;}else{base.sRx=-1.7;base.eR=-0.9;}}
      if(s[2]===8){base.pitch=-0.08;base.hipLx=-0.7;base.hipRx=-0.7;
        base.kneeL=0.65;base.kneeR=0.65;base.sLx=-1.9;base.sRx=-1.9;
        base.eL=-0.75;base.eR=-0.75;}
      if(s[2]===9){var k2=u;base.by=-Math.sin(k2*Math.PI)*0.36;
        base.pitch=0.3+k2*5.9;base.hipLx=-1.25;base.hipRx=-1.15;
        base.kneeL=1.85;base.kneeR=1.75;base.sLx=-1.1;base.sRx=-1.0;}
      return poseFull(base);
    },'both');
  });

  /* ===== emotes (G key) ===== */
  var emoteDefs=[
    ['wave','Wave','interact-wave'],['bow','Bow',null],['salute','Salute',null],
    ['clap','Clap',null],['cheer','Cheer',null],['laugh','Laugh',null],
    ['shrug','Shrug',null],['thumbsUp','Thumbs Up',null],['beckon','Beckon',null],
    ['dance1','Dance Step 1 (side shuffle)',null],['dance2','Dance Step 2 (spin)',null],
    ['dance3','Dance Step 3 (heel toe)',null],['dance4','Dance Step 4 (arms up)',null],
    ['spin','Spin',null],['jumpCheer','Jump Cheer',null],['sit','Sit','interact-sit'],
    ['kneel','Kneel',null],['facepalm','Facepalm',null],['pointLaugh','Point & Laugh',null],
    ['hatTip','Hat Tip','idle-hatTip'],['stretch','Stretch','idle-stretch'],
    ['whistle','Whistle','interact-whistle'],['pet','Pet Ember','interact-petHorse'],
    ['victory','Victory','combat-victory']
  ];
  var emoteKeys={
    bow:[[0,{}],[0.4,{pitch:0.72,by:-0.06,sLx:0.45,sRx:-0.55,eR:-1.4,hpitch:0.3,hipLx:-0.25,kneeL:0.4}],[0.75,{pitch:0.72,sLx:0.45,sRx:-0.55,eR:-1.4,hpitch:0.3}],[1,{}]],
    salute:[[0,{}],[0.3,{sRx:-1.55,eR:-2.35,sRz:0.55,pitch:-0.03,hipLx:-0.08,kneeL:0.12,hipRx:0.08}],[0.8,{sRx:-1.55,eR:-2.35,sRz:0.55}],[1,{}]],
    clap:[[0,{}],[0.25,{sLx:-0.95,sRx:-0.95,eL:-0.35,eR:-0.35,sLz:0.14,sRz:-0.14}],[0.45,{sLx:-0.95,sRx:-0.95,eL:-0.6,eR:-0.6,sLz:-0.3,sRz:0.3}],[0.65,{sLx:-0.95,sRx:-0.95,eL:-0.35,eR:-0.35,sLz:0.14,sRz:-0.14}],[0.85,{sLx:-0.95,sRx:-0.95,eL:-0.6,eR:-0.6,sLz:-0.3,sRz:0.3}],[1,{}]],
    cheer:[[0,{by:-0.08,pitch:0.15,hipLx:-0.5,kneeL:0.8,hipRx:-0.5,kneeR:0.8,sLx:0.5,sRx:0.5}],[0.4,{by:0.05,pitch:-0.1,sLx:-2.9,sRx:-2.9,sLz:-0.5,sRz:0.5,eL:-0.2,eR:-0.2,hpitch:-0.3,hipLx:0.2,kneeL:0.15,coat:0.12}],[0.7,{by:-0.04,sLx:-2.7,sRx:-2.7,sLz:-0.65,sRz:0.65,hpitch:-0.25}],[1,{}]],
    laugh:[[0,{}],[0.25,{pitch:0.3,by:-0.04,hpitch:0.28,sRx:-0.8,eR:-1.6}],[0.5,{pitch:0.12,hpitch:-0.18,sRx:-0.6,eR:-1.3}],[0.75,{pitch:0.32,by:-0.05,hpitch:0.3,sRx:-0.85,eR:-1.65}],[1,{}]],
    shrug:[[0,{}],[0.35,{sLz:-0.95,sRz:0.95,eL:-0.85,eR:-0.85,hyaw:0.25,hroll:0.18,pitch:0.05}],[0.75,{sLz:-0.95,sRz:0.95,eL:-0.85,eR:-0.85,hroll:0.15}],[1,{}]],
    thumbsUp:[[0,{}],[0.35,{sRx:-1.05,eR:-1.65,sRz:0.3,hyaw:-0.15,hpitch:0.08,sLz:-0.5,eL:-1.1}],[0.8,{sRx:-1.05,eR:-1.65,sRz:0.3}],[1,{}]],
    beckon:[[0,{}],[0.3,{sRx:-1.25,eR:-0.5,hyaw:0.1}],[0.5,{sRx:-1.25,eR:-1.55}],[0.7,{sRx:-1.25,eR:-0.5}],[0.88,{sRx:-1.25,eR:-1.55}],[1,{}]],
    dance1:[[0,{bx:-0.06,roll:0.1,sLz:-1.1,sRz:0.4,eL:-0.5,eR:-1.2,hipLz:-0.25,kneeR:0.5}],[0.25,{by:-0.05,bx:0,sLz:-0.7,sRz:0.8}],[0.5,{bx:0.06,roll:-0.1,sLz:-0.4,sRz:1.1,eL:-1.2,eR:-0.5,hipRz:0.25,kneeL:0.5}],[0.75,{by:-0.05,bx:0,sLz:-0.8,sRz:0.7}],[1,{bx:-0.06,roll:0.1,sLz:-1.1,sRz:0.4,eL:-0.5,eR:-1.2,hipLz:-0.25,kneeR:0.5}]],
    dance2:[[0,{yaw:0,sLz:-1.2,sRz:1.2,by:-0.03}],[0.5,{yaw:3.14,sLz:-1.0,sRz:1.0,by:0.03,hipLx:-0.4,kneeL:0.7}],[1,{yaw:6.28,sLz:-1.2,sRz:1.2,by:-0.03}]],
    dance3:[[0,{hipLx:-0.65,kneeL:0.25,ankL:-0.4,sLx:-0.7,sRx:0.5,pitch:0.1}],[0.25,{by:-0.04,hipLx:-0.2,kneeL:0.6}],[0.5,{hipRx:-0.65,kneeR:0.25,ankR:-0.4,sRx:-0.7,sLx:0.5,pitch:0.1}],[0.75,{by:-0.04,hipRx:-0.2,kneeR:0.6}],[1,{hipLx:-0.65,kneeL:0.25,ankL:-0.4,sLx:-0.7,sRx:0.5,pitch:0.1}]],
    dance4:[[0,{by:-0.07,pitch:0.14,sLx:0.4,sRx:0.4,hipLx:-0.45,kneeL:0.75,hipRx:-0.45,kneeR:0.75}],[0.35,{by:0.04,sLx:-2.85,sRx:-2.5,sLz:-0.45,sRz:0.7,eL:-0.3,eR:-0.7,hpitch:-0.22,coat:0.1}],[0.65,{by:-0.05,sLx:-2.5,sRx:-2.85,sLz:-0.7,sRz:0.45,eL:-0.7,eR:-0.3,hpitch:-0.18}],[1,{by:-0.07,pitch:0.14,sLx:0.4,sRx:0.4,hipLx:-0.45,kneeL:0.75,hipRx:-0.45,kneeR:0.75}]],
    spin:[[0,{yaw:0,sLz:-0.9,sRz:0.9}],[0.5,{yaw:3.14,sLz:-1.15,sRz:1.15,by:0.025,coat:0.14}],[1,{yaw:6.28,sLz:-0.9,sRz:0.9}]],
    jumpCheer:[[0,{by:-0.16,pitch:0.2,hipLx:-0.6,hipRx:-0.6,kneeL:0.9,kneeR:0.9,sLx:0.6,sRx:0.6}],[0.4,{by:0.06,pitch:-0.06,hipLx:-0.55,hipRx:-0.55,kneeL:0.95,kneeR:0.95,sLx:-2.9,sRx:-2.9,sLz:-0.55,sRz:0.55,hpitch:-0.28,coat:0.15}],[0.75,{by:-0.1,pitch:0.18,hipLx:-0.7,kneeL:1.05,hipRx:-0.6,kneeR:0.95,sLx:-0.8,sRx:-0.8,sLz:-0.8,sRz:0.8}],[1,{}]],
    kneel:[[0,{}],[0.45,{by:-0.52,pitch:0.16,hipLx:-1.35,kneeL:1.95,hipRx:-0.2,kneeR:1.88,sLx:-0.35,sRx:-0.35,eL:-0.5,eR:-0.5,hpitch:0.28}],[0.85,{by:-0.52,pitch:0.18,hipLx:-1.35,kneeL:1.95,hipRx:-0.2,kneeR:1.88,hpitch:0.3}],[1,{}]],
    facepalm:[[0,{}],[0.35,{sRx:-1.65,eR:-2.2,hpitch:0.38,pitch:0.18,hyaw:0.15}],[0.8,{sRx:-1.65,eR:-2.2,hpitch:0.4,pitch:0.2}],[1,{}]],
    pointLaugh:[[0,{}],[0.3,{sRx:-1.52,eR:-0.08,pitch:0.22,by:-0.04,hpitch:0.2,sLx:-0.7,eL:-1.4}],[0.55,{pitch:0.1,hpitch:-0.12,sRx:-1.45}],[0.8,{pitch:0.24,by:-0.05,hpitch:0.22,sRx:-1.52}],[1,{}]]
  };
  emoteDefs.forEach(function(d){
    if(d[2]){var src=ANIM_BY_ID[d[2]];
      addClip('emote-'+d[0],d[1],'Emote',src.dur,false,src.pose,'both');
    }else{
      var loop=d[0].indexOf('dance')===0;
      addKeyed('emote-'+d[0],d[1],'Emote',loop?1.6:2.0,loop,emoteKeys[d[0]],'both');
    }
  });
})();

/* ---------- pose application ---------- */
function applyPoseBlend(c,pose,w){
  if(!c||w<=0||(typeof rigOK==='function'&&!rigOK(c)))return;
  w=clamp(w,0,1);
  function L(cur,target){return cur+(target-cur)*w;}
  c.body.position.y=L(c.body.position.y,pose.by);
  c.body.position.x=L(c.body.position.x,pose.bx);
  c.body.rotation.x=L(c.body.rotation.x,pose.pitch);
  c.body.rotation.y=L(c.body.rotation.y,pose.yaw);
  c.body.rotation.z=L(c.body.rotation.z,pose.roll);
  c.head.rotation.y=L(c.head.rotation.y,pose.hyaw);
  c.head.rotation.x=L(c.head.rotation.x,pose.hpitch);
  c.head.rotation.z=L(c.head.rotation.z,pose.hroll);
  c.armL.sh.rotation.x=L(c.armL.sh.rotation.x,pose.sLx);
  c.armL.sh.rotation.z=L(c.armL.sh.rotation.z,pose.sLz);
  c.armL.el.rotation.x=L(c.armL.el.rotation.x,pose.eL);
  c.armR.sh.rotation.x=L(c.armR.sh.rotation.x,pose.sRx);
  c.armR.sh.rotation.z=L(c.armR.sh.rotation.z,pose.sRz);
  c.armR.el.rotation.x=L(c.armR.el.rotation.x,pose.eR);
  c.legL.hip.rotation.x=L(c.legL.hip.rotation.x,pose.hipLx);
  c.legL.hip.rotation.z=L(c.legL.hip.rotation.z,pose.hipLz);
  c.legL.knee.rotation.x=L(c.legL.knee.rotation.x,pose.kneeL);
  if(c.legL.ankle)c.legL.ankle.rotation.x=L(c.legL.ankle.rotation.x,pose.ankL);
  c.legR.hip.rotation.x=L(c.legR.hip.rotation.x,pose.hipRx);
  c.legR.hip.rotation.z=L(c.legR.hip.rotation.z,pose.hipRz);
  c.legR.knee.rotation.x=L(c.legR.knee.rotation.x,pose.kneeR);
  if(c.legR.ankle)c.legR.ankle.rotation.x=L(c.legR.ankle.rotation.x,pose.ankR);
  if(typeof LOCO!=='undefined'){
    LOCO.coatPose=pose.coat*w+(LOCO.coatPose||0)*(1-w);
    LOCO.pelvisYaw=L(LOCO.pelvisYaw||0,pose.pelvisYaw);
  }
}
/* Upper-body masked blend: layers guard stances, waves, torso lean,
   head motion and arm gestures WITHOUT overwriting the 2-bone IK legs
   (eliminates foot skating while moving with sword drawn or gesturing). */
function applyUpperBodyPoseBlend(c,pose,w){
  if(!c||w<=0||(typeof rigOK==='function'&&!rigOK(c)))return;
  w=clamp(w,0,1);
  function L(cur,target){return cur+(target-cur)*w;}
  c.body.rotation.x=L(c.body.rotation.x,pose.pitch);
  c.body.rotation.y=L(c.body.rotation.y,pose.yaw);
  c.body.rotation.z=L(c.body.rotation.z,pose.roll);
  c.head.rotation.y=L(c.head.rotation.y,pose.hyaw);
  c.head.rotation.x=L(c.head.rotation.x,pose.hpitch);
  c.head.rotation.z=L(c.head.rotation.z,pose.hroll);
  c.armL.sh.rotation.x=L(c.armL.sh.rotation.x,pose.sLx);
  c.armL.sh.rotation.z=L(c.armL.sh.rotation.z,pose.sLz);
  c.armL.el.rotation.x=L(c.armL.el.rotation.x,pose.eL);
  c.armR.sh.rotation.x=L(c.armR.sh.rotation.x,pose.sRx);
  c.armR.sh.rotation.z=L(c.armR.sh.rotation.z,pose.sRz);
  c.armR.el.rotation.x=L(c.armR.el.rotation.x,pose.eR);
  if(typeof LOCO!=='undefined'){
    LOCO.coatPose=pose.coat*w+(LOCO.coatPose||0)*(1-w);
  }
}
function sampleClip(id,u,ctx){
  var clip=ANIM_BY_ID[id];
  if(!clip)return poseFull({});
  return clip.pose(u,ctx||{});
}

/* ---------- animation state machine / overlays ---------- */
var ANIM={
  oneShot:null,          /* {id,t,dur,weight} interact/emote overlay */
  idleTimer:0,idleClip:null,idleT:0,
  emoteIndex:-1,
  preview:{on:false,index:0,t:0,paused:false},
  debugOn:false,
  current:'idle-breathe',
  pendingDrive:0,dead:0
};
var EMOTE_IDS=ANIM_CLIPS.filter(function(c){return c.cat==='Emote';})
  .map(function(c){return c.id;});
var IDLE_IDS=ANIM_CLIPS.filter(function(c){return c.cat==='Idle';})
  .map(function(c){return c.id;});
function animPlay(id,weight,durScale){
  var clip=ANIM_BY_ID[id];if(!clip)return;
  ANIM.oneShot={id:id,t:0,dur:clip.dur*(durScale||1),
    weight:weight==null?0.92:weight};
  ANIM.current=id;
}
function animEmote(dir){
  ANIM.emoteIndex=(ANIM.emoteIndex+dir+EMOTE_IDS.length)%EMOTE_IDS.length;
  var id=EMOTE_IDS[ANIM.emoteIndex];
  animPlay(id,0.95);
  if(typeof toast==='function')
    toast(ANIM_BY_ID[id].name,'Emote '+(ANIM.emoteIndex+1)+' / '+
      EMOTE_IDS.length+' · G next emote');
}
function animCancel(){ANIM.oneShot=null;ANIM.idleClip=null;ANIM.idleTimer=0;}
/* Advance overlays; returns {pose,weight} or null. Called from
   animateWorld after locomotion + combat posing. */
function animOverlay(dt,ctx){
  ctx=ctx||{};
  if(ANIM.preview.on){
    var clip=ANIM_CLIPS[ANIM.preview.index];
    if(!ANIM.preview.paused)ANIM.preview.t+=dt;
    ANIM.current='preview:'+clip.id;
    var u=clip.loop?(ANIM.preview.t/clip.dur)%1
      :clamp(ANIM.preview.t/clip.dur,0,1);
    return{pose:clip.pose(u,{phase:u,speed:ctx.speed||0}),weight:1};
  }
  if(ANIM.oneShot){
    var os=ANIM.oneShot;os.t+=dt;
    var c2=ANIM_BY_ID[os.id];
    var u2=clamp(os.t/os.dur,0,1);
    var wIn=easeIO(Math.min(1,os.t/0.11));
    var wOut=easeIO(Math.min(1,(1-u2)/0.18+0.001));
    var w=os.weight*wIn*wOut;
    if(u2>=1){ANIM.oneShot=null;}
    ANIM.current=os.id;
    return{pose:c2.pose(c2.loop?u2:u2,{phase:u2}),weight:clamp(w,0,1)};
  }
  /* idle variants: after standing still, cycle character idles */
  var idleOK=ctx.grounded&&ctx.speed<0.25&&!ctx.riding&&!ctx.driving&&
    !ctx.skydiving&&!ctx.combatDrawn&&ctx.started;
  if(idleOK){
    ANIM.idleTimer+=dt;
    if(ANIM.idleTimer>3.2&&!ANIM.idleClip){
      ANIM.idleClip=IDLE_IDS[Math.floor(Math.random()*IDLE_IDS.length)];
      ANIM.idleT=0;
    }
    if(ANIM.idleClip){
      ANIM.idleT+=dt;
      var ic=ANIM_BY_ID[ANIM.idleClip];
      var iu=(ANIM.idleT/ic.dur)%1;
      var totalDur=ic.dur*1.15;
      var iwIn=easeIO(Math.min(1,ANIM.idleT/0.55));
      var iwOut=easeIO(Math.min(1,(totalDur-ANIM.idleT)/0.55));
      var iw=0.84*iwIn*iwOut;
      if(ANIM.idleT>totalDur){
        ANIM.idleClip=null;ANIM.idleTimer=1.4;return null;
      }
      ANIM.current=ANIM.idleClip;
      return{pose:ic.pose(iu,{phase:iu}),weight:iw};
    }
  }else{ANIM.idleTimer=0;ANIM.idleClip=null;}
  return null;
}
/* Jump pose by phase — sampled by locomotion.js so the whole
   anticipation/takeoff/rise/apex/fall/land arc is one system. */
function animJumpPose(phase,k,running){
  if(phase==='anticipation')
    return sampleClip(running?'jump-anticipation-run':'jump-anticipation',k);
  if(phase==='takeoff')return sampleClip('jump-takeoff',k);
  if(phase==='rise')
    return sampleClip(running?'jump-rise':'jump-rise-standing',k);
  if(phase==='apex')return sampleClip('jump-apex',k);
  if(phase==='fall')return sampleClip('jump-fall',k);
  if(phase==='fallFast')return sampleClip('jump-fall-fast',k);
  return poseFull({});
}
function animLandClip(impact,speed){
  if(impact>=8.5&&speed>3.2)return'jump-land-roll';
  if(impact>=12)return'jump-land-stagger';
  if(impact>=8.5)return'jump-land-hard';
  if(impact>=5)return'jump-land-firm';
  return'jump-land-soft';
}
/* debug / library panel */
function animDebugText(){
  var cats={};
  ANIM_CLIPS.forEach(function(c){cats[c.cat]=(cats[c.cat]||0)+1;});
  var parts=Object.keys(cats).map(function(k){return k+' '+cats[k];});
  var clip=ANIM_CLIPS[ANIM.preview.index];
  return ANIM_CLIPS.length+' animations · '+parts.join(' · ')+
    '\nNow: '+ANIM.current+
    (ANIM.preview.on?'\nPreview '+(ANIM.preview.index+1)+'/'+ANIM_CLIPS.length+
      ': '+clip.name+' ['+clip.cat+']'+(ANIM.preview.paused?' (paused)':'')+
      '\n, / . cycle · Shift+,/. category · P pause · move to exit':'\n, / . preview clips · G emote');
}
function animUpdateDebugHUD(){
  var el=document.getElementById('animDebug');
  if(!el)return;
  el.style.display=ANIM.debugOn?'block':'none';
  if(ANIM.debugOn)el.textContent=animDebugText();
}
function animToggleDebug(){
  ANIM.debugOn=!ANIM.debugOn;
  if(!ANIM.debugOn)ANIM.preview.on=false;
  animUpdateDebugHUD();
  if(typeof toast==='function'&&ANIM.debugOn)
    toast(ANIM_CLIPS.length+' animations','Library panel open · , and . preview every clip');
}
function animPreviewStep(dir){
  ANIM.debugOn=true;
  ANIM.preview.on=true;
  ANIM.preview.index=(ANIM.preview.index+dir+ANIM_CLIPS.length)%ANIM_CLIPS.length;
  ANIM.preview.t=0;ANIM.preview.paused=false;
  animUpdateDebugHUD();
}
function animPreviewCategory(dir){
  var cats=[];
  ANIM_CLIPS.forEach(function(c){
    if(cats.indexOf(c.cat)<0)cats.push(c.cat);});
  var cur=ANIM_CLIPS[ANIM.preview.index].cat;
  var next=cats[(cats.indexOf(cur)+dir+cats.length)%cats.length];
  ANIM.debugOn=true;ANIM.preview.on=true;ANIM.preview.t=0;
  ANIM.preview.paused=false;
  ANIM.preview.index=ANIM_CLIPS.findIndex(function(c){return c.cat===next;});
  animUpdateDebugHUD();
}
window.__anim={clips:ANIM_CLIPS,byId:ANIM_BY_ID,count:ANIM_CLIPS.length,
  play:animPlay,emote:animEmote,preview:animPreviewStep,
  previewCategory:animPreviewCategory,
  toggleDebug:animToggleDebug,state:ANIM,sample:sampleClip,
  jumpPose:animJumpPose,landClip:animLandClip};
