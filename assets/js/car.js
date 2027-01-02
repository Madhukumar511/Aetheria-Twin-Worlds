/* AETHERIA — Twin Worlds · assets/js/car.js — drivable supercar.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- drivable supercar + falling petals ---------- */
var driving=false;
var carState={x:4.8,z:50.2,ry:-2.48,speed:0,steer:0,wheelSpin:0};
window.__clearCarSpawnLane=function(){
  if(typeof colliders==='undefined')return 0;
  var removed=0;
  for(var ci=colliders.length-1;ci>=0;ci--){
    var c=colliders[ci];
    if(!c||c.tag==='car'||c.tag==='parked-car'||c.tag==='horse')continue;
    if(Math.hypot(c.x-carState.x,c.z-carState.z)<6.2){
      colliders.splice(ci,1);removed++;
    }
  }
  return removed;
};
setTimeout(function(){if(window.__clearCarSpawnLane)window.__clearCarSpawnLane();},800);
var carGroup=new THREE.Group();carGroup.name='car',carWheels=[],carSteerWheels=[];
var carTailMat=null,carHeadMat=null,carHeadlight=null,carLightCones=[];
var carFlames=[],carTailGlow=null,carStreak=null,carFlameLight=null;
(function buildCar(){
  var flakeTex=canvasTex(256,256,function(g,w,h){
    g.fillStyle='#2a2a2a';g.fillRect(0,0,w,h);
    for(var i=0;i<5200;i++){
      g.fillStyle=rnd()<0.5?'rgba(255,255,255,.5)':'rgba(0,0,0,.5)';
      g.fillRect(rnd()*w,rnd()*h,1.2,1.2);
    }
  },6,6);
  /* Vale-style glossy clearcoat: unmistakable crimson metallic paint */
  var paint=new THREE.MeshPhysicalMaterial({color:0xb81d2a,metalness:0.74,
    roughness:0.24,roughnessMap:flakeTex,clearcoat:1,clearcoatRoughness:0.04});
  paint.envMapIntensity=2.2;
  var glass=new THREE.MeshPhysicalMaterial({color:0x060b11,metalness:0.9,
    roughness:0.03,clearcoat:1,transparent:true,opacity:0.97});
  glass.envMapIntensity=2.7;
  var carbon=std({color:0x101214,roughness:0.42,metalness:0.55});
  carbon.envMapIntensity=1.1;
  var chrome=std({color:0xd8dee6,roughness:0.12,metalness:1});
  chrome.envMapIntensity=1.8;
  /* sculpted body: extruded side profile with bevel */
  var prof=new THREE.Shape();
  prof.moveTo(-2.32,0.3);
  prof.quadraticCurveTo(-2.38,0.58,-2.05,0.66);
  prof.quadraticCurveTo(-1.35,0.78,-0.72,0.86);
  prof.quadraticCurveTo(0.15,0.94,0.95,0.9);
  prof.quadraticCurveTo(1.75,0.84,2.14,0.72);
  prof.quadraticCurveTo(2.38,0.62,2.34,0.36);
  prof.quadraticCurveTo(2.3,0.2,1.95,0.18);
  prof.lineTo(-1.95,0.18);
  prof.quadraticCurveTo(-2.3,0.2,-2.32,0.3);
  var bodyGeo=new THREE.ExtrudeGeometry(prof,
    {depth:1.52,bevelEnabled:true,bevelThickness:0.2,bevelSize:0.17,bevelSegments:3,steps:1});
  bodyGeo.translate(0,0,-0.76);
  var body=new THREE.Mesh(bodyGeo,paint);
  body.rotation.y=-Math.PI/2; /* profile length -> Z, nose +Z */
  body.castShadow=true;body.receiveShadow=true;carGroup.add(body);
  /* glass canopy */
  var cabProf=new THREE.Shape();
  cabProf.moveTo(-1.05,0.82);
  cabProf.quadraticCurveTo(-0.78,1.22,-0.25,1.3);
  cabProf.quadraticCurveTo(0.42,1.34,0.82,1.12);
  cabProf.quadraticCurveTo(1.08,0.96,1.02,0.84);
  cabProf.lineTo(-1.05,0.82);
  var cabGeo=new THREE.ExtrudeGeometry(cabProf,
    {depth:1.14,bevelEnabled:true,bevelThickness:0.17,bevelSize:0.15,bevelSegments:3,steps:1});
  cabGeo.translate(0,0,-0.57);
  var canopy=new THREE.Mesh(cabGeo,glass);
  canopy.rotation.y=-Math.PI/2;canopy.castShadow=true;carGroup.add(canopy);
  /* roof spine + engine cover vents */
  var spine=box(0.34,0.05,1.5,paint,0,1.34,-0.28);carGroup.add(spine);
  for(var vi=0;vi<4;vi++)
    carGroup.add(box(0.72,0.035,0.09,carbon,0,0.98,-1.28-vi*0.19));
  /* splitter, skirts, diffuser, spoiler */
  carGroup.add(box(1.86,0.09,0.5,carbon,0,0.17,2.18));
  [-1,1].forEach(function(sd){
    carGroup.add(box(0.1,0.16,2.5,carbon,sd*0.94,0.24,-0.05));
    var intake=box(0.06,0.3,0.95,carbon,sd*0.96,0.58,-0.55);
    intake.rotation.x=0.1;carGroup.add(intake);
    var mirrorArm=box(0.2,0.035,0.05,paint,sd*0.86,1.08,0.72);carGroup.add(mirrorArm);
    var mirror=box(0.09,0.13,0.24,paint,sd*1.0,1.1,0.72);carGroup.add(mirror);
    var doorLine=box(0.015,0.5,0.03,carbon,sd*0.965,0.6,0.42);carGroup.add(doorLine);
    var doorLine2=box(0.015,0.5,0.03,carbon,sd*0.965,0.6,-0.78);carGroup.add(doorLine2);
    var sillLine=box(0.015,0.03,1.24,carbon,sd*0.965,0.36,-0.18);carGroup.add(sillLine);
    var handle=box(0.03,0.035,0.24,chrome,sd*0.975,0.82,-0.55);carGroup.add(handle);
    var hoodLine=box(0.025,0.015,1.15,carbon,sd*0.62,0.9,1.45);
    hoodLine.rotation.x=0.06;carGroup.add(hoodLine);
    var exhaust=cyl(0.055,0.06,0.22,chrome,sd*0.52,0.34,-2.38,12);
    exhaust.rotation.x=Math.PI/2;carGroup.add(exhaust);
  });
  carGroup.add(box(1.8,0.22,0.34,carbon,0,0.3,-2.28));
  for(var fi=0;fi<5;fi++)
    carGroup.add(box(0.045,0.24,0.3,carbon,-0.6+fi*0.3,0.28,-2.34));
  [-0.62,0.62].forEach(function(sx){
    var strut=box(0.07,0.34,0.16,carbon,sx,1.02,-2.02);
    strut.rotation.x=0.22;carGroup.add(strut);
  });
  var wing=box(1.92,0.055,0.42,carbon,0,1.22,-2.12);
  wing.rotation.x=0.16;carGroup.add(wing);
  [-1,1].forEach(function(sd){
    carGroup.add(box(0.04,0.24,0.46,carbon,sd*0.95,1.2,-2.12));
  });
  /* full-width taillight strip + headlights (bloom-hot red bar) */
  carTailMat=std({color:0x4a0d0d,emissive:0xff1a2e,emissiveIntensity:2.8,roughness:0.3});
  var tailStrip=box(1.72,0.085,0.05,carTailMat,0,0.72,-2.36);carGroup.add(tailStrip);
  [-1,1].forEach(function(sd){
    var tailEnd=box(0.34,0.085,0.05,carTailMat,sd*0.92,0.72,-2.26);
    tailEnd.rotation.y=sd*-0.6;carGroup.add(tailEnd);
  });
  carHeadMat=std({color:0xdfeaf2,emissive:0xbfe0ff,emissiveIntensity:0.9,roughness:0.15});
  [-1,1].forEach(function(sd){
    var lamp=box(0.52,0.1,0.06,carHeadMat,sd*0.58,0.64,2.33);
    lamp.rotation.y=sd*0.28;lamp.rotation.z=sd*-0.08;carGroup.add(lamp);
    var drl=box(0.56,0.035,0.05,carHeadMat,sd*0.58,0.55,2.35);
    drl.rotation.y=sd*0.28;carGroup.add(drl);
  });
  carGroup.add(box(1.15,0.2,0.06,carbon,0,0.38,2.36));
  var fuelCap=cyl(0.075,0.075,0.02,carbon,0.97,0.78,-1.15,16);
  fuelCap.rotation.z=Math.PI/2;carGroup.add(fuelCap);
  [-0.72,-0.44,0.44,0.72].forEach(function(lx){
    var lens=cyl(0.055,0.055,0.04,chrome,lx,0.64,2.36,14);
    lens.rotation.x=Math.PI/2;carGroup.add(lens);
  });
  var plate=box(0.52,0.14,0.03,std({color:0xf2f2ea,roughness:0.5}),0,0.5,-2.42);
  carGroup.add(plate);
  /* wheels: tire, rim, spokes, brake disc */
  var treadTex=canvasTex(128,64,function(g,w,h){
    g.fillStyle='#161616';g.fillRect(0,0,w,h);
    g.fillStyle='#262626';
    for(var tx=0;tx<w;tx+=10){g.save();g.translate(tx+5,h/2);g.rotate(0.5);
      g.fillRect(-2.4,-h/2,4.8,h);g.restore();}
    g.fillStyle='rgba(0,0,0,.65)';
    g.fillRect(0,6,w,3);g.fillRect(0,h-9,w,3);g.fillRect(0,h/2-1.5,w,3);
  },10,1);
  var tireM=std({map:treadTex,color:0xbbbbbb,roughness:0.94,bumpMap:treadTex,bumpScale:0.6});
  function wheel(x,z,steerable){
    var pivot=new THREE.Group();pivot.position.set(x,0.37,z);carGroup.add(pivot);
    var spin=new THREE.Group();pivot.add(spin);
    var tire=new THREE.Mesh(new THREE.CylinderGeometry(0.37,0.37,0.3,26),tireM);
    tire.rotation.z=Math.PI/2;tire.castShadow=true;spin.add(tire);
    var rim=new THREE.Mesh(new THREE.CylinderGeometry(0.235,0.235,0.31,20),chrome);
    rim.rotation.z=Math.PI/2;spin.add(rim);
    var disc=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.32,18),
      std({color:0x8a9098,roughness:0.35,metalness:0.9}));
    disc.rotation.z=Math.PI/2;spin.add(disc);
    for(var si=0;si<5;si++){
      var spoke=box(0.325,0.085,0.42,carbon,0,0,0);
      spoke.rotation.x=si*Math.PI*2/5;spin.add(spoke);
    }
    var caliper=box(0.34,0.16,0.1,std({color:0xc22318,roughness:0.4,metalness:0.3}),
      0,0.1,0.13);
    spin.add(caliper);
    var hub=cyl(0.06,0.06,0.34,chrome,0,0,0,10);
    hub.rotation.z=Math.PI/2;spin.add(hub);
    carWheels.push(spin);
    if(steerable)carSteerWheels.push(pivot);
    return pivot;
  }
  wheel(-0.98,1.52,true);wheel(0.98,1.52,true);
  wheel(-1.00,-1.55,false);wheel(1.00,-1.55,false);
  /* wheel-arch shadow discs + wet-look ground reflection */
  var refl=new THREE.Mesh(new THREE.PlaneGeometry(2.5,5.4),
    std({color:0x1c1a16,transparent:true,opacity:0.22,roughness:0.95,metalness:0}));
  refl.material.envMapIntensity=0.04; /* contact shadow only, not a mirror */
  refl.rotation.x=-Math.PI/2;refl.position.y=0.03;carGroup.add(refl);
  /* headlight beam + cones */
  carHeadlight=new THREE.SpotLight(0xcfe4ff,0,55,0.46,0.55,1.2);
  carHeadlight.visible=false;
  carHeadlight.position.set(0,0.7,2.2);
  carGroup.add(carHeadlight);
  carHeadlight.target.position.set(0,0.1,26);
  carGroup.add(carHeadlight.target);
  [-0.58,0.58].forEach(function(hx){
    var cone=new THREE.Mesh(new THREE.ConeGeometry(1.15,11,14,1,true),
      new THREE.MeshBasicMaterial({color:0xd8ecff,transparent:true,opacity:0,
        depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    cone.position.set(hx,0.58,7.6);cone.rotation.x=-Math.PI/2+0.045;
    carGroup.add(cone);carLightCones.push(cone);
  });
  /* exhaust flames: layered additive cones, lit on boost/backfire */
  [-0.52,0.52].forEach(function(fx){
    var flame=new THREE.Group();flame.position.set(fx,0.34,-2.48);
    var outer=new THREE.Mesh(new THREE.ConeGeometry(0.13,0.85,12,1,true),
      new THREE.MeshBasicMaterial({color:0xff7a1e,transparent:true,opacity:0,
        depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    outer.rotation.x=-Math.PI/2;outer.position.z=-0.4;flame.add(outer);
    var inner=new THREE.Mesh(new THREE.ConeGeometry(0.07,0.55,10,1,true),
      new THREE.MeshBasicMaterial({color:0x9fd8ff,transparent:true,opacity:0,
        depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    inner.rotation.x=-Math.PI/2;inner.position.z=-0.26;flame.add(inner);
    flame.name='carFlame';flame.visible=false;
    carGroup.add(flame);carFlames.push(flame);
  });
  carFlameLight=new THREE.PointLight(0xff8a3d,0,7,1.8);
  carFlameLight.visible=false;
  carFlameLight.position.set(0,0.4,-2.9);carGroup.add(carFlameLight);
  /* taillight bloom glow + wet-road red streak behind the car */
  carTailGlow=glowSprite(0xff2438,2.5,0.42);
  carTailGlow.position.set(0,0.72,-2.55);carTailGlow.name='carTailGlow';
  carGroup.add(carTailGlow);
  var streakTex=canvasTex(64,256,function(g,w,h){
    var gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'rgba(255,40,60,.85)');
    gr.addColorStop(1,'rgba(255,40,60,0)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.globalCompositeOperation='destination-out';
    var gr2=g.createLinearGradient(0,0,w,0);
    gr2.addColorStop(0,'rgba(0,0,0,1)');gr2.addColorStop(0.5,'rgba(0,0,0,0)');
    gr2.addColorStop(1,'rgba(0,0,0,1)');
    g.fillStyle=gr2;g.fillRect(0,0,w,h);
  });
  streakTex.wrapS=streakTex.wrapT=THREE.ClampToEdgeWrapping;
  carStreak=new THREE.Mesh(new THREE.PlaneGeometry(1.9,6.5),
    new THREE.MeshBasicMaterial({map:streakTex,transparent:true,opacity:0.32,
      depthWrite:false,blending:THREE.AdditiveBlending}));
  carStreak.rotation.x=-Math.PI/2;carStreak.rotation.z=Math.PI;
  carStreak.position.set(0,0.045,-5.4);carStreak.name='carStreak';
  carStreak.renderOrder=2;
  carGroup.add(carStreak);
  carGroup.position.set(carState.x,heightAt(carState.x,carState.z),carState.z);
  carGroup.rotation.y=carState.ry;
  scene.add(carGroup);
  /* merge static body panels by material (~55 meshes -> ~10
     draws); wheels and exhaust flames stay articulated */
  if(typeof mergeStatic==='function'){
    mergeStatic(carGroup,function(o){
      var n=o;
      while(n&&n!==carGroup){
        if(carFlames.indexOf(n)>=0)return true;
        if(carWheels.indexOf(n)>=0)return true;
        n=n.parent;
      }
      return false;
    });
  }
  if(!IS_DESKTOP){
    carGroup.traverse(function(o){if(o.isMesh)o.castShadow=false;});
  }
})();
/* parking presentation: reflective show pad + ring + light poles
   where the supercar waits in the open world */
(function parkingPad(){
  var px=carState.x,pz=carState.z;
  /* terrain-conforming gravel pad: the old flat disc floated at
     the downhill edge, sank uphill, and its red emissive ring
     glowed in daylight like a showroom floor */
  function conformDisc(radius,mat,yOff){
    var rings=5,segs=36,pos=[],uv=[],idx=[];
    for(var r=0;r<=rings;r++){
      for(var i=0;i<=segs;i++){
        var a=i/segs*Math.PI*2,rad=radius*r/rings;
        var x=px+Math.cos(a)*rad,z=pz+Math.sin(a)*rad;
        pos.push(x,heightAt(x,z)+yOff,z);
        uv.push(x*0.24,z*0.24);
      }
    }
    for(var r2=0;r2<rings;r2++)for(var i2=0;i2<segs;i2++){
      var a2=r2*(segs+1)+i2,b2=a2+segs+1;
      idx.push(a2,b2,a2+1,a2+1,b2,b2+1);
    }
    var geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);geo.computeVertexNormals();
    var m=new THREE.Mesh(geo,mat);
    m.receiveShadow=true;scene.add(m);return m;
  }
  var padAlpha=canvasTex(128,128,function(g,w,h){
    var gr=g.createRadialGradient(w/2,h/2,w*0.18,w/2,h/2,w*0.49);
    gr.addColorStop(0,'rgba(255,255,255,0.68)');
    gr.addColorStop(0.55,'rgba(255,255,255,0.28)');
    gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
  });
  padAlpha.wrapS=padAlpha.wrapT=THREE.ClampToEdgeWrapping;
  var padMat=std({map:texDirt,alphaMap:padAlpha,transparent:true,depthWrite:false,
    color:0x4b443b,roughness:0.97,metalness:0});
  padMat.envMapIntensity=0.04;
  padMat.polygonOffset=true;padMat.polygonOffsetFactor=-1;
  conformDisc(4.7,padMat,0.045);
  var edgeMat=std({color:0x6e5f4a,roughness:0.95,metalness:0});
  edgeMat.envMapIntensity=0.04;
  edgeMat.polygonOffset=true;edgeMat.polygonOffsetFactor=-2;
  conformDisc(4.85,edgeMat,0.03);
  [-4.4,4.4].forEach(function(off){
    var lx=px+off,lz=pz+2.6,ly=heightAt(lx,lz);
    var pole=cyl(0.05,0.07,4.4,MAT.iron,lx,ly+2.0,lz,8);scene.add(pole);
    var head=box(0.7,0.12,0.3,std({color:0x22262c,emissive:0xfff2cc,
      emissiveIntensity:0.55,roughness:0.4}),lx,ly+4.25,lz);
    head.lookAt(px,heightAt(px,pz),pz);scene.add(head);
    colliders.push({x:lx,z:lz,r:0.3});
  });
})();
var carCollider={x:carState.x,z:carState.z,hw:1.0,hd:2.4,rot:carState.ry,active:true,tag:'car'};
window.__dynamicColliders=window.__dynamicColliders||[];
window.__dynamicColliders.push(carCollider);

/* ---------- multi-vehicle REAL GLB fleet (zero box cars!) ---------- */
var VEHICLE_SPECS={
  gt:    {name:'Rosso Corsa GT',       glb:'gt',    color:0xd01422, caliper:0xe8b83a, metalness:0.78, rough:0.15, clearcoat:1.0, lift:0.035, maxSpeed:38, torque:14.2, offroad:0.68, drift:0.32},
  muscle:{name:'Sapphire Interceptor', glb:'coupe', color:0x1448b5, caliper:0xff3b30, metalness:0.84, rough:0.14, clearcoat:1.0, lift:0.035, maxSpeed:36, torque:17.2, offroad:0.72, drift:0.24},
  suv:   {name:'Desert Rally GT',      glb:'gt',    color:0x7c7048, caliper:0xff8a1e, metalness:0.55, rough:0.28, clearcoat:0.78,lift:0.16,  maxSpeed:33, torque:16.0, offroad:0.96, drift:0.42},
  hyper: {name:'Obsidian Apex Hyper',  glb:'gt',    color:0x141a24, caliper:0xff9c1a, metalness:0.90, rough:0.12, clearcoat:1.0, lift:0.025, maxSpeed:44, torque:16.8, offroad:0.60, drift:0.30},
  sedan: {name:'Pearl Drift Spec',     glb:'coupe', color:0xf0f4f8, caliper:0x22e8ff, metalness:0.74, rough:0.15, clearcoat:1.0, lift:0.03,  maxSpeed:34, torque:14.6, offroad:0.70, drift:0.18}
};
window.__carSpec=VEHICLE_SPECS.gt;
window.__activeVehicle='gt';
window.__vehicleModels={};
window.__parkedCars=[];

function applyVehicleLivery(root,spec){
  if(!root||!spec)return;
  var col=new THREE.Color(spec.color);
  var cal=new THREE.Color(spec.caliper||0xff2233);
  root.traverse(function(o){
    if(!o.isMesh)return;
    var mats=Array.isArray(o.material)?o.material:[o.material];
    mats.forEach(function(m){
      if(!m)return;
      if(m.name==='Paint'){
        m.color.copy(col);
        m.metalness=spec.metalness;
        m.roughness=spec.rough;
        m.envMapIntensity=2.25;
        if('clearcoat' in m){m.clearcoat=spec.clearcoat;m.clearcoatRoughness=0.04;}
      }else if(m.name==='Caliper'){
        m.color.copy(cal);
      }else if(m.name==='Glass'){
        m.envMapIntensity=2.7;
        m.roughness=0.05;
      }
    });
  });
}
window.applyVehicleLivery=applyVehicleLivery;

window.setActiveVehicle=function(kind,announce){
  if(!VEHICLE_SPECS[kind])kind='gt';
  var spec=VEHICLE_SPECS[kind];
  window.__activeVehicle=kind;
  window.__carSpec=spec;
  var useCoupe=(spec.glb==='coupe'&&window.__coupeCarModel);
  var targetModel=useCoupe?window.__coupeCarModel:window.__gtCarModel;
  carGroup.children.forEach(function(ch){
    if(carLightCones.indexOf(ch)>=0||carFlames.indexOf(ch)>=0||
       ch.name==='carStreak'||ch.name==='carTailGlow'||
       ch.isLight||ch===carHeadlight.target)return;
    if(targetModel){
      ch.visible=(ch===targetModel);
    }
  });
  if(targetModel){
    targetModel.position.y=0;
    applyVehicleLivery(targetModel,spec);
    carWheels=['wheelFL','wheelFR','wheelRL','wheelRR'].map(function(n){
      return typeof nodeByName==='function'?nodeByName(targetModel,n+'_spin'):null;}).filter(Boolean);
    carSteerWheels=['wheelFL','wheelFR'].map(function(n){
      return typeof nodeByName==='function'?nodeByName(targetModel,n+'_steer'):null;}).filter(Boolean);
  }
  var sel=document.getElementById('vehicleSelect');
  if(sel&&sel.value!==kind)sel.value=kind;
  if(announce!==false&&typeof toast==='function')
    toast(spec.name,'Walk close & press E to drive');
};

window.summonVehicle=function(kind){
  window.setActiveVehicle(kind,false);
  var spec=VEHICLE_SPECS[kind]||VEHICLE_SPECS.gt;
  var oldX=carState.x,oldZ=carState.z;
  var fwdX=Math.sin(P.facing),fwdZ=Math.cos(P.facing);
  var sx=P.pos.x+fwdX*4.8,sz=P.pos.z+fwdZ*4.8;
  carState.x=sx;carState.z=sz;carState.ry=P.facing+Math.PI/2;carState.speed=0;
  carGroup.position.set(sx,groundAt(sx,sz),sz);
  carGroup.rotation.y=carState.ry;
  carCollider.x=sx;carCollider.z=sz;carCollider.rot=carState.ry;carCollider.active=true;
  if(window.__syncDynamicColliders)window.__syncDynamicColliders();
  if(window.__setGrassHeroPad)window.__setGrassHeroPad(sx,sz);
  else if(window.__refreshGrassNear){window.__refreshGrassNear(oldX,oldZ,4.9);window.__refreshGrassNear(sx,sz,4.9);}
  if(typeof spawnBurst==='function')spawnBurst(sx,groundAt(sx,sz)+0.4,sz,12,2.2,1.2,0xffe49a);
  if(typeof toast==='function')toast(spec.name+' delivered!','Press E beside it to drive');
  if(typeof tone==='function')tone(520,0.14,0.05,'triangle');
};

window.honkCarHorn=function(){
  if(typeof tone==='function'){
    tone(392,0.22,0.075,'sawtooth');
    tone(494,0.22,0.065,'sawtooth',0.02);
  }
  if(typeof npcs!=='undefined'){
    npcs.forEach(function(n){
      if(Math.hypot(n.x-carState.x,n.z-carState.z)<18)n.wave=2.0;
    });
  }
};

/* Called by models.js right after supercar-gt.glb / supercar.glb load so
   every parked car in the world is a REAL sculpted 3D GLB supercar! */
window.__spawnRealParkedFleet=function(gtModel,coupeModel){
  if(window.__parkedFleetSpawned)return;
  window.__parkedFleetSpawned=true;
  var spots=[
    {k:'muscle',x:-33.5,z:-9.5,ry:0.4},   /* Dustfall Town square */
    {k:'suv',   x:-146,z:-64,ry:1.1},     /* Pinefall Hamlet */
    {k:'hyper', x:136,z:91,ry:0.0},       /* Neon City plaza */
    {k:'sedan', x:154,z:98,ry:Math.PI/2}  /* Neon City avenue */
  ];
  spots.forEach(function(sp){
    var spec=VEHICLE_SPECS[sp.k];
    var src=(spec.glb==='coupe'&&coupeModel)?coupeModel:gtModel;
    if(!src)return;
    var clone=src.clone(true);
    clone.traverse(function(o){
      if(o.isMesh&&o.material){
        if(Array.isArray(o.material))o.material=o.material.map(function(m){return m?m.clone():m;});
        else o.material=o.material.clone();
      }
    });
    clone.name='parked-'+sp.k;
    clone.position.set(sp.x,groundAt(sp.x,sp.z)+(spec.lift||0),sp.z);
    clone.rotation.order='YXZ';
    clone.rotation.y=sp.ry;
    applyVehicleLivery(clone,spec);
    var pWheels=['wheelFL','wheelFR','wheelRL','wheelRR'].map(function(n){
      return typeof nodeByName==='function'?nodeByName(clone,n+'_spin'):null;}).filter(Boolean);
    var pSteer=['wheelFL','wheelFR'].map(function(n){
      return typeof nodeByName==='function'?nodeByName(clone,n+'_steer'):null;}).filter(Boolean);
    clone.userData.streamDist=IS_DESKTOP?180:115;
    scene.add(clone);
    if(typeof registerStreamable==='function')registerStreamable(clone);
    else (window.__pendingStreamables=window.__pendingStreamables||[]).push(clone);
    var col={x:sp.x,z:sp.z,hw:1.0,hd:2.4,rot:sp.ry,active:true,tag:'parked-'+sp.k};
    window.__dynamicColliders=window.__dynamicColliders||[];
    window.__dynamicColliders.push(col);
    window.__parkedCars.push({k:sp.k,x:sp.x,z:sp.z,ry:sp.ry,m:clone,col:col,wheels:pWheels,steerWheels:pSteer});
    if(window.__refreshGrassNear)window.__refreshGrassNear(sp.x,sp.z,3.6);
  });
};
/* damp patches along the road: dark matte earth, not sky mirrors
   (blue reflective discs on dry land read as water everywhere) */
(function puddles(){
  var list=[];
  for(var i=0;i<PATH.length-1;i++){
    var ax=PATH[i][0],az=PATH[i][1],bx=PATH[i+1][0],bz=PATH[i+1][1];
    var len=Math.hypot(bx-ax,bz-az),n=Math.floor(len/11);
    for(var j=0;j<n;j++){
      var t=(j+rnd())/n,x=lerp(ax,bx,t)+rr(-2.4,2.4),z=lerp(az,bz,t)+rr(-2.4,2.4);
      var py=heightAt(x,z)+0.03,psx=rr(0.7,1.5),psz=rr(0.55,1.1);
      list.push({p:new THREE.Vector3(x,py,z),ry:rr(0,6.28),
        s:new THREE.Vector3(psx,1,psz)});
      if(window.__registerSmallWater)window.__registerSmallWater(x,py+0.02,z,Math.max(psx,psz)*0.95,'puddle');
    }
  }
  var geo=new THREE.CircleGeometry(1,18);geo.rotateX(-Math.PI/2);
  var pAlpha=canvasTex(128,128,function(g,w,h){
    var gr=g.createRadialGradient(w/2,h/2,w*0.08,w/2,h/2,w*0.49);
    gr.addColorStop(0,'rgba(255,255,255,0.85)');
    gr.addColorStop(0.55,'rgba(255,255,255,0.32)');
    gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
  });
  pAlpha.wrapS=pAlpha.wrapT=THREE.ClampToEdgeWrapping;
  var mat=std({color:0x4a3e2e,alphaMap:pAlpha,transparent:true,opacity:0.14,roughness:0.65,metalness:0.05,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  mat.envMapIntensity=0.18;
  instanced(geo,mat,list,false);
})();
/* flowering vines on cabins and fences */
(function floweringVines(){
  var blooms=[],leaves=[];
  var spots=[[-46,-20],[-31,-24],[-48,-4],[-30,-3],[-40,-33],[96,-58],[-30,30]];
  spots.forEach(function(sp){
    for(var i=0;i<46;i++){
      var a=rr(0,6.28),rad=rr(2.6,5.2);
      var x=sp[0]+Math.cos(a)*rad,z=sp[1]+Math.sin(a)*rad;
      var y=heightAt(x,z)+rr(0.3,3.1);
      blooms.push({p:new THREE.Vector3(x,y,z),s:new THREE.Vector3(1,1,1),
        c:new THREE.Color([0xffa8c8,0xff8fb3,0xfff3d6,0xd96a8a][Math.floor(rnd()*4)])});
      if(i%2===0)leaves.push({p:new THREE.Vector3(x+rr(-0.2,0.2),y-0.14,z+rr(-0.2,0.2)),
        s:new THREE.Vector3(1,0.7,1),
        c:tmpCol.setHSL(0.28,0.4,rr(0.6,0.85)).clone()});
    }
  });
  instanced(new THREE.IcosahedronGeometry(0.085,0),
    std({color:0xffffff,roughness:0.6,emissive:0x2a1218}),blooms,false);
  instanced(new THREE.IcosahedronGeometry(0.14,0),MAT.leaf,leaves,false);
})();
/* falling petals / leaves — standard material so the sun lights them
   and tree/house shadows shade them; wind-blown with tumbling */
(function fallingPetals(){
  var N=Math.round(380*QF);
  var geo=new THREE.PlaneGeometry(0.16,0.11);
  var mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.75,
    side:THREE.DoubleSide});
  mat.envMapIntensity=0.45;
  var mesh=new THREE.InstancedMesh(geo,mat,N);
  mesh.castShadow=false;mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  scene.add(mesh);
  var cols=[0xffa8c8,0xffc2d4,0xfff3d6,0xf2c94c,0xd98a4f,0xa8c686];
  var parts=[];
  for(var i=0;i<N;i++){
    parts.push({x:rr(-55,55),y:rr(0,15),z:rr(-55,55),
      fall:rr(0.45,1.05),phase:rr(0,9),spin:rr(1.2,3.4),scale:rr(0.75,1.5)});
    mesh.setColorAt(i,tmpCol.set(cols[Math.floor(rnd()*cols.length)]));
  }
  var dummyP=new THREE.Object3D();
  /* scattered petals resting on the ground */
  var groundList=[];
  for(var gi=0;gi<850;gi++){
    var gx,gz;
    if(rnd()<0.55&&treePts.length){
      var tp=treePts[Math.floor(rnd()*treePts.length)];
      gx=tp.x+rr(-4.5,4.5);gz=tp.z+rr(-4.5,4.5);
    }else{gx=rr(-90,90);gz=rr(-90,100);}
    var gh=heightAt(gx,gz);
    if(gh<0.35)continue;
    groundList.push({p:new THREE.Vector3(gx,gh+0.05,gz),ry:rr(0,6.28),
      rx:-Math.PI/2+rr(-0.25,0.25),s:new THREE.Vector3(rr(0.8,1.6),rr(0.8,1.6),1),
      c:new THREE.Color(cols[Math.floor(rnd()*cols.length)])});
  }
  var gGeo=new THREE.PlaneGeometry(0.17,0.12);
  var gMesh=instanced(gGeo,mat.clone(),groundList,false);
  gMesh.receiveShadow=true;
  surrealUpdaters.push(function(dt,t){
    var wind=windNow(t);
    for(var k=0;k<N;k++){
      var pt=parts[k];
      pt.y-=pt.fall*dt;
      pt.x+=(wind.x*0.55+Math.sin(t*1.7+pt.phase)*0.85)*dt;
      pt.z+=(wind.z*0.55+Math.cos(t*1.4+pt.phase)*0.85)*dt;
      var gy=groundAt(P.pos.x+pt.x,P.pos.z+pt.z);
      if(pt.y<0.06||Math.abs(pt.x)>58||Math.abs(pt.z)>58){
        pt.x=rr(-55,55)-wind.x*4;pt.z=rr(-55,55)-wind.z*4;
        pt.y=rr(8,16);
      }
      dummyP.position.set(P.pos.x+pt.x,gy+pt.y,P.pos.z+pt.z);
      dummyP.rotation.set(t*pt.spin+pt.phase,t*pt.spin*0.7+pt.phase*2,
        Math.sin(t*2.1+pt.phase)*0.9);
      dummyP.scale.setScalar(pt.scale);
      dummyP.updateMatrix();
      mesh.setMatrixAt(k,dummyP.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  });
})();

/* ---------- Mud / Dirt Car Tire Tracks (pooled InstancedMesh ring buffer) ---------- */
(function carTireTracks(){
  var MAX_TRACKS=IS_DESKTOP?96:56;
  var trackGeo=new THREE.PlaneGeometry(0.38,1.18);
  trackGeo.rotateX(-Math.PI/2);
  var treadTex=canvasTex(64,128,function(gg,w,h){
    gg.clearRect(0,0,w,h);
    gg.fillStyle='rgba(34,22,12,0.78)';
    for(var y=6;y<h-6;y+=16){
      gg.fillRect(6,y,w*0.38,9);
      gg.fillRect(w*0.52,y+6,w*0.38,9);
    }
  });
  var trackMat=std({
    map:treadTex,transparent:true,opacity:0.60,depthWrite:false,roughness:0.95,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3
  });
  var trackMesh=new THREE.InstancedMesh(trackGeo,trackMat,MAX_TRACKS);
  trackMesh.name='car-tire-tracks';
  trackMesh.frustumCulled=false;
  var dummy=new THREE.Object3D();
  dummy.position.set(0,-999,0);dummy.scale.set(0,0,0);dummy.updateMatrix();
  for(var i=0;i<MAX_TRACKS;i++)trackMesh.setMatrixAt(i,dummy.matrix);
  trackMesh.instanceMatrix.needsUpdate=true;
  scene.add(trackMesh);
  var head=0,lastX=1e9,lastZ=1e9;
  surrealUpdaters.push(function(){
    if(typeof driving==='undefined'||!driving||typeof carState==='undefined')return;
    var sp=Math.abs(carState.speed||0);
    if(sp<0.8)return;
    if(window.__isInCity&&window.__isInCity(carState.x,carState.z))return;
    var dist=Math.hypot(carState.x-lastX,carState.z-lastZ);
    if(dist<0.92)return;
    lastX=carState.x;lastZ=carState.z;
    var sideX=Math.cos(carState.ry),sideZ=-Math.sin(carState.ry);
    var fwdX=Math.sin(carState.ry),fwdZ=Math.cos(carState.ry);
    [-0.90,0.90].forEach(function(off){
      var wx=carState.x+sideX*off-fwdX*1.38;
      var wz=carState.z+sideZ*off-fwdZ*1.38;
      var wy=groundAt(wx,wz)+0.045;
      if(wy<(window.WATER_LEVEL||-0.22)+0.02)return;
      dummy.position.set(wx,wy,wz);
      dummy.rotation.set(0,carState.ry,0);
      dummy.scale.set(1,1,1);
      dummy.updateMatrix();
      trackMesh.setMatrixAt(head,dummy.matrix);
      head=(head+1)%MAX_TRACKS;
    });
    trackMesh.instanceMatrix.needsUpdate=true;
  });
})();




