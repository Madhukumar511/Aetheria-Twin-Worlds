/* AETHERIA — Twin Worlds · assets/js/rendering.js — post-processing, particles, audio.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- rendering techniques (RaySynapse evaluation) ----------
   RaySynapse (github.com/georgevibing/raysynapse) is a native C++23
   Direct3D12/WebGPU engine. It cannot be integrated into this hosted
   browser artifact: there is no native-code/D3D12 runtime here, and a
   full engine port would break phone playability and the existing
   gameplay. RaySynapse is NOT used in this game. Instead its rendering
   techniques are borrowed in the current Three.js engine:
   - cascaded shadows -> tiered shadow-camera extents (tight near
     cascade, wider far cascade) with texel snapping, per quality tier
   - auto exposure -> smoothed eye-adaptation exposure by time of day
     and sun facing
   - TAA -> 4x MSAA composer target + sharpen pass (TAA accumulation
     is not in the bundled Three.js and ghosts on fast motion)
   - AO -> baked vertex AO on models + contact AO discs under actors,
     buildings and trees (screen-space AO pass not in bundle)
   - screen reflections -> PMREM environment reflections on paint,
     glass and water (SSR pass not in bundle; env probes are cheaper
     and stable on phones)
   - volumetric fog -> layered drifting mist volumes over river and
     meadows, densest at dawn/dusk, over distance fog
   - quality tiers -> Auto/Ultra/High/Medium/Low presets drive shadow
     cascade size, mist, AO, bloom, motion blur, grass and pixel ratio
*/
var renderTier={shadowScale:1,mist:true,ao:true};
var exposureState=0.96;
var mistSprites=[],godRaySprites=[];
(function volumetricMist(){
  var mistN=IS_DESKTOP?48:28;
  for(var i=0;i<mistN;i++){
    var m=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xe8c996,
      transparent:true,opacity:0,depthWrite:false}));
    var mz=rr(-210,210);
    var mx=i%2?riverX(mz)+rr(-28,28):rr(-190,190);
    m.position.set(mx,heightAt(mx,mz)+rr(2.2,8.5),mz);
    var ms=rr(42,96);m.scale.set(ms,ms*rr(0.18,0.32),1);
    m.userData={baseOp:rr(0.038,0.095),drift:rr(0.4,1.3),ph:rr(0,9)};
    scene.add(m);mistSprites.push(m);
  }
  /* Volumetric sun shafts (RDR2-style diagonal misty god rays slicing through trees) */
  if(!SOFTWARE_GL){
    var rayTex=canvasTex(128,256,function(g,w,h){
      var gr=g.createLinearGradient(0,0,0,h);
      gr.addColorStop(0,'rgba(255,250,235,0)');
      gr.addColorStop(0.14,'rgba(255,242,204,0.88)');
      gr.addColorStop(0.55,'rgba(255,222,158,0.52)');
      gr.addColorStop(1,'rgba(245,198,120,0)');
      g.fillStyle=gr;g.fillRect(0,0,w,h);
      /* Distinct multi-beam canopy gaps so rays slice visibly between tree trunks */
      g.globalCompositeOperation='destination-in';
      var gx=g.createLinearGradient(0,0,w,0);
      gx.addColorStop(0,'rgba(0,0,0,0)');
      gx.addColorStop(0.12,'rgba(0,0,0,0.95)');
      gx.addColorStop(0.24,'rgba(0,0,0,0.08)');
      gx.addColorStop(0.42,'rgba(0,0,0,1)');
      gx.addColorStop(0.54,'rgba(0,0,0,0.08)');
      gx.addColorStop(0.72,'rgba(0,0,0,0.96)');
      gx.addColorStop(0.84,'rgba(0,0,0,0.12)');
      gx.addColorStop(0.94,'rgba(0,0,0,0.72)');
      gx.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=gx;g.fillRect(0,0,w,h);
    });
    var rayN=IS_DESKTOP?16:10;
    var rayGeo=new THREE.PlaneGeometry(24,84);
    for(var ri=0;ri<rayN;ri++){
      var rm=new THREE.MeshBasicMaterial({map:rayTex,color:0xffdf9e,transparent:true,
        opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false});
      var rMesh=new THREE.Mesh(rayGeo,rm);
      rMesh.userData={offA:rr(-0.78,0.78),dist:rr(26,95),yOff:rr(10,24),baseOp:rr(0.12,0.22),shimmer:rr(0.32,0.72)};
      scene.add(rMesh);godRaySprites.push(rMesh);
    }
  }
})();
var _rayRight=new THREE.Vector3(),_rayCamUp=new THREE.Vector3(0,1,0),_rayMoonCol=new THREE.Color(0x9bc4ff);
function updateVolumetricMist(dt,t){
  var dawnDusk=sstep(0.55,0.06,Math.abs(sunDir.y-0.04))*(sunDir.y>-0.3?1:0.35);
  var wAct=(typeof weatherState!=='undefined')?weatherState.active:'clear';
  var wBoost=(wAct==='fog'?2.35:wAct==='rain'?1.45:wAct==='storm'?1.65:wAct==='snow'?1.35:1.0);
  var density=renderTier.mist?(0.42+dawnDusk*1.2+(1-dayFactor)*0.65)*wBoost:0;
  for(var mi=0;mi<mistSprites.length;mi++){
    var m=mistSprites[mi],mud=m.userData;
    var mop=Math.min(0.30,mud.baseOp*density);
    m.material.opacity=mop;
    m.material.color.copy(scene.fog.color).lerp(tmpC.set(dayFactor>0.18?0xe8d0a8:0x6d8eb8),dawnDusk*0.35+(1-dayFactor)*0.25);
    var mvis=mop>0.008;
    m.visible=mvis;
    if(mvis){
      m.position.x+=Math.sin(t*0.05+mud.ph)*dt*mud.drift;
      m.position.z+=dt*mud.drift*0.55;
      if(m.position.z>235)m.position.z=-235;
    }
  }
  if(godRaySprites.length){
    var isSunRay=sunDir.y>0.03;
    var lDir=isSunRay?sunDir:moonDir;
    var rayAllowed=renderTier.mist&&lDir.y>0.04&&(wAct==='clear'||wAct==='fog'||wAct==='cloudy');
    var rayStrength=0;
    if(rayAllowed){
      if(isSunRay){
        rayStrength=(0.72+dawnDusk*1.25)*(wAct==='fog'?1.35:wAct==='cloudy'?0.65:1.0)*Math.max(0.45,dayFactor);
      }else{
        /* Cool silver-blue moonlight shafts cutting through night mist & trees */
        rayStrength=(0.75+0.45*(1-dayFactor))*(wAct==='fog'?1.35:wAct==='cloudy'?0.6:1.0);
      }
    }
    if(rayStrength<=0.02){
      for(var hi=0;hi<godRaySprites.length;hi++)godRaySprites[hi].visible=false;
    }else{
      var lAng=Math.atan2(lDir.x,lDir.z);
      camera.matrixWorld.extractBasis(_rayRight,_rayCamUp,tmpC2v);
      /* Forward bias keeps rays in the tree line you're looking toward */
      var fwdAng=Math.atan2(-tmpC2v.x,-tmpC2v.z);
      var tilt=clamp(lDir.dot(_rayRight)*0.78,-0.72,0.72);
      for(var gi=0;gi<godRaySprites.length;gi++){
        var gm=godRaySprites[gi],ud=gm.userData;
        gm.visible=true;
        var baseAng=(gi%2===0)?lAng:fwdAng;
        var a=baseAng+ud.offA+Math.sin(t*0.14+gi)*0.03;
        gm.position.set(P.pos.x+Math.sin(a)*ud.dist,P.pos.y+ud.yOff,P.pos.z+Math.cos(a)*ud.dist);
        gm.lookAt(camera.position);
        gm.rotation.z=tilt+ud.offA*0.22;
        gm.material.color.copy(isSunRay?sun.color:_rayMoonCol);
        gm.material.opacity=Math.min(0.48,ud.baseOp*rayStrength*(0.72+0.28*Math.sin(t*ud.shimmer+gi*1.7)));
      }
    }
  }
}
var shadowExtent=62;
function updateShadowCascade(){
  /* tiered cascade extent: tight near cascade for crisp contact
     shadows on foot/horseback, wider far cascade when driving fast,
     zoomed out or skydiving */
  var target=34;
  if(skydiving)target=150;
  else if(driving)target=62+clamp(P.speedNow,0,36)*0.9;
  else if(riding)target=46;
  if(typeof camDist!=='undefined')target=Math.max(target,camDist*3.2);
  target*=renderTier.shadowScale;
  if(Math.abs(target-shadowExtent)>3){
    shadowExtent=lerp(shadowExtent,target,0.35);
    var c=sun.shadow.camera;
    c.left=-shadowExtent;c.right=shadowExtent;
    c.top=shadowExtent;c.bottom=-shadowExtent;
    c.far=Math.max(320,210+shadowExtent*1.8);
    c.updateProjectionMatrix();
  }
  /* texel snapping: quantize the shadow target so edges don't shimmer */
  var texel=(shadowExtent*2)/Math.max(512,sun.shadow.mapSize.x);
  sun.target.position.x=Math.round(P.pos.x/texel)*texel;
  sun.target.position.z=Math.round(P.pos.z/texel)*texel;
  sun.target.position.y=P.pos.y;
}

/* ---------- post-processing: bloom (desktop only) ---------- */
var composer=null,bloomPass=null,gradePass=null,useBloom=IS_DESKTOP,motionBlurOn=false,blurAmt=0;
try{
  /* Mobile/APK renders directly to the default MSAA framebuffer so
     native hardware antialiasing stays crisp AND we skip 7 full-screen
     HalfFloat HDR/bloom passes per frame on Adreno/Mali GPUs. */
  if(IS_DESKTOP&&!SOFTWARE_GL&&THREE.EffectComposer&&THREE.RenderPass&&THREE.UnrealBloomPass&&THREE.OutputPass){
    composer=new THREE.EffectComposer(renderer,new THREE.WebGLRenderTarget(innerWidth,innerHeight,
      {samples:2,type:THREE.HalfFloatType}));
    composer.addPass(new THREE.RenderPass(scene,camera));
    /* bloom is a soft glow: half resolution on every tier */
    bloomPass=new THREE.UnrealBloomPass(
      new THREE.Vector2(Math.ceil(innerWidth/2),
        Math.ceil(innerHeight/2)),0.03,0.3,1.05);
    composer.addPass(bloomPass);
    if(THREE.ShaderPass){
      gradePass=new THREE.ShaderPass({
        uniforms:{tDiffuse:{value:null},uBlur:{value:0},uGrain:{value:0},uTime:{value:0},uDesat:{value:0},uGolden:{value:0},uTexel:{value:new THREE.Vector2(1/innerWidth,1/innerHeight)}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:'uniform sampler2D tDiffuse;uniform float uBlur;uniform float uGrain;uniform float uTime;uniform float uDesat;uniform float uGolden;uniform vec2 uTexel;varying vec2 vUv;'+
          'void main(){vec2 d=vUv-vec2(0.5);float edge=smoothstep(0.08,0.72,length(d));'+
          'vec4 c=texture2D(tDiffuse,vUv);'+
          'if(uBlur>0.0004){vec2 dir=d*uBlur*edge;vec4 acc=c;'+
          'for(int i=1;i<=5;i++){acc+=texture2D(tDiffuse,vUv-dir*float(i)*0.55);}'+
          'c=acc/6.0;}'+
          'vec3 soft=(texture2D(tDiffuse,vUv+vec2(uTexel.x,0.0)).rgb+texture2D(tDiffuse,vUv-vec2(uTexel.x,0.0)).rgb'+
          '+texture2D(tDiffuse,vUv+vec2(0.0,uTexel.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.0,uTexel.y)).rgb)*0.25;'+
          'c.rgb+=(c.rgb-soft)*0.3;'+
          'float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722));'+
          /* car mode: soft overcast muted grade (uDesat 0..1) */
          'c.rgb=mix(vec3(l),c.rgb,mix(1.03,0.85,uDesat));'+
          'c.rgb=mix(c.rgb,c.rgb*vec3(1.02,1.0,0.96),uDesat*0.7);'+
          'c.rgb=(c.rgb-0.18)*1.03+0.18;'+
          /* teal-orange split tone, strongest at golden hour:
             teal shadows, warm highlights, lifted blacks */
          'float gAmt=0.5*uGolden;' /* teal shadows only at golden hour, never a daytime blue tint on land */+
          'c.rgb+=vec3(0.045,0.016,-0.03)*smoothstep(0.4,1.3,l)*gAmt;'+
          'c.rgb+=vec3(0.008,0.002,-0.006)*(1.0-smoothstep(0.0,0.38,l))*gAmt;'+
          'c.rgb=c.rgb*0.995+vec3(0.003,0.002,0.001);'+
          'c.rgb*=1.0-0.13*smoothstep(0.45,0.95,length(d));'+
          'float gr=fract(sin(dot(vUv*vec2(1234.5,987.6)+uTime*60.0,vec2(12.9898,78.233)))*43758.5453);'+
          'if(uGrain>0.0)c.rgb+=(gr-0.5)*uGrain;'+
          'gl_FragColor=c;}'
      });
      if(!IS_DESKTOP)gradePass.uniforms.uGrain.value=0;
      composer.addPass(gradePass);
    }
    composer.addPass(new THREE.OutputPass());
  }
}catch(e){composer=null;}

/* ---------- particles ---------- */
var PMAX=700,pGeo=new THREE.BufferGeometry();
var pPos=new Float32Array(PMAX*3),pVel=new Float32Array(PMAX*3),pLife=new Float32Array(PMAX);
for(var pi=0;pi<PMAX;pi++){pPos[pi*3+1]=-100;}
pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));
var points=new THREE.Points(pGeo,new THREE.PointsMaterial({
  map:texPuff,color:0xd8c49a,size:IS_DESKTOP?0.32:0.26,transparent:true,
  opacity:IS_DESKTOP?0.34:0.20,depthWrite:false}));
points.frustumCulled=false;scene.add(points);
var pCursor=0,pActive=0;
points.visible=false;
function spawnBurst(x,y,z,n,spread,up,color){
  if(color)points.material.color.set(color);
  for(var i=0;i<n;i++){
    var k=pCursor;pCursor=(pCursor+1)%PMAX;
    if(pLife[k]<=0)pActive++;
    pPos[k*3]=x+rr(-0.15,0.15);pPos[k*3+1]=y;pPos[k*3+2]=z+rr(-0.15,0.15);
    pVel[k*3]=rr(-spread,spread);pVel[k*3+1]=rr(up*0.4,up);pVel[k*3+2]=rr(-spread,spread);
    pLife[k]=rr(0.4,0.95);
  }
  points.visible=pActive>0;
}
function updateParticles(dt){
  if(!pActive){points.visible=false;return;}
  var alive=0;
  for(var k=0;k<PMAX;k++){
    if(pLife[k]<=0)continue;
    pLife[k]-=dt;
    pVel[k*3+1]-=2.6*dt;
    pPos[k*3]+=pVel[k*3]*dt;pPos[k*3+1]+=pVel[k*3+1]*dt;pPos[k*3+2]+=pVel[k*3+2]*dt;
    if(pLife[k]<=0)pPos[k*3+1]=-100;
    else alive++;
  }
  pActive=alive;
  points.visible=alive>0;
  pGeo.attributes.position.needsUpdate=true;
}
/* ---------- car water-spray & wake particles ---------- */
var WMAX=IS_DESKTOP?180:110,wsGeo=new THREE.BufferGeometry();
var wsPos=new Float32Array(WMAX*3),wsVel=new Float32Array(WMAX*3),wsLife=new Float32Array(WMAX);
for(var wsi=0;wsi<WMAX;wsi++)wsPos[wsi*3+1]=-100;
wsGeo.setAttribute('position',new THREE.BufferAttribute(wsPos,3));
var wsPoints=new THREE.Points(wsGeo,new THREE.PointsMaterial({
  map:texPuff,color:0xe8f6ff,size:0.72,transparent:true,opacity:0.72,
  depthWrite:false,blending:THREE.NormalBlending}));
wsPoints.frustumCulled=false;wsPoints.visible=false;scene.add(wsPoints);
var wsCursor=0,wsActive=0;
function spawnCarWaterSpray(cx,cy,cz,ry,speed,deepWater){
  var sp=Math.abs(speed);
  if(sp<1.2)return;
  var cSin=Math.sin(ry),cCos=Math.cos(ry);
  /* emit twin rooster-tails from rear wheels + bow splash from front wheels */
  var wheels=[[-0.9,-1.55,1.0],[0.9,-1.55,1.0]];
  if(deepWater)wheels.push([-0.88,1.52,0.8],[0.88,1.52,0.8]);
  var count=deepWater?2:1;
  for(var wi=0;wi<wheels.length;wi++){
    var lx=wheels[wi][0],lz=wheels[wi][1],side=lx<0?-1:1,mul=wheels[wi][2];
    var wx=cx+lx*cCos+lz*cSin,wz=cz-lx*cSin+lz*cCos;
    for(var n=0;n<count;n++){
      var k=wsCursor;wsCursor=(wsCursor+1)%WMAX;
      if(wsLife[k]<=0)wsActive++;
      wsPos[k*3]=wx+rr(-0.22,0.22);
      wsPos[k*3+1]=cy+0.18+rr(0,0.16);
      wsPos[k*3+2]=wz+rr(-0.22,0.22);
      var out=(deepWater?2.6:1.35)*clamp(sp/14,0.4,1.6)*mul;
      var back=-clamp(sp*0.26,0.8,4.6);
      wsVel[k*3]=cCos*side*out+cSin*back+rr(-0.6,0.6);
      wsVel[k*3+1]=(deepWater?rr(2.1,4.8):rr(0.9,2.2))*clamp(sp/15,0.45,1.5)*mul;
      wsVel[k*3+2]=-cSin*side*out+cCos*back+rr(-0.6,0.6);
      wsLife[k]=deepWater?rr(0.45,0.92):rr(0.28,0.58);
    }
  }
  wsPoints.visible=true;
}
function updateCarWaterSpray(dt){
  if(!wsActive){wsPoints.visible=false;return;}
  var alive=0;
  for(var k=0;k<WMAX;k++){
    if(wsLife[k]<=0)continue;
    wsLife[k]-=dt;
    wsVel[k*3+1]-=7.8*dt;
    wsPos[k*3]+=wsVel[k*3]*dt;
    wsPos[k*3+1]+=wsVel[k*3+1]*dt;
    wsPos[k*3+2]+=wsVel[k*3+2]*dt;
    if(wsLife[k]<=0)wsPos[k*3+1]=-100;
    else alive++;
  }
  wsActive=alive;
  wsPoints.visible=alive>0;
  wsGeo.attributes.position.needsUpdate=true;
}

/* ---------- audio (synthesized) ---------- */
var AC=null,masterGain=null,soundOn=true,windGain=null;
function initAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.init();return;}
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    masterGain=AC.createGain();masterGain.gain.value=0.85;masterGain.connect(AC.destination);
    var len=AC.sampleRate*2,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
    var last=0;
    for(var i=0;i<len;i++){var w=Math.random()*2-1;last=(last+0.02*w)/1.02;d[i]=last*3.2;}
    var src=AC.createBufferSource();src.buffer=buf;src.loop=true;
    var filt=AC.createBiquadFilter();filt.type='lowpass';filt.frequency.value=520;
    windGain=AC.createGain();windGain.gain.value=0.16;
    src.connect(filt);filt.connect(windGain);windGain.connect(masterGain);src.start();
    window.__noiseBuf=buf;
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.init();
  }catch(e){AC=null;}
}
function noiseBurst(dur,freq,gain){
  if(!AC||!soundOn)return;
  var src=AC.createBufferSource();src.buffer=window.__noiseBuf;
  src.playbackRate.value=rr(0.8,1.25);
  var f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=0.9;
  var g=AC.createGain();g.gain.setValueAtTime(gain,AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+dur);
  src.connect(f);f.connect(g);g.connect(masterGain);src.start();src.stop(AC.currentTime+dur+0.05);
}
function tone(freq,dur,gain,type,when){
  if(!AC||!soundOn)return;
  var o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+(when||0);
  o.type=type||'sine';o.frequency.setValueAtTime(freq,t);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+0.02);
  g.gain.exponentialRampToValueAtTime(0.0008,t+dur);
  o.connect(g);g.connect(masterGain);o.start(t);o.stop(t+dur+0.05);
}
function chirp(){
  if(!AC||!soundOn)return;
  var base=rr(2400,3800);
  for(var i=0;i<3;i++){
    (function(i){
      var o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+i*0.16;
      o.type='sine';o.frequency.setValueAtTime(base,t);
      o.frequency.exponentialRampToValueAtTime(base*rr(1.15,1.4),t+0.07);
      o.frequency.exponentialRampToValueAtTime(base*0.9,t+0.12);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.028,t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0008,t+0.13);
      o.connect(g);g.connect(masterGain);o.start(t);o.stop(t+0.16);
    })(i);
  }
}



/* ---------- adaptive music state machine ----------
   Browser-native synthesized loops (NOT ACE-Step output; see
   assets/AUDIO.md for the ACE-Step prompts/specs to generate
   replacement stems later). Seven states crossfade through
   per-state gain buses: menu, frontier, city, car, sky, combat,
   boss, plus a victory sting/state. A lookahead scheduler writes
   short pad/pluck/bass/percussion notes only for the active state
   and any state still fading out, so idle states cost nothing. */
var AETHERIA_AUDIO=(function(){
  var STATES={
    menu:{tempo:72,root:196.00,mode:[0,3,7,10],wave:'sine',density:0.34,level:0.34,bright:900},
    frontier:{tempo:84,root:220.00,mode:[0,2,4,7,9],wave:'triangle',density:0.46,level:0.38,bright:1500},
    city:{tempo:104,root:174.61,mode:[0,3,5,7,10],wave:'sawtooth',density:0.62,level:0.30,bright:2600},
    car:{tempo:122,root:164.81,mode:[0,3,5,7,10],wave:'sawtooth',density:0.72,level:0.32,bright:2200},
    sky:{tempo:76,root:246.94,mode:[0,2,4,7,11],wave:'sine',density:0.38,level:0.34,bright:1800},
    combat:{tempo:132,root:146.83,mode:[0,1,5,7,8],wave:'square',density:0.78,level:0.30,bright:1900},
    boss:{tempo:116,root:130.81,mode:[0,1,4,6,10],wave:'sawtooth',density:0.84,level:0.36,bright:1700},
    victory:{tempo:96,root:261.63,mode:[0,4,7,11],wave:'triangle',density:0.5,level:0.36,bright:2400}
  };
  var PROGRESSION=[0,0,-4,-2,0,0,3,-2];
  var buses={},musicGain=null,state='menu',previous=null,fadeUntil=0;
  var step=0,nextTime=0,timer=null,volume=0.85,muted=false,manualUntil=0;
  var stats={transitions:0,notes:0,state:'menu',started:false};
  function ensure(){
    if(!AC||musicGain)return !!musicGain;
    musicGain=AC.createGain();musicGain.gain.value=0.9;
    musicGain.connect(masterGain);
    Object.keys(STATES).forEach(function(name){
      var g=AC.createGain();g.gain.value=0;g.connect(musicGain);
      buses[name]=g;
    });
    if(buses[state])buses[state].gain.value=STATES[state].level;
    nextTime=AC.currentTime+0.08;step=0;stats.started=true;
    if(!timer)timer=setInterval(schedule,180);
    return true;
  }
  function freq(root,semi){return root*Math.pow(2,semi/12);}
  function note(name,f,dur,gain,wave,when,bright){
    if(!AC||!buses[name])return;
    var o=AC.createOscillator(),g=AC.createGain(),fl=AC.createBiquadFilter();
    o.type=wave||STATES[name].wave;o.frequency.setValueAtTime(f,when);
    fl.type='lowpass';fl.frequency.value=bright||STATES[name].bright;
    g.gain.setValueAtTime(0,when);
    g.gain.linearRampToValueAtTime(gain,when+0.025);
    g.gain.exponentialRampToValueAtTime(0.0007,when+dur);
    o.connect(fl);fl.connect(g);g.connect(buses[name]);
    o.start(when);o.stop(when+dur+0.05);stats.notes++;
  }
  function drum(name,when,gain,high){
    if(!AC||!window.__noiseBuf||!buses[name])return;
    var src=AC.createBufferSource();src.buffer=window.__noiseBuf;
    src.playbackRate.value=high?1.7:0.72;
    var f=AC.createBiquadFilter();f.type=high?'highpass':'lowpass';
    f.frequency.value=high?5200:260;
    var g=AC.createGain();g.gain.setValueAtTime(gain,when);
    g.gain.exponentialRampToValueAtTime(0.001,when+(high?0.05:0.16));
    src.connect(f);f.connect(g);g.connect(buses[name]);
    src.start(when);src.stop(when+0.2);stats.notes++;
  }
  function scheduleState(name,at,stepIndex){
    var cfg=STATES[name];if(!cfg)return;
    var bar=Math.floor(stepIndex/16),beat=stepIndex%16;
    var chord=PROGRESSION[bar%PROGRESSION.length];
    var scale=cfg.mode;
    if(beat===0){
      [0,2,4].forEach(function(idx){
        var semi=chord+scale[idx%scale.length]+(idx===4?12:0);
        note(name,freq(cfg.root,semi),60/cfg.tempo*3.7,0.035,
          name==='city'||name==='car'?'triangle':cfg.wave,at,cfg.bright*0.55);
      });
      note(name,freq(cfg.root/2,chord),60/cfg.tempo*1.8,0.075,'sine',at,520);
    }
    if(beat===8)note(name,freq(cfg.root/2,chord+7),60/cfg.tempo*1.4,
      0.055,'triangle',at,650);
    var melodic=(name==='city'||name==='car'||name==='combat'||name==='boss')
      ?beat%2===0:beat%4===2;
    var pseudo=Math.abs(Math.sin((stepIndex+1)*12.9898+cfg.root)*43758.5453)%1;
    if(melodic&&pseudo<cfg.density){
      var idx=Math.floor(pseudo*997)%scale.length;
      var oct=(name==='sky'||name==='menu')?12:(pseudo>0.78?12:0);
      note(name,freq(cfg.root,chord+scale[idx]+oct),60/cfg.tempo*0.72,
        name==='combat'||name==='boss'?0.035:0.045,cfg.wave,at,cfg.bright);
    }
    if(name==='car'||name==='combat'||name==='boss'||name==='city'){
      if(beat%4===0)drum(name,at,name==='boss'?0.11:0.075,false);
      if(beat===4||beat===12)drum(name,at,0.045,true);
      if((name==='car'||name==='boss')&&beat%2===1)drum(name,at,0.018,true);
    }
  }
  function schedule(){
    if(!AC||!musicGain||muted)return;
    if(AC.state==='suspended')return;
    var horizon=AC.currentTime+0.55;
    if(nextTime<AC.currentTime-0.1)nextTime=AC.currentTime+0.05;
    while(nextTime<horizon){
      scheduleState(state,nextTime,step);
      if(previous&&AC.currentTime<fadeUntil&&previous!==state)
        scheduleState(previous,nextTime,step);
      var tempo=STATES[state].tempo;
      nextTime+=60/tempo/4;step=(step+1)%128;
    }
  }
  function setState(name,opts){
    if(!STATES[name])return state;
    opts=opts||{};
    if(opts.manual)manualUntil=Date.now()+(opts.holdMs||5000);
    if(name===state&&ensure())return state;
    previous=state;state=name;stats.state=name;stats.transitions++;
    if(!ensure())return state;
    var now=AC.currentTime,fade=opts.fade==null?1.35:opts.fade;
    fadeUntil=now+fade;
    Object.keys(buses).forEach(function(key){
      var g=buses[key].gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value,now);
      g.linearRampToValueAtTime(key===state?STATES[key].level:0,now+fade);
    });
    /* restart the pattern cleanly in the new tempo */
    step=0;nextTime=Math.max(nextTime,now+0.06);
    return state;
  }
  function sting(kind){
    if(!ensure()||muted)return;
    var base=kind==='boss'?196:261.63;
    [0,4,7,12].forEach(function(semi,i){
      note('victory',freq(base,semi),0.85,0.075,'triangle',
        AC.currentTime+i*0.14,2800);
    });
    setState('victory',{manual:true,holdMs:4200,fade:0.45});
  }
  function derive(){
    if(typeof started==='undefined'||!started)return 'menu';
    if(typeof skydiving!=='undefined'&&skydiving)return 'sky';
    if(typeof gameMode!=='undefined'&&gameMode==='car')return 'car';
    if(typeof driving!=='undefined'&&driving)return 'car';
    if(typeof boss!=='undefined'&&boss.state!=='sleep'&&!boss.defeated)
      return 'boss';
    if(typeof combat!=='undefined'&&combat.drawn&&
       typeof bossDist==='function'&&bossDist()<58)return 'combat';
    if(typeof activeChar!=='undefined'&&activeChar==='city')return 'city';
    if(typeof P!=='undefined'){
      if(Math.hypot(P.pos.x-145,P.pos.z-95)<92)return 'city';
      if(typeof districtAt==='function'){
        var da=districtAt(P.pos.x,P.pos.z);
        if(da.d&&da.d.type==='city'&&da.w>0.35)return 'city';
      }
    }
    return 'frontier';
  }
  var lastDerive=0;
  function update(){
    if(!AC)return;
    ensure();
    var now=Date.now();
    if(now-lastDerive<450)return;
    lastDerive=now;
    if(now<manualUntil)return;
    setState(derive());
  }
  function setVolume(v){
    volume=clamp(+v||0,0,1);
    if(masterGain)masterGain.gain.value=muted?0:volume;
    return volume;
  }
  function setMuted(on){
    muted=!!on;soundOn=!muted;
    if(masterGain)masterGain.gain.value=muted?0:volume;
    return muted;
  }
  return{
    states:Object.keys(STATES),stats:stats,
    init:function(){ensure();return state;},
    setState:setState,getState:function(){return state;},
    derive:derive,update:update,sting:sting,
    setVolume:setVolume,getVolume:function(){return volume;},
    setMuted:setMuted,isMuted:function(){return muted;}
  };
})();
window.AETHERIA_AUDIO=AETHERIA_AUDIO;
