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
var mistSprites=[],godRaySprites=[],volFogLayers=[];
(function volumetricMist(){
  var mistN=IS_DESKTOP?12:6;
  for(var i=0;i<mistN;i++){
    var m=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xe8c996,
      transparent:true,opacity:0,depthWrite:false}));
    var mz=rr(-210,210);
    var mx=i%2?riverX(mz)+rr(-28,28):rr(-190,190);
    m.position.set(mx,heightAt(mx,mz)+rr(2.8,8.5),mz);
    var ms=rr(46,92);m.scale.set(ms,ms*rr(0.16,0.28),1);
    m.userData={baseOp:rr(0.03,0.065),drift:rr(0.35,1.1),ph:rr(0,9)};
    scene.add(m);mistSprites.push(m);
  }
  /* True low-altitude Volumetric Fog Layers (3 horizontal drifting mist sheets
     hugging the meadow, river valley, and distant treelines — desktop only) */
  if(IS_DESKTOP&&!SOFTWARE_GL){
    var vfVS=[
      'varying vec2 vUv;varying vec3 vWP;',
      'void main(){',
      ' vUv=uv;',
      ' vec4 wp=modelMatrix*vec4(position,1.0);',
      ' vWP=wp.xyz;',
      ' gl_Position=projectionMatrix*viewMatrix*wp;',
      '}'
    ].join('\n');
    var vfFS=[
      'uniform vec3 uFogCol;uniform vec3 uSunCol;uniform vec3 uSunDir;uniform float uTime;uniform float uOpacity;uniform float uSeed;',
      'varying vec2 vUv;varying vec3 vWP;',
      'float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
      'float vnoise(vec2 p){',
      ' vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
      ' float a=hash21(i),b=hash21(i+vec2(1.0,0.0)),c=hash21(i+vec2(0.0,1.0)),d=hash21(i+vec2(1.0,1.0));',
      ' return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);',
      '}',
      ' void main(){',
      ' float dist=length(vWP.xz-cameraPosition.xz);',
      /* Keep clear right around Wade & car so 2K foreground grass & PBR stay razor sharp */
      ' float nearFade=smoothstep(40.0,104.0,dist);',
      ' float farFade=1.0-smoothstep(175.0,285.0,dist);',
      ' float hFade=exp(-max(0.0,vWP.y-0.5)*0.16);',
      ' vec2 np=vWP.xz*0.0105+vec2(uTime*0.011+uSeed,uTime*0.0065-uSeed*0.5);',
      ' float wisp=vnoise(np)*0.60+vnoise(np*2.35-vec2(uTime*0.014,0.0))*0.40;',
      ' float density=smoothstep(0.32,0.88,wisp)*nearFade*farFade*hFade;',
      ' float a=density*uOpacity;',
      ' if(a<0.004)discard;',
      ' vec3 vDir=normalize(vWP-cameraPosition);',
      ' float mu=max(dot(vDir,normalize(uSunDir)),0.0);',
      ' float sunScatter=mu*mu*mu*mu;',
      ' float horizonGlow=mu*mu*0.32;',
      ' vec3 col=mix(uFogCol,uSunCol,clamp(sunScatter*0.62+horizonGlow,0.0,0.78));',
      ' gl_FragColor=vec4(col,a);',
      '}'
    ].join('\n');
    var vfGeo=new THREE.PlaneGeometry(540,540,1,1);
    vfGeo.rotateX(-Math.PI/2);
    [0.55,1.35,2.25].forEach(function(fy,idx){
      var vfm=new THREE.ShaderMaterial({
        uniforms:{
          uFogCol:{value:new THREE.Color(0xb8ab94)},
          uSunCol:{value:new THREE.Color(0xffdfa8)},
          uSunDir:{value:new THREE.Vector3(0.5,0.2,0.5)},
          uTime:{value:0},
          uOpacity:{value:0.085-idx*0.022},
          uSeed:{value:idx*7.3}
        },
        vertexShader:vfVS,fragmentShader:vfFS,
        transparent:true,depthWrite:false,side:THREE.DoubleSide
      });
      var vMesh=new THREE.Mesh(vfGeo,vfm);
      vMesh.position.set(0,fy,0);
      vMesh.visible=false;
      vMesh.frustumCulled=false;
      vMesh.renderOrder=3+idx;
      vMesh.userData={baseY:fy,baseOp:0.095-idx*0.026};
      scene.add(vMesh);
      volFogLayers.push(vMesh);
    });
  }
  /* Volumetric 3D Fresnel Light Cones + Screen-Space Sky-Only Sun Bloom & Shafts
     (zero extra render targets; NEVER paints orbs on the ground or player!) */
  if(!SOFTWARE_GL){
    var coneGeo=new THREE.ConeGeometry(8.5,66,IS_DESKTOP?12:8,1,true);
    var coneVS=[
      'varying vec2 vUv;varying vec3 vN;varying vec3 vVP;',
      'void main(){',
      ' vUv=uv;',
      ' vN=normalize(normalMatrix*normal);',
      ' vec4 mv=modelViewMatrix*vec4(position,1.0);',
      ' vVP=-mv.xyz;',
      ' gl_Position=projectionMatrix*mv;',
      '}'
    ].join('\n');
    var coneFS=[
      'uniform vec3 uColor;uniform float uOpacity;uniform float uTime;uniform float uPhase;',
      'varying vec2 vUv;varying vec3 vN;varying vec3 vVP;',
      'void main(){',
      ' float softEdge=pow(abs(dot(normalize(vN),normalize(vVP))),2.1);',
      ' float lenFade=smoothstep(0.0,0.28,vUv.y)*(1.0-smoothstep(0.68,1.0,vUv.y));',
      ' float streaks=0.72+0.28*sin(vUv.x*37.7+uTime*0.42+uPhase)*sin(vUv.x*18.85-uTime*0.26+uPhase);',
      ' float a=softEdge*lenFade*streaks*uOpacity;',
      ' if(a<0.002)discard;',
      ' gl_FragColor=vec4(uColor,a);',
      '}'
    ].join('\n');
    var rayN=IS_DESKTOP?14:5;
    for(var ri=0;ri<rayN;ri++){
      var rm=new THREE.ShaderMaterial({
        uniforms:{uColor:{value:new THREE.Color(0xffdf9e)},uOpacity:{value:0},uTime:{value:0},uPhase:{value:ri*1.91}},
        vertexShader:coneVS,fragmentShader:coneFS,
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:IS_DESKTOP?THREE.DoubleSide:THREE.FrontSide
      });
      var rMesh=new THREE.Mesh(coneGeo,rm);
      rMesh.userData={offA:rr(-0.9,0.9),dist:rr(26,92),yOff:rr(12,26),baseOp:rr(0.14,0.24),shimmer:rr(0.32,0.72),scaleW:rr(0.85,1.55),scaleH:rr(0.9,1.45)};
      scene.add(rMesh);godRaySprites.push(rMesh);
    }
    /* Conditional Dboss-style sun bloom, shafts & emerald-cyan/violet lens flare:
       strictly fades IN only when looking toward an unobstructed sun in the upper sky,
       and cuts out around Wade/ground so it NEVER appears randomly on the dirt or player! */
    var crepMat=new THREE.ShaderMaterial({
      uniforms:{
        uLightUV:{value:new THREE.Vector2(0.5,0.75)},
        uAspect:{value:innerWidth/Math.max(1,innerHeight)},
        uColor:{value:new THREE.Color(0xffdf9e)},
        uIntensity:{value:0},
        uFlareFade:{value:0},
        uGolden:{value:0},
        uIsSun:{value:1},
        uTime:{value:0}
      },
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
      fragmentShader:[
        'uniform vec2 uLightUV;uniform float uAspect;uniform vec3 uColor;uniform float uIntensity;uniform float uFlareFade;uniform float uGolden;uniform float uIsSun;uniform float uTime;',
        'varying vec2 vUv;',
        'void main(){',
        ' if(uIntensity<0.002)discard;',
        ' vec2 d=vUv-uLightUV;',
        ' d.x*=uAspect;',
        ' float dist=length(d);',
        ' float ang=atan(d.y,d.x);',
        /* Fade rays strictly above the lower ground half */
        ' float skyMask=smoothstep(0.14,0.52,vUv.y);',
        /* Player-body cutout around Wade (lower screen center) so lens orbs never paint over him */
        ' float wadeD=length((vUv-vec2(0.5,0.32))*vec2(uAspect,1.0));',
        ' float wadeCut=smoothstep(0.12,0.28,wadeD);',
        ' float r1=pow(0.5+0.5*sin(ang*12.0+uTime*0.14),2.8);',
        ' float r2=pow(0.5+0.5*cos(ang*21.0-uTime*0.10),3.6);',
        ' float r3=pow(0.5+0.5*sin(ang*6.0+uTime*0.06),2.0);',
        ' float rays=(r1*0.54+r2*0.34+r3*0.38)*skyMask;',
        ' float falloff=exp(-dist*1.95)*(1.0-smoothstep(0.45,1.30,dist));',
        ' float bloom=(exp(-dist*4.4)*0.34+exp(-dist*13.0)*0.48+exp(-dist*32.0)*0.62)*smoothstep(0.16,0.52,vUv.y);',
        ' vec3 rayTint=mix(mix(uColor,vec3(1.0,0.95,0.86),0.38),vec3(1.0,0.68,0.34),uGolden*uIsSun*0.52);',
        ' vec3 coreTint=mix(vec3(1.0,0.97,0.90),vec3(1.0,0.84,0.56),uGolden*uIsSun*0.46);',
        ' vec3 outCol=(rayTint*rays*falloff*0.76+coreTint*bloom)*uIntensity;',
        /* Signature Dboss emerald-cyan/violet halo orb + chromatic ghost rings ONLY when uFlareFade > 0 */
        ' if(uIsSun>0.5&&uFlareFade>0.005){',
        '   vec2 toCenter=vec2(0.5)-uLightUV;',
        '   float flareStr=clamp(uFlareFade*uIntensity*1.35,0.0,0.62)*wadeCut;',
        '   vec2 orbP=uLightUV+toCenter*1.12;',
        '   float orbD=length((vUv-orbP)*vec2(uAspect,1.0));',
        '   float orbBody=smoothstep(0.20,0.05,orbD)*0.18;',
        '   float tOrb1=(orbD-0.125)/0.045;',
        '   float tOrb2=(orbD-0.185)/0.055;',
        '   float orbTealRing=exp(-tOrb1*tOrb1)*0.36;',
        '   float orbVioletRing=exp(-tOrb2*tOrb2)*0.24;',
        '   float orbMask=smoothstep(0.08,0.40,orbP.y)*smoothstep(0.05,0.35,vUv.y);',
        '   outCol+=vec3(0.20,0.78,0.62)*(orbBody+orbTealRing)*flareStr*orbMask;',
        '   outCol+=vec3(0.62,0.34,0.88)*orbVioletRing*flareStr*orbMask;',
        '   for(int i=1;i<=3;i++){',
        '     float fi=float(i);',
        '     vec2 gp=uLightUV+toCenter*(fi*0.34);',
        '     float gd=length((vUv-gp)*vec2(uAspect,1.0));',
        '     float tr=(gd-(0.026+fi*0.018))/0.015;',
        '     float ring=exp(-tr*tr)*0.22;',
        '     vec3 gc=i==1?vec3(1.0,0.82,0.45):(i==2?vec3(0.38,0.86,0.95):vec3(0.85,0.48,1.0));',
        '     outCol+=gc*ring*flareStr*skyMask;',
        '   }',
        ' }',
        ' float lum=max(outCol.r,max(outCol.g,outCol.b));',
        ' if(lum<0.002)discard;',
        ' gl_FragColor=vec4(min(outCol,vec3(0.76)),1.0);',
        '}'
      ].join('\n'),
      transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending
    });
    var crepQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),crepMat);
    crepQuad.frustumCulled=false;crepQuad.renderOrder=999;crepQuad.name='crepuscular-god-rays';
    scene.add(crepQuad);
    window.__crepuscularMesh=crepQuad;
  }
})();
var _rayRight=new THREE.Vector3(),_rayCamUp=new THREE.Vector3(0,1,0),_rayMoonCol=new THREE.Color(0x9bc4ff);
var _rayUp=new THREE.Vector3(0,1,0),_rayQ=new THREE.Quaternion(),_rayDir=new THREE.Vector3(),_rayProj=new THREE.Vector3();
var _dbossFlareFade=0;
function updateVolumetricMist(dt,t){
  var dawnDusk=sstep(0.55,0.06,Math.abs(sunDir.y-0.04))*(sunDir.y>-0.3?1:0.35);
  var wAct=(typeof weatherState!=='undefined')?weatherState.active:'clear';
  var wBoost=(wAct==='fog'?2.1:wAct==='rain'?1.4:wAct==='storm'?1.6:wAct==='snow'?1.35:1.0);
  var density=renderTier.mist?(0.55+dawnDusk*1.25+(1-dayFactor)*0.65)*wBoost:0;
  for(var mi=0;mi<mistSprites.length;mi++){
    var m=mistSprites[mi],mud=m.userData;
    var mop=Math.min(0.32,mud.baseOp*density);
    m.material.opacity=mop;
    m.material.color.copy(scene.fog.color).lerp(tmpC.set(dayFactor>0.18?0xebd2a4:0x6d8eb8),dawnDusk*0.42+(1-dayFactor)*0.25);
    var mvis=mop>0.008;
    m.visible=mvis;
    if(mvis){
      m.position.x+=Math.sin(t*0.05+mud.ph)*dt*mud.drift;
      m.position.z+=dt*mud.drift*0.55;
      if(m.position.z>235)m.position.z=-235;
    }
  }
  /* Update drifting horizontal Volumetric Fog Layers around player (gameplay only) */
  if(volFogLayers.length){
    var isSunFog=sunDir.y>0.02;
    var vfAmt=(typeof started!=='undefined'&&started&&renderTier.mist)?(0.55+dawnDusk*0.80+(1-dayFactor)*0.30)*wBoost:0;
    for(var vi=0;vi<volFogLayers.length;vi++){
      var vf=volFogLayers[vi],vfu=vf.material.uniforms;
      vf.visible=vfAmt>0.04;
      if(vf.visible){
        vf.position.x=P.pos.x;
        vf.position.z=P.pos.z;
        vf.position.y=Math.max(0.4,P.pos.y*0.2)+vf.userData.baseY;
        vfu.uFogCol.value.copy(scene.fog.color);
        vfu.uSunCol.value.copy(isSunFog?sun.color:_rayMoonCol);
        vfu.uSunDir.value.copy(isSunFog?sunDir:moonDir);
        vfu.uTime.value=t;
        vfu.uOpacity.value=Math.min(0.16,vf.userData.baseOp*vfAmt);
      }
    }
  }
  var isSunRay=sunDir.y>0.03;
  var lDir=isSunRay?sunDir:moonDir;
  var rayAllowed=renderTier.mist&&lDir.y>0.04&&(wAct==='clear'||wAct==='fog'||wAct==='cloudy');
  var rayStrength=0;
  if(rayAllowed){
    if(isSunRay){
      rayStrength=(0.72+dawnDusk*1.2)*(wAct==='fog'?1.35:wAct==='cloudy'?0.65:1.0)*Math.max(0.45,dayFactor);
    }else{
      rayStrength=(0.78+0.45*(1-dayFactor))*(wAct==='fog'?1.35:wAct==='cloudy'?0.65:1.0);
    }
  }
  if(godRaySprites.length){
    if(rayStrength<=0.02){
      for(var hi=0;hi<godRaySprites.length;hi++)godRaySprites[hi].visible=false;
    }else{
      _rayDir.copy(lDir).normalize();
      _rayQ.setFromUnitVectors(_rayUp,_rayDir);
      var lAng=Math.atan2(lDir.x,lDir.z);
      camera.matrixWorld.extractBasis(_rayRight,_rayCamUp,tmpC2v);
      var fwdAng=Math.atan2(-tmpC2v.x,-tmpC2v.z);
      for(var gi=0;gi<godRaySprites.length;gi++){
        var gm=godRaySprites[gi],ud=gm.userData;
        gm.visible=true;
        var baseAng=(gi%3===0)?lAng:fwdAng;
        var a=baseAng+ud.offA+Math.sin(t*0.14+gi)*0.035;
        gm.position.set(P.pos.x+Math.sin(a)*ud.dist,P.pos.y+ud.yOff,P.pos.z+Math.cos(a)*ud.dist);
        gm.quaternion.copy(_rayQ);
        gm.scale.set(ud.scaleW,ud.scaleH,ud.scaleW);
        gm.material.uniforms.uColor.value.copy(isSunRay?sun.color:_rayMoonCol);
        gm.material.uniforms.uTime.value=t;
        gm.material.uniforms.uOpacity.value=Math.min(0.40,ud.baseOp*rayStrength*(0.76+0.24*Math.sin(t*ud.shimmer+gi*1.7)));
      }
    }
  }
  /* Update sky-gated single-quad crepuscular ray burst + conditional Dboss lens flare */
  var cq=window.__crepuscularMesh;
  if(cq){
    var cmu=cq.material.uniforms;
    if(!rayAllowed||!started){
      _dbossFlareFade=lerp(_dbossFlareFade,0,Math.min(1,dt*6));
      cmu.uFlareFade.value=_dbossFlareFade;
      cq.visible=false;
    }else{
      _rayProj.copy(camera.position).addScaledVector(lDir,1200).project(camera);
      camera.getWorldDirection(tmpC2v);
      var facingL=tmpC2v.dot(lDir);
      var luvX=_rayProj.x*0.5+0.5,luvY=_rayProj.y*0.5+0.5;
      var inSkyView=(facingL>0.32&&_rayProj.z<1.0&&luvY>=0.24&&luvX>=-0.20&&luvX<=1.20);
      var occRaw=(typeof sunOcclusion==='function'&&isSunRay)?sunOcclusion():0;
      /* Strict Dboss lens flare trigger: clear/cloudy daytime sun directly inside the upper viewport */
      var dbossCond=isSunRay&&sunDir.y>0.08&&(wAct==='clear'||wAct==='cloudy')&&
        facingL>0.50&&_rayProj.z<1.0&&luvX>0.06&&luvX<0.94&&luvY>0.44&&luvY<0.96&&occRaw<0.55;
      var targetFlare=dbossCond?sstep(0.50,0.82,facingL)*sstep(0.44,0.68,luvY)*(1-occRaw*1.15):0;
      _dbossFlareFade=lerp(_dbossFlareFade,clamp(targetFlare,0,1),Math.min(1,dt*3.8));
      if(!inSkyView&&_dbossFlareFade<0.01){
        cq.visible=false;
      }else{
        cq.visible=true;
        cmu.uLightUV.value.set(luvX,luvY);
        cmu.uAspect.value=innerWidth/Math.max(1,innerHeight);
        cmu.uColor.value.copy(isSunRay?sun.color:_rayMoonCol);
        cmu.uGolden.value=goldenFactor;
        cmu.uIsSun.value=isSunRay?1.0:0.0;
        cmu.uTime.value=t;
        cmu.uFlareFade.value=_dbossFlareFade;
        var occ=1-occRaw*0.48;
        var visFade=sstep(0.32,0.78,facingL)*sstep(0.24,0.52,luvY);
        var cAmt=visFade*(isSunRay?(0.38+dawnDusk*0.26):0.22)*occ;
        cmu.uIntensity.value=Math.min(0.60,cAmt*(wAct==='fog'?1.2:1.0));
      }
    }
  }
}
var shadowExtent=62;
var _shFwd=new THREE.Vector3(),_shRight=new THREE.Vector3(),_shUp=new THREE.Vector3(),_shUpRef=new THREE.Vector3(0,1,0);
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
  /* Light-space texel snapping: project player onto the directional
     light's orthonormal (right, up, fwd) basis and quantize right/up
     to whole shadow-map texels. Stops diagonal edge shimmer at low
     golden-hour sun angles without shifting depth centering. */
  if(typeof sunDir!=='undefined'&&typeof moonDir!=='undefined'){
    var _ld=(sunDir.y>-0.04)?sunDir:moonDir;
    _shFwd.copy(_ld).normalize();
  }else{
    _shFwd.copy(sun.position).sub(sun.target.position).normalize();
  }
  if(Math.abs(_shFwd.y)>0.98)_shUpRef.set(0,0,1);
  else _shUpRef.set(0,1,0);
  _shRight.crossVectors(_shUpRef,_shFwd).normalize();
  _shUp.crossVectors(_shFwd,_shRight);
  var texel=(shadowExtent*2)/Math.max(512,sun.shadow.mapSize.x);
  var su=Math.round(P.pos.dot(_shRight)/texel)*texel;
  var sv=Math.round(P.pos.dot(_shUp)/texel)*texel;
  var sw=P.pos.dot(_shFwd);
  sun.target.position.copy(_shRight).multiplyScalar(su)
    .addScaledVector(_shUp,sv)
    .addScaledVector(_shFwd,sw);
  if(window.__shadowStats){
    window.__shadowStats.lastTexel=+texel.toFixed(5);
    window.__shadowStats.snapU=+su.toFixed(4);
    window.__shadowStats.snapV=+sv.toFixed(4);
  }
}

/* ---------- post-processing: direct render by default (fixes laptop black-tile FBO bug & startup lag) ---------- */
var composer=null,bloomPass=null,gradePass=null,useBloom=false,motionBlurOn=false,blurAmt=0;
window.__composerInfo={active:false,rtType:'direct',samples:0,fbStatus:0};
try{
  if(false&&IS_DESKTOP&&!SOFTWARE_GL&&THREE.EffectComposer&&THREE.RenderPass&&THREE.UnrealBloomPass&&THREE.OutputPass){
    var _gl=renderer.getContext();
    var _hasFloatBuf=!!(renderer.capabilities.isWebGL2&&
      (_gl.getExtension('EXT_color_buffer_float')||_gl.getExtension('EXT_color_buffer_half_float')));
    var _rtType=_hasFloatBuf?THREE.HalfFloatType:THREE.UnsignedByteType;
    var _cRT=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{samples:0,type:_rtType});
    _cRT.texture.minFilter=THREE.LinearFilter;
    _cRT.texture.magFilter=THREE.LinearFilter;
    composer=new THREE.EffectComposer(renderer,_cRT);
    composer.addPass(new THREE.RenderPass(scene,camera));
    bloomPass=new THREE.UnrealBloomPass(
      new THREE.Vector2(Math.ceil(innerWidth/2),
        Math.ceil(innerHeight/2)),0.03,0.3,1.05);
    composer.addPass(bloomPass);
    if(THREE.ShaderPass){
      gradePass=new THREE.ShaderPass({
        uniforms:{tDiffuse:{value:null},uBlur:{value:0},uGrain:{value:0},uTime:{value:0},uDesat:{value:0},uGolden:{value:0},uTexel:{value:new THREE.Vector2(1/innerWidth,1/innerHeight)}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:'uniform sampler2D tDiffuse;uniform float uBlur;uniform float uGrain;uniform float uTime;uniform float uDesat;uniform float uGolden;uniform vec2 uTexel;varying vec2 vUv;'+
          'vec3 safeRGB(vec3 x){return clamp(vec3(x.r==x.r?x.r:0.0,x.g==x.g?x.g:0.0,x.b==x.b?x.b:0.0),0.0,8.0);}'+
          'void main(){vec2 d=vUv-vec2(0.5);float edge=smoothstep(0.08,0.72,length(d));'+
          'vec4 c=texture2D(tDiffuse,vUv);c.rgb=safeRGB(c.rgb);'+
          'if(uBlur>0.0004){vec2 dir=d*uBlur*edge;vec4 acc=c;'+
          'for(int i=1;i<=5;i++){acc.rgb+=safeRGB(texture2D(tDiffuse,vUv-dir*float(i)*0.55).rgb);}'+
          'c.rgb=acc.rgb/6.0;}'+
          'vec3 soft=(safeRGB(texture2D(tDiffuse,vUv+vec2(uTexel.x,0.0)).rgb)+safeRGB(texture2D(tDiffuse,vUv-vec2(uTexel.x,0.0)).rgb)'+
          '+safeRGB(texture2D(tDiffuse,vUv+vec2(0.0,uTexel.y)).rgb)+safeRGB(texture2D(tDiffuse,vUv-vec2(0.0,uTexel.y)).rgb))*0.25;'+
          'c.rgb+=(c.rgb-soft)*0.05;'+
          'float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722));'+
          'c.rgb=mix(vec3(l),c.rgb,mix(1.04,0.86,uDesat));'+
          'c.rgb=mix(c.rgb,c.rgb*vec3(1.02,1.0,0.96),uDesat*0.7);'+
          'c.rgb=(c.rgb-0.18)*1.02+0.18;'+
          'float gAmt=0.45*uGolden;'+
          'c.rgb*=mix(vec3(0.96,1.01,1.04),vec3(1.04,1.0,0.95),smoothstep(0.04,0.85,l));'+
          'c.rgb+=vec3(0.04,0.015,-0.025)*smoothstep(0.4,1.3,l)*gAmt;'+
          'c.rgb+=vec3(0.006,0.002,-0.005)*(1.0-smoothstep(0.0,0.38,l))*gAmt;'+
          'c.rgb=c.rgb*0.996+vec3(0.002,0.002,0.001);'+
          'c.rgb*=1.0-0.10*smoothstep(0.50,0.98,length(d));'+
          'c.rgb=max(c.rgb,vec3(0.0));'+
          'gl_FragColor=c;}'
      });
      gradePass.uniforms.uGrain.value=0;
      composer.addPass(gradePass);
    }
    composer.addPass(new THREE.OutputPass());
    var _prevRT=renderer.getRenderTarget();
    renderer.setRenderTarget(_cRT);
    var _fbStatus=_gl.checkFramebufferStatus(_gl.FRAMEBUFFER);
    renderer.setRenderTarget(_prevRT);
    if(_fbStatus!==_gl.FRAMEBUFFER_COMPLETE){
      console.warn('[Aetheria] EffectComposer FBO incomplete ('+_fbStatus+'), falling back to direct render');
      _cRT.dispose();composer=null;useBloom=false;
    }
    window.__composerInfo={active:!!composer,rtType:_hasFloatBuf?'HalfFloat':'UnsignedByte',samples:0,fbStatus:_fbStatus};
  }
}catch(e){
  console.warn('[Aetheria] EffectComposer init failed, using direct render',e);
  composer=null;useBloom=false;
}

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
