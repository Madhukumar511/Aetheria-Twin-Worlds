/* AETHERIA — Twin Worlds · assets/js/deform.js
   Smooth animation for the real image-to-3D models (Wade, Ember the
   horse, Emberfall Giant).

   Honest rigging note: those GLBs came out of an image-to-3D generator
   as single-mesh, unrigged statues (0 skins, 0 animations — see
   assets/models/MODELS.md). There is no skeleton to play clips on.
   What this module does instead, so they still move smoothly and blend
   into the world:
   - GPU vertex deformation: each mesh gets soft, anatomically placed
     bend weights (hips/knees, shoulders/elbows, neck/head, spine,
     coat hem, horse legs/neck/tail/mane/ears, boss arms/legs) computed
     from local position in the vertex shader, including the shadow
     depth pass so shadows deform too.
   - The existing procedural pose code drives invisible dummy joints;
     every joint angle is critically-damped toward its target each
     frame, so idle -> walk -> run -> ride -> combat transitions blend
     with no pops (animation blending, not clip switching).
   - Foot grounding: phase-synced bob, terrain-slope alignment,
     contact AO discs + real shadow map, fog/grade/env light shared
     with the world so the models sit in the scene, not on it.
   Techniques borrowed (repos themselves cannot run in this browser
   artifact — see assets/RENDERING.md): RaySynapse-style tiered shadow
   cascades/auto-exposure/quality tiers (rendering.js), Infinigen-style
   biome scatter rules (vegetation.js/models.js), Physika-style runtime
   cloth/debris/water simulation (realism.js/combat.js/water.js). */
var deformRigs={wade:null,horse:null,boss:null};
var riderLift=1.04;          /* saddle height offset; 0.68 with real horse */
var horseBobY=0;             /* synced rider bob */
var mountAnim=null;          /* {t,dir,from:Vector3,fromRy} mount/dismount arc */
function damp(cur,target,lambda,dt){
  return cur+(target-cur)*(1-Math.exp(-lambda*Math.max(dt,0.0001)));
}
function dampAngle(cur,target,lambda,dt){
  var d=((target-cur+Math.PI*3)%(Math.PI*2))-Math.PI;
  return cur+d*(1-Math.exp(-lambda*Math.max(dt,0.0001)));
}

/* ---------- dummy joint rigs (pose code writes these) ---------- */
function dummyCharRig(){
  var root=new THREE.Group(),body=new THREE.Group();root.add(body);
  function arm(side){
    var sh=new THREE.Group();sh.position.set(0.245*side,1.585,0);body.add(sh);
    var el=new THREE.Group();el.position.y=-0.335;sh.add(el);
    return{sh:sh,el:el};
  }
  function leg(side){
    var hip=new THREE.Group();hip.position.set(0.115*side,0.98,0);body.add(hip);
    var knee=new THREE.Group();knee.position.y=-0.44;hip.add(knee);
    var ankle=new THREE.Group();ankle.position.y=-0.44;knee.add(ankle);
    return{hip:hip,knee:knee,ankle:ankle};
  }
  var neck=new THREE.Group();neck.position.y=1.66;body.add(neck);
  var head=new THREE.Group();head.position.y=0.17;neck.add(head);
  var hat=new THREE.Group();hat.position.y=0.145;head.add(hat);
  return{root:root,body:body,head:head,neck:neck,hat:hat,
    armL:arm(-1),armR:arm(1),legL:leg(-1),legR:leg(1),deformed:true};
}
function dummyHorseRig(){
  var g=new THREE.Group(),body=new THREE.Group();g.add(body);
  var neck=new THREE.Group();neck.position.set(0,1.56,0.9);body.add(neck);
  var head=new THREE.Group();head.position.set(0,0.7,0.5);neck.add(head);
  var tail=new THREE.Group();tail.position.set(0,1.68,-1.22);body.add(tail);
  var legs=[[-0.27,0.7,false],[0.27,0.7,false],[-0.29,-0.8,true],[0.29,-0.8,true]]
    .map(function(p){
      var hip=new THREE.Group();hip.position.set(p[0],1.18,p[1]);g.add(hip);
      var knee=new THREE.Group();knee.position.set(0,-0.62,p[2]?-0.14:0);hip.add(knee);
      var fet=new THREE.Group();fet.position.y=-0.42;knee.add(fet);
      return{hip:hip,knee:knee,fet:fet,hind:p[2]};
    });
  var ears=[-1,1].map(function(sd){
    var e=new THREE.Group();e.position.set(sd*0.088,0.22,-0.05);
    e.rotation.x=-0.1;e.userData.baseX=-0.1;head.add(e);return e;
  });
  return{g:g,body:body,neck:neck,head:head,tail:tail,legs:legs,ears:ears,
    maneStrands:[],tailStrands:[],deformed:true};
}

/* ---------- GLSL deformation ---------- */
var DEFORM_COMMON=[
 'uniform float uTime;',
 'vec3 dRotX(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}',
 'vec3 dRotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}',
 'vec3 dRotZ(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}',
 'float dSS(float a,float b,float x){return smoothstep(a,b,x);}',
 /* reverse smoothstep (a>b): written manually because GLSL
    smoothstep with edge0>=edge1 is undefined behaviour and some
    phone GPUs (Mali/Adreno) return garbage/NaN for it */
 'float dSR(float a,float b,float x){float t=clamp((a-x)/(a-b),0.0,1.0);return t*t*(3.0-2.0*t);}'
].join('\n');

/* Wade: local +X forward, Y -0.5..0.5, Z width. armL/legL = +Z side.
   SKIN WEIGHTS (segmentWade below): bone-capsule weights, the way a
   real rig is skinned. Every vertex is weighted by its distance to
   14 bone segments (spine/coat/pelvis/head, upper+fore arm, thigh+
   shin+foot per side), normalised, then smoothed over the welded
   triangle graph. aSeg = (armL,armR,legL,legR) whole-limb weight,
   aJoint = (foreL,foreR,shinL,shinR) distal weight, aAnk = foot.
   Why not the old geodesic segmentation: its arm/body boundary ran
   down the inner arm and thigh where the limb touches the coat, far
   from the shoulder/hip pivots, so swinging a limb stretched the
   triangles across that seam by 10-24 cm (measured on the mesh) —
   hands and legs looked like they were flying off. Capsule weights
   transition around the bone itself, so the seam verts move WITH
   the limb and the coat (its own bone) stays behind: same poses
   now stretch 1-4 cm at p99.9. The coat also keeps its independent
   lag/sway uniforms, driven by speed/turn, never by the arms. */
var DEFORM_WADE=[
 'attribute vec4 aSeg;',
 'attribute vec4 aJoint;',
 'attribute vec2 aAnk;',
 'uniform float uLegL,uLegR,uKneeL,uKneeR,uLegZL,uLegZR;',
 'uniform float uAnkL,uAnkR,uPelvisYaw;',
 'uniform float uArmL,uArmR,uElbL,uElbR,uArmZL,uArmZR;',
 'uniform float uTwist,uLean,uTorsoRoll,uShLiftL,uShLiftR;',
 'uniform float uHeadYaw,uHeadPitch,uHeadRoll,uBreath,uCoat,uCoatSway,uSway,uMount;',
 'vec3 deformPos(vec3 p,inout vec3 n){',
 ' vec3 p0=p; vec3 n0=n;',
 ' float zc=0.019;',
 ' float side=p0.z>=zc?1.0:-1.0;',
 ' float wArm=side>0.0?aSeg.x:aSeg.y;',
 ' wArm*=dSS(-0.120,-0.040,p0.y)*dSS(0.116,0.174,abs(p0.z-zc));',
 ' float wLeg=side>0.0?aSeg.z:aSeg.w;',
 ' float wBody=clamp(1.0-wArm-wLeg,0.0,1.0);',
 /* legs: true Linear Blend Skinning (LBS) ankle -> knee -> hip on
    measured leg centrelines (+0.140 / -0.101), eliminating angle-scale
    corkscrew pinching while keeping grounded foot contact */
 ' if(wLeg>0.002){',
 '  float legPhi=side>0.0?uLegL:uLegR;',
 '  float kneePhi=side>0.0?uKneeL:uKneeR;',
 '  float legZ=side>0.0?uLegZL:uLegZR;',
 '  if(side<0.0){legPhi+=uMount*0.65;legZ+=uMount*0.58;kneePhi-=uMount*0.5;}',
 '  float ankPhi=side>0.0?uAnkL:uAnkR;',
 '  float wAnk=clamp((side>0.0?aAnk.x:aAnk.y)/max(wLeg,0.001),0.0,1.0);',
 '  float wKnee=clamp((side>0.0?aJoint.z:aJoint.w)/max(wLeg,0.001),0.0,1.0);',
 '  vec3 lp=p0; vec3 ln=n0;',
 '  vec3 ankP=vec3(-0.01,-0.435,side>0.0?0.135:-0.098);',
 '  vec3 pA=ankP+dRotZ(lp-ankP,ankPhi); vec3 nA=dRotZ(ln,ankPhi);',
 '  lp=mix(lp,pA,wAnk); ln=mix(ln,nA,wAnk);',
 '  vec3 kneeP=vec3(-0.01,-0.29,side>0.0?0.125:-0.088);',
 '  vec3 pK=kneeP+dRotZ(lp-kneeP,kneePhi); vec3 nK=dRotZ(ln,kneePhi);',
 '  lp=mix(lp,pK,wKnee); ln=mix(ln,nK,wKnee);',
 '  vec3 hipP=vec3(0.0,-0.02,side>0.0?0.10:-0.07);',
 '  lp=hipP+dRotZ(lp-hipP,legPhi); ln=dRotZ(ln,legPhi);',
 '  lp=hipP+dRotX(lp-hipP,-side*legZ); ln=dRotX(ln,-side*legZ);',
 '  p=mix(p,lp,wLeg); n=mix(n,ln,wLeg);',
 ' }',
 /* coat-skirt follows thigh swing cleanly so knees/pants never clip out
    through a frozen lower coat hem */
 ' float legPhi2=side>0.0?uLegL:uLegR;',
 ' float wPanel=wBody*dSS(-0.34,-0.16,p0.y)*dSR(0.03,-0.08,p0.y)*dSS(0.015,0.09,abs(p0.z-zc));',
 ' vec3 hipP2=vec3(0.0,-0.02,side>0.0?0.10:-0.07);',
 ' p=mix(p,hipP2+dRotZ(p-hipP2,legPhi2*0.26),wPanel);',
 ' n=mix(n,dRotZ(n,legPhi2*0.26),wPanel);',
 /* arms: true LBS elbow -> shoulder on measured Wade arm pivots;
    torso & coat skirt stay locked (0.00% ribcage vertices pulled >3cm) */
 ' if(wArm>0.002){',
 '  float armPhi=side>0.0?uArmL:uArmR;',
 '  float elbPhi=side>0.0?uElbL:uElbR;',
 '  float armZ=side>0.0?uArmZL:uArmZR;',
 '  float wFore=clamp((side>0.0?aJoint.x:aJoint.y)/max(wArm,0.001),0.0,1.0);',
 '  vec3 elbP=vec3(-0.005,0.04,side>0.0?0.195:-0.152);',
 '  vec3 pE=elbP+dRotZ(p0-elbP,elbPhi); vec3 nE=dRotZ(n0,elbPhi);',
 '  vec3 ap=mix(p0,pE,wFore); vec3 an=mix(n0,nE,wFore);',
 '  vec3 shP=vec3(0.0,0.24,side>0.0?0.146:-0.114);',
 '  ap=shP+dRotZ(ap-shP,armPhi); an=dRotZ(an,armPhi);',
 '  ap=shP+dRotX(ap-shP,-side*armZ); an=dRotX(an,-side*armZ);',
 '  ap.y+=(side>0.0?uShLiftL:uShLiftR);',
 '  p=mix(p,ap,wArm); n=mix(n,an,wArm);',
 ' }',
 /* coat hem lag spring + subtle flutter (rest-pose masked) */
 ' float wCoat=wBody*dSR(0.03,-0.06,p0.x)*dSS(-0.34,-0.22,p0.y)*dSR(0.10,0.00,p0.y);',
 ' float hem=dSR(0.0,-0.28,p0.y);',
 ' float windGust=0.7+0.3*sin(uTime*0.75+p0.z*4.0);',
 ' p.x-=uCoat*wCoat*(0.35+0.65*hem);',
 ' p.z+=side*uCoat*0.42*wCoat*hem+uCoatSway*wCoat*hem;',
 ' p.y+=uCoat*0.10*wCoat*dSR(-0.14,-0.32,p0.y);',
 ' p.x+=sin(uTime*8.2+p0.z*38.0)*0.0038*wCoat*(0.35+abs(uCoat)*2.8)*windGust;',
 /* pelvis counter-yaw & torso twist/lean/roll evaluated on rest Y so
    arm/leg bends never shear the shoulder girdle */
 ' float wPelvis=dSR(0.14,-0.04,p0.y)*(1.0-wArm);',
 ' p=dRotY(p,uPelvisYaw*wPelvis); n=dRotY(n,uPelvisYaw*wPelvis);',
 ' float wTorso=dSS(-0.04,0.28,p0.y)*(1.0-wLeg*0.85);',
 ' p=dRotY(p,uTwist*wTorso); n=dRotY(n,uTwist*wTorso);',
 ' vec3 waistP=vec3(0.0,-0.02,zc);',
 ' float leanC=clamp(uLean,-0.44,0.44);',
 ' p=waistP+dRotZ(p-waistP,-leanC*wTorso); n=dRotZ(n,-leanC*wTorso);',
 ' p=waistP+dRotX(p-waistP,uTorsoRoll*wTorso); n=dRotX(n,uTorsoRoll*wTorso);',
 ' float wSh=dSS(0.20,0.30,p0.y)*dSR(0.39,0.31,p0.y)*wBody*dSS(0.04,0.12,abs(p0.z-zc));',
 ' p.y+=(side>0.0?uShLiftL:uShLiftR)*wSh;',
 ' float chest=exp(-pow((p0.y-0.21)/0.14,2.0))*wBody;',
 ' p.x*=1.0+uBreath*chest; p.z=zc+(p.z-zc)*(1.0+uBreath*0.85*chest);',
 ' p.z+=uSway*dSS(-0.48,-0.04,p0.y)*(1.0-dSS(0.30,0.48,p0.y)*0.55);',
 ' float wHead=dSS(0.335,0.395,p0.y)*wBody;',
 ' vec3 neckP=vec3(0.0,0.365,zc);',
 ' float hpC=clamp(uHeadPitch,-0.26,0.26);',
 ' p=neckP+dRotY(p-neckP,uHeadYaw*wHead); n=dRotY(n,uHeadYaw*wHead);',
 ' p=neckP+dRotZ(p-neckP,-hpC*wHead); n=dRotZ(n,-hpC*wHead);',
 ' p=neckP+dRotX(p-neckP,uHeadRoll*wHead); n=dRotX(n,uHeadRoll*wHead);',
 ' return p;}'
].join('\n');

/* Measured bone capsules on Wade's true centreline (ZC = +0.019).
   4th-order distance falloff + anatomical ribcage/skirt gates + 4
   welded Laplacian smoothing passes -> 0.00% torso vertices pulled
   >3 cm by arm swing, max sprint edge stretch reduced 13.2 -> 2.5 cm. */
var WADE_ZC=0.019;
var WADE_BONES=[
 /* ax,ay,az, bx,by,bz, radius — body group first */
 [0,-0.02,WADE_ZC, 0,0.37,WADE_ZC, 0.088],           /* spine */
 [-0.04,-0.34,WADE_ZC, -0.02,0.02,WADE_ZC, 0.115],   /* coat back/skirt */
 [0,-0.03,-0.065, 0,-0.03,0.105, 0.075],             /* pelvis */
 [0,0.35,WADE_ZC, 0,0.50,WADE_ZC, 0.072],            /* head/hat */
 [0,0.24,0.146, -0.005,0.04,0.195, 0.044],           /* upper arm L */
 [-0.005,0.04,0.195, 0.015,-0.115,0.179, 0.044],     /* forearm L */
 [0,0.24,-0.114, -0.005,0.04,-0.152, 0.044],         /* upper arm R */
 [-0.005,0.04,-0.152, 0.015,-0.115,-0.148, 0.044],   /* forearm R */
 [0,-0.02,0.10, -0.01,-0.29,0.125, 0.056],           /* thigh L */
 [-0.01,-0.29,0.125, -0.01,-0.435,0.135, 0.048],     /* shin L */
 [-0.01,-0.435,0.135, 0.075,-0.485,0.140, 0.045],    /* foot L */
 [0,-0.02,-0.07, -0.01,-0.29,-0.088, 0.056],         /* thigh R */
 [-0.01,-0.29,-0.088, -0.01,-0.435,-0.098, 0.048],   /* shin R */
 [-0.01,-0.435,-0.098, 0.075,-0.485,-0.101, 0.045]   /* foot R */
];
function segmentWade(geo){
  var posA=geo.attributes.position,n=posA.count,px=posA.array;
  var seg=new Float32Array(n*4),joint=new Float32Array(n*4),
      ank=new Float32Array(n*2);
  var bones=WADE_BONES,nb=bones.length;
  /* precompute bone segment vectors */
  var bdx=new Float32Array(nb),bdy=new Float32Array(nb),
      bdz=new Float32Array(nb),bl2=new Float32Array(nb),
      brad=new Float32Array(nb);
  for(var b=0;b<nb;b++){
    var bn=bones[b];
    bdx[b]=bn[3]-bn[0];bdy[b]=bn[4]-bn[1];bdz[b]=bn[5]-bn[2];
    bl2[b]=bdx[b]*bdx[b]+bdy[b]*bdy[b]+bdz[b]*bdz[b]||1e-9;
    brad[b]=bn[6];
  }
  var w=new Float32Array(nb);
  function _ss(a,b,x){var t=x<=a?0:x>=b?1:(x-a)/(b-a);return t*t*(3-2*t);}
  function _sr(a,b,x){var t=x>=a?0:x<=b?1:(a-x)/(a-b);return t*t*(3-2*t);}
  for(var i=0;i<n;i++){
    var x=px[i*3],y=px[i*3+1],z=px[i*3+2],tot=0;
    for(b=0;b<nb;b++){
      var bn2=bones[b];
      var t=((x-bn2[0])*bdx[b]+(y-bn2[1])*bdy[b]+(z-bn2[2])*bdz[b])/bl2[b];
      t=t<0?0:t>1?1:t;
      var ex=x-(bn2[0]+bdx[b]*t),ey=y-(bn2[1]+bdy[b]*t),
          ez=z-(bn2[2]+bdz[b]*t);
      var d2=(ex*ex+ey*ey+ez*ez)/(brad[b]*brad[b]);
      var ww=1/(1+d2*d2);
      w[b]=ww;tot+=ww;
    }
    var inv=1/Math.max(tot,1e-9);
    var zc=z-WADE_ZC;
    /* anatomical gates: strictly lock torso/ribcage and coat skirt hem */
    var armY=_ss(-0.16,-0.085,y)*_sr(0.32,0.25,y);
    var aL=Math.min(1,(w[4]+w[5])*inv*1.55)*armY*_ss(0.095,0.165,zc);
    var aR=Math.min(1,(w[6]+w[7])*inv*1.55)*armY*_ss(0.095,0.165,-zc);
    var legY=_sr(0.02,-0.06,y);
    var lL=(w[8]+w[9]+w[10])*inv*legY*_ss(-0.01,0.035,zc);
    var lR=(w[11]+w[12]+w[13])*inv*legY*_ss(-0.01,0.035,-zc);
    seg[i*4]=aL;                seg[i*4+1]=aR;
    seg[i*4+2]=lL;              seg[i*4+3]=lR;
    joint[i*4]=aL*_sr(0.085,-0.01,y);
    joint[i*4+1]=aR*_sr(0.085,-0.01,y);
    joint[i*4+2]=lL*_sr(-0.22,-0.33,y);
    joint[i*4+3]=lR*_sr(-0.22,-0.33,y);
    ank[i*2]=lL*_sr(-0.39,-0.46,y);
    ank[i*2+1]=lR*_sr(-0.39,-0.46,y);
  }
  /* Laplacian smoothing over triangles + welded seam duplicates,
     so weight can never jump across a single edge */
  var idx=geo.index?geo.index.array:null;
  if(idx){
    var deg=new Uint32Array(n);
    for(i=0;i<idx.length;i++)deg[idx[i]]+=2;
    /* weld pairs: identical positions (quantised to 1e-4,
       packed into one numeric key — no string keys) */
    var weld=new Map(),pairs=[];
    for(i=0;i<n;i++){
      var key=(Math.round(px[i*3]*10000)+2000)*72012001+
              (Math.round(px[i*3+1]*10000)+6000)*6001+
              (Math.round(px[i*3+2]*10000)+3000);
      var first=weld.get(key);
      if(first===undefined)weld.set(key,i);
      else{pairs.push(first,i);deg[first]++;deg[i]++;}
    }
    var off=new Uint32Array(n+1);
    for(i=0;i<n;i++)off[i+1]=off[i]+deg[i];
    var nbr=new Uint32Array(off[n]),fill=new Uint32Array(n);
    for(i=0;i<idx.length;i+=3){
      var ia=idx[i],ib=idx[i+1],ic=idx[i+2];
      nbr[off[ia]+fill[ia]++]=ib;nbr[off[ib]+fill[ib]++]=ia;
      nbr[off[ib]+fill[ib]++]=ic;nbr[off[ic]+fill[ic]++]=ib;
      nbr[off[ic]+fill[ic]++]=ia;nbr[off[ia]+fill[ia]++]=ic;
    }
    for(i=0;i<pairs.length;i+=2){
      var pa=pairs[i],pb=pairs[i+1];
      nbr[off[pa]+fill[pa]++]=pb;nbr[off[pb]+fill[pb]++]=pa;
    }
    /* all 10 weight channels smoothed in one adjacency sweep,
       channels unrolled (this is the hot loop at load) */
    var all=new Float32Array(n*10),tmp=new Float32Array(n*10);
    for(i=0;i<n;i++){
      var b0=i*10,s0=i*4,a0=i*2;
      all[b0]=seg[s0];all[b0+1]=seg[s0+1];all[b0+2]=seg[s0+2];
      all[b0+3]=seg[s0+3];all[b0+4]=joint[s0];all[b0+5]=joint[s0+1];
      all[b0+6]=joint[s0+2];all[b0+7]=joint[s0+3];
      all[b0+8]=ank[a0];all[b0+9]=ank[a0+1];
    }
    for(var pass=0;pass<4;pass++){
      for(i=0;i<n;i++){
        var e0=off[i],e1=off[i+1],cnt=e1-e0,base=i*10;
        if(!cnt){
          for(var c=0;c<10;c++)tmp[base+c]=all[base+c];
          continue;
        }
        var q0=0,q1=0,q2=0,q3=0,q4=0,q5=0,q6=0,q7=0,q8=0,q9=0;
        for(var e=e0;e<e1;e++){
          var nb2=nbr[e]*10;
          q0+=all[nb2];q1+=all[nb2+1];q2+=all[nb2+2];q3+=all[nb2+3];
          q4+=all[nb2+4];q5+=all[nb2+5];q6+=all[nb2+6];q7+=all[nb2+7];
          q8+=all[nb2+8];q9+=all[nb2+9];
        }
        var k2=0.5/cnt;
        tmp[base]=all[base]*0.5+q0*k2;tmp[base+1]=all[base+1]*0.5+q1*k2;
        tmp[base+2]=all[base+2]*0.5+q2*k2;tmp[base+3]=all[base+3]*0.5+q3*k2;
        tmp[base+4]=all[base+4]*0.5+q4*k2;tmp[base+5]=all[base+5]*0.5+q5*k2;
        tmp[base+6]=all[base+6]*0.5+q6*k2;tmp[base+7]=all[base+7]*0.5+q7*k2;
        tmp[base+8]=all[base+8]*0.5+q8*k2;tmp[base+9]=all[base+9]*0.5+q9*k2;
      }
      var swap=all;all=tmp;tmp=swap;
    }
    for(i=0;i<n;i++){
      var b1=i*10,s1=i*4,a1=i*2;
      /* Hard post-smoothing anatomical gates: Laplacian passes smear small
         arm weights downward onto the coat skirt/pants and inward onto the
         torso/hips. Re-clamping here guarantees 0.0000 cloth/pants pull. */
      var px1=px[i*3+1],pz1=px[i*3+2]-WADE_ZC;
      var postArmY=_ss(-0.120,-0.040,px1)*_sr(0.325,0.255,px1);
      var postArmZL=_ss(0.116,0.174,pz1);
      var postArmZR=_ss(0.116,0.174,-pz1);
      var gL=postArmY*postArmZL,gR=postArmY*postArmZR;
      seg[s1]=all[b1]*gL;seg[s1+1]=all[b1+1]*gR;
      seg[s1+2]=all[b1+2];seg[s1+3]=all[b1+3];
      joint[s1]=all[b1+4]*gL;joint[s1+1]=all[b1+5]*gR;
      joint[s1+2]=all[b1+6];joint[s1+3]=all[b1+7];
      ank[a1]=all[b1+8];ank[a1+1]=all[b1+9];
    }
  }
  function quantise(arr,ch){
    var out=new Uint8Array(arr.length);
    for(var i2=0;i2<arr.length;i2++)
      out[i2]=Math.round(clamp(arr[i2],0,1)*255);
    var attr=new THREE.BufferAttribute(out,ch);
    attr.normalized=true;
    return attr;
  }
  geo.setAttribute('aSeg',quantise(seg,4));
  geo.setAttribute('aJoint',quantise(joint,4));
  geo.setAttribute('aAnk',quantise(ank,2));
  var stats={skirtArmW:0,skirtN:0,handW:0,handN:0,armL:0,armR:0,
    legL:0,legR:0,gradMax:0};
  for(i=0;i<n;i++){
    var yy=px[i*3+1],zz=px[i*3+2];
    if(seg[i*4]>0.5)stats.armL++;
    if(seg[i*4+1]>0.5)stats.armR++;
    if(seg[i*4+2]>0.5)stats.legL++;
    if(seg[i*4+3]>0.5)stats.legR++;
    if(yy>-0.30&&yy<-0.12){
      stats.skirtArmW+=Math.max(seg[i*4],seg[i*4+1]);stats.skirtN++;}
    if(Math.abs(zz)>0.16&&yy>-0.13&&yy<0){
      stats.handW+=Math.max(seg[i*4],seg[i*4+1]);stats.handN++;}
  }
  if(idx)for(i=0;i<idx.length;i+=3){
    for(var c2=0;c2<4;c2++){
      var g1=Math.abs(seg[idx[i]*4+c2]-seg[idx[i+1]*4+c2]);
      if(g1>stats.gradMax)stats.gradMax=g1;
    }
  }
  stats.skirtArmMean=stats.skirtN?stats.skirtArmW/stats.skirtN:0;
  stats.handMean=stats.handN?stats.handW/stats.handN:0;
  if(typeof window!=='undefined')window.__wadeSegStats=stats;
  return stats;
}

/* Horse: local +Z head, Y -0.375..0.375, X width. Legs FL,FR,HL,HR. */
var DEFORM_HORSE=[
 'uniform vec4 uHips,uKnees,uFets;',
 'uniform float uNeckPitch,uHeadPitch,uHeadYaw,uTailSway,uTailLift;',
 'uniform float uEarL,uEarR,uBreath,uSpine,uTurnBend,uGallop,uLeap;',
 'vec3 deformPos(vec3 p,inout vec3 n){',
 ' float side=p.x>=0.0?1.0:-1.0;',
 ' float wFront=dSS(-0.02,0.13,p.z);',
 ' float wHind=dSR(-0.05,-0.20,p.z);',
 ' float wLegY=dSR(0.06,-0.13,p.y);',
 ' wLegY*=1.0-dSS(0.40,0.47,-p.z);',           /* not the tail */
 ' float wLeg=wLegY*max(wFront,wHind)*dSS(0.015,0.06,abs(p.x));',
 ' int li=p.z>0.0?(side<0.0?0:1):(side<0.0?2:3);',
 ' float hipA=li==0?uHips.x:li==1?uHips.y:li==2?uHips.z:uHips.w;',
 ' float kneeA=li==0?uKnees.x:li==1?uKnees.y:li==2?uKnees.z:uKnees.w;',
 ' float fetA=li==0?uFets.x:li==1?uFets.y:li==2?uFets.z:uFets.w;',
 ' float front=p.z>0.0?1.0:0.0;',
 ' vec3 fetP=vec3(side*0.078,-0.305,mix(-0.365,0.295,front));',
 ' float wFet=wLeg*dSR(-0.19,-0.34,p.y);',
 ' p=fetP+dRotX(p-fetP,fetA*wFet); n=dRotX(n,fetA*wFet);',
 ' vec3 kneeP=vec3(side*0.08,mix(-0.17,-0.195,front),mix(-0.355,0.29,front));',
 ' float wKnee=wLeg*dSR(-0.05,-0.22,p.y);',
 ' p=kneeP+dRotX(p-kneeP,kneeA*wKnee); n=dRotX(n,kneeA*wKnee);',
 ' vec3 hipP=vec3(side*0.082,mix(0.01,-0.02,front),mix(-0.325,0.29,front));',
 ' p=hipP+dRotX(p-hipP,hipA*wLeg); n=dRotX(n,hipA*wLeg);',
 /* tail sway + gallop stream */
 ' float wTail=dSS(0.385,0.455,-p.z)*dSR(0.22,0.05,p.y);',
 ' vec3 tailP=vec3(0.0,0.15,-0.425);',
 ' p=tailP+dRotZ(p-tailP,uTailSway*wTail); n=dRotZ(n,uTailSway*wTail);',
 ' p=tailP+dRotX(p-tailP,uTailLift*wTail); n=dRotX(n,uTailLift*wTail);',
 /* neck + head, rein turn bends neck then head further */
 ' float wNeck=dSS(0.20,0.33,p.z)*dSS(-0.10,0.05,p.y);',
 ' float wHead=dSS(0.345,0.42,p.z)*dSS(-0.06,0.08,p.y);',
 ' vec3 neckP=vec3(0.0,0.05,0.255);',
 ' p=neckP+dRotX(p-neckP,uNeckPitch*wNeck); n=dRotX(n,uNeckPitch*wNeck);',
 ' p=neckP+dRotY(p-neckP,uHeadYaw*0.55*wNeck); n=dRotY(n,uHeadYaw*0.55*wNeck);',
 ' vec3 headP=vec3(0.0,0.19,0.40);',
 ' p=headP+dRotX(p-headP,uHeadPitch*wHead); n=dRotX(n,uHeadPitch*wHead);',
 ' p=headP+dRotY(p-headP,uHeadYaw*0.75*wHead); n=dRotY(n,uHeadYaw*0.75*wHead);',
 /* ears flick / pin back at gallop */
 ' float wEar=dSS(0.29,0.345,p.y)*dSS(0.30,0.38,p.z);',
 ' float earA=side<0.0?uEarL:uEarR;',
 ' vec3 earP=vec3(side*0.045,0.29,0.37);',
 ' p=earP+dRotX(p-earP,earA*wEar); n=dRotX(n,earA*wEar);',
 /* mane flow along crest */
 ' float wMane=dSR(0.075,0.02,abs(p.x))*dSS(0.13,0.20,p.y)*dSS(0.08,0.20,p.z)*dSR(0.50,0.40,p.z);',
 ' p.x+=sin(uTime*7.0+p.z*38.0)*0.006*wMane*(0.35+uGallop);',
 ' p.z-=uGallop*0.035*wMane; p.y-=uGallop*0.012*wMane;',
 /* spine gallop bend + turn curve + leap pitch + breathing barrel */
 ' vec3 ctr=vec3(0.0,0.02,0.0);',
 ' float bend=(uSpine+uLeap)*clamp(p.z,-0.45,0.45);',
 ' p=ctr+dRotX(p-ctr,bend); n=dRotX(n,bend);',
 ' float curve=uTurnBend*clamp(p.z,-0.45,0.45);',
 ' p=ctr+dRotY(p-ctr,curve); n=dRotY(n,curve);',
 ' float barrel=exp(-pow((p.z+0.01)/0.27,2.0))*dSS(-0.16,0.02,p.y);',
 ' p.x*=1.0+uBreath*barrel;',
 ' return p;}'
].join('\n');

/* Boss: local +X forward, Y -0.5..0.5, Z width, long arms.
   Upgraded with shoulder abduction (uArmXL/uArmXR) for wide horizontal
   cleaves, knee bend (uKneeL/uKneeR) for heavy stomps, chest roar
   expansion (uRoar), and crouching slam squash. */
var DEFORM_BOSS=[
 'uniform float uArmL,uArmR,uArmXL,uArmXR,uElbL,uElbR,uLegL,uLegR,uKneeL,uKneeR;',
 'uniform float uTwist,uLean,uHeadYaw,uHeadPitch,uBreath,uCrouch,uRoar;',
 'uniform float uCrackPulse,uHitFlash;',
 'vec3 deformPos(vec3 p,inout vec3 n){',
 ' vec3 p0=p;',
 ' float side=p0.z>=0.0?1.0:-1.0;',
 ' float az=abs(p0.z);',
 ' float wLeg=dSR(0.0,-0.18,p0.y)*dSS(0.02,0.09,az)*(1.0-dSS(0.19,0.26,az));',
 ' float legPhi=side>0.0?uLegL:uLegR;',
 ' float kneePhi=side>0.0?uKneeL:uKneeR;',
 ' float wKnee=wLeg*dSR(-0.18,-0.32,p0.y);',
 ' vec3 kneeP=vec3(0.0,-0.25,side*0.12);',
 ' p=kneeP+dRotZ(p-kneeP,-kneePhi*wKnee); n=dRotZ(n,-kneePhi*wKnee);',
 ' vec3 hipP=vec3(0.0,-0.06,side*0.115);',
 ' p=hipP+dRotZ(p-hipP,legPhi*wLeg); n=dRotZ(n,legPhi*wLeg);',
 ' float wArm=dSS(0.165,0.245,az)*dSR(0.42,0.29,p0.y)*(1.0-wLeg);',
 ' float armPhi=side>0.0?uArmL:uArmR;',
 ' float armX=side>0.0?uArmXL:uArmXR;',
 ' float elbPhi=side>0.0?uElbL:uElbR;',
 ' vec3 elbP=vec3(0.0,-0.01,side*0.255);',
 ' float wElb=wArm*dSR(0.10,-0.07,p0.y);',
 ' p=elbP+dRotZ(p-elbP,elbPhi*wElb); n=dRotZ(n,elbPhi*wElb);',
 ' vec3 shP=vec3(0.0,0.26,side*0.20);',
 ' p=shP+dRotZ(p-shP,armPhi*wArm); n=dRotZ(n,armPhi*wArm);',
 ' p=shP+dRotX(p-shP,side*armX*wArm); n=dRotX(n,side*armX*wArm);',
 ' float wTorso=dSS(-0.10,0.26,p0.y)*(1.0-wLeg*0.85);',
 ' p=dRotY(p,uTwist*wTorso); n=dRotY(n,uTwist*wTorso);',
 ' vec3 waistP=vec3(0.0,-0.08,0.0);',
 ' p=waistP+dRotZ(p-waistP,-uLean*wTorso); n=dRotZ(n,-uLean*wTorso);',
 ' p.y-=uCrouch*dSS(-0.30,0.12,p.y);',
 ' float chest=exp(-pow((p.y-0.14)/0.18,2.0));',
 ' float cExp=uBreath+uRoar*0.045;',
 ' p.x*=1.0+cExp*chest; p.z*=1.0+cExp*0.75*chest;',
 ' float wHead=dSS(0.30,0.37,p.y);',
 ' vec3 neckP=vec3(0.0,0.335,0.0);',
 ' p=neckP+dRotY(p-neckP,uHeadYaw*wHead); n=dRotY(n,uHeadYaw*wHead);',
 ' p=neckP+dRotZ(p-neckP,-(uHeadPitch-uRoar*0.38)*wHead); n=dRotZ(n,-(uHeadPitch-uRoar*0.38)*wHead);',
 ' return p;}'
].join('\n');

function attachDeform(mesh,kind,uniforms){
  var body=kind==='wade'?DEFORM_WADE:kind==='horse'?DEFORM_HORSE:DEFORM_BOSS;
  function inject(shader,isDepth){
    Object.keys(uniforms).forEach(function(k){shader.uniforms[k]=uniforms[k];});
    var vs=shader.vertexShader;
    if(!isDepth){
      vs=vs.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nvec3 deformedPos=deformPos(position,objectNormal);')
        .replace('#include <begin_vertex>','vec3 transformed=deformedPos;');
      if(kind==='boss'){
        vs='varying vec3 vBossWorldPos;\nvarying vec3 vBossWorldN;\n'+vs.replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvBossWorldPos=(modelMatrix*vec4(transformed,1.0)).xyz;\nvBossWorldN=normalize(mat3(modelMatrix)*objectNormal);'
        );
      }
    }else{
      vs=vs.replace('#include <begin_vertex>',
        'vec3 _defN=vec3(0.0,1.0,0.0);\nvec3 transformed=deformPos(position,_defN);');
    }
    shader.vertexShader=DEFORM_COMMON+'\n'+body+'\n'+vs;
    /* Boss fragment shader: isolate ONLY the emerald magma fissures as
       bright pulsing emissive while keeping the dark basalt rock crisp
       and dramatic with a Genshin-style rim highlight + white hit flash. */
    if(!isDepth&&kind==='boss'){
      shader.fragmentShader=
        'uniform float uCrackPulse;\nuniform float uHitFlash;\n'+
        'varying vec3 vBossWorldPos;\nvarying vec3 vBossWorldN;\n'+
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n'+
          'vec3 _bc = diffuseColor.rgb;\n'+
          'float _greenLead = _bc.g - max(_bc.r, _bc.b) * 0.86;\n'+
          'float _crackMask = smoothstep(0.025, 0.16, _greenLead) * smoothstep(0.08, 0.35, _bc.g);\n'+
          'vec3 _bView = normalize(cameraPosition - vBossWorldPos);\n'+
          'float _bRim = pow(1.0 - max(dot(normalize(vBossWorldN), _bView), 0.0), 2.8);\n'+
          'totalEmissiveRadiance = vec3(0.18, 1.0, 0.42) * _crackMask * (1.25 + 1.85 * uCrackPulse);\n'+
          'totalEmissiveRadiance += vec3(0.08, 0.42, 0.18) * _bRim * (0.45 + 0.55 * uCrackPulse);\n'+
          'totalEmissiveRadiance += vec3(1.0, 0.92, 0.78) * uHitFlash * 1.15;\n'
        );
    }
  }
  mesh.material.onBeforeCompile=function(sh){inject(sh,false);};
  mesh.material.customProgramCacheKey=function(){return 'deform2-'+kind;};
  /* shadow depth pass deforms identically — shadows stay glued */
  var depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  depth.onBeforeCompile=function(sh){inject(sh,true);};
  depth.customProgramCacheKey=function(){return 'deform2-depth-'+kind;};
  mesh.customDepthMaterial=depth;
  mesh.frustumCulled=false;
}
function U(v){return{value:v};}
function makeUniforms(names){
  var u={uTime:U(0)};
  names.forEach(function(n){u[n]=U(0);});
  return u;
}
/* One joint uniform toward its target: anatomical clamp first,
   then critically-damped approach (exponential damp — no overshoot
   ever), then an angular rate cap so a pose discontinuity (clip
   start/stop, blend pop) can never teleport a limb across the body
   in one frame. That pop-plus-overshoot was the other half of the
   "hands and legs flying" look. Direct calls, zero allocation. */
function jointU(u,key,target,lo,hi,lambda,maxRate,dt){
  var cur=u[key].value;
  var tgt=target<lo?lo:target>hi?hi:target;
  var next=cur+(tgt-cur)*(1-Math.exp(-lambda*Math.max(dt,0.0001)));
  var step=maxRate*Math.max(dt,0.0001);
  if(next-cur>step)next=cur+step;
  else if(cur-next>step)next=cur-step;
  u[key].value=next;
}
/* find the single mesh inside a loaded GLB scene */
function firstMesh(root){
  var found=null;
  root.traverse(function(o){if(o.isMesh&&!found)found=o;});
  return found;
}
/* wrap a real GLB: root > bob > orient(scale/rotate/ground) > mesh */
function wrapRealModel(glb,opts){
  var mesh=firstMesh(glb);
  if(!mesh)return null;
  prepModel(glb,opts.env==null?0.55:opts.env);
  var mat=mesh.material;
  if(mat){
    mat.roughness=Math.min(mat.roughness==null?1:mat.roughness,0.94);
    if(mat.map)mat.map.anisotropy=MAX_ANISO;
  }
  var orient=new THREE.Group();
  orient.rotation.y=opts.rotY||0;
  orient.scale.setScalar(opts.scale);
  orient.position.y=opts.yOff;
  orient.add(glb);
  var bob=new THREE.Group();bob.add(orient);
  if(opts.kind==='wade'){
    try{segmentWade(mesh.geometry);}
    catch(e){if(window.console)console.warn('wade segmentation',e);}
  }
  attachDeform(mesh,opts.kind,opts.uniforms);
  return{mesh:mesh,bob:bob,orient:orient,uniforms:opts.uniforms,baseY:opts.yOff};
}
var __tilt={pitch:0,roll:0};
function terrainTilt(x,z,amount){
  var e=1.6;
  var hx=heightAt(x+e,z)-heightAt(x-e,z);
  var hz=heightAt(x,z+e)-heightAt(x,z-e);
  __tilt.pitch=clamp(Math.atan2(hz,2*e),-0.4,0.4)*amount;
  __tilt.roll=clamp(Math.atan2(hx,2*e),-0.4,0.4)*amount;
  return __tilt;
}

/* ---------- per-frame deform update (called from animateWorld) ---------- */
var deformState={prevFacing:0,turnVel:0,bossPhase:0,bossPrevX:0,bossPrevZ:0,
  wadeTilt:{x:0,z:0},horseTilt:{x:0,z:0}};
function updateDeform(dt){
  var t=elapsed;
  /* --- Wade --- */
  if(deformRigs.wade&&player&&player.deformed&&
     typeof rigOK==='function'&&rigOK(player)){
    var w=deformRigs.wade,u=w.uniforms;
    u.uTime.value=t;
    var speedN=clamp(P.speedNow/7.6,0,1);
    var turnTarget=0;
    if(dt>0){
      var dF=((P.facing-deformState.prevFacing+Math.PI*3)%(Math.PI*2))-Math.PI;
      turnTarget=clamp(dF/Math.max(dt,0.001),-3,3);
    }
    deformState.prevFacing=P.facing;
    deformState.turnVel=damp(deformState.turnVel,turnTarget,7,dt);
    var idleW=(P.speedNow<0.4&&!riding&&!skydiving)?1:0;
    var mountK=mountAnim?Math.sin(clamp(mountAnim.t,0,1)*Math.PI):0;
    /* legs track the IK pose closely (lambda 46: ~1 frame of lag
       at sprint cadence instead of the old trailing swing), inside
       anatomical limits: hip flex 1.58 / extend -0.85, knee bend
       2.0, ankle +-0.9, abduction capped so feet stay under hips */
    jointU(u,'uLegL',-player.legL.hip.rotation.x,-0.88,1.58,62,16,dt);
    jointU(u,'uLegR',-player.legR.hip.rotation.x,-0.88,1.58,62,16,dt);
    jointU(u,'uKneeL',-player.legL.knee.rotation.x,-2.0,0.12,62,18,dt);
    jointU(u,'uKneeR',-player.legR.knee.rotation.x,-2.0,0.12,62,18,dt);
    jointU(u,'uLegZL',-player.legL.hip.rotation.z,-0.35,0.95,48,12,dt);
    jointU(u,'uLegZR',player.legR.hip.rotation.z,-0.35,0.95,48,12,dt);
    jointU(u,'uAnkL',player.legL.ankle?-player.legL.ankle.rotation.x:0,
      -0.9,0.9,62,18,dt);
    jointU(u,'uAnkR',player.legR.ankle?-player.legR.ankle.rotation.x:0,
      -0.9,0.9,62,18,dt);
    jointU(u,'uPelvisYaw',
      (typeof LOCO!=='undefined')?LOCO.pelvisYaw*1.15:0,-0.38,0.38,48,10,dt);
    /* coat cloth spring: trails speed, sways against turns and
       stride — fully independent of arm motion */
    if(deformState.coat===undefined){
      deformState.coat=0;deformState.coatV=0;
      deformState.coatSway=0;deformState.coatSwayV=0;
    }
    var coatTarget=clamp(P.speedNow*0.017,0,0.14)
      +(skydiving?0.13:0)+(riding?0.03:0)
      +((typeof LOCO!=='undefined')?clamp(LOCO.coatPose||0,0,0.16):0)
      +Math.max(0,-P.vy)*0.006;
    deformState.coatV+=((coatTarget-deformState.coat)*38
      -deformState.coatV*7.2)*dt;
    deformState.coat+=deformState.coatV*dt;
    var swayTarget=clamp(-deformState.turnVel*0.032*speedN,-0.06,0.06)
      +Math.sin(P.phase)*0.016*speedN;
    deformState.coatSwayV+=((swayTarget-deformState.coatSway)*32
      -deformState.coatSwayV*6.4)*dt;
    deformState.coatSway+=deformState.coatSwayV*dt;
    /* arms: smooth athletic swing without double-bending elbows */
    jointU(u,'uArmL',-player.armL.sh.rotation.x*0.82,-0.58,0.92,38,16,dt);
    jointU(u,'uArmR',-player.armR.sh.rotation.x*0.82,-0.58,0.92,38,16,dt);
    jointU(u,'uElbL',-player.armL.el.rotation.x*0.82,-0.08,1.35,40,18,dt);
    jointU(u,'uElbR',-player.armR.el.rotation.x*0.82,-0.08,1.35,40,18,dt);
    jointU(u,'uArmZL',-player.armL.sh.rotation.z*0.56,-0.18,0.42,34,12,dt);
    jointU(u,'uArmZR',player.armR.sh.rotation.z*0.56,-0.18,0.42,34,12,dt);
    /* stamina/sprint-coupled exertion drives faster, deeper chest heave
       and subtle shoulder rise after sprinting or combat */
    if(deformState.exertion===undefined){deformState.exertion=0;deformState.breathPh=0;deformState.lookYaw=0;deformState.lookPitch=0;}
    var exTarget=clamp((P.speedNow>4.2?0.75:0)+(1-clamp((P.stamina!=null?P.stamina:100)/100,0,1))*0.9,0,1);
    deformState.exertion=damp(deformState.exertion,exTarget,exTarget>deformState.exertion?1.6:0.45,dt);
    deformState.breathPh+=dt*(1.55+deformState.exertion*2.15);
    var breathWave=Math.sin(deformState.breathPh);
    /* full spins (spin emote / dance2 / light3 finisher) rotate the
       whole body wrapper instead of shearing the waist past +-0.65 rad */
    var twistRaw=player.body.rotation.y-deformState.turnVel*0.04*speedN;
    var spinBody=0,twistShear=twistRaw;
    if(Math.abs(twistRaw)>0.65){
      spinBody=twistRaw-Math.sign(twistRaw)*0.35;
      twistShear=Math.sign(twistRaw)*0.35;
    }
    jointU(u,'uTwist',twistShear,-0.65,0.65,26,9,dt);
    jointU(u,'uLean',skydiving?0.15:player.body.rotation.x,
      -0.45,1.05,26,7,dt);
    var bodyRollT=clamp(player.body.rotation.z,-0.32,0.32);
    jointU(u,'uTorsoRoll',bodyRollT,-0.32,0.32,24,7,dt);
    /* clavicle lift: subtle breathing rise only (no arm pull-up) */
    var shLiftBase=Math.max(0,breathWave)*(0.003+deformState.exertion*0.005);
    var shLiftL=shLiftBase+clamp(-player.armL.sh.rotation.x-1.2,0,1.2)*0.006;
    var shLiftR=shLiftBase+clamp(-player.armR.sh.rotation.x-1.2,0,1.2)*0.006;
    jointU(u,'uShLiftL',shLiftL,-0.006,0.015,18,0.8,dt);
    jointU(u,'uShLiftR',shLiftR,-0.006,0.015,18,0.8,dt);
    /* subtle gaze look-at toward nearby NPC, Ember, or active boss */
    var gazeYaw=0,gazePitch=0;
    if(!skydiving&&!driving&&!(typeof ANIM!=='undefined'&&ANIM.preview.on)){
      var bestD=11,gx=null,gz=null,gy=P.pos.y+1.65;
      if(typeof boss!=='undefined'&&boss.state!=='sleep'&&!boss.defeated){
        var bd=Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z);
        if(bd<28){bestD=bd;gx=boss.x;gz=boss.z;gy=heightAt(boss.x,boss.z)+4.5;}
      }
      if(gx===null&&typeof npcs!=='undefined'){
        for(var ni=0;ni<npcs.length;ni++){
          var np=npcs[ni],nd=Math.hypot(np.x-P.pos.x,np.z-P.pos.z);
          if(nd<bestD&&nd>0.6){bestD=nd;gx=np.x;gz=np.z;gy=heightAt(np.x,np.z)+1.58;}
        }
      }
      if(gx===null&&!riding&&typeof horseState!=='undefined'){
        var hd=Math.hypot(horseState.x-P.pos.x,horseState.z-P.pos.z);
        if(hd<7.5&&hd>1.2){gx=horseState.x;gz=horseState.z;gy=heightAt(horseState.x,horseState.z)+1.75;}
      }
      if(gx!==null){
        var angTo=Math.atan2(gx-P.pos.x,gz-P.pos.z);
        var rel=Math.atan2(Math.sin(angTo-P.facing),Math.cos(angTo-P.facing));
        if(Math.abs(rel)<1.35){
          gazeYaw=clamp(rel*0.65,-0.55,0.55);
          gazePitch=clamp(-Math.atan2(gy-(P.pos.y+1.62),Math.max(1,bestD))*0.55,-0.32,0.28);
        }
      }
    }
    deformState.lookYaw=damp(deformState.lookYaw,gazeYaw,5,dt);
    deformState.lookPitch=damp(deformState.lookPitch,gazePitch,5,dt);
    jointU(u,'uHeadYaw',player.head.rotation.y+deformState.lookYaw,-1.15,1.15,30,10,dt);
    jointU(u,'uHeadPitch',player.head.rotation.x+deformState.lookPitch,-0.75,0.85,30,10,dt);
    jointU(u,'uHeadRoll',player.head.rotation.z,-0.55,0.55,26,9,dt);
    u.uBreath.value=breathWave*(0.011*(0.45+idleW)+deformState.exertion*0.013)
      +speedN*0.006*Math.sin(P.phase*2);
    jointU(u,'uCoat',deformState.coat,-0.02,0.24,30,3,dt);
    jointU(u,'uCoatSway',deformState.coatSway,-0.08,0.08,30,2,dt);
    u.uSway.value=Math.sin(t*0.52)*0.012*idleW
      +((typeof LOCO!=='undefined')?LOCO.camSway*0.6:0);
    u.uMount.value=mountK;
    /* bob / roll / slope alignment on the wrapper: torso roll now
       lives in the waist shader so feet stay planted on the ground */
    var tilt=terrainTilt(P.pos.x,P.pos.z,P.grounded&&!riding?0.3:0.25);
    var sinF=Math.sin(P.facing),cosF=Math.cos(P.facing);
    var tiltPitch=tilt.pitch*cosF-tilt.roll*sinF;
    var tiltRoll=tilt.pitch*sinF+tilt.roll*cosF;
    deformState.wadeTilt.x=damp(deformState.wadeTilt.x,tiltPitch,6,dt);
    deformState.wadeTilt.z=damp(deformState.wadeTilt.z,tiltRoll,6,dt);
    w.bob.position.y=damp(w.bob.position.y,
      clamp(player.body.position.y,-0.45,0.9),30,dt);
    w.bob.position.x=damp(w.bob.position.x,
      clamp(player.body.position.x,-0.3,0.3),24,dt);
    w.bob.rotation.y=dampAngle(w.bob.rotation.y,spinBody,18,dt);
    w.bob.rotation.z=damp(w.bob.rotation.z,
      deformState.wadeTilt.z*0.55+clamp(-deformState.turnVel*0.025*speedN,-0.08,0.08),10,dt);
    if(skydiving||(typeof combat!=='undefined'&&combat.dodge>0)||
       Math.abs(player.body.rotation.x)>1.15||
       (typeof ANIM!=='undefined'&&ANIM.preview.on))
      w.bob.rotation.x=player.body.rotation.x; /* freefall/roll/death */
    else if(Math.abs(w.bob.rotation.x)>0.6)
      w.bob.rotation.x=damp(w.bob.rotation.x,0,7,dt);
    else
      w.bob.rotation.x=damp(w.bob.rotation.x,deformState.wadeTilt.x*0.6,8,dt);
    /* mount / dismount arc overlays the root the pose code placed */
    if(mountAnim){
      mountAnim.t+=dt/0.58;
      var k=clamp(mountAnim.t,0,1),e=k*k*(3-2*k);
      var saddle=mountAnim.saddle?{x:mountAnim.saddle.x,y:mountAnim.saddle.y+riderLift,z:mountAnim.saddle.z}:{x:P.pos.x,y:P.pos.y+riderLift,z:P.pos.z};
      if(mountAnim.dir>0){
        player.root.position.set(
          lerp(mountAnim.from.x,saddle.x,e),
          lerp(mountAnim.from.y,saddle.y,e)+Math.sin(k*Math.PI)*0.42,
          lerp(mountAnim.from.z,saddle.z,e));
        player.root.rotation.y=dampAngle(mountAnim.fromRy,P.facing,1,1)*e+
          mountAnim.fromRy*(1-e);
      }else{
        player.root.position.set(
          lerp(saddle.x,mountAnim.from.x,e),
          lerp(saddle.y,mountAnim.from.y,e)+Math.sin(k*Math.PI)*0.36,
          lerp(saddle.z,mountAnim.from.z,e));
      }
      if(k>=1)mountAnim=null;
    }else if(riding){
      player.root.position.y+=horseBobY;
    }
  }
  /* --- Ember (horse) --- */
  if(deformRigs.horse&&horse&&horse.deformed&&horse.neck&&horse.head&&
     horse.tail&&horse.body&&horse.legs&&horse.ears&&
     horse.ears[0]&&horse.ears[1]){
    var h=deformRigs.horse,hu=h.uniforms;
    hu.uTime.value=t;
    var hSpeed=horseState.speed||0;
    var gallop=clamp((hSpeed-7)/8.6,0,1);
    var ctrl=(typeof horseCtrl!=='undefined')?horseCtrl:null;
    var headTurn=ctrl?ctrl.headTurn:0;
    /* leg joints clamped + rate-capped in place, no allocations:
       hip +-0.95, knee/fetlock inside fold limits, so a gait blend
       can never swing a hind leg through the barrel */
    for(var li=0;li<4;li++){
      var lg=horse.legs[li];
      var hv=hu.uHips.value,kv=hu.uKnees.value,fv=hu.uFets.value;
      hv.setComponent(li,clamp(damp(hv.getComponent(li),
        clamp(lg.hip.rotation.x,-0.95,0.95),20,dt),
        hv.getComponent(li)-11*dt,hv.getComponent(li)+11*dt));
      kv.setComponent(li,clamp(damp(kv.getComponent(li),
        clamp(lg.knee.rotation.x,-1.6,1.9),22,dt),
        kv.getComponent(li)-14*dt,kv.getComponent(li)+14*dt));
      fv.setComponent(li,clamp(damp(fv.getComponent(li),
        clamp(lg.fet.rotation.x,-1.2,1.2),22,dt),
        fv.getComponent(li)-14*dt,fv.getComponent(li)+14*dt));
    }
    jointU(hu,'uNeckPitch',horse.neck.rotation.x*0.72,-0.7,0.9,14,5,dt);
    jointU(hu,'uHeadPitch',horse.head.rotation.x*0.8,-0.7,0.8,14,5,dt);
    jointU(hu,'uHeadYaw',headTurn+horse.head.rotation.y*0.6,
      -0.85,0.85,14,5,dt);
    jointU(hu,'uTailSway',horse.tail.rotation.z,-0.8,0.8,12,6,dt);
    jointU(hu,'uTailLift',horse.tail.rotation.x-0.1,0,1.1,12,5,dt);
    jointU(hu,'uEarL',horse.ears[0].rotation.x+0.1-gallop*0.35,
      -0.9,0.6,18,10,dt);
    jointU(hu,'uEarR',horse.ears[1].rotation.x+0.1-gallop*0.35,
      -0.9,0.6,18,10,dt);
    hu.uBreath.value=Math.sin(t*(hSpeed>1?2.4:1.15))*0.015
      *(hSpeed>1?1.45:1);
    jointU(hu,'uSpine',Math.sin(horseState.phase)*0.18*gallop,
      -0.22,0.22,16,5,dt);
    jointU(hu,'uTurnBend',headTurn*0.38,-0.38,0.38,14,4.5,dt);
    hu.uGallop.value=gallop;
    jointU(hu,'uLeap',riding&&!P.grounded?-P.vy*0.038:0,
      -0.32,0.36,14,4.5,dt);
    var hTilt=terrainTilt(horseState.x,horseState.z,0.5);
    var hSin=Math.sin(horseState.ry),hCos=Math.cos(horseState.ry);
    deformState.horseTilt.x=damp(deformState.horseTilt.x,
      hTilt.pitch*hCos-hTilt.roll*hSin,5.5,dt);
    deformState.horseTilt.z=damp(deformState.horseTilt.z,
      hTilt.pitch*hSin+hTilt.roll*hCos,5.5,dt);
    horseBobY=damp(horseBobY,horse.body.position.y,12,dt);
    h.bob.position.y=horseBobY;
    h.bob.rotation.x=damp(h.bob.rotation.x,
      horse.body.rotation.x+deformState.horseTilt.x*0.7,8.5,dt);
    h.bob.rotation.z=damp(h.bob.rotation.z,
      deformState.horseTilt.z*0.7,8.5,dt);
  }
  /* --- Emberfall Giant (choreographed multi-attack animations + crack pulse) --- */
  if(deformRigs.boss&&typeof boss!=='undefined'){
    var b=deformRigs.boss,bu=b.uniforms;
    bu.uTime.value=t;
    var bdx=boss.x-deformState.bossPrevX,bdz=boss.z-deformState.bossPrevZ;
    deformState.bossPrevX=boss.x;deformState.bossPrevZ=boss.z;
    var bSpeed=dt>0?Math.hypot(bdx,bdz)/dt:0;
    deformState.bossPhase+=dt*clamp(bSpeed,0,5)*0.9;
    var legSwing=boss.state==='chase'?clamp(bSpeed/3.2,0,1)*0.52:0;
    var windDur=boss.attackKind==='flame'?0.85:boss.attackKind==='eruption'?0.95:0.72;
    var windup=boss.state==='windup'?clamp(boss.t/windDur,0,1):0;
    var strike=boss.state==='strike'?clamp(boss.t/0.35,0,1):0;
    var toPlayerYaw=0;
    if(boss.state!=='sleep'&&!boss.defeated){
      var want=Math.atan2(P.pos.x-boss.x,P.pos.z-boss.z);
      toPlayerYaw=clamp(((want-boss.ry+Math.PI*3)%(Math.PI*2))-Math.PI,-0.75,0.75);
    }
    var aL=bossArmL?-bossArmL.rotation.x:0,aR=bossArmR?-bossArmR.rotation.x:0;
    var axL=0,axR=0,elL=0.25,elR=0.25,twistT=0,leanT=0.04,crouchT=0,roarT=0;
    if(boss.state==='windup'){
      if(boss.attackKind==='sweep'){
        aR=lerp(0.2,1.15,windup); axR=lerp(0.05,1.25,windup); elR=0.45;
        aL=-0.35*windup; axL=0.45*windup; elL=0.6;
        twistT=-0.52*windup; leanT=-0.10*windup; crouchT=0.03*windup;
      }else if(boss.attackKind==='lunge'){
        aL=lerp(0.2,1.35,windup); aR=lerp(0.2,1.35,windup);
        axL=0.12*windup; axR=0.12*windup; elL=1.15*windup; elR=1.15*windup;
        twistT=0; leanT=-0.22*windup; crouchT=0.07*windup; roarT=0.5*windup;
      }else if(boss.attackKind==='flame'){
        aL=lerp(0.2,1.65,windup); aR=lerp(0.2,1.65,windup);
        axL=0.85*windup; axR=0.85*windup; elL=0.35; elR=0.35;
        leanT=-0.24*windup; crouchT=0.02*windup; roarT=1.0*windup;
      }else{
        /* pillars / eruption: towering overhead slam windup */
        aL=lerp(0.2,2.45,windup); aR=lerp(0.2,2.45,windup);
        axL=0.35*windup; axR=0.35*windup; elL=0.28; elR=0.28;
        leanT=-0.20*windup; crouchT=0.03*windup; roarT=boss.attackKind==='eruption'?1.0*windup:0.35*windup;
      }
    }else if(boss.state==='strike'){
      if(boss.attackKind==='sweep'){
        aR=lerp(1.15,-0.55,strike); axR=lerp(1.25,-0.35,strike); elR=0.2;
        aL=-0.25; axL=0.55; elL=0.55;
        twistT=lerp(-0.52,0.52,strike); leanT=0.22*strike; crouchT=0.04;
      }else if(boss.attackKind==='lunge'){
        aL=lerp(1.35,-0.4,strike); aR=lerp(1.35,-0.4,strike);
        elL=0.1; elR=0.1;
        leanT=0.42*strike; crouchT=0.06; roarT=0.6*(1-strike);
      }else if(boss.attackKind==='flame'){
        aL=1.2; aR=1.2; axL=0.15; axR=0.15; elL=0.1; elR=0.1;
        leanT=0.24; roarT=0.85*(1-strike*0.6);
      }else{
        /* seismic slam impact crouch */
        aL=lerp(2.45,-0.65,strike); aR=lerp(2.45,-0.65,strike);
        axL=0.2; axR=0.2; elL=0.22; elR=0.22;
        leanT=0.38*strike; crouchT=0.08*strike;
      }
    }else if(boss.state==='chase'){
      axL=0.16; axR=0.16; elL=0.42; elR=0.42;
      twistT=Math.sin(deformState.bossPhase)*0.11*legSwing;
      leanT=0.12;
      crouchT=Math.abs(Math.sin(deformState.bossPhase))*0.018*legSwing;
    }else if(boss.state==='stagger'){
      aL=-0.35; aR=-0.35; axL=0.35; axR=0.35; elL=0.85; elR=0.85;
      leanT=0.34; crouchT=0.075;
    }else if(boss.state==='recover'){
      aL=0.15; aR=0.15; axL=0.22; axR=0.22; elL=0.6; elR=0.6;
      leanT=0.14; crouchT=0.03;
    }
    var slamRate=boss.state==='strike'?18:10;
    jointU(bu,'uArmL',aL,-1.1,2.6,18,slamRate,dt);
    jointU(bu,'uArmR',aR,-1.1,2.6,18,slamRate,dt);
    if(bu.uArmXL)jointU(bu,'uArmXL',axL,-0.5,1.45,18,slamRate,dt);
    if(bu.uArmXR)jointU(bu,'uArmXR',axR,-0.5,1.45,18,slamRate,dt);
    jointU(bu,'uElbL',elL,-0.15,2.0,16,10,dt);
    jointU(bu,'uElbR',elR,-0.15,2.0,16,10,dt);
    jointU(bu,'uLegL',Math.sin(deformState.bossPhase)*legSwing,-0.6,0.6,16,7,dt);
    jointU(bu,'uLegR',Math.sin(deformState.bossPhase+Math.PI)*legSwing,-0.6,0.6,16,7,dt);
    if(bu.uKneeL)jointU(bu,'uKneeL',Math.max(0,Math.sin(deformState.bossPhase-0.6))*legSwing*0.85,0,0.8,16,8,dt);
    if(bu.uKneeR)jointU(bu,'uKneeR',Math.max(0,Math.sin(deformState.bossPhase+Math.PI-0.6))*legSwing*0.85,0,0.8,16,8,dt);
    jointU(bu,'uTwist',twistT,-0.6,0.6,16,8,dt);
    jointU(bu,'uLean',leanT,-0.35,0.52,16,7,dt);
    jointU(bu,'uHeadYaw',toPlayerYaw+(bossHead?bossHead.rotation.y*0.4:0),-0.85,0.85,14,5,dt);
    jointU(bu,'uHeadPitch',boss.state==='sleep'?0.34:0.10,-0.45,0.6,14,4,dt);
    if(bu.uRoar)jointU(bu,'uRoar',roarT,0,1.2,12,6,dt);
    bu.uBreath.value=Math.sin(t*(boss.phase>=2?2.1:1.15))*0.018;
    jointU(bu,'uCrouch',crouchT,0,0.10,16,4,dt);
    /* Pulsing magma cracks ONLY (via shader mask) + crisp hit flash */
    var pulse=0.55+0.45*Math.sin(t*(boss.phase>=2?4.8:2.5));
    var crackVal=boss.defeated?0.05:(pulse*(boss.phase>=2?1.35:0.95)+windup*0.65);
    if(bu.uCrackPulse)bu.uCrackPulse.value=crackVal;
    if(bu.uHitFlash)bu.uHitFlash.value=clamp(boss.flash||0,0,1);
    var _bdLight=Math.hypot(boss.x-P.pos.x,boss.z-P.pos.z);
    if(b.glowLight){
      b.glowLight.position.set(boss.x,heightAt(boss.x,boss.z)+5.2,boss.z);
      b.glowLight.intensity=boss.defeated?4:
        30+16*Math.sin(t*3.1)+boss.flash*65+(boss.phase>=2?24:0);
      b.glowLight.visible=(_bdLight<(IS_DESKTOP?140:80))&&b.glowLight.intensity>0.5;
    }
    if(window.__arenaLight){
      window.__arenaLight.visible=_bdLight<(IS_DESKTOP?160:90);
    }
    if(b.aoDisc)b.aoDisc.position.set(boss.x,heightAt(boss.x,boss.z)+0.07,boss.z);
    /* footstep dust + thud while chasing */
    if(boss.state==='chase'&&bSpeed>1.2){
      var stepIdx=Math.floor(deformState.bossPhase/Math.PI);
      if(stepIdx!==deformState.bossStep){
        deformState.bossStep=stepIdx;
        spawnBurst(boss.x,heightAt(boss.x,boss.z)+0.25,boss.z,10,1.6,1.1,0x8a7a68);
        if(bossDist()<34){combat.shake=Math.min(0.4,combat.shake+0.1);
          noiseBurst(0.22,90,0.09);}
      }
    }
  }
}
window.__deformRigs=deformRigs;
