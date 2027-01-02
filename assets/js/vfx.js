// assets/js/vfx.js : load after combat.js. Call window.__vfx.update(dt) once per frame.
var vfxReady=false,vfxFailed=false,vfxGlow=null,vfxDust=null,vfxRings=[],vfxRingI=0,vfxTrail=null;
var vfxA=null,vfxB=null,vfxC=null,vfxS={lx:0,lz:0,step:0,amb:0,n:0,bone:null,mixer:null};
var VFX_SEG=14;

function vfxPoints(max,blend){
  var g=new THREE.BufferGeometry(),p={max:max,i:0,v:new Float32Array(max*3),life:new Float32Array(max),
    age:new Float32Array(max),size:new Float32Array(max),grav:new Float32Array(max)};
  function at(n,k){var a=new THREE.BufferAttribute(new Float32Array(max*k),k);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,a);return a;}
  p.pos=at('position',3);p.col=at('color',3);p.s=at('aSize',1);p.a=at('aAlpha',1);
  p.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:blend,vertexColors:true,
    uniforms:{uScale:{value:600}},
    vertexShader:'attribute float aSize,aAlpha;uniform float uScale;varying vec3 vC;varying float vA;void main(){vC=color;vA=aAlpha;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(aSize*uScale/max(-m.z,.1),72.);}',
    fragmentShader:'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.15,1.,d))*vA;if(a<.01)discard;gl_FragColor=vec4(vC,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
  var m=new THREE.Points(g,p.mat);m.frustumCulled=false;scene.add(m);return p;
}
function vfxEmit(p,x,y,z,vx,vy,vz,life,size,grav,r,g,b){
  var i=p.i;p.i=(i+1)%p.max;
  p.pos.setXYZ(i,x,y,z);p.col.setXYZ(i,r,g,b);p.v[i*3]=vx;p.v[i*3+1]=vy;p.v[i*3+2]=vz;
  p.life[i]=life;p.age[i]=0;p.size[i]=size;p.grav[i]=grav;
}
function vfxStep(p,dt){
  for(var i=0;i<p.max;i++){
    if(p.life[i]<=0)continue;
    var u=(p.age[i]+=dt)/p.life[i];
    if(u>=1){p.life[i]=0;p.a.array[i]=0;continue;}
    var k=i*3,a=p.pos.array;
    p.v[k+1]-=p.grav[i]*dt;a[k]+=p.v[k]*dt;a[k+1]+=p.v[k+1]*dt;a[k+2]+=p.v[k+2]*dt;
    p.a.array[i]=Math.min(1,u*8)*(1-u);p.s.array[i]=p.size[i]*(p.grav[i]<0?1+u*2:1);
  }
  p.pos.needsUpdate=p.col.needsUpdate=p.a.needsUpdate=p.s.needsUpdate=true;
}
function vfxRnd(s){return (Math.random()-.5)*2*s;}

function vfxRing(x,y,z,r,life,hex){
  if(!vfxReady)vfxInit();
  var m=vfxRings[vfxRingI];vfxRingI=(vfxRingI+1)%vfxRings.length;
  m.position.set(x,y+.08,z);m.material.color.setHex(hex);m.visible=true;
  m.userData.age=0;m.userData.life=life;m.userData.r=r;
}
function vfxImpact(x,y,z,heavy){
  if(!vfxReady)vfxInit();
  var n=heavy?34:18;
  for(var i=0;i<n;i++)vfxEmit(vfxGlow,x,y,z,vfxRnd(5),vfxRnd(3)+2,vfxRnd(5),.2+Math.random()*.3,.07,12,3,1.6,.45);
  vfxEmit(vfxGlow,x,y,z,0,0,0,.12,heavy?1.6:.9,0,2.5,2,1.4); // flash
}
function vfxSlam(x,y,z,r){
  if(!vfxReady)vfxInit();
  vfxRing(x,y,z,r,.55,0xffa850);
  for(var i=0;i<40;i++){
    var a=i/40*6.283,c=Math.cos(a),s=Math.sin(a);
    vfxEmit(vfxDust,x+c,y+.2,z+s,c*(2+Math.random()*3),.5+Math.random(),s*(2+Math.random()*3),.9,.55,-.4,.32,.25,.17);
    if(i%3===0)vfxEmit(vfxGlow,x+c,y+.1,z+s,c*2,3+Math.random()*3,s*2,.7,.09,8,3,1,.2);
  }
}
function vfxWrap(name,after){
  var f=window[name];if(typeof f!=='function')return;
  window[name]=function(){var out=f.apply(this,arguments);try{after.apply(null,arguments);}catch(e){}return out;};
}

function vfxInit(){
  vfxReady=true;
  vfxA=new THREE.Vector3();vfxB=new THREE.Vector3();vfxC=new THREE.Vector2();
  vfxGlow=vfxPoints(260,THREE.AdditiveBlending);vfxDust=vfxPoints(140,THREE.NormalBlending);
  var rg=new THREE.RingGeometry(.86,1,48);rg.rotateX(-Math.PI/2);
  for(var i=0;i<6;i++){
    var m=new THREE.Mesh(rg,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    m.visible=false;scene.add(m);vfxRings.push(m);
  }
  var tg=new THREE.BufferGeometry(),idx=[];
  tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(VFX_SEG*6),3));
  tg.setAttribute('color',new THREE.BufferAttribute(new Float32Array(VFX_SEG*6),3));
  for(i=0;i<VFX_SEG-1;i++){var k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  tg.setIndex(idx);
  vfxTrail=new THREE.Mesh(tg,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  vfxTrail.frustumCulled=false;vfxTrail.visible=false;scene.add(vfxTrail);
  vfxWrap('damageBoss',function(amount,heavy){
    if(typeof boss==='undefined'||boss.state==='sleep'||boss.defeated)return;
    var dx=P.pos.x-boss.x,dz=P.pos.z-boss.z,d=Math.hypot(dx,dz)||1;
    vfxImpact(boss.x+dx/d*1.2,P.pos.y+1.3,boss.z+dz/d*1.2,heavy);
    if(typeof combat!=='undefined')combat.shake=Math.min(.7,combat.shake+(heavy?.25:.1));
  });
  vfxWrap('damagePlayer',function(amount){
    vfxImpact(P.pos.x,P.pos.y+1.1,P.pos.z,false);
    if(amount>=20)vfxSlam(P.pos.x,P.pos.y,P.pos.z,4);
  });
}

// keep the weapon in the animated hand
function vfxHoldWeapon(){
  var mx=window.__heroMixer,w=window.weaponMount;
  if(!mx||!w)return;
  if(vfxS.mixer!==mx){vfxS.mixer=mx;vfxS.bone=mx.getRoot().getObjectByName('RightHand');}
  var b=vfxS.bone;
  if(b&&w.parent!==b){b.add(w);w.position.set(.008,.052,.002);w.rotation.set(0,-Math.PI/2,Math.PI*.04);w.scale.setScalar(.95);}
}

function vfxSword(){
  var on=typeof swordGroup!=='undefined'&&swordGroup&&swordGroup.visible&&typeof combat!=='undefined'&&combat.attack>0;
  if(!on){vfxS.n=0;vfxTrail.visible=false;return;}
  swordGroup.updateWorldMatrix(true,false);
  swordGroup.localToWorld(vfxA.set(.25,0,0));swordGroup.localToWorld(vfxB.set(1.02,0,0));
  var g=vfxTrail.geometry,p=g.attributes.position.array,c=g.attributes.color.array,i;
  if(!vfxS.n)for(i=0;i<VFX_SEG;i++){vfxA.toArray(p,i*6);vfxB.toArray(p,i*6+3);}
  else{p.copyWithin(6,0,(VFX_SEG-1)*6);vfxA.toArray(p,0);vfxB.toArray(p,3);}
  vfxS.n++;
  for(i=0;i<VFX_SEG;i++){
    var f=Math.pow(1-i/(VFX_SEG-1),2),h=combat.attackKind==='heavy';
    c[i*6]=c[i*6+1]=c[i*6+2]=0;
    c[i*6+3]=(h?2.2:1.1)*f;c[i*6+4]=(h?1:1.4)*f;c[i*6+5]=(h?.35:2.2)*f;
  }
  g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;vfxTrail.visible=true;
}

function vfxWorld(dt){
  var x=P.pos.x,y=P.pos.y,z=P.pos.z,m=Math.hypot(x-vfxS.lx,z-vfxS.lz);vfxS.lx=x;vfxS.lz=z;
  var wet=P.inWater||P.isWet;
  if(m<2&&(vfxS.step+=m)>1.1){
    vfxS.step=0;
    var run=m/Math.max(dt,.001)>4;
    for(var i=0;i<(run?7:3);i++){
      if(wet)vfxEmit(vfxGlow,x+vfxRnd(.25),Math.max(y,-.2),z+vfxRnd(.25),vfxRnd(1),1+Math.random()*2,vfxRnd(1),.45,.06,9,.5,.65,.75);
      else if(run)vfxEmit(vfxDust,x+vfxRnd(.25),y+.08,z+vfxRnd(.25),vfxRnd(.5),.3,vfxRnd(.5),.7,.22,-.2,.28,.22,.15);
    }
  }
  // ambient: gold motes at golden hour, fireflies at night
  var gold=typeof goldenFactor==='number'?goldenFactor:0,night=typeof dayFactor==='number'?1-dayFactor:0;
  if((vfxS.amb+=dt*(gold*14+night*8))>1){
    vfxS.amb=0;
    var fire=night>.6;
    vfxEmit(vfxGlow,x+vfxRnd(11),y+.4+Math.random()*2.5,z+vfxRnd(11),vfxRnd(.25),vfxRnd(.12),vfxRnd(.25),
      3.5,fire?.07:.035,0,fire?.9:1.5,fire?1.8:1.1,fire?.3:.5);
  }
}

function vfxUpdate(dt){
  if(vfxFailed)return;
  try{
    if(!vfxReady)vfxInit();
    dt=Math.min(dt||0,.05);
    renderer.getDrawingBufferSize(vfxC);
    vfxGlow.mat.uniforms.uScale.value=vfxDust.mat.uniforms.uScale.value=vfxC.y*.5*camera.projectionMatrix.elements[5];
    vfxHoldWeapon();vfxWorld(dt);vfxSword();
    vfxStep(vfxGlow,dt);vfxStep(vfxDust,dt);
    for(var i=0;i<vfxRings.length;i++){
      var r=vfxRings[i];if(!r.visible)continue;
      var u=(r.userData.age+=dt)/r.userData.life;
      if(u>=1){r.visible=false;continue;}
      r.scale.setScalar(.3+r.userData.r*(1-(1-u)*(1-u)));r.material.opacity=(1-u)*.8;
    }
  }catch(e){vfxFailed=true;console.warn('[vfx] disabled:',e);}
}
window.__vfx={update:vfxUpdate,impact:vfxImpact,slam:vfxSlam,ring:vfxRing};
