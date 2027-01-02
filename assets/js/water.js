/* AETHERIA — Twin Worlds · assets/js/water.js — water splashes/wakes/ripples.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- water interaction: splashes, wakes, ripples ---------- */
var waterFX={disturb:0,ripples:[],splashTimer:0,rippleCap:26,splashScale:1,reflEvery:2,foamScale:1,rippleInstanced:true,_lastSfxMs:0};
(function initWaterFX(){
  var ringGeo=new THREE.RingGeometry(0.68,1.0,32);ringGeo.rotateX(-Math.PI/2);
  var MAX_R=26;
  var opArr=new Float32Array(MAX_R);
  var colArr=new Float32Array(MAX_R*3);
  ringGeo.setAttribute('aOpacity',new THREE.InstancedBufferAttribute(opArr,1));
  ringGeo.setAttribute('aColor',new THREE.InstancedBufferAttribute(colArr,3));
  var ringMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:[
      'attribute float aOpacity;',
      'attribute vec3 aColor;',
      'varying float vOp;varying vec3 vCol;varying float vRad;',
      'void main(){',
      ' vOp=aOpacity;vCol=aColor;vRad=length(position.xz);',
      ' vec4 wp=instanceMatrix*vec4(position,1.0);',
      ' gl_Position=projectionMatrix*viewMatrix*wp;',
      '}'
    ].join('\n'),
    fragmentShader:[
      'varying float vOp;varying vec3 vCol;varying float vRad;',
      'void main(){',
      ' float band=1.0-abs((vRad-0.84)/0.16);',
      ' float soft=clamp(band,0.0,1.0);soft*=soft;',
      ' float a=vOp*soft*0.78;',
      ' if(a<0.005)discard;',
      ' gl_FragColor=vec4(vCol,a);',
      '}'
    ].join('\n')
  });
  var inst=new THREE.InstancedMesh(ringGeo,ringMat,MAX_R);
  inst.name='waterRippleRingsInst';
  inst.count=0;
  inst.frustumCulled=false;
  inst.renderOrder=3;
  scene.add(inst);
  waterFX.rippleMesh=inst;
  waterFX._ripOp=opArr;
  waterFX._ripCol=colArr;
  waterFX._ripM=new THREE.Matrix4();
  waterFX._ripPos=new THREE.Vector3();
  waterFX._ripScale=new THREE.Vector3();
  waterFX._ripQuat=new THREE.Quaternion();
  for(var i=0;i<MAX_R;i++){
    waterFX.ripples.push({t:9,max:3,str:1,x:0,y:-0.16,z:0,foam:false});
  }
  /* droplet splash points */
  var N=IS_PHONE?220:420;
  waterFX.sPos=new Float32Array(N*3);waterFX.sVel=new Float32Array(N*3);
  waterFX.sLife=new Float32Array(N);waterFX.sCursor=0;waterFX.sN=N;waterFX._sWasAny=false;
  for(var j=0;j<N;j++)waterFX.sPos[j*3+1]=-100;
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(waterFX.sPos,3));
  waterFX.sPoints=new THREE.Points(geo,new THREE.PointsMaterial({map:texPuff,
    color:0xe8f7fb,size:0.17,transparent:true,opacity:0.85,depthWrite:false}));
  waterFX.sPoints.frustumCulled=false;waterFX.sPoints.visible=false;scene.add(waterFX.sPoints);
})();
function spawnRipple(x,z,maxR,strength,foam,yOverride){
  var active=0,best=null;
  var list=waterFX.ripples;
  for(var i=0;i<list.length;i++){
    if(list[i].t<1)active++;
    else if(!best)best=list[i];
  }
  if(!best||active>=waterFX.rippleCap)return;
  best.t=0;best.max=maxR;best.str=(strength||1)*(foam?waterFX.foamScale:1);
  best.foam=!!foam;
  best.x=x;best.z=z;
  best.y=(typeof yOverride==='number')?yOverride:((typeof window.WATER_LEVEL==='number'?window.WATER_LEVEL:-0.22)+0.06);
}
/* Near-player subdivided 64x64 (80m) grid-snapped Gerstner water patch */
(function initNearWaterPatch(){
  if(typeof waterMat==='undefined'||!waterMat)return;
  var pGeo=new THREE.PlaneGeometry(80,80,64,64);
  pGeo.rotateX(-Math.PI/2);
  var patch=new THREE.Mesh(pGeo,waterMat);
  patch.name='waterNearPatch';
  patch.position.set(0,typeof window.WATER_LEVEL==='number'?window.WATER_LEVEL:-0.22,0);
  patch.renderOrder=2;
  patch.receiveShadow=false;
  patch.frustumCulled=false;
  patch.visible=false;
  scene.add(patch);
  waterFX.nearPatch=patch;
})();
function spawnSplash(x,y,z,count,spread,up){
  count=Math.max(0,Math.round(count*waterFX.splashScale));
  if(count<=0)return;
  for(var i=0;i<count;i++){
    var k=waterFX.sCursor;waterFX.sCursor=(waterFX.sCursor+1)%waterFX.sN;
    waterFX.sPos[k*3]=x+rr(-spread,spread);
    waterFX.sPos[k*3+1]=y+rr(0,0.12);
    waterFX.sPos[k*3+2]=z+rr(-spread,spread);
    waterFX.sVel[k*3]=rr(-1,1)*spread*2.4;
    waterFX.sVel[k*3+1]=up*rr(0.55,1.25);
    waterFX.sVel[k*3+2]=rr(-1,1)*spread*2.4;
    waterFX.sLife[k]=rr(0.35,0.8);
  }
  waterFX._sWasAny=true;
}
var watNearGeo=null;
function watWaveLOD(){
  if(typeof water==='undefined'||!water||typeof waterMat==='undefined'||!waterMat)return;
  if(!watNearGeo){
    watNearGeo=new THREE.PlaneGeometry(160,160,96,96);
    watNearGeo.rotateX(-Math.PI/2);
  }
  for(var i=0;i<water.children.length;i++){
    var m=water.children[i],g=m.userData.farGeo||m.geometry;
    if(m.material!==waterMat||!g||!g.parameters||g.parameters.width!==160)continue;
    m.userData.farGeo=g;
    var e=m.matrixWorld.elements;
    var cx=(e&&isFinite(e[12]))?e[12]:m.position.x;
    var cz=(e&&isFinite(e[14]))?e[14]:m.position.z;
    var d=Math.hypot(Math.max(0,Math.abs(P.pos.x-cx)-80),Math.max(0,Math.abs(P.pos.z-cz)-80));
    m.geometry=d<55?watNearGeo:g;
  }
}
function updateWaterFX(dt){
  /* Keep subdivided near patch disabled for now so it does not double-draw
     on top of world.js chunk water planes (flicker / extra fill cost). */
  if(waterFX.nearPatch)waterFX.nearPatch.visible=false;
  watWaveLOD();
  var inst=waterFX.rippleMesh,opArr=waterFX._ripOp,colArr=waterFX._ripCol;
  var m4=waterFX._ripM,vp=waterFX._ripPos,vs=waterFX._ripScale,vq=waterFX._ripQuat;
  var cnt=0,list=waterFX.ripples;
  for(var ri=0;ri<list.length;ri++){
    var r=list[ri];
    if(r.t>=1)continue;
    r.t+=dt*0.55;
    if(r.t>=1)continue;
    var s=0.4+r.t*r.max;
    vp.set(r.x,r.y,r.z);vs.set(s,1,s);
    m4.compose(vp,vq,vs);
    inst.setMatrixAt(cnt,m4);
    opArr[cnt]=Math.min(0.65,0.52*(1-r.t)*r.str);
    if(r.foam){colArr[cnt*3]=1.0;colArr[cnt*3+1]=1.0;colArr[cnt*3+2]=1.0;}
    else{colArr[cnt*3]=0.875;colArr[cnt*3+1]=0.957;colArr[cnt*3+2]=0.973;}
    cnt++;
  }
  inst.count=cnt;
  inst.visible=cnt>0;
  if(cnt>0){
    inst.instanceMatrix.needsUpdate=true;
    inst.geometry.attributes.aOpacity.needsUpdate=true;
    inst.geometry.attributes.aColor.needsUpdate=true;
  }
  var any=false;
  if(waterFX._sWasAny){
    for(var i=0;i<waterFX.sN;i++){
      if(waterFX.sLife[i]<=0)continue;
      any=true;
      waterFX.sLife[i]-=dt;
      waterFX.sVel[i*3+1]-=9.5*dt;
      waterFX.sPos[i*3]+=waterFX.sVel[i*3]*dt;
      waterFX.sPos[i*3+1]+=waterFX.sVel[i*3+1]*dt;
      waterFX.sPos[i*3+2]+=waterFX.sVel[i*3+2]*dt;
      if(waterFX.sLife[i]<=0)waterFX.sPos[i*3+1]=-100;
    }
    if(any){
      waterFX.sPoints.visible=true;
      waterFX.sPoints.geometry.attributes.position.needsUpdate=true;
    }else{
      waterFX.sPoints.visible=false;
      waterFX._sWasAny=false;
    }
  }
  /* Rain ripples on nearby puddles and open water when raining */
  var isRain=(typeof weatherState!=='undefined'&&weatherState.active&&/rain|storm/i.test(weatherState.active));
  if(isRain&&Math.random()<dt*7.5){
    var swList=window.__smallWaters||[];
    var hitPuddle=false;
    for(var ri2=0;ri2<swList.length&&!hitPuddle;ri2++){
      var idx=(Math.floor(Math.random()*swList.length));
      var pRec=swList[idx];
      if(pRec&&Math.hypot(pRec.x-P.pos.x,pRec.z-P.pos.z)<24){
        spawnRipple(pRec.x+rr(-pRec.r*0.5,pRec.r*0.5),pRec.z+rr(-pRec.r*0.5,pRec.r*0.5),0.55,0.6,false,pRec.y+0.01);
        hitPuddle=true;
      }
    }
    if(!hitPuddle&&groundAt(P.pos.x,P.pos.z)<(window.WATER_LEVEL||-0.22)+0.2){
      var rx2=P.pos.x+rr(-10,10),rz2=P.pos.z+rr(-10,10);
      if(groundAt(rx2,rz2)<(window.WATER_LEVEL||-0.22)+0.02){
        spawnRipple(rx2,rz2,0.8,0.55,false,(window.WATER_LEVEL||-0.22)+0.05);
      }
    }
  }else if(Math.random()<dt*(IS_PHONE?0.9:1.6)){
    /* Ambient inner lake surface ripples (reuses existing instanced ring mesh — 0 extra draw calls) */
    var wl=(window.WATER_LEVEL||-0.22);
    var lx=P.pos.x+rr(-18,18),lz=P.pos.z+rr(-18,18);
    if(groundAt(lx,lz)<wl-0.08){
      spawnRipple(lx,lz,rr(1.3,2.6),rr(0.45,0.78),false,wl+0.04);
    }
  }
  /* movement through ANY water (deep lake/river OR shallow edge/puddle/pool) */
  var wetNow=(P.isWet||P.inWater)&&(riding||driving||P.grounded);
  var surfY=(typeof P.wetY==='number')?P.wetY:((window.WATER_LEVEL||-0.22)+0.04);
  var inSmall=(P.wetKind==='puddle'||P.wetKind==='pool');
  if(wetNow&&!waterFX._wasInWater){
    if(!inSmall&&window.__pushWaterRipple)window.__pushWaterRipple(P.pos.x,P.pos.z,driving?1.55:riding?1.25:1.1,true);
    spawnRipple(P.pos.x,P.pos.z,inSmall?1.4:2.4,0.85,false,surfY);
    spawnSplash(P.pos.x,surfY+0.04,P.pos.z,driving?(inSmall?14:28):(inSmall?8:16),driving?0.85:0.45,inSmall?1.4:2.2);
    var _sfxNow=performance.now();
    if(_sfxNow-waterFX._lastSfxMs>220){
      waterFX._lastSfxMs=_sfxNow;
      noiseBurst(0.18,inSmall?920:680,inSmall?0.035:0.06);
    }
  }
  waterFX._wasInWater=wetNow;
  if(wetNow&&P.speedNow>0.35){
    var sp=P.speedNow;
    waterFX.disturb=Math.min(1,waterFX.disturb+dt*sp*0.12);
    waterFX.splashTimer-=dt;
    if(waterFX.splashTimer<=0){
      waterFX.splashTimer=clamp(0.32-sp*0.015,0.09,0.32);
      var back=driving?2.1:riding?1.1:0.22;
      var bx=P.pos.x-Math.sin(P.facing)*back,bz=P.pos.z-Math.cos(P.facing)*back;
      var inRiver=(typeof riverX==='function')&&Math.abs(P.pos.x-riverX(P.pos.z))<14.5;
      var rivDx=inRiver?(riverX(P.pos.z+2.0)-riverX(P.pos.z-2.0))*0.25:0;
      var rivFlowX=inRiver?rivDx:0,rivFlowZ=inRiver?1.0:0;
      if(!inSmall&&window.__pushWaterRipple)
        window.__pushWaterRipple(bx+rivFlowX*0.55,bz+rivFlowZ*0.55,clamp(0.45+sp*0.09,0.45,1.55));
      if(inRiver){
        /* River wake stretches & drifts downstream with the current (distinct from still lake!) */
        for(var ri=0;ri<2;ri++){
          var rd=(ri+1)*0.85+Math.min(1.6,sp*0.08);
          spawnRipple(bx+rivFlowX*rd,bz+rivFlowZ*rd,driving?3.1:1.65,clamp(0.48+sp*0.04,0.48,0.95),true,surfY);
        }
      }else{
        /* Still lake: wide concentric ripples + bright tire reflection shimmer ring */
        spawnRipple(bx,bz,inSmall?(driving?1.8:1.05):(driving?5.4:riding?3.4:1.9),clamp(0.45+sp*0.05,0.45,1),false,surfY);
        spawnRipple(P.pos.x,P.pos.z,inSmall?0.9:driving?3.8:2.1,0.62,false,surfY);
      }
      if(driving||riding){
        var sideX=Math.cos(P.facing),sideZ=-Math.sin(P.facing);
        var fwdX=Math.sin(P.facing),fwdZ=Math.cos(P.facing);
        if(driving){
          /* All 4 car tire positions: FL, FR, RL, RR */
          var wheelOffsets=[[0.92,1.42],[-0.92,1.42],[0.92,-1.42],[-0.92,-1.42]];
          for(var wi=0;wi<wheelOffsets.length;wi++){
            var wo=wheelOffsets[wi];
            var wx=P.pos.x+sideX*wo[0]+fwdX*wo[1];
            var wz=P.pos.z+sideZ*wo[0]+fwdZ*wo[1];
            spawnRipple(wx+rivFlowX*0.35,wz+rivFlowZ*0.35,inSmall?1.25:(inRiver?2.4:3.6),clamp(0.42+sp*0.045,0.42,1.0),true,surfY);
            if(!inSmall&&wi<2&&window.__pushWaterRipple)window.__pushWaterRipple(wx,wz,1.25,true);
            if(sp>=1.1){
              var wn=Math.round(clamp(sp*(inSmall?0.8:1.45),2,14));
              spawnSplash(wx,surfY+0.05,wz,wn,clamp(0.55+sp*0.05,0.55,1.25),clamp(0.75+sp*0.12,0.75,3.0));
            }
          }
          /* Extra reflection glint burst near tires on calm lake */
          if(!inRiver&&!inSmall&&typeof spawnBurst==='function'&&sp>=1.4){
            spawnBurst(P.pos.x,surfY+0.12,P.pos.z,3,1.6,0.45,0xe6f4ff);
          }
        }else{
          var bow=1.25,off=0.48;
          [-1,1].forEach(function(sd){
            var wx=P.pos.x+fwdX*bow+sideX*off*sd;
            var wz=P.pos.z+fwdZ*bow+sideZ*off*sd;
            spawnRipple(wx+rivFlowX*0.35,wz+rivFlowZ*0.35,inSmall?1.1:2.5,clamp(0.35+sp*0.035,0.35,0.95),true,surfY);
            if(!inSmall&&window.__pushWaterRipple)window.__pushWaterRipple(wx,wz,0.75,true);
          });
        }
      }
      if(!inSmall&&(driving||riding)&&window.__waterParticleImpact)
        window.__waterParticleImpact({type:driving?'car':'horse',
          x:P.pos.x,z:P.pos.z,radius:driving?2.4:1.2,
          strength:driving?(sp>6?1.25:0.5):0.6});
      var _splashThr=driving?1.4:(riding?2.2:1.8);
      if(!driving&&sp>=_splashThr){
        var sprayMul=(inSmall?0.45:1);
        var n=Math.round(clamp(sp*(riding?1.6:1.2)*sprayMul,2,28));
        spawnSplash(bx,surfY+0.03,bz,n,0.42,clamp(0.65+sp*0.14,0.65,3.2));
      }
      if(sp>=_splashThr){
        var _sfxNow2=performance.now();
        if(sp>2.2&&_sfxNow2-waterFX._lastSfxMs>220&&Math.random()<0.48){
          waterFX._lastSfxMs=_sfxNow2;
          noiseBurst(0.14,inSmall?980:740,inSmall?0.022:0.03);
        }
      }
    }
  }else if(wetNow){
    /* Gentle idle standing concentric ring every ~1.8s while standing in ANY water */
    waterFX.splashTimer-=dt;
    if(waterFX.splashTimer<=0){
      waterFX.splashTimer=1.8;
      spawnRipple(P.pos.x,P.pos.z,inSmall?0.72:1.25,0.55,false,surfY);
      if(!inSmall&&window.__pushWaterRipple)window.__pushWaterRipple(P.pos.x,P.pos.z,0.38,true);
    }
    waterFX.disturb=Math.max(0.15,waterFX.disturb-dt*0.25);
  }else{
    waterFX.disturb=Math.max(0,waterFX.disturb-dt*0.35);
  }
  /* drive the reflective water shader + velocity-matched Kelvin V-wake (world.js) */
  if(typeof waterUniforms!=='undefined'){
    waterUniforms.uTime.value=elapsed;
    waterUniforms.uDisturb.value=waterFX.disturb;
    if(waterUniforms.uWakePos){
      var wAct=(wetNow&&!inSmall&&P.speedNow>0.35);
      if(wAct){
        var _mvL=Math.hypot(P.vel.x,P.vel.z);
        var _wDx=_mvL>0.25?(P.vel.x/_mvL):Math.sin(P.facing);
        var _wDz=_mvL>0.25?(P.vel.z/_mvL):Math.cos(P.facing);
        waterUniforms.uWakePos.value.set(P.pos.x,P.pos.z);
        waterUniforms.uWakeDir.value.set(_wDx,_wDz);
        waterUniforms.uWakeSpeed.value=lerp(waterUniforms.uWakeSpeed.value,Math.min(18,P.speedNow*(driving?1.35:riding?1.15:1.0)),Math.min(1,dt*8));
      }else{
        waterUniforms.uWakeSpeed.value*=Math.exp(-dt*2.4);
      }
    }
  }
}

/* ---------- planar reflection ----------
   Desktop: 512px every 2nd frame. Phone auto/med/high: 256px every 3rd frame.
   Low/software GL falls back cleanly to Fresnel sky+clouds+sun reflection. */
var waterRefl=(function(){
  if(SOFTWARE_GL)return null;
  var size=IS_DESKTOP?512:256;
  var rt=new THREE.WebGLRenderTarget(size,size,
    {type:THREE.UnsignedByteType,samples:0});
  rt.texture.minFilter=THREE.LinearFilter;
  rt.texture.magFilter=THREE.LinearFilter;
  return{rt:rt,vcam:new THREE.PerspectiveCamera(),frame:0,
    plane:new THREE.Plane(),normal:new THREE.Vector3(0,1,0),
    reflPos:new THREE.Vector3(0,-0.22,0),
    camPos:new THREE.Vector3(),view:new THREE.Vector3(),
    look:new THREE.Vector3(),target:new THREE.Vector3(),
    rot:new THREE.Matrix4(),clip:new THREE.Vector4(),
    q:new THREE.Vector4(),bias:new THREE.Matrix4().set(
      0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1)};
})();
function updateWaterReflection(){
  if(!waterRefl||typeof waterUniforms==='undefined')return;
  var qp=window.__qualityPreset||'auto';
  if(IS_PHONE&&qp==='low'){
    waterUniforms.uReflectOn.value=0;
    return;
  }
  /* Adaptive frame throttling: slow frames widen the refresh interval
     temporarily instead of killing mirror water reflections permanently. */
  var nowMs=performance.now();
  if(waterRefl.lastMs){
    var frameMs=nowMs-waterRefl.lastMs;
    if(frameMs>(IS_DESKTOP?52:38)&&frameMs<30000)waterRefl.slow=Math.min(24,(waterRefl.slow||0)+1);
    else waterRefl.slow=Math.max(0,(waterRefl.slow||0)-2);
  }
  waterRefl.lastMs=nowMs;
  /* Reflect whenever near the river or lake (including shore overlooks) */
  var lakeLim=IS_DESKTOP?125:105;
  var rivLim=IS_DESKTOP?58:48;
  var nearWater=(typeof lakeDist==='function'&&lakeDist(P.pos.x,P.pos.z)<lakeLim)||
    Math.abs(P.pos.x-riverX(P.pos.z))<rivLim;
  var on=(typeof gameMode==='undefined'||gameMode==='open')&&
    (typeof started==='undefined'||started)&&
    camera.position.y>-0.05&&nearWater;
  if(!on){waterUniforms.uReflectOn.value=0;return;}
  waterRefl.frame++;
  var baseEvery=IS_DESKTOP?(waterFX.reflEvery||2):3;
  var every=waterRefl.slow>12?baseEvery+6:(waterRefl.slow>5?baseEvery+3:baseEvery);
  if(waterRefl.frame%every!==0)return;
  var R=waterRefl,vc=R.vcam;
  camera.updateMatrixWorld();
  R.camPos.setFromMatrixPosition(camera.matrixWorld);
  R.view.subVectors(R.reflPos,R.camPos);
  if(R.view.dot(R.normal)>0){waterUniforms.uReflectOn.value=0;return;}
  R.view.reflect(R.normal).negate();
  vc.position.copy(R.reflPos).add(R.view);
  R.rot.extractRotation(camera.matrixWorld);
  R.look.set(0,0,-1).applyMatrix4(R.rot).add(R.camPos);
  R.target.subVectors(R.reflPos,R.look);
  R.target.reflect(R.normal).negate().add(R.reflPos);
  vc.up.set(0,1,0).applyMatrix4(R.rot).reflect(R.normal);
  vc.lookAt(R.target);
  vc.near=camera.near;vc.far=camera.far;
  vc.updateMatrixWorld();
  vc.projectionMatrix.copy(camera.projectionMatrix);
  /* texture matrix: bias * proj * view, applied to WORLD position
     in the shader (water is chunked meshes now, world.js, so there
     is no single water model matrix to fold in) */
  var tm=waterUniforms.uReflectMatrix.value;
  tm.copy(R.bias);
  tm.multiply(vc.projectionMatrix);
  tm.multiply(vc.matrixWorldInverse);
  /* oblique frustum: clip everything below the water plane */
  R.plane.setFromNormalAndCoplanarPoint(R.normal,R.reflPos);
  R.plane.applyMatrix4(vc.matrixWorldInverse);
  R.clip.set(R.plane.normal.x,R.plane.normal.y,R.plane.normal.z,
    R.plane.constant);
  var pm=vc.projectionMatrix;
  R.q.x=(Math.sign(R.clip.x)+pm.elements[8])/pm.elements[0];
  R.q.y=(Math.sign(R.clip.y)+pm.elements[9])/pm.elements[5];
  R.q.z=-1;
  R.q.w=(1+pm.elements[10])/pm.elements[14];
  R.clip.multiplyScalar(2/R.clip.dot(R.q));
  pm.elements[2]=R.clip.x;
  pm.elements[6]=R.clip.y;
  pm.elements[10]=R.clip.z+1;
  pm.elements[14]=R.clip.w;
  /* render mirrored scene (water + dense grass hidden for 3x faster mirror pass!) */
  var prevRT=renderer.getRenderTarget();
  var prevShadow=renderer.shadowMap.needsUpdate;
  var prevGrassA=window.__grassA?window.__grassA.visible:false;
  var prevCarpet=window.__grassCarpet?window.__grassCarpet.visible:false;
  var prevCrep=window.__crepuscularMesh?window.__crepuscularMesh.visible:false;
  var pv=waterFX.nearPatch&&waterFX.nearPatch.visible;
  if(pv)waterFX.nearPatch.visible=false;
  water.visible=false;
  if(window.__grassA)window.__grassA.visible=false;
  if(window.__grassCarpet)window.__grassCarpet.visible=false;
  if(window.__crepuscularMesh)window.__crepuscularMesh.visible=false;
  renderer.shadowMap.needsUpdate=false; /* reuse this frame's shadow map */
  renderer.setRenderTarget(R.rt);
  renderer.render(scene,vc);
  renderer.setRenderTarget(prevRT);
  renderer.shadowMap.needsUpdate=prevShadow;
  water.visible=true;
  if(pv)waterFX.nearPatch.visible=true;
  if(window.__grassA)window.__grassA.visible=prevGrassA;
  if(window.__grassCarpet)window.__grassCarpet.visible=prevCarpet;
  if(window.__crepuscularMesh)window.__crepuscularMesh.visible=prevCrep;
  waterUniforms.uReflectTex.value=R.rt.texture;
  waterUniforms.uReflectOn.value=1;
}
window.__waterRefl=waterRefl;



/* ---------- bounded hero water (Intertidal-inspired fallback) ----------
   Reference: Intertidal by jeantimex (MIT), a bounded raw-WebGPU
   PIC/APIC particle-grid tank. This Three.js build renders with
   WebGL2, so it does NOT claim that solver or its particle count.
   Feasible AETHERIA version: the full-world river/lake shader stays
   the base; four bounded hero patches add Gerstner displacement,
   impact ripples in-shader, foam, splash/spray and wake rings only
   near the player. Quality auto-shrinks this system before the
   whole-game render scale is touched. See assets/WATER.md. */
var AETHERIA_WATER=(function(){
  var waterInitT=performance.now();
  var LEVEL=(window.WATER_LEVEL!=null?window.WATER_LEVEL:-0.22);
  /* Nina target counts vs ACTUAL simulated counts in this WebGL2
     build. Actual = liquidW*liquidH particles stepped every frame
     in the bounded spawn-lake hero volume (whitewater likewise).
     Targets are the Intertidal/Nina spec; they are never reported
     as measurements. See assets/WATER.md. */
  var TIERS={
    low:{label:'Lite',splash:120,ripples:8,splashScale:0.3,foam:0.55,
      reflEvery:999,hero:true,octaves:1,simRes:128,simExtent:64,
      targetLiquid:250000,targetWhitewater:0,
      liquidW:256,liquidH:256,whiteW:128,whiteH:128,pointSize:0.11},
    med:{label:'Medium',splash:260,ripples:12,splashScale:0.62,foam:0.8,
      reflEvery:999,hero:true,octaves:2,simRes:256,simExtent:80,
      targetLiquid:600000,targetWhitewater:350000,
      liquidW:512,liquidH:512,whiteW:256,whiteH:256,pointSize:0.07},
    high:{label:'High',splash:420,ripples:16,splashScale:1,foam:1,
      reflEvery:2,hero:true,octaves:3,simRes:512,simExtent:96,
      targetLiquid:1200000,targetWhitewater:500000,
      liquidW:1024,liquidH:512,whiteW:512,whiteH:256,pointSize:0.055},
    benchmark:{label:'Benchmark',splash:420,ripples:16,splashScale:1,
      foam:1,reflEvery:999,hero:true,octaves:2,simRes:256,simExtent:80,
      targetLiquid:3000000,targetWhitewater:0,
      liquidW:1024,liquidH:1024,whiteW:512,whiteH:512,pointSize:0.04}
  };
  var requested='auto',effective=SOFTWARE_GL?'low':'med';
  var stats={requested:requested,effective:effective,
    path:'webgl2-gpgpu-particle-hero+heightfield-grid',
    webgpuAvailable:false,webgpuUsed:false,
    webgpuNote:'Three.js owns the WebGL2 context/depth; a second '+
      'WebGPU device cannot share it in this static build, so the '+
      'hero fluid runs as WebGL2 GPGPU in the same context.',
    impacts:0,activeSplash:0,activeRipples:0,
    heroVolumes:0,visibleVolumes:0,rain:0,autoShrinks:0,
    particleBudget:TIERS[effective].splash,pendingNinaSpec:false,
    ninaSpec:'bounded-hero-integrated-reduced',
    fallbackLabel:'GPU particle hero volume (WebGL2 GPGPU, '+
      'reduced PIC/APIC approximation)',
    targetLiquid:TIERS[effective].targetLiquid,
    targetWhitewater:TIERS[effective].targetWhitewater,
    actualLiquidParticles:0,actualWhitewaterParticles:0,
    allocatedLiquidParticles:0,allocatedWhitewaterParticles:0,
    /* particle lifecycle: 'deferred' (pre-Play / far from lake,
       surface water only) -> 'seeding' (time-sliced, Lite first
       then target tier) -> 'ready'. Actual counts stay 0 until a
       seeded system is really stepping; planned counts are the
       tier's, never reported as actual. */
    particleState:'deferred',seededTier:null,seedProgress:0,
    seedMs:0,seedSlices:0,seedMaxSliceMs:0,deferredReason:'pre-play',
    mediumPlannedLiquid:TIERS.med.liquidW*TIERS.med.liquidH,
    mediumPlannedWhitewater:TIERS.med.whiteW*TIERS.med.whiteH,
    plannedLiquidParticles:TIERS[effective].liquidW*
      TIERS[effective].liquidH,
    plannedWhitewaterParticles:TIERS[effective].whiteW*
      TIERS[effective].whiteH,
    particleActive:false,particleVolume:'lake-dock',
    dormantVolumes:[],gpuMs:null,particleCpuMs:0,
    particleDrawCalls:0,softwareCapped:!!SOFTWARE_GL,
    simRes:TIERS[effective].simRes,
    simExtent:TIERS[effective].simExtent,simMs:0,drawCalls:0,
    activeVolume:null,benchmark:false};
  if(navigator.gpu&&navigator.gpu.requestAdapter){
    navigator.gpu.requestAdapter().then(function(adapter){
      stats.webgpuAvailable=!!adapter;
    }).catch(function(){});
  }
  var impactData=[];
  for(var ii=0;ii<8;ii++)impactData.push(new THREE.Vector4(0,0,-99,1));
  var impactStrength=[0,0,0,0,0,0,0,0],impactCursor=0;
  var uniforms={
    uTime:{value:0},uDisturb:{value:0},uFoam:{value:1},
    uOctaves:{value:TIERS[effective].octaves},
    uImpacts:{value:impactData},uImpactStrength:{value:impactStrength},
    uRippleTex:{value:null},uRippleCenter:{value:new THREE.Vector2(0,58)},
    uRippleExtent:{value:80},uRippleOn:{value:0}
  };
  var heroMat=new THREE.ShaderMaterial({
    uniforms:uniforms,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:[
      'attribute float aDepth;',
      'varying vec3 vWorld;varying float vDepth;varying float vCrest;',
      'uniform float uTime,uDisturb,uOctaves;',
      'uniform vec4 uImpacts[8];uniform float uImpactStrength[8];',
      'uniform sampler2D uRippleTex;uniform vec2 uRippleCenter;',
      'uniform float uRippleExtent,uRippleOn;',
      'float waveH(vec2 p,float t){',
      ' float h=sin(p.x*0.72+t*1.35)*0.026+sin(p.y*0.91-t*1.12)*0.022;',
      ' if(uOctaves>1.5)h+=sin((p.x+p.y)*1.65+t*2.05)*0.012;',
      ' if(uOctaves>2.5)h+=sin(length(p)*2.35-t*2.7)*0.007;',
      ' return h*(0.72+uDisturb*0.65);}',
      'void main(){',
      ' vec4 wp=modelMatrix*vec4(position,1.0);',
      ' float h=waveH(wp.xz,uTime);',
      ' for(int i=0;i<8;i++){',
      '  float age=uTime-uImpacts[i].z;',
      '  if(age>0.0&&age<2.6){',
      '   float d=length(wp.xz-uImpacts[i].xy);',
      '   float ring=exp(-pow(d-age*2.25,2.0)/max(0.18,uImpacts[i].w*0.36));',
      '   h+=sin((d-age*2.25)*7.0)*ring*(1.0-age/2.6)*0.045*uImpactStrength[i];',
      '  }',
      ' }',
      ' if(uRippleOn>0.5){',
      '  vec2 ruv=(wp.xz-uRippleCenter)/uRippleExtent+0.5;',
      '  if(all(greaterThan(ruv,vec2(0.002)))&&all(lessThan(ruv,vec2(0.998))))',
      '   h+=texture2D(uRippleTex,ruv).r*0.55;',
      ' }',
      ' wp.y+=h;vWorld=wp.xyz;vDepth=aDepth;vCrest=h;',
      ' gl_Position=projectionMatrix*viewMatrix*wp;}'
    ].join('\n'),
    fragmentShader:[
      'varying vec3 vWorld;varying float vDepth;varying float vCrest;',
      'uniform float uTime,uFoam;',
      'float whash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float wnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
      ' return mix(mix(whash(i),whash(i+vec2(1,0)),f.x),',
      ' mix(whash(i+vec2(0,1)),whash(i+vec2(1,1)),f.x),f.y);}',
      'void main(){',
      ' if(vDepth<0.025)discard;',
      ' vec2 p=vWorld.xz;',
      ' float shore=smoothstep(0.62,0.05,vDepth);',
      ' float lace=wnoise(p*2.4+vec2(uTime*0.22,-uTime*0.17));',
      ' float crest=smoothstep(0.028,0.075,vCrest);',
      ' float foam=clamp(shore*smoothstep(0.38,0.82,lace)+crest*0.42,0.0,1.0)*uFoam;',
      ' vec3 col=mix(vec3(0.16,0.43,0.47),vec3(0.55,0.78,0.78),shore*0.55);',
      ' col=mix(col,vec3(0.96,0.99,0.99),foam);',
      ' float alpha=clamp(0.20+shore*0.24+foam*0.62,0.0,0.88);',
      ' gl_FragColor=vec4(col,alpha);',
      ' #include <tonemapping_fragment>',
      ' #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  var volumes=[];
  function heroVolume(name,x,z,radius,elongate,level,depthFn){
    var seg=SOFTWARE_GL?24:48;
    var geo=new THREE.PlaneGeometry(radius*2,radius*2,seg,seg);
    geo.rotateX(-Math.PI/2);
    var pos=geo.attributes.position,depth=new Float32Array(pos.count);
    for(var i=0;i<pos.count;i++){
      var wx=x+pos.getX(i)*(elongate||1),wz=z+pos.getZ(i);
      pos.setX(i,pos.getX(i)*(elongate||1));
      depth[i]=depthFn?depthFn(wx,wz):(level==null?LEVEL:level)-heightAt(wx,wz);
    }
    geo.setAttribute('aDepth',new THREE.BufferAttribute(depth,1));
    var mesh=new THREE.Mesh(geo,heroMat);
    mesh.position.set(x,(level==null?LEVEL:level)+0.018,z);
    mesh.renderOrder=3;mesh.frustumCulled=false;mesh.visible=false;
    mesh.name='hero-water-'+name;
    scene.add(mesh);
    volumes.push({name:name,x:x,z:z,radius:radius,mesh:mesh});
    return mesh;
  }
  heroVolume('lake-dock',-50,106,19,1);
  heroVolume('waterfall-pool',62.6,14,8.5,1);
  heroVolume('river-rapids',riverX(0),0,15,1.35);
  heroVolume('serenity-shore',-758,654,25,1);
  /* boss pool: foam/ripple volume over the arena's green pools only;
     radial depth keeps it off the dry arena floor */
  var arena=(typeof MAP_ARENA!=='undefined'&&MAP_ARENA.arena)||{x:-132,z:-2};
  var bossGy=heightAt(arena.x,arena.z);
  heroVolume('boss-pool',arena.x,arena.z,15,1,bossGy+0.12,function(wx,wz){
    var d=Math.hypot(wx-arena.x,wz-arena.z);
    return Math.max(-0.2,0.55-d*0.045);
  });
  /* car coastal splash shore (circuit island sea level) */
  var cm=(typeof CM!=='undefined')?CM:{x:0,z:3400,y:8};
  heroVolume('car-coastal',cm.x+166,cm.z,24,1,cm.y-1.6,function(wx,wz){
    return Math.max(-0.2,(Math.hypot(wx-cm.x,wz-cm.z)-158)*0.08);
  });
  stats.heroVolumes=volumes.length;

  /* --- GPU heightfield ripple sim (Nina package layer) ---
     Ping-pong half-float RG texture: R=height, G=velocity.
     Player-centred and texel-snapped; recentring shifts the
     previous field in UV so ripples stay world-locked. This is
     the general water layer under the bounded hero volumes; it
     is not Intertidal PIC/APIC and is labelled compatibility
     surface water in the readout/docs. */
  var sim=null,splatQueue=[];
  function makeSim(res){
    if(SOFTWARE_GL)return null;
    try{
      function rt(){
        return new THREE.WebGLRenderTarget(res,res,{
          type:THREE.HalfFloatType,format:THREE.RGBAFormat,
          minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
          depthBuffer:false,stencilBuffer:false});
      }
      var mat=new THREE.ShaderMaterial({
        depthTest:false,depthWrite:false,
        uniforms:{
          tPrev:{value:null},uTexel:{value:1/res},uShift:{value:new THREE.Vector2()},
          uClear:{value:1},uDamping:{value:0.996},uWaveSpeed:{value:0.24},
          uSplats:{value:[]},uSplatCount:{value:0}
        },
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;'+
          'gl_Position=vec4(position.xy,0.0,1.0);}',
        fragmentShader:[
          'varying vec2 vUv;',
          'uniform sampler2D tPrev;',
          'uniform float uTexel,uClear,uDamping,uWaveSpeed,uSplatCount;',
          'uniform vec2 uShift;uniform vec4 uSplats[16];',
          'void main(){',
          ' if(uClear>0.5){gl_FragColor=vec4(0.0);return;}',
          ' vec2 uv=vUv+uShift;',
          ' if(any(lessThan(uv,vec2(0.001)))||any(greaterThan(uv,vec2(0.999)))){',
          '  gl_FragColor=vec4(0.0);return;}',
          ' vec4 c=texture2D(tPrev,uv);',
          ' float h=c.r,vel=c.g;',
          ' float avg=(texture2D(tPrev,uv+vec2(uTexel,0.0)).r+',
          '  texture2D(tPrev,uv-vec2(uTexel,0.0)).r+',
          '  texture2D(tPrev,uv+vec2(0.0,uTexel)).r+',
          '  texture2D(tPrev,uv-vec2(0.0,uTexel)).r)*0.25;',
          ' vel+=(avg-h)*uWaveSpeed*4.0;',
          ' vel*=uDamping;',
          ' h+=vel;',
          ' for(int i=0;i<16;i++){',
          '  if(float(i)>=uSplatCount)break;',
          '  vec2 d=vUv-uSplats[i].xy;',
          '  float r=max(uSplats[i].z,0.001);',
          '  h+=exp(-dot(d,d)/(r*r))*uSplats[i].w;',
          ' }',
          ' h=clamp(h,-0.45,0.45);vel=clamp(vel,-0.08,0.08);',
          ' gl_FragColor=vec4(h,vel,0.0,1.0);',
          '}'
        ].join('\n')
      });
      for(var i=0;i<16;i++)mat.uniforms.uSplats.value.push(new THREE.Vector4());
      var scene2=new THREE.Scene();
      var quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
      quad.frustumCulled=false;scene2.add(quad);
      return{res:res,read:rt(),write:rt(),mat:mat,scene:scene2,
        cam:new THREE.OrthographicCamera(-1,1,1,-1,0,1),
        center:new THREE.Vector2(0,58),extent:TIERS[effective].simExtent,
        clear:true};
    }catch(e){return null;}
  }
  function rebuildSim(){
    if(sim){sim.read.dispose();sim.write.dispose();sim.mat.dispose();}
    sim=makeSim(TIERS[effective].simRes);
    stats.simRes=TIERS[effective].simRes;
    stats.simExtent=TIERS[effective].simExtent;
    stats.simOn=!!sim;
    if(sim)sim.extent=TIERS[effective].simExtent;
  }
  function updateSim(dt){
    if(!sim)return;
    var t0=performance.now();
    var px=typeof P!=='undefined'?P.pos.x:0;
    var pz=typeof P!=='undefined'?P.pos.z:58;
    var texelWorld=sim.extent/sim.res;
    var nx=Math.round(px/texelWorld)*texelWorld;
    var nz=Math.round(pz/texelWorld)*texelWorld;
    var shiftX=(nx-sim.center.x)/sim.extent;
    var shiftY=(nz-sim.center.y)/sim.extent;
    var teleport=Math.hypot(nx-sim.center.x,nz-sim.center.y)>sim.extent*0.9;
    sim.center.set(nx,nz);
    var u=sim.mat.uniforms;
    u.tPrev.value=sim.read.texture;
    u.uShift.value.set(shiftX,shiftY);
    u.uClear.value=(sim.clear||teleport)?1:0;
    sim.clear=false;
    /* cap splats per frame, nearest first */
    splatQueue.sort(function(a,b){
      return Math.hypot(a.x-px,a.z-pz)-Math.hypot(b.x-px,b.z-pz);
    });
    var n=0;
    while(splatQueue.length&&n<16){
      var sp=splatQueue.shift();
      var uvx=(sp.x-sim.center.x)/sim.extent+0.5;
      var uvy=(sp.z-sim.center.y)/sim.extent+0.5;
      if(uvx<0||uvx>1||uvy<0||uvy>1)continue;
      u.uSplats.value[n].set(uvx,uvy,
        Math.max(0.004,sp.radius/sim.extent),sp.strength*0.055);
      n++;
    }
    splatQueue.length=0;
    u.uSplatCount.value=n;
    var prevRT=renderer.getRenderTarget();
    var prevShadow=renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate=false;
    renderer.setRenderTarget(sim.write);
    renderer.render(sim.scene,sim.cam);
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.needsUpdate=prevShadow;
    var tmp=sim.read;sim.read=sim.write;sim.write=tmp;
    uniforms.uRippleTex.value=sim.read.texture;
    uniforms.uRippleCenter.value.copy(sim.center);
    uniforms.uRippleExtent.value=sim.extent;
    uniforms.uRippleOn.value=1;
    if(typeof waterUniforms!=='undefined'){
      waterUniforms.uRippleTex.value=sim.read.texture;
      waterUniforms.uRippleCenter.value.copy(sim.center);
      waterUniforms.uRippleExtent.value=sim.extent;
      waterUniforms.uRippleOn.value=1;
    }
    stats.simMs=+(performance.now()-t0).toFixed(2);
    stats.simCenter=[+sim.center.x.toFixed(1),+sim.center.y.toFixed(1)];
  }

  /* ---------- bounded hero particle fluid (Nina / Intertidal scope) ----------
     Spawn lake edge first, one full-rate volume at a time; the other
     hero zones stay dormant/spec-ready (heightfield + hero patch).
     This is a REDUCED GPU particle fluid, not Intertidal parity:
     WebGL2 GPGPU ping-pong position/velocity textures stepped every
     frame, coupled to the heightfield grid above (impacts deposit
     momentum into the grid; particles sample grid height/gradient
     back — a PIC-like transfer without APIC affine matrices or a
     pressure-projection incompressibility solve; a home-anchor
     spring is the volume-preservation proxy). Boundary wave forcing
     travels in from the west shore, analytic SDF shore-rock spheres
     + actor colliders (Wade/Nova, horse, car, boss) push particles,
     terrain bed height clamps them off dry land, and a separate
     whitewater system simulates foam/spray/bubbles. Actual counts
     are in stats and the perf readout; Nina targets are separate. */
  var HERO={name:'lake-dock',cx:-54,cz:109,rx:18,rz:13.5};
  var pImpacts=[],pImpactR=[1,1,1,1],pImpactCursor=0;
  for(var pi2=0;pi2<4;pi2++)pImpacts.push(new THREE.Vector4(0,0,-99,0));
  var pColliders=[],pColliderVel=[];
  for(var pc2=0;pc2<4;pc2++){pColliders.push(new THREE.Vector4(0,-99,0,0.1));
    pColliderVel.push(new THREE.Vector3());}
  /* shore-rock SDF spheres: chosen on the volume rim where the bed
     actually meets the waterline, so foam wash sits on the shore */
  var pRocks=(function(){
    var cand=[];
    for(var a=0;a<Math.PI*2;a+=0.14){
      var x=HERO.cx+Math.cos(a)*HERO.rx*0.94;
      var z=HERO.cz+Math.sin(a)*HERO.rz*0.94;
      var g=heightAt(x,z);
      cand.push({x:x,z:z,g:g,score:Math.abs(g-(LEVEL-0.15)),a:a});
    }
    cand.sort(function(p,q){return p.score-q.score;});
    var picked=[];
    cand.forEach(function(c){
      if(picked.length>=3)return;
      var ok=true;
      picked.forEach(function(p){
        if(Math.hypot(p.x-c.x,p.z-c.z)<11)ok=false;});
      if(ok)picked.push(c);
    });
    stats.rockColliders=picked.map(function(p){
      return{x:+p.x.toFixed(1),z:+p.z.toFixed(1),
        ground:+p.g.toFixed(2),r:1.7};});
    return picked.map(function(p){
      return new THREE.Vector4(p.x,LEVEL-0.25,p.z,1.7);});
  })();
  var dummyTex=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);
  dummyTex.needsUpdate=true;
  var heightTex=(typeof waterUniforms!=='undefined'&&
    waterUniforms.uHeightTex)?waterUniforms.uHeightTex.value:dummyTex;
  var pU={
    uTime:{value:0},uDt:{value:0.016},uLevel:{value:LEVEL},
    uCenter:{value:new THREE.Vector2(HERO.cx,HERO.cz)},
    uRadii:{value:new THREE.Vector2(HERO.rx,HERO.rz)},
    uHeightTex:{value:heightTex},
    uRippleTex:{value:dummyTex},
    uRippleCenter:{value:new THREE.Vector2(0,58)},
    uRippleExtent:{value:80},uRippleOn:{value:0},
    uImpacts:{value:pImpacts},uImpactR:{value:pImpactR},
    uColliders:{value:pColliders},uColliderVel:{value:pColliderVel},
    uRocks:{value:pRocks}
  };
  var PGLSL_COMMON=[
    'uniform float uTime,uDt,uLevel,uRippleExtent,uRippleOn;',
    'uniform vec2 uCenter,uRadii,uRippleCenter;',
    'uniform sampler2D uHeightTex,uRippleTex;',
    'uniform vec4 uImpacts[4];uniform float uImpactR[4];',
    'float bedH(vec2 p){return texture2D(uHeightTex,(p+380.0)/760.0).r*12.0-3.0;}',
    'float surfY(vec2 p){',
    ' float edge=smoothstep(14.0,-14.0,p.x-uCenter.x);',
    ' float y=uLevel+sin(p.x*0.55+p.y*0.21-uTime*1.65)*0.05*(0.35+0.85*edge)',
    '  +sin(p.y*0.83+uTime*1.1)*0.022;',
    ' if(uRippleOn>0.5){vec2 ruv=(p-uRippleCenter)/uRippleExtent+0.5;',
    '  if(all(greaterThan(ruv,vec2(0.002)))&&all(lessThan(ruv,vec2(0.998))))',
    '   y+=texture2D(uRippleTex,ruv).r*0.5;}',
    ' return y;}',
    'float phash(float n){return fract(sin(n)*43758.5453);}'
  ].join('\n');
  function pMat(frag,extra){
    var u={tPos:{value:dummyTex},tVel:{value:dummyTex},
      tHome:{value:dummyTex}};
    Object.keys(pU).forEach(function(k){u[k]=pU[k];});
    if(extra)Object.keys(extra).forEach(function(k){u[k]=extra[k];});
    return new THREE.ShaderMaterial({uniforms:u,depthTest:false,
      depthWrite:false,
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;'+
        'gl_Position=vec4(position.xy,0.0,1.0);}',
      fragmentShader:frag});
  }
  var liquidVelMat=pMat([
    'varying vec2 vUv;uniform sampler2D tPos,tVel,tHome;',
    'uniform vec4 uColliders[4];uniform vec3 uColliderVel[4];',
    'uniform vec4 uRocks[3];',PGLSL_COMMON,
    'void main(){',
    ' vec4 P=texture2D(tPos,vUv);vec4 V=texture2D(tVel,vUv);',
    ' vec4 H=texture2D(tHome,vUv);vec3 vel=V.xyz;',
    ' float sy=surfY(P.xz);float bed=bedH(P.xz);',
    /* volume preservation proxy + grid coupling */
    ' vel.xz+=(H.xz-P.xz)*1.7*uDt;',
    ' if(uRippleOn>0.5){vec2 ruv=(P.xz-uRippleCenter)/uRippleExtent+0.5;',
    '  if(all(greaterThan(ruv,vec2(0.01)))&&all(lessThan(ruv,vec2(0.99)))){',
    '   float e=0.012;',
    '   vec2 grad=vec2(texture2D(uRippleTex,ruv+vec2(e,0.0)).r-',
    '    texture2D(uRippleTex,ruv-vec2(e,0.0)).r,',
    '    texture2D(uRippleTex,ruv+vec2(0.0,e)).r-',
    '    texture2D(uRippleTex,ruv-vec2(0.0,e)).r);',
    '   vel.xz-=grad*2.6*uDt;}}',
    /* boundary forcing + gentle swirl */
    ' float edge=smoothstep(14.0,-14.0,P.x-uCenter.x);',
    ' vel.x+=cos(P.x*0.55+P.z*0.21-uTime*1.65)*0.5*(0.3+0.9*edge)*uDt;',
    ' vel.xz+=vec2(sin(P.z*0.34+uTime*0.7),',
    '  cos(P.x*0.3-uTime*0.6))*0.14*uDt;',
    /* vertical: gravity above surface, buoyancy spring below */
    ' float targetY=min(H.y+(sy-uLevel),sy-0.03);',
    ' if(P.y>sy+0.02)vel.y-=9.8*uDt;',
    ' else vel.y+=(targetY-P.y)*20.0*uDt;',
    /* impacts: footsteps, hooves, car, sword, boss, rain, falls */
    ' float foam=V.w;',
    ' for(int i=0;i<4;i++){float age=uTime-uImpacts[i].z;',
    '  if(age>0.0&&age<1.6&&uImpacts[i].w>0.0){',
    '   vec2 d=P.xz-uImpacts[i].xy;float dist=length(d)+0.001;',
    '   float r=max(uImpactR[i],0.4);',
    '   float fall=exp(-dist*dist/(r*r*2.2))*exp(-age*2.6)*uImpacts[i].w;',
    '   float depthF=exp(-max(uLevel-P.y,0.0)*1.1);',
    '   vel.xz+=(d/dist)*fall*7.0*uDt*depthF;',
    '   vel.y+=fall*5.5*uDt*depthF;foam+=fall*uDt*2.2;}}',
    /* actor colliders */
    ' for(int i=0;i<4;i++){vec3 d=P.xyz-uColliders[i].xyz;',
    '  float dist=length(d)+0.0001;float r=uColliders[i].w;',
    '  if(dist<r){vec3 n=d/dist;',
    '   vel+=n*(r-dist)*26.0*uDt+uColliderVel[i]*0.9*uDt;',
    '   foam+=uDt*1.5;}}',
    /* SDF shore rocks: push out + slide tangentially */
    ' for(int i=0;i<3;i++){vec3 d=P.xyz-uRocks[i].xyz;',
    '  float dist=length(d)+0.0001;float r=uRocks[i].w;',
    '  if(dist<r){vec3 n=d/dist;vel+=n*(r-dist)*30.0*uDt;',
    '   float vn=dot(vel,n);if(vn<0.0)vel-=n*vn*0.85;',
    '   foam+=uDt*2.0;}}',
    ' vel*=1.0/(1.0+uDt*1.35);',
    ' float sp=length(vel);if(sp>6.0)vel*=6.0/sp;',
    ' float shore=smoothstep(0.85,0.08,uLevel-bed);',
    ' foam=clamp(foam*exp(-uDt*0.75)+shore*uDt*0.35+',
    '  smoothstep(0.9,2.6,sp)*uDt*0.8,0.0,1.0);',
    ' gl_FragColor=vec4(vel,foam);}'
  ].join('\n'));
  var liquidPosMat=pMat([
    'varying vec2 vUv;uniform sampler2D tPos,tVel;',PGLSL_COMMON,
    'void main(){vec4 P=texture2D(tPos,vUv);',
    ' vec3 vel=texture2D(tVel,vUv).xyz;',
    ' P.xyz+=vel*uDt;',
    ' vec2 q=(P.xz-uCenter)/uRadii;float ql=length(q);',
    ' if(ql>1.0)P.xz=uCenter+q/ql*uRadii;',
    ' float bed=bedH(P.xz);',
    ' if(bed>uLevel-0.04)P.xz=mix(P.xz,uCenter,0.09);',
    ' P.y=max(P.y,bed+0.07);',
    ' P.y=min(P.y,uLevel+0.6);',
    ' gl_FragColor=P;}'
  ].join('\n'));
  var whiteVelMat=pMat([
    'varying vec2 vUv;uniform sampler2D tPos,tVel,tHome;',PGLSL_COMMON,
    'void main(){vec4 P=texture2D(tPos,vUv);',
    ' vec4 V=texture2D(tVel,vUv);vec4 H=texture2D(tHome,vUv);',
    ' vec3 vel=V.xyz;float type=H.w;',
    ' if(P.w>0.985){float h1=phash(H.w*91.7+floor(uTime*0.45)*13.1);',
    '  float h2=phash(H.w*57.3+floor(uTime*0.45)*7.7);',
    '  if(type<0.55)vel=vec3((h1-0.5)*0.7,0.12+h2*0.25,(h2-0.5)*0.7);',
    '  else if(type<0.85)vel=vec3((h1-0.5)*1.6,1.4+h2*1.9,(h2-0.5)*1.6);',
    '  else vel=vec3((h1-0.5)*0.3,0.55+h2*0.5,(h2-0.5)*0.3);}',
    ' if(type>=0.85&&P.y<uLevel-0.04)vel.y+=2.6*uDt;',
    ' else if(P.y>uLevel+0.03)vel.y-=(type<0.55?2.2:6.4)*uDt;',
    ' else vel.y+=(surfY(P.xz)+0.03-P.y)*14.0*uDt;',
    ' for(int i=0;i<4;i++){float age=uTime-uImpacts[i].z;',
    '  if(age>0.0&&age<0.9&&uImpacts[i].w>0.0){',
    '   float dist=length(P.xz-uImpacts[i].xy);',
    '   float r=max(uImpactR[i],0.4);',
    '   vel.y+=exp(-dist*dist/(r*r*2.0))*exp(-age*3.0)*',
    '    uImpacts[i].w*6.0*uDt;}}',
    ' vel.xz+=vec2(sin(P.z*0.4+uTime),cos(P.x*0.36-uTime))*0.22*uDt;',
    ' vel*=1.0/(1.0+uDt*1.1);',
    ' gl_FragColor=vec4(vel,V.w);}'
  ].join('\n'));
  var whitePosMat=pMat([
    'varying vec2 vUv;uniform sampler2D tPos,tVel,tHome;',PGLSL_COMMON,
    'void main(){vec4 P=texture2D(tPos,vUv);',
    ' vec4 H=texture2D(tHome,vUv);',
    ' vec3 vel=texture2D(tVel,vUv).xyz;',
    ' P.xyz+=vel*uDt;P.w-=uDt*0.62;',
    ' if(P.w<=0.0){float cyc=floor(uTime*0.45+H.w*7.0);',
    '  float h1=phash(H.w*131.3+cyc*17.9);',
    '  float h2=phash(H.w*71.7+cyc*9.3);',
    '  P.xz=H.xz+vec2(h1-0.5,h2-0.5)*3.2;',
    '  vec2 q=(P.xz-uCenter)/uRadii;float ql=length(q);',
    '  if(ql>1.0)P.xz=uCenter+q/ql*uRadii;',
    '  if(bedH(P.xz)>uLevel-0.04)P.xz=mix(P.xz,uCenter,0.35);',
    '  P.y=H.w>=0.85?uLevel-0.38:uLevel+0.03;',
    '  P.w=1.0;}',
    ' P.y=min(P.y,uLevel+1.15);',
    ' gl_FragColor=P;}'
  ].join('\n'));
  function pointMat(white){
    var u={tPos:{value:dummyTex},tVel:{value:dummyTex},
      uPointScale:{value:900},uPointSize:{value:0.07},
      uLevel:{value:LEVEL}};
    return new THREE.ShaderMaterial({uniforms:u,transparent:true,
      depthWrite:false,depthTest:true,
      vertexShader:[
        'uniform sampler2D tPos,tVel;',
        'uniform float uPointScale,uPointSize,uLevel;',
        'varying float vFoam;varying float vDepth;varying float vLife;',
        'void main(){vec4 P=texture2D(tPos,position.xy);',
        ' vec4 V=texture2D(tVel,position.xy);',
        ' vFoam=V.w;vDepth=uLevel-P.y;vLife=P.w;',
        ' vec4 mv=modelViewMatrix*vec4(P.xyz,1.0);',
        ' float size=uPointSize*(0.75+vFoam*0.7);',
        white?' size*=1.7;':'',
        ' gl_PointSize=clamp(size*uPointScale/max(-mv.z,0.1),1.0,'+
          (white?'9.0':'7.0')+');',
        ' gl_Position=projectionMatrix*mv;}'
      ].join('\n'),
      fragmentShader:[
        'varying float vFoam;varying float vDepth;varying float vLife;',
        'void main(){float d=length(gl_PointCoord-0.5);',
        ' float a=smoothstep(0.5,0.1,d);',
        white?
        ' float alpha=a*clamp(vLife*1.6,0.0,1.0)*0.8;'+
        ' vec3 col=vec3(0.97,0.99,0.99);':
        ' float alpha=a*(0.34+clamp(vFoam,0.0,1.0)*0.5);'+
        ' vec3 col=mix(vec3(0.62,0.85,0.84),vec3(0.07,0.32,0.4),'+
        '  clamp(vDepth*0.75,0.0,1.0));'+
        ' col=mix(col,vec3(0.97,0.99,0.99),clamp(vFoam,0.0,1.0)*0.85);',
        ' if(alpha<0.012)discard;',
        ' gl_FragColor=vec4(col,alpha);',
        ' #include <tonemapping_fragment>',
        ' #include <colorspace_fragment>',
        '}'
      ].join('\n')});
  }
  var liquidPointMat=pointMat(false),whitePointMat=pointMat(true);
  var pQuadScene=new THREE.Scene();
  var pQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),liquidVelMat);
  pQuad.frustumCulled=false;pQuadScene.add(pQuad);
  var pCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  var parts=null,partsKey='';
  var glCtx=null,floatOK=false,timerExt=null,timerQuery=null,
    timerPending=false,pFrame=0;
  try{
    glCtx=renderer.getContext();
    floatOK=!!(glCtx.getExtension('EXT_color_buffer_float')||
      glCtx.getExtension('EXT_color_buffer_half_float'));
    timerExt=glCtx.getExtension('EXT_disjoint_timer_query_webgl2');
  }catch(e){}
  stats.floatRenderable=floatOK;
  stats.gpuTimerAvailable=!!timerExt;
  function makeRT(w,h){
    return new THREE.WebGLRenderTarget(w,h,{
      type:floatOK?THREE.FloatType:THREE.HalfFloatType,
      format:THREE.RGBAFormat,minFilter:THREE.NearestFilter,
      magFilter:THREE.NearestFilter,depthBuffer:false,
      stencilBuffer:false});
  }
  function dataTex(arr,w,h){
    var t=new THREE.DataTexture(arr,w,h,THREE.RGBAFormat,
      THREE.FloatType);
    t.minFilter=THREE.NearestFilter;t.magFilter=THREE.NearestFilter;
    t.needsUpdate=true;return t;
  }
  function disposeSystemSet(set){
    if(!set)return;
    [set.liquid,set.white].forEach(function(sys){
      if(!sys)return;
      sys.posRT.forEach(function(rt){if(rt)rt.dispose();});
      sys.velRT.forEach(function(rt){if(rt)rt.dispose();});
      if(sys.homeTex)sys.homeTex.dispose();
      if(sys.initPos)sys.initPos.dispose();
      if(sys.initVel)sys.initVel.dispose();
      if(sys.points){scene.remove(sys.points);
        sys.points.geometry.dispose();}
    });
  }
  function disposeParts(){
    disposeSystemSet(parts);
    parts=null;partsKey='';
    stats.allocatedLiquidParticles=0;
    stats.allocatedWhitewaterParticles=0;
  }
  /* ---------- deferred, time-sliced particle seeding ----------
     Hero particles are NEVER allocated/seeded during module load
     or before Play: that synchronous 262k+65k seed (plus depth
     grid, texture upload and shader compile on first use) was the
     loading/main-thread regression. Play gate = exact Wade +
     spawn chunk + base surface water. After Play, when the player
     is near the spawn lake, seeding streams in <=8 ms slices:
     depth grid rows -> Lite system -> target tier system, each
     warmed (compile + upload) in its own slice, swapped in
     atomically while surface water (then Lite) covers the lake.
     No slice should exceed ~50 ms; seedMaxSliceMs proves it. */
  var depthGrid=null;
  function depthGridSlice(budgetEnd){
    if(!depthGrid){
      var gw=97,gh=73;
      depthGrid={g:new Float32Array(gw*gh),gw:gw,gh:gh,row:0,done:false};
    }
    var d=depthGrid;
    while(d.row<d.gh){
      var j=d.row;
      for(var i2=0;i2<d.gw;i2++){
        var gx=HERO.cx-HERO.rx+(i2/(d.gw-1))*HERO.rx*2;
        var gz=HERO.cz-HERO.rz+(j/(d.gh-1))*HERO.rz*2;
        d.g[j*d.gw+i2]=LEVEL-heightAt(gx,gz);
      }
      d.row++;
      if((j&7)===7&&performance.now()>budgetEnd)return false;
    }
    d.done=true;return true;
  }
  function heroDepth(x,z){
    var d=depthGrid;
    var u=clamp((x-(HERO.cx-HERO.rx))/(HERO.rx*2),0,1)*(d.gw-1);
    var v=clamp((z-(HERO.cz-HERO.rz))/(HERO.rz*2),0,1)*(d.gh-1);
    return d.g[Math.round(v)*d.gw+Math.round(u)];
  }
  function seedState(w,h,white,rand){
    var n=w*h;
    return{w:w,h:h,white:white,rand:rand,n:n,i:0,
      pos:new Float32Array(n*4),home:new Float32Array(n*4),
      vel:new Float32Array(n*4),uvs:new Float32Array(n*3)};
  }
  function seedSlice(st,budgetEnd){
    var rand=st.rand,pos=st.pos,home=st.home,uvs=st.uvs;
    while(st.i<st.n){
      var i=st.i;
      var x=HERO.cx,z=HERO.cz,y=LEVEL-0.2,seed=rand(),tries=0;
      if(st.white){
        var ang=rand()*Math.PI*2;
        var f=0.68+0.32*Math.pow(rand(),0.55);
        do{
          x=HERO.cx+Math.cos(ang)*HERO.rx*f;
          z=HERO.cz+Math.sin(ang)*HERO.rz*f;
          f*=0.82;tries++;
        }while(heroDepth(x,z)<0.06&&tries<6);
        y=seed>=0.85?LEVEL-0.38:LEVEL+0.03;
      }else{
        do{
          var a2=rand()*Math.PI*2,rr2=Math.sqrt(rand());
          x=HERO.cx+Math.cos(a2)*HERO.rx*rr2;
          z=HERO.cz+Math.sin(a2)*HERO.rz*rr2;
          tries++;
        }while(heroDepth(x,z)<0.22&&tries<24);
        var depth=Math.max(0.15,heroDepth(x,z));
        y=LEVEL-Math.pow(rand(),1.7)*Math.min(depth-0.1,1.45)-0.04;
      }
      pos[i*4]=x;pos[i*4+1]=y;pos[i*4+2]=z;
      pos[i*4+3]=st.white?rand():seed;
      home[i*4]=x;home[i*4+1]=y;home[i*4+2]=z;home[i*4+3]=seed;
      uvs[i*3]=((i%st.w)+0.5)/st.w;
      uvs[i*3+1]=(Math.floor(i/st.w)+0.5)/st.h;
      st.i++;
      if((st.i&2047)===0&&performance.now()>budgetEnd)return false;
    }
    return true;
  }
  function finishSystem(st){
    var geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(st.uvs,3));
    var points=new THREE.Points(geo,
      st.white?whitePointMat:liquidPointMat);
    points.frustumCulled=false;points.visible=false;
    points.renderOrder=st.white?6:5;
    points.name=st.white?'hero-whitewater':'hero-liquid';
    scene.add(points);
    return{w:st.w,h:st.h,count:st.n,points:points,
      posRT:[null,makeRT(st.w,st.h)],velRT:[null,makeRT(st.w,st.h)],
      initPos:dataTex(st.pos,st.w,st.h),
      initVel:dataTex(st.vel,st.w,st.h),
      homeTex:dataTex(st.home,st.w,st.h),posFlip:0,velFlip:0};
  }
  function tierDims(tierName){
    var t=TIERS[tierName];
    var lw=t.liquidW,lh=t.liquidH,ww=t.whiteW,wh=t.whiteH;
    if(SOFTWARE_GL||(typeof IS_PHONE!=='undefined'&&IS_PHONE)){lw=64;lh=64;ww=32;wh=32;}
    return{lw:lw,lh:lh,ww:ww,wh:wh,
      key:lw+'x'+lh+'/'+ww+'x'+wh};
  }
  var seedJob=null,seedGen=0,warmRT=null;
  function warmSystem(sys,velMat,posMat,pointMat){
    /* one real step: compiles the GPGPU shaders and uploads the
       seed/home textures inside the seeding job, not on the first
       gameplay frame that sees the lake */
    var prevRT=renderer.getRenderTarget();
    var prevShadow=renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate=false;
    pU.uTime.value=typeof elapsed!=='undefined'?elapsed:0;
    pU.uDt.value=0.016;
    var tex=stepSystem(sys,velMat,posMat);
    pointMat.uniforms.tPos.value=tex;
    pointMat.uniforms.tVel.value=sys.curVelTex;
    if(!warmRT)warmRT=new THREE.WebGLRenderTarget(4,4,
      {depthBuffer:false,stencilBuffer:false});
    var tmp=new THREE.Points(sys.points.geometry,pointMat);
    tmp.frustumCulled=false;
    var ws=new THREE.Scene();ws.add(tmp);
    renderer.setRenderTarget(warmRT);
    renderer.render(ws,camera);
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.needsUpdate=prevShadow;
  }
  function startSeedJob(tierName,reason){
    if(!floatOK){
      stats.particleState='unavailable';
      stats.fallbackLabel='Surface water (compatibility) — '+
        'float render targets unavailable';
      stats.allocatedLiquidParticles=0;
      stats.allocatedWhitewaterParticles=0;
      return;
    }
    var dims=tierDims(tierName);
    if(parts&&partsKey===dims.key&&!seedJob){
      stats.particleState='ready';return;
    }
    if(seedJob&&seedJob.finalTier===tierName)return;
    /* Lite first when nothing is rendering yet and the target is
       bigger: the lake gets real particles in a few slices, then
       the target tier seeds behind them and swaps in. */
    var phaseTier=tierName;
    if(!parts&&!SOFTWARE_GL&&tierName!=='low'&&
       dims.lw*dims.lh>65536)phaseTier='low';
    seedGen++;
    var gen=seedGen;
    if(seedJob&&seedJob.pending)disposeSystemSet(seedJob.pending);
    var s=987654321;
    function rand(){s|=0;s=s+0x6D2B79F5|0;
      var tt=Math.imul(s^s>>>15,1|s);
      tt=tt+Math.imul(tt^tt>>>7,61|tt)^tt;
      return((tt^tt>>>14)>>>0)/4294967296;}
    var pd=tierDims(phaseTier);
    seedJob={gen:gen,phaseTier:phaseTier,finalTier:tierName,
      dims:pd,step:0,pending:{liquid:null,white:null},
      liquidSeed:seedState(pd.lw,pd.lh,false,rand),
      whiteSeed:seedState(pd.ww,pd.wh,true,rand),
      startedAt:performance.now(),reason:reason||'ensure'};
    stats.particleState='seeding';
    stats.deferredReason=null;
    stats.seedProgress=0;
    runSeedSlice(gen);
  }
  function runSeedSlice(gen){
    var job=seedJob;
    if(!job||job.gen!==gen)return;
    var t0=performance.now(),budgetEnd=t0+8,done=false;
    try{
      if(job.step===0){if(depthGridSlice(budgetEnd))job.step=1;}
      else if(job.step===1){
        if(seedSlice(job.liquidSeed,budgetEnd))job.step=2;}
      else if(job.step===2){
        job.pending.liquid=finishSystem(job.liquidSeed);
        job.liquidSeed=null;job.step=3;}
      else if(job.step===3){
        if(seedSlice(job.whiteSeed,budgetEnd))job.step=4;}
      else if(job.step===4){
        job.pending.white=finishSystem(job.whiteSeed);
        job.whiteSeed=null;job.step=5;}
      else if(job.step===5){
        warmSystem(job.pending.liquid,liquidVelMat,liquidPosMat,
          liquidPointMat);job.step=6;}
      else if(job.step===6){
        warmSystem(job.pending.white,whiteVelMat,whitePosMat,
          whitePointMat);job.step=7;}
      else if(job.step===7){
        var old=parts;
        parts=job.pending;partsKey=job.dims.key;
        stats.seededTier=job.phaseTier;
        stats.allocatedLiquidParticles=parts.liquid.count;
        stats.allocatedWhitewaterParticles=parts.white.count;
        stats.particleTextureMB=+((parts.liquid.count*5+
          parts.white.count*5)*16/1048576).toFixed(1);
        var pt=TIERS[job.phaseTier];
        liquidPointMat.uniforms.uPointSize.value=
          SOFTWARE_GL?0.17:pt.pointSize;
        whitePointMat.uniforms.uPointSize.value=
          SOFTWARE_GL?0.17:pt.pointSize;
        if(old&&old!==parts)disposeSystemSet(old);
        stats.seedMs=Math.round(performance.now()-job.startedAt);
        var finalTier=job.finalTier,phaseTier=job.phaseTier;
        seedJob=null;done=true;
        if(phaseTier!==finalTier){
          /* Lite is live; upgrade to the target tier behind it */
          stats.particleState='seeding';
          startSeedJob(finalTier,'lite-upgrade');
        }else{
          stats.particleState='ready';
          stats.seedProgress=1;
        }
      }
    }catch(e){
      if(window.console)console.warn('hero water seeding',e);
      if(job.pending)disposeSystemSet(job.pending);
      seedJob=null;done=true;
      stats.particleState=parts?'ready':'unavailable';
      stats.fallbackLabel='Surface water (compatibility) — '+
        'particle seeding failed';
    }
    var sliceMs=performance.now()-t0;
    stats.seedSlices++;
    if(sliceMs>stats.seedMaxSliceMs)
      stats.seedMaxSliceMs=+sliceMs.toFixed(1);
    if(seedJob&&seedJob===job){
      var total=job.dims.lw*job.dims.lh+job.dims.ww*job.dims.wh;
      var seeded=(job.liquidSeed?job.liquidSeed.i:
        job.dims.lw*job.dims.lh)+(job.whiteSeed?job.whiteSeed.i:
        job.dims.ww*job.dims.wh);
      stats.seedProgress=+(seeded/total).toFixed(3);
      setTimeout(function(){runSeedSlice(gen);},0);
    }
  }
  function ensureParticles(reason){
    /* Keep clean surface water (planar reflections + wakes + shore foam) on BOTH
       desktop and mobile: legacy GPGPU hero-liquid/whitewater Points carpeted
       the entire lake in white polka dots on laptops and spiked startup lag. */
    if(true||!IS_DESKTOP){
      stats.particleState='deferred';
      stats.deferredReason='surface-water';
      return stats.particleState;
    }
    var dims=tierDims(effective);
    if(parts&&partsKey===dims.key&&!seedJob){
      stats.particleState='ready';return stats.particleState;
    }
    if(typeof started==='undefined'||!started){
      if(!parts&&!seedJob){
        stats.particleState='deferred';
        stats.deferredReason='pre-play';
      }
      return stats.particleState;
    }
    startSeedJob(effective,reason||'ensure');
    return stats.particleState;
  }
  function particleImpact(ev){
    if(!ev||ev.x==null)return;
    var qx=(ev.x-HERO.cx)/(HERO.rx*1.35);
    var qz=(ev.z-HERO.cz)/(HERO.rz*1.35);
    if(qx*qx+qz*qz>1)return;
    var idx=pImpactCursor;pImpactCursor=(pImpactCursor+1)%4;
    pImpacts[idx].set(ev.x,ev.z,
      typeof elapsed!=='undefined'?elapsed:0,
      clamp(ev.strength==null?0.55:ev.strength,0.05,1.8));
    pImpactR[idx]=ev.radius||1.4;
    stats.particleImpacts=(stats.particleImpacts||0)+1;
  }
  window.__waterParticleImpact=particleImpact;
  /* ping-pong state: 0 = seed DataTexture, 1 = RT[1], 2 = RT[0].
     A pass never reads the target it writes (feedback loop). */
  function curTex(sys,kind){
    var flip=kind==='pos'?sys.posFlip:sys.velFlip;
    if(flip===0)return kind==='pos'?sys.initPos:sys.initVel;
    return (kind==='pos'?sys.posRT:sys.velRT)[flip===1?1:0].texture;
  }
  function stepSystem(sys,velMat,posMat){
    var posTex=curTex(sys,'pos'),velTex=curTex(sys,'vel');
    if(!sys.velRT[0])sys.velRT[0]=makeRT(sys.w,sys.h);
    if(!sys.posRT[0])sys.posRT[0]=makeRT(sys.w,sys.h);
    var vWrite=sys.velFlip===1?0:1;
    velMat.uniforms.tPos.value=posTex;
    velMat.uniforms.tVel.value=velTex;
    velMat.uniforms.tHome.value=sys.homeTex;
    pQuad.material=velMat;
    renderer.setRenderTarget(sys.velRT[vWrite]);
    renderer.render(pQuadScene,pCam);
    sys.velFlip=vWrite?1:2;
    velTex=sys.velRT[vWrite].texture;
    var pWrite=sys.posFlip===1?0:1;
    posMat.uniforms.tPos.value=posTex;
    posMat.uniforms.tVel.value=velTex;
    posMat.uniforms.tHome.value=sys.homeTex;
    pQuad.material=posMat;
    renderer.setRenderTarget(sys.posRT[pWrite]);
    renderer.render(pQuadScene,pCam);
    sys.posFlip=pWrite?1:2;
    sys.curVelTex=velTex;
    return sys.posRT[pWrite].texture;
  }
  function updateParticles(dt,active){
    pFrame++;
    if(!parts||!active){
      if(parts){parts.liquid.points.visible=false;
        parts.white.points.visible=false;}
      stats.particleActive=false;
      stats.actualLiquidParticles=0;
      stats.actualWhitewaterParticles=0;
      stats.particleDrawCalls=0;
      if(typeof waterUniforms!=='undefined'&&
         waterUniforms.uHeroMaskOn)waterUniforms.uHeroMaskOn.value=0;
      return;
    }
    var t0=performance.now();
    pU.uTime.value=typeof elapsed!=='undefined'?elapsed:0;
    pU.uDt.value=clamp(dt||0.016,0.001,0.033);
    if(sim){pU.uRippleTex.value=sim.read.texture;
      pU.uRippleCenter.value.copy(sim.center);
      pU.uRippleExtent.value=sim.extent;pU.uRippleOn.value=1;}
    else pU.uRippleOn.value=0;
    /* actor colliders: Wade/Nova, horse, car, boss */
    if(typeof P!=='undefined'){
      pColliders[0].set(P.pos.x,P.pos.y+0.45,P.pos.z,
        (typeof driving!=='undefined'&&driving)?1.55:
        (typeof riding!=='undefined'&&riding)?1.0:0.48);
      if(P.vel)pColliderVel[0].set(P.vel.x||0,0,P.vel.z||0);
    }
    if(typeof horseState!=='undefined')
      pColliders[1].set(horseState.x,LEVEL+0.4,horseState.z,1.05);
    if(typeof carState!=='undefined')
      pColliders[2].set(carState.x,LEVEL+0.4,carState.z,1.6);
    if(typeof boss!=='undefined'&&boss&&boss.x!=null)
      pColliders[3].set(boss.x,LEVEL+0.8,boss.z,2.4);
    /* GPU timer (EXT_disjoint_timer_query_webgl2), polled async */
    if(timerExt&&glCtx){
      if(timerPending&&timerQuery){
        var avail=glCtx.getQueryParameter(timerQuery,
          glCtx.QUERY_RESULT_AVAILABLE);
        var disjoint=glCtx.getParameter(
          timerExt.GPU_DISJOINT_EXT);
        if(avail&&!disjoint){
          stats.gpuMs=+(glCtx.getQueryParameter(timerQuery,
            glCtx.QUERY_RESULT)/1e6).toFixed(2);
          timerPending=false;
        }else if(disjoint)timerPending=false;
      }
    }
    var prevRT=renderer.getRenderTarget();
    var prevShadow=renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate=false;
    var timing=false;
    if(timerExt&&glCtx&&!timerPending&&pFrame%24===0){
      if(!timerQuery)timerQuery=glCtx.createQuery();
      glCtx.beginQuery(timerExt.TIME_ELAPSED_EXT,timerQuery);
      timing=true;
    }
    var liquidTex=stepSystem(parts.liquid,liquidVelMat,liquidPosMat);
    var whiteTex=stepSystem(parts.white,whiteVelMat,whitePosMat);
    if(timing){glCtx.endQuery(timerExt.TIME_ELAPSED_EXT);
      timerPending=true;}
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.needsUpdate=prevShadow;
    liquidPointMat.uniforms.tPos.value=liquidTex;
    liquidPointMat.uniforms.tVel.value=parts.liquid.curVelTex;
    whitePointMat.uniforms.tPos.value=whiteTex;
    whitePointMat.uniforms.tVel.value=parts.white.curVelTex;
    var scale=(renderer.domElement.height||900)*0.96;
    liquidPointMat.uniforms.uPointScale.value=scale;
    whitePointMat.uniforms.uPointScale.value=scale;
    parts.liquid.points.visible=true;
    parts.white.points.visible=true;
    stats.particleActive=true;
    stats.actualLiquidParticles=parts.liquid.count;
    stats.actualWhitewaterParticles=parts.white.count;
    stats.particleDrawCalls=6;
    stats.particleCpuMs=+(performance.now()-t0).toFixed(2);
    /* mask the general surface inside the hero volume: the hero
       patch + particles are the water here, no double surface */
    if(typeof waterUniforms!=='undefined'&&
       waterUniforms.uHeroMaskOn){
      waterUniforms.uHeroMaskOn.value=1;
      waterUniforms.uHeroMaskCenter.value.set(HERO.cx,HERO.cz);
      waterUniforms.uHeroMaskRadii.value.set(
        HERO.rx*0.98,HERO.rz*0.98);
    }
  }

  function applyTier(){
    var t=TIERS[effective];
    waterFX.rippleCap=t.ripples;
    waterFX.splashScale=t.splashScale;
    waterFX.foamScale=t.foam;
    waterFX.reflEvery=t.reflEvery;
    uniforms.uFoam.value=t.foam;
    uniforms.uOctaves.value=t.octaves;
    stats.effective=effective;stats.particleBudget=t.splash;
    stats.targetLiquid=t.targetLiquid;
    stats.targetWhitewater=t.targetWhitewater;
    stats.plannedLiquidParticles=t.liquidW*t.liquidH;
    stats.plannedWhitewaterParticles=t.whiteW*t.whiteH;
    /* Lazy tiers: neither the heightfield sim nor the particle
       systems allocate/compile before Play. Pre-Play the lake is
       base surface water (compatibility); after Play both stream
       in (sim on first update, particles time-sliced). A tier
       change after Play re-seeds behind the live system. */
    var inGame=(typeof started!=='undefined'&&started);
    if(inGame&&!IS_PHONE){
      if(!sim||sim.res!==t.simRes||sim.extent!==t.simExtent)
        rebuildSim();
      ensureParticles('tier');
    }else{
      stats.simOn=false;
      if(!parts&&!seedJob){
        stats.particleState='deferred';
        stats.deferredReason=IS_PHONE?'phone-zero-rt':'pre-play';
      }
    }
    if(typeof waterUniforms!=='undefined'){
      if(waterUniforms.uFoamStrength)waterUniforms.uFoamStrength.value=t.foam;
      if(waterUniforms.uRippleStrength)
        waterUniforms.uRippleStrength.value=0.65+t.foam*0.55;
    }
  }
  function setQuality(q){
    stats.benchmark=(q==='benchmark');
    if(q==='lite')q='low';
    if(q!=='auto'&&!TIERS[q])q='auto';
    requested=q;stats.requested=q;
    effective=q==='auto'?(SOFTWARE_GL?'low':'med'):q;
    applyTier();
    return effective;
  }
  function sample(x,z){
    var ground=heightAt(x,z),depth=LEVEL-ground;
    var t=typeof elapsed!=='undefined'?elapsed:0;
    var h=LEVEL+Math.sin(x*0.72+t*1.35)*0.026+
      Math.sin(z*0.91-t*1.12)*0.022;
    var zone=null;
    if(depth>0.02){
      if(Math.abs(x-riverX(z))<13)zone='river';
      else if(typeof lakeDist==='function'&&lakeDist(x,z)<34)zone='lake';
      else if(Math.hypot(x-62,z-14)<11)zone='waterfall-pool';
      else if(Math.hypot(x+820,z-600)<130)zone='serenity-lake';
      else zone='water';
    }
    var onRoad=(typeof pathDist==='function'&&pathDist(x,z)<3.2)||
      (window.roadDistOuter&&window.roadDistOuter(x,z)<5.8&&
       Math.hypot(x,z)>245);
    return{level:LEVEL,ground:ground,depth:depth,height:h,zone:zone,
      wetness:clamp(1-Math.max(0,ground-LEVEL)/0.55,0,1),
      inWater:depth>0.08&&!onRoad,onRoad:onRoad};
  }
  function impact(ev){
    if(!ev||ev.x==null||ev.z==null)return null;
    var s=sample(ev.x,ev.z);
    if((s.depth<-0.08||s.onRoad)&&ev.type!=='boss-pool')return null;
    var speed=ev.speed||3,radius=ev.radius||1.4;
    var strength=clamp(ev.strength==null?0.55:ev.strength,0.05,1.6);
    var idx=impactCursor;impactCursor=(impactCursor+1)%8;
    impactData[idx].set(ev.x,ev.z,typeof elapsed!=='undefined'?elapsed:0,radius);
    impactStrength[idx]=strength;
    waterFX.disturb=Math.min(1,waterFX.disturb+strength*0.22);
    spawnRipple(ev.x,ev.z,radius*2.3,strength,false);
    spawnRipple(ev.x,ev.z,radius*1.25,strength*0.9,true);
    var count=Math.round(clamp(4+speed*2.2,4,54)*strength);
    spawnSplash(ev.x,LEVEL+0.04,ev.z,count,
      clamp(radius*0.34,0.18,1.05),clamp(0.55+speed*0.22,0.6,3.8));
    if(splatQueue.length<48)splatQueue.push({x:ev.x,z:ev.z,
      radius:radius,strength:strength});
    particleImpact({x:ev.x,z:ev.z,radius:radius,strength:strength});
    stats.impacts++;stats.lastImpact={type:ev.type||'impact',
      x:+ev.x.toFixed(1),z:+ev.z.toFixed(1),speed:+speed.toFixed(1),
      radius:radius,strength:+strength.toFixed(2)};
    return stats.lastImpact;
  }
  var lastAuto=0,lastRain=0,lastFalls=0,lastStats=0;
  function update(dt){
    uniforms.uTime.value=typeof elapsed!=='undefined'?elapsed:0;
    uniforms.uDisturb.value=waterFX.disturb;
    var px=typeof P!=='undefined'?P.pos.x:0;
    var pz=typeof P!=='undefined'?P.pos.z:0;
    /* one hero volume simulates/shows at full rate at a time:
       the nearest; base surface water covers everywhere else,
       which keeps the seam at the volume edge, not the shore */
    var nearest=null,nearestD=1e12;
    volumes.forEach(function(v){
      var d=Math.hypot(px-v.x,pz-v.z);
      v.mesh.visible=false;
      if(d<nearestD){nearestD=d;nearest=v;}
    });
    if(nearest&&TIERS[effective].hero&&!IS_PHONE&&nearestD<nearest.radius+185){
      nearest.mesh.visible=true;
      stats.visibleVolumes=1;stats.activeVolume=nearest.name;
    }else{stats.visibleVolumes=0;stats.activeVolume=null;}
    if(!stats.dormantVolumes.length)
      stats.dormantVolumes=volumes.filter(function(v){
        return v.name!==HERO.name;}).map(function(v){return v.name;});
    /* heightfield sim lazy-init: desktop only; phones run zero-RT
       12-slot dispersive uWaterRipples in world.js to stay smooth */
    if(!IS_PHONE&&!sim&&typeof started!=='undefined'&&started&&!SOFTWARE_GL){
      var simT=performance.now();rebuildSim();
      stats.simBuildMs=+(performance.now()-simT).toFixed(1);
    }
    if(!IS_PHONE)updateSim(dt);
    /* one full-rate particle volume (desktop only — 327k GPGPU particles
       would stall mobile GPUs when wading near the lake) */
    var lakeD=Math.hypot(px-HERO.cx,pz-HERO.cz);
    var nearHero=!!(!IS_PHONE&&nearest&&nearest.name===HERO.name&&lakeD<185);
    if(nearHero&&typeof started!=='undefined'&&started)
      ensureParticles('lake-proximity');
    updateParticles(dt,nearHero&&!document.hidden);
    /* water draw-call estimate + distance cull for base chunks */
    var draws=(sim?1:0)+stats.visibleVolumes+
      (stats.particleDrawCalls||0);
    if(typeof water!=='undefined'&&water.children){
      var cull=effective==='high'?700:effective==='med'?520:360;
      water.children.forEach(function(m){
        var d=Math.hypot(px-m.position.x,pz-m.position.z);
        m.visible=d<cull;
        if(m.visible)draws++;
      });
    }
    if(waterFX.rippleMesh&&waterFX.rippleMesh.visible)draws++;
    if(waterFX.sPoints&&waterFX.sPoints.visible)draws++;
    stats.drawCalls=draws;
    var now=Date.now();
    if(now-lastAuto>1800&&typeof window.__perf!=='undefined'){
      lastAuto=now;
      var ema=window.__perf.emaMs||0;
      if(effective==='benchmark'&&ema>34){
        effective='high';stats.benchmark=false;
        stats.autoShrinks++;stats.governorNote=
          'benchmark stepped down: frame EMA '+ema.toFixed(1)+'ms';
        applyTier();
      }else if(effective==='high'&&ema>20.5){
        /* High only while FPS holds (Nina tier rule) */
        effective='med';stats.autoShrinks++;
        stats.governorNote='high stepped down: frame EMA '+
          ema.toFixed(1)+'ms';
        applyTier();
      }else if(requested==='auto'&&ema>20&&effective!=='low'){
        effective=effective==='high'?'med':'low';
        stats.autoShrinks++;applyTier();
      }else if(requested==='auto'&&ema>0&&ema<14.2&&
               effective==='low'&&!SOFTWARE_GL){
        effective='med';applyTier();
      }
    }
    if(stats.rain>0&&now-lastRain>260){
      lastRain=now;
      var rx=px+rr(-16,16),rz=pz+rr(-16,16);
      if(sample(rx,rz).depth>0.05)
        impact({type:'rain',x:rx,z:rz,speed:1.2,radius:0.55,strength:0.22});
    }
    if(Math.hypot(px-62.6,pz-14)<95&&now-lastFalls>520){
      lastFalls=now;
      impact({type:'waterfall',x:62.6+rr(-1.4,1.4),z:14+rr(-2,2),
        speed:7,radius:2.1,strength:0.72});
    }
    if(window.__rowboat&&Math.hypot(px-window.__rowboat.position.x,
       pz-window.__rowboat.position.z)<160){
      var rb=window.__rowboat;
      var baseY=rb.position.y;
      AETHERIA_WATER.buoyancy(rb,{hx:0.55,hz:1.45,draft:0.02});
      rb.position.y=lerp(baseY,rb.position.y,clamp(dt*3,0,1));
    }
    if(now-lastStats>700){
      lastStats=now;
      var active=0;
      for(var i=0;i<waterFX.sN;i++)if(waterFX.sLife[i]>0)active++;
      stats.activeSplash=active;
      var ar=0;
      for(var rj=0;rj<waterFX.ripples.length;rj++)
        if(waterFX.ripples[rj].t<1)ar++;
      stats.activeRipples=ar;
    }
  }
  applyTier();
  stats.initMs=Math.round(performance.now()-waterInitT);
  return{
    level:LEVEL,stats:stats,volumes:volumes,
    smallWaters:window.__smallWaters||[],
    nearPatch:waterFX.nearPatch||null,
    reflRT:waterRefl?waterRefl.rt:null,
    ripples:waterFX.ripples,
    rippleInstanced:!!waterFX.rippleInstanced,
    ripple:function(x,z,r,str,y){spawnRipple(x,z,r||1.4,str||0.85,false,y);},
    setQuality:setQuality,getQuality:function(){return effective;},
    ensureParticles:ensureParticles,
    sample:sample,impact:impact,update:update,
    setRain:function(v){stats.rain=clamp(+v||0,0,1);return stats.rain;},
    /* 4-probe buoyancy: one-way coupled (water lifts props;
       whitewater/foam never pushes gameplay objects) */
    buoyancy:function(obj,opts){
      if(!obj||!obj.position)return null;
      opts=opts||{};
      var hx=opts.hx||0.8,hz=opts.hz||1.4,draft=opts.draft||0.12;
      var pts=[[-hx,-hz],[hx,-hz],[-hx,hz],[hx,hz]].map(function(o){
        return sample(obj.position.x+o[0],obj.position.z+o[1]).height;
      });
      var y=(pts[0]+pts[1]+pts[2]+pts[3])/4-draft;
      var pitch=Math.atan2((pts[2]+pts[3])-(pts[0]+pts[1]),hz*4);
      var roll=Math.atan2((pts[1]+pts[3])-(pts[0]+pts[2]),hx*4);
      if(opts.apply!==false){
        obj.position.y=y;
        if(obj.rotation){obj.rotation.x=pitch;obj.rotation.z=roll;}
      }
      return{y:y,pitch:pitch,roll:roll,probes:pts};
    },
    colliders:function(){
      var out=volumes.map(function(v){
        return{type:'sdf-volume',name:v.name,x:v.x,z:v.z,radius:v.radius};
      });
      if(typeof P!=='undefined')out.push({type:'actor',x:P.pos.x,z:P.pos.z,r:0.42});
      if(typeof horseState!=='undefined')
        out.push({type:'horse',x:horseState.x,z:horseState.z,r:1.05});
      if(typeof carState!=='undefined')
        out.push({type:'car',x:carState.x,z:carState.z,r:1.55});
      return out;
    },
    tiers:TIERS
  };
})();
window.AETHERIA_WATER=AETHERIA_WATER;
