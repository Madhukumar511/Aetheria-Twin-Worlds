// assets/js/atmosphere.js : classic script, shared globals, no addons.
// Phone target: 60 fps.
// HDR scene (+depth, desktop MSAA) -> AO + height fog + shafts -> bloom -> grade + ACES.
var atmoComposer=null, atmoFogPass=null, atmoBloomPass=null, atmoGradePass=null, atmoAOPass=null,
    atmoTier='med', atmoFailed=false;
var atmoS={ready:false,level:0,ema:16.7,slow:0,fast:0,wait:15,since:99,sunI:0,hemiI:0,ambI:0,envI:0,expo:0,w:0,h:0,base:0,baseMin:1e9,probe:0,hasBase:false};
var atmoRT=null, atmoFogRT=null, atmoMips=[], atmoU=null, atmoQuad=null, atmoCam=null, atmoQScene=null,
    atmoDownMat=null, atmoUpMat=null, atmoV2=null, atmoV3=null, atmoFwd=null, atmoColA=null, atmoColB=null;

var atmoVS='varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';

// Fog math. h = height above fog base; density(h)=d0 for h<=0, d0*exp(-k*h) above.
// F(h)=integral of density/d0 : h below, (1-exp(-k*h))/k above (continuous at 0).
// Height is linear along a ray, so optical depth = d0 * dist * (F(h1)-F(h0))/(h1-h0).
// Exact for camera above, inside or below the layer. Flat rays use the midpoint density.
var atmoFogFS=`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor,tDepth;
uniform mat4 uProj,uInvProj,uCamWorld;
uniform vec3 uFogColor,uSunColor,uSunDir;
uniform vec2 uSunUv;
uniform float uDensity,uFogBase,uFalloff,uMaxFog,uScatter,uCloud,uTime,uFogNear,uFogFar,uSkyDist,uAO,uShaft;
vec3 viewAt(vec2 uv){
  vec4 p=uInvProj*vec4(vec3(uv,texture2D(tDepth,uv).x)*2.-1.,1.);
  return p.xyz/p.w;
}
float F(float h){return h<=0.?h:(1.-exp(-uFalloff*h))/uFalloff;}
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
  vec3 col=texture2D(tColor,vUv).rgb;
  float depth=texture2D(tDepth,vUv).x;
  vec3 vp=viewAt(vUv);
  vec3 ray=mat3(uCamWorld)*vp;
  float dist=length(ray);
  vec3 dir=ray/dist;
  bool isSky=depth>=.99999||dist>uSkyDist;

  // Contact AO. Fixed spiral, no random jitter, so no grain.
  if(uAO>0.&&!isSky&&dist<70.){
    vec3 n=normalize(cross(dFdx(vp),dFdy(vp)));
    vec2 rad=min(.6*vec2(uProj[0][0],uProj[1][1])/max(-vp.z,.5),vec2(.08));
    float occ=0.;
    for(int i=0;i<6;i++){
      float a=float(i)*2.39996,r=(float(i)+.5)/6.;
      vec3 v=viewAt(vUv+vec2(cos(a),sin(a))*rad*r)-vp;
      float l=length(v);
      occ+=max(dot(n,v)/(l+1e-4)-.15,0.)*(1.-smoothstep(.6,1.2,l));
    }
    col*=1.-clamp(occ*.3,0.,.5)*uAO*(1.-smoothstep(45.,70.,dist));
  }

  // drifting cloud shadows, fixed in world space
  if(!isSky&&uCloud>0.){
    vec3 wp=uCamWorld[3].xyz+ray;
    vec2 q=(wp.xz-uSunDir.xz/max(uSunDir.y,.25)*wp.y)*.006+uTime*vec2(.012,.005);
    float sh=smoothstep(.45,.72,vn(q)*.67+vn(q*2.7)*.33);
    col*=mix(vec3(1.),vec3(.6,.65,.76),sh*uCloud);
  }
  float c=dot(dir,uSunDir);
  float phase=pow(.16/max(1.36-1.2*c,.01),1.5); // Henyey-Greenstein g=.6, peak 1
  vec3 fogCol=uFogColor*mix(vec3(.82,.93,1.14),vec3(1.),max(c,0.))+uSunColor*phase*uScatter;

  // Light shafts: share of open sky between this pixel and the sun
  if(uShaft>0.){
    vec2 stp=(uSunUv-vUv)/10.;
    float vis=0.;
    for(int i=1;i<=8;i++){
      vec2 q=clamp(vUv+stp*float(i),0.,1.);
      vis+=step(.99999,texture2D(tDepth,q).x);
    }
    float cone=pow(max(c,0.),5.);
    fogCol+=uSunColor*(vis*.125)*cone*uShaft;
    col+=uSunColor*(vis*.125)*cone*uShaft*.08*smoothstep(8.,60.,dist);
  }

  float f;
  if(isSky){
    f=uMaxFog*.75*pow(1.-clamp(dir.y,0.,1.),6.); // horizon haze only
  }else{
    // aerial perspective: distant ridges separate into blue layers
    col=mix(col,uFogColor*vec3(.72,.88,1.18),(1.-exp(-dist*.0016))*.3);
    float h0=uCamWorld[3].y-uFogBase;
    float h1=h0+ray.y;
    float avg=abs(h1-h0)<.05 ? exp(-uFalloff*max(.5*(h0+h1),0.))
                             : (F(h1)-F(h0))/(h1-h0);
    float path=dist*smoothstep(8.,30.,dist);
    f=min(1.-exp(-uDensity*avg*path),uMaxFog);
    // keeps the old far fog's job of hiding pop-in
    f=max(f,.92*smoothstep(uFogFar*.6,uFogFar,dist));
  }
  gl_FragColor=vec4(mix(col,fogCol,f),1.);
}`;

// 4-tap downsample; first level is thresholded and luma-weighted to stop fireflies
var atmoDownFS=`
varying vec2 vUv;uniform sampler2D tSrc;uniform vec2 uTexel;uniform float uThresh;
void main(){
  vec3 sum=vec3(0.);float ws=0.;
  for(int i=0;i<4;i++){
    vec2 o=vec2(i==0||i==2?-1.:1.,i<2?-1.:1.);
    vec3 c=min(max(texture2D(tSrc,vUv+o*uTexel).rgb,0.),vec3(20.));
    float l=max(c.r,max(c.g,c.b)),w=1.;
    if(uThresh>0.){c*=smoothstep(uThresh-.2,uThresh+.5,l);w=1./(1.+l);}
    sum+=c*w;ws+=w;
  }
  gl_FragColor=vec4(sum/ws,1.);
}`;
var atmoUpFS=`
varying vec2 vUv;uniform sampler2D tSrc;uniform vec2 uTexel;
void main(){
  vec3 s=vec3(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    float w=(x==0?2.:1.)*(y==0?2.:1.);
    s+=texture2D(tSrc,vUv+vec2(x,y)*uTexel).rgb*w;
  }
  gl_FragColor=vec4(s/16.*.7,1.);
}`;
var atmoFinalFS=`
varying vec2 vUv;uniform sampler2D tSrc,tBloom;uniform vec2 uTexel;uniform float uBloom,uAA;
void main(){
  vec3 c=texture2D(tSrc,vUv).rgb;
  vec3 n=(texture2D(tSrc,vUv+vec2(uTexel.x,0.)).rgb+texture2D(tSrc,vUv-vec2(uTexel.x,0.)).rgb
         +texture2D(tSrc,vUv+vec2(0.,uTexel.y)).rgb+texture2D(tSrc,vUv-vec2(0.,uTexel.y)).rgb)*.25;
  vec3 W=vec3(.2126,.7152,.0722);
  float a=dot(c,W),b=dot(n,W),edge=abs(a-b)/(a+b+.05);
  c=uAA>0.?mix(c,n,smoothstep(.08,.3,edge)*.75):max(c+(c-n)*.05,0.);
  c+=texture2D(tBloom,vUv).rgb*uBloom;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c*=mix(vec3(.97,1.01,1.03),vec3(1.035,1.,.955),smoothstep(.08,.8,l)); // teal shadow, warm light
  c=max(mix(vec3(l),c,1.06),0.);
  c=.18*pow(c/.18,vec3(1.09))+vec3(.0015,.0022,.0045);
  vec2 d=vUv-.5;
  c*=1.-.18*smoothstep(.15,.5,dot(d,d));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function atmoMat(fs,u,extra){
  return new THREE.ShaderMaterial(Object.assign({vertexShader:atmoVS,fragmentShader:fs,uniforms:u,
    depthTest:false,depthWrite:false},extra||{}));
}
function atmoTarget(depth){
  var rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,depthBuffer:depth});
  if(depth){rt.depthTexture=new THREE.DepthTexture(4,4);rt.depthTexture.type=THREE.UnsignedIntType;}
  return rt;
}
function atmoDraw(mat,target){atmoQuad.material=mat;renderer.setRenderTarget(target);renderer.render(atmoQScene,atmoCam);}
function atmoFail(e){
  if(!atmoFailed)console.warn('[atmosphere] disabled, direct render:',e);
  atmoFailed=true;renderer.setRenderTarget(null);renderer.autoClear=true;
}

function atmoInit(){
  if(atmoS.ready||atmoFailed)return;
  atmoS.ready=true;
  var oldHook=renderer.debug.onShaderError, broken=false;
  try{
    if(typeof SOFTWARE_GL!=='undefined'&&SOFTWARE_GL)throw new Error('software GL');
    atmoV2=new THREE.Vector2();atmoV3=new THREE.Vector3();atmoFwd=new THREE.Vector3();
    atmoColA=new THREE.Color();atmoColB=new THREE.Color();
    atmoRT=atmoTarget(true);atmoFogRT=atmoTarget(false);
    for(var i=0;i<4;i++)atmoMips.push(atmoTarget(false));
    var g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    atmoCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);atmoQScene=new THREE.Scene();
    atmoQuad=new THREE.Mesh(g);atmoQuad.frustumCulled=false;atmoQScene.add(atmoQuad);
    var v=function(x){return{value:x};};
    atmoU={tColor:v(atmoRT.texture),tDepth:v(atmoRT.depthTexture),
      uProj:v(camera.projectionMatrix),uInvProj:v(camera.projectionMatrixInverse),uCamWorld:v(camera.matrixWorld),
      uFogColor:v(new THREE.Color()),uSunColor:v(new THREE.Color()),uSunDir:v(new THREE.Vector3(0,1,0)),
      uSunUv:v(new THREE.Vector2()),uDensity:v(.0012),uFogBase:v(0),uFalloff:v(.05),uMaxFog:v(.55),
      uScatter:v(.15),uCloud:v(0),uTime:v(0),uFogNear:v(210),uFogFar:v(1220),uSkyDist:v(1e9),uAO:v(0),uShaft:v(0)};
    if(typeof sky!=='undefined'&&sky&&sky.geometry){
      sky.geometry.computeBoundingSphere();
      atmoU.uSkyDist.value=sky.geometry.boundingSphere.radius*sky.scale.x*.9;
    }
    atmoFogPass=atmoAOPass=atmoMat(atmoFogFS,atmoU);
    atmoDownMat=atmoMat(atmoDownFS,{tSrc:v(null),uTexel:v(new THREE.Vector2()),uThresh:v(0)});
    atmoUpMat=atmoBloomPass=atmoMat(atmoUpFS,{tSrc:v(null),uTexel:v(new THREE.Vector2())},
      {blending:THREE.AdditiveBlending,transparent:true});
    atmoGradePass=atmoMat(atmoFinalFS,{tSrc:v(atmoFogRT.texture),tBloom:v(atmoMips[0].texture),
      uTexel:v(new THREE.Vector2()),uBloom:v(.3),uAA:v(0)});
    atmoComposer={render:atmoFrame};
    atmoSetQuality(atmoS.q); // keeps a setting applied before init
    // Shader errors do not throw in three.js, so catch them here.
    renderer.debug.onShaderError=function(){broken=true;};
    atmoUpdate(0,0);
    atmoFrame(); // warms every program, including scene materials in their render-target variant
    if(broken)throw new Error('shader compile failed');
  }catch(e){atmoFail(e);}
  finally{renderer.debug.onShaderError=oldHook;}
}

var atmoScalePhone=[.85,.75,.75,.7,.6], atmoScaleDesk=[1,1,.9,.85,.75];
function atmoPhone(){return typeof IS_PHONE!=='undefined'&&IS_PHONE;}

function atmoResize(){
  if(!atmoRT||atmoFailed)return;
  var s=(atmoPhone()?atmoScalePhone:atmoScaleDesk)[atmoS.level];
  renderer.getDrawingBufferSize(atmoV2);
  var w=Math.max(4,Math.round(atmoV2.x*s)),h=Math.max(4,Math.round(atmoV2.y*s));
  if(w===atmoS.w&&h===atmoS.h)return;
  atmoS.w=w;atmoS.h=h;
  atmoRT.setSize(w,h);atmoFogRT.setSize(w,h);
  for(var i=0;i<4;i++)atmoMips[i].setSize(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1)));
  atmoGradePass.uniforms.uTexel.value.set(1/w,1/h);
}

function atmoSetQuality(q){
  atmoS.q=q;q=String(q).toLowerCase();
  atmoTier=q==='low'?'low':(q==='high'||q==='ultra')?'high':
    (q==='med'||q==='medium')?'med':(typeof IS_DESKTOP!=='undefined'&&IS_DESKTOP?'high':'med');
  atmoS.level=0;atmoS.slow=atmoS.fast=0;
  if(atmoPhone()&&renderer.getPixelRatio()>1.5)renderer.setPixelRatio(1.5);
  if(!atmoRT)return;
  atmoGradePass.uniforms.uAA.value=atmoPhone()?1:0;
  var n=atmoTier==='low'?0:(typeof IS_DESKTOP!=='undefined'&&IS_DESKTOP?4:0);
  if(atmoRT.samples!==n){atmoRT.samples=n;atmoRT.dispose();}
  atmoS.w=0;atmoResize();
}

// 60 fps = 16.7ms. Vsync hides headroom, so step up slowly and back off if it fails.
function atmoGovern(dt){
  if(!(dt>0&&dt<.2)||typeof started==='undefined'||!started)return;
  atmoS.since+=dt;
  atmoS.ema+=(dt*1000-atmoS.ema)*.05;
  atmoS.slow=atmoS.ema>18?atmoS.slow+dt:0;
  atmoS.fast=atmoS.ema<17.2?atmoS.fast+dt:0;
  if(atmoS.slow>1.5&&atmoS.level<4){
    if(atmoS.since<8)atmoS.wait=Math.min(240,atmoS.wait*2);
    atmoS.level++;atmoS.slow=0;atmoResize();
  }
  if(atmoS.fast>atmoS.wait&&atmoS.level>0){atmoS.level--;atmoS.fast=0;atmoS.since=0;atmoResize();}
}

// one terrain probe per frame; fog settles on the lowest ground within 90m
function atmoProbe(dt){
  if(typeof heightAt!=='function'||typeof P==='undefined')return;
  var a=atmoS.probe*2.39996,r=90*Math.sqrt((atmoS.probe+.5)/24);
  atmoS.baseMin=Math.min(atmoS.baseMin,heightAt(P.pos.x+Math.cos(a)*r,P.pos.z+Math.sin(a)*r));
  if(++atmoS.probe<24)return;
  if(!atmoS.hasBase){atmoS.base=atmoS.baseMin;atmoS.hasBase=true;}
  atmoS.target=atmoS.baseMin;atmoS.probe=0;atmoS.baseMin=1e9;
}

var atmoP={d:0,k:0,m:0,s:0};
function atmoMix(w,d,k,m,s){var p=atmoP;w=Math.max(0,Math.min(1,w));
  p.d+=(d-p.d)*w;p.k+=(k-p.k)*w;p.m+=(m-p.m)*w;p.s+=(s-p.s)*w;}

function atmoUpdate(dt,t){
  if(!atmoS.ready){atmoInit();return;}
  if(atmoFailed)return;
  try{
    atmoGovern(dt);atmoProbe(dt);
    if(atmoS.target!==undefined)atmoS.base+=(atmoS.target-atmoS.base)*Math.min(1,dt*.3);
    var day=typeof dayFactor==='number'?dayFactor:1;
    var gold=typeof goldenFactor==='number'?goldenFactor:0;
    var hr=typeof timeHours==='number'?timeHours:12;
    var dawn=Math.max(0,1-Math.abs(hr-6.4)/1.8), night=1-Math.max(0,Math.min(1,day));
    var wet=0;
    if(typeof weatherState!=='undefined'){
      wet=weatherState.wetness||0;
      if(weatherState.active&&/rain|storm/i.test(weatherState.mode))wet=1;
    }
    var p=atmoP;p.d=.0012;p.k=.05;p.m=.55;p.s=.15;
    atmoMix(gold,.0035,.04,.6,.9);
    atmoMix(night,.0022,.06,.5,.18);
    atmoMix(dawn,.011,.11,.82,.7);
    atmoMix(wet,.006,.015,.8,.08);
    var u=atmoU;
    u.uDensity.value=p.d;u.uFalloff.value=p.k;u.uMaxFog.value=p.m;u.uScatter.value=p.s;
    u.uFogBase.value=atmoS.base+2;
    if(scene.fog){u.uFogColor.value.copy(scene.fog.color);u.uFogFar.value=scene.fog.far;}
    var useMoon=day<.25&&typeof moonDir!=='undefined';
    var dir=useMoon?moonDir:(typeof sunDir!=='undefined'?sunDir:null);
    if(dir)u.uSunDir.value.copy(dir).normalize();
    if(useMoon)u.uSunColor.value.setRGB(.22,.34,.6);
    else if(typeof sun!=='undefined')u.uSunColor.value.copy(sun.color);
    var feat=atmoTier!=='low';
    u.uAO.value=feat&&atmoS.level<3?1:0;
    u.uCloud.value=.75*Math.max(0,Math.min(1,day))*(1-wet);
    u.uTime.value+=dt;
    camera.getWorldDirection(atmoFwd);
    var facing=atmoFwd.dot(u.uSunDir.value);
    u.uShaft.value=0;
    if(feat&&atmoS.level<2&&facing>.25){
      camera.getWorldPosition(atmoV3).addScaledVector(u.uSunDir.value,1000).project(camera);
      u.uSunUv.value.set(atmoV3.x*.5+.5,atmoV3.y*.5+.5);
      u.uShaft.value=(facing-.25)*(.25+.6*Math.max(gold,dawn))*(1-wet)*(useMoon?.3:1);
    }
    // the old fog sheets are replaced
    if(typeof volFogLayers!=='undefined'&&volFogLayers.forEach)volFogLayers.forEach(atmoHide);
  }catch(e){atmoFail(e);}
}
function atmoHide(l){var o=l&&(l.mesh||l);if(o)o.visible=false;}

function atmoGrade(){
  var S=atmoS,g=typeof goldenFactor==='number'?Math.max(0,Math.min(1,goldenFactor)):0;
  S.expo=renderer.toneMappingExposure;renderer.toneMappingExposure=Math.max(S.expo,.62);
  S.envI=scene.environmentIntensity;scene.environmentIntensity=S.envI*.82;
  if(typeof sun!=='undefined'){S.sunI=sun.intensity;atmoColA.copy(sun.color);
    sun.intensity*=1.2;sun.color.r*=1+.06*g;sun.color.b*=1-.18*g;}
  if(typeof hemi!=='undefined'){S.hemiI=hemi.intensity;atmoColB.copy(hemi.color);
    hemi.intensity*=.72;hemi.color.r*=.9;hemi.color.b*=1.08;}
  if(typeof amb!=='undefined'){S.ambI=amb.intensity;amb.intensity*=.6;}
}
function atmoUngrade(){
  var S=atmoS;
  renderer.toneMappingExposure=S.expo;scene.environmentIntensity=S.envI;
  if(typeof sun!=='undefined'){sun.intensity=S.sunI;sun.color.copy(atmoColA);}
  if(typeof hemi!=='undefined'){hemi.intensity=S.hemiI;hemi.color.copy(atmoColB);}
  if(typeof amb!=='undefined')amb.intensity=S.ambI;
}

function atmoFrame(){
  atmoResize();
  var fog=scene.fog, near=0, far=0, auto=renderer.autoClear;
  atmoGrade();
  try{
    // park built-in fog out of range so surfaces are not fogged twice (no recompile)
    if(fog){near=fog.near;far=fog.far;fog.near=1e6;fog.far=2e6;}
    renderer.setRenderTarget(atmoRT);renderer.render(scene,camera);
    if(fog){fog.near=near;fog.far=far;}
    atmoDraw(atmoFogPass,atmoFogRT);
    var bloom=atmoTier!=='low'&&atmoS.level<4, i, src, du=atmoDownMat.uniforms, uu=atmoUpMat.uniforms;
    atmoGradePass.uniforms.uBloom.value=bloom?.3:0;
    if(bloom){
      for(i=0;i<4;i++){
        src=i?atmoMips[i-1]:atmoFogRT;
        du.tSrc.value=src.texture;du.uTexel.value.set(.5/src.width,.5/src.height);du.uThresh.value=i?0:1.05;
        atmoDraw(atmoDownMat,atmoMips[i]);
      }
      renderer.autoClear=false;
      for(i=3;i>0;i--){
        src=atmoMips[i];
        uu.tSrc.value=src.texture;uu.uTexel.value.set(1/src.width,1/src.height);
        atmoDraw(atmoUpMat,atmoMips[i-1]);
      }
      renderer.autoClear=auto;
    }
    atmoDraw(atmoGradePass,null);
  }finally{
    atmoUngrade();
    if(fog&&fog.near===1e6){fog.near=near;fog.far=far;}
    renderer.autoClear=auto;renderer.setRenderTarget(null);
  }
}

function atmoRender(){
  if(atmoFailed||!atmoComposer||typeof started==='undefined'||!started){renderer.render(scene,camera);return;}
  try{atmoComposer.render();}catch(e){atmoFail(e);renderer.render(scene,camera);}
}

window.__aetheriaFX={update:atmoUpdate,render:atmoRender,resize:atmoResize,setQuality:atmoSetQuality,
  stats:function(){return{tier:atmoTier,level:atmoS.level,frameMs:+atmoS.ema.toFixed(1),fps:Math.round(1000/atmoS.ema),
    width:atmoS.w,height:atmoS.h,fogBase:+atmoS.base.toFixed(1),failed:atmoFailed};}};
