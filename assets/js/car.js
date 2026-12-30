/* AETHERIA — Twin Worlds · assets/js/car.js — drivable supercar.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- drivable supercar + falling petals ---------- */
var driving=false;
var carState={x:-3.8,z:50.2,ry:-2.48,speed:0,steer:0,wheelSpin:0};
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
  wheel(-0.88,1.52,true);wheel(0.88,1.52,true);
  wheel(-0.9,-1.55,false);wheel(0.9,-1.55,false);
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
  var padMat=std({map:texDirt,color:0x9a8a74,roughness:0.97,metalness:0});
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
var carCollider={x:carState.x,z:carState.z,r:1.55};
colliders.push(carCollider);

/* ---------- multi-vehicle fleet (5 distinct clear-coat cars) ---------- */
var VEHICLE_SPECS={
  gt:    {name:'GT Supercar',      color:0x9e0b0f, maxSpeed:38, torque:14.0, offroad:0.68, drift:0.32},
  muscle:{name:'Neon Interceptor', color:0x17408a, maxSpeed:35, torque:17.2, offroad:0.72, drift:0.24},
  suv:   {name:'Outback 4x4 SUV',  color:0x6b6344, maxSpeed:29, torque:15.5, offroad:0.96, drift:0.46},
  hyper: {name:'Apex Hypercar',    color:0x181b20, maxSpeed:44, torque:16.2, offroad:0.58, drift:0.30},
  sedan: {name:'Drift Sedan',      color:0xe8edf2, maxSpeed:32, torque:13.2, offroad:0.70, drift:0.18}
};
window.__carSpec=VEHICLE_SPECS.gt;
window.__activeVehicle='gt';
window.__vehicleModels={};

function buildCustomVehicleMesh(kind){
  var spec=VEHICLE_SPECS[kind]||VEHICLE_SPECS.muscle;
  var vg=new THREE.Group();vg.name='veh-'+kind;
  var paint=new THREE.MeshPhysicalMaterial({color:spec.color,metalness:kind==='suv'?0.28:0.78,
    roughness:kind==='hyper'?0.22:0.20,clearcoat:1.0,clearcoatRoughness:0.04});
  paint.envMapIntensity=2.1;
  var glass=new THREE.MeshPhysicalMaterial({color:0x070d14,metalness:0.88,
    roughness:0.04,clearcoat:1.0,transparent:true,opacity:0.94});
  glass.envMapIntensity=2.5;
  var trim=std({color:0x16191e,roughness:0.52,metalness:0.45});
  var chrome=std({color:0xdce2e8,roughness:0.14,metalness:0.96});
  var tireM=std({color:0x181818,roughness:0.94});
  var accent=std({color:kind==='hyper'?0xff8a1e:kind==='muscle'?0xf4f6fa:0x2ee8ff,
    emissive:kind==='hyper'?0xff6a00:kind==='sedan'?0x1bc4ff:0x000000,
    emissiveIntensity:kind==='hyper'?0.55:kind==='sedan'?0.35:0,roughness:0.28});

  if(kind==='suv'){
    /* Outback 4x4 high-clearance SUV with bull bar, roof rack & spare */
    vg.add(box(1.96,0.68,4.65,paint,0,0.82,0));
    vg.add(box(1.80,0.62,2.55,paint,0,1.46,-0.25));
    vg.add(box(1.84,0.44,2.22,glass,0,1.46,-0.22));
    vg.add(box(1.98,0.16,0.22,trim,0,0.64,2.40)); /* front bull bar */
    vg.add(box(1.52,0.10,1.80,trim,0,1.82,-0.32)); /* roof rack */
    vg.add(box(1.24,0.09,0.10,new THREE.MeshBasicMaterial({color:0xfff2c2}),0,1.88,0.62)); /* LED bar */
    var spare=cyl(0.42,0.42,0.26,tireM,0,1.02,-2.42,14);
    spare.rotation.x=Math.PI/2;vg.add(spare);
    vg.add(box(1.96,0.18,0.24,trim,0,0.58,-2.35));
    [-0.96,0.96].forEach(function(wx){
      [1.46,-1.44].forEach(function(wz){
        var wh=cyl(0.46,0.46,0.34,tireM,wx,0.46,wz,14);wh.rotation.z=Math.PI/2;vg.add(wh);
        var rm=cyl(0.24,0.24,0.36,chrome,wx,0.46,wz,10);rm.rotation.z=Math.PI/2;vg.add(rm);
      });
    });
  }else if(kind==='muscle'){
    /* Neon Interceptor coupe: wide stance, blower hood scoop, twin stripes */
    vg.add(box(1.96,0.56,4.72,paint,0,0.60,0));
    vg.add(box(1.60,0.44,1.95,glass,0,1.06,-0.20));
    vg.add(box(1.56,0.06,1.85,paint,0,1.28,-0.20));
    /* twin racing stripes */
    [-0.22,0.22].forEach(function(sx){
      vg.add(box(0.18,0.025,4.68,accent,sx,0.89,0));
    });
    vg.add(box(0.56,0.18,0.88,chrome,0,0.96,1.25)); /* supercharger scoop */
    vg.add(box(1.88,0.08,0.30,trim,0,0.94,-2.22)); /* lip spoiler */
    vg.add(box(1.98,0.16,0.24,chrome,0,0.36,2.38)); /* front bumper */
    [-0.94,0.94].forEach(function(wx){
      [1.48,-1.52].forEach(function(wz){
        var wh=cyl(0.38,0.38,0.32,tireM,wx,0.38,wz,14);wh.rotation.z=Math.PI/2;vg.add(wh);
        var rm=cyl(0.24,0.24,0.34,chrome,wx,0.38,wz,10);rm.rotation.z=Math.PI/2;vg.add(rm);
      });
    });
  }else if(kind==='hyper'){
    /* Apex Hypercar: ultra-low wedge, gold rims, amber aero splitter & huge GT wing */
    var gold=std({color:0xd8a842,roughness:0.24,metalness:0.95});
    vg.add(box(2.04,0.44,4.78,paint,0,0.46,0));
    vg.add(box(1.52,0.36,1.86,glass,0,0.84,0.06));
    vg.add(box(2.14,0.06,0.52,accent,0,0.20,2.24)); /* glowing amber splitter */
    vg.add(box(2.08,0.07,0.50,accent,0,0.28,-2.28)); /* rear diffuser */
    vg.add(box(2.16,0.055,0.46,paint,0,1.14,-2.16)); /* giant GT wing */
    [-0.64,0.64].forEach(function(sx){vg.add(box(0.06,0.48,0.16,trim,sx,0.88,-2.10));});
    [-0.98,0.98].forEach(function(wx){
      [1.52,-1.54].forEach(function(wz){
        var wh=cyl(0.36,0.36,0.34,tireM,wx,0.36,wz,14);wh.rotation.z=Math.PI/2;vg.add(wh);
        var rm=cyl(0.25,0.25,0.36,gold,wx,0.36,wz,10);rm.rotation.z=Math.PI/2;vg.add(rm);
      });
    });
  }else{
    /* Drift Sedan: pearl white widebody JDM sedan + ducktail + cyan underglow */
    vg.add(box(1.90,0.54,4.55,paint,0,0.58,0));
    vg.add(box(1.62,0.48,2.22,glass,0,1.06,-0.12));
    vg.add(box(1.56,0.06,1.98,paint,0,1.31,-0.12));
    vg.add(box(1.98,0.12,4.10,trim,0,0.24,0)); /* side skirts */
    vg.add(box(1.78,0.08,0.26,trim,0,0.92,-2.16)); /* ducktail wing */
    var glow=box(1.58,0.025,3.8,new THREE.MeshBasicMaterial({color:0x1bc4ff,transparent:true,opacity:0.7}),0,0.14,0);
    vg.add(glow);
    [-0.92,0.92].forEach(function(wx){
      [1.42,-1.42].forEach(function(wz){
        var wh=cyl(0.36,0.36,0.30,tireM,wx,0.36,wz,14);wh.rotation.z=Math.PI/2;vg.add(wh);
        var rm=cyl(0.23,0.23,0.32,chrome,wx,0.36,wz,10);rm.rotation.z=Math.PI/2;vg.add(rm);
      });
    });
  }
  /* crisp LED headlights + taillight strip */
  var hlM=new THREE.MeshBasicMaterial({color:0xdff2ff});
  var tlM=new THREE.MeshBasicMaterial({color:0xff2036});
  [-0.64,0.64].forEach(function(lx){
    vg.add(box(0.42,0.09,0.06,hlM,lx,kind==='suv'?0.98:0.58,kind==='suv'?2.33:2.36));
  });
  vg.add(box(1.62,0.08,0.06,tlM,0,kind==='suv'?1.04:0.64,kind==='suv'?-2.33:-2.36));
  vg.traverse(function(o){if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  if(typeof mergeStatic==='function')mergeStatic(vg);
  return vg;
}

/* Pre-build the 4 extra vehicles cleanly inside carGroup (hidden until selected) */
['muscle','suv','hyper','sedan'].forEach(function(k){
  var m=buildCustomVehicleMesh(k);
  m.visible=false;
  carGroup.add(m);
  window.__vehicleModels[k]=m;
});

window.setActiveVehicle=function(kind,announce){
  if(!VEHICLE_SPECS[kind])kind='gt';
  window.__activeVehicle=kind;
  window.__carSpec=VEHICLE_SPECS[kind];
  /* toggle GT GLB / custom vehicle bodies */
  carGroup.children.forEach(function(ch){
    if(carLightCones.indexOf(ch)>=0||carFlames.indexOf(ch)>=0||
       ch.name==='carStreak'||ch.name==='carTailGlow'||
       ch.isLight||ch===carHeadlight.target)return;
    var isCustom=ch.name&&ch.name.indexOf('veh-')===0;
    if(kind==='gt'){
      if(isCustom)ch.visible=false;
      else if(window.__gtCarModel)ch.visible=(ch===window.__gtCarModel);
      else ch.visible=true;
    }else{
      ch.visible=(ch.name==='veh-'+kind);
    }
  });
  var sel=document.getElementById('vehicleSelect');
  if(sel&&sel.value!==kind)sel.value=kind;
  if(announce!==false&&typeof toast==='function')
    toast(VEHICLE_SPECS[kind].name,'Ready to drive · Press E near car');
};

window.summonVehicle=function(kind){
  window.setActiveVehicle(kind,false);
  var fwdX=Math.sin(P.facing),fwdZ=Math.cos(P.facing);
  var sx=P.pos.x+fwdX*4.8,sz=P.pos.z+fwdZ*4.8;
  carState.x=sx;carState.z=sz;carState.ry=P.facing+Math.PI/2;carState.speed=0;
  carGroup.position.set(sx,groundAt(sx,sz),sz);
  carGroup.rotation.y=carState.ry;
  carCollider.x=sx;carCollider.z=sz;
  if(typeof spawnBurst==='function')spawnBurst(sx,groundAt(sx,sz)+0.4,sz,12,2.2,1.2,0xffe49a);
  if(typeof toast==='function')toast(VEHICLE_SPECS[kind||'gt'].name+' delivered!','Walk close & press E to drive');
  if(typeof tone==='function')tone(520,0.14,0.05,'triangle');
};

window.honkCarHorn=function(){
  if(typeof tone==='function'){
    tone(392,0.22,0.075,'sawtooth');
    tone(494,0.22,0.065,'sawtooth',0.02);
  }
  /* startled NPCs nearby look up/step back */
  if(typeof npcs!=='undefined'){
    npcs.forEach(function(n){
      if(Math.hypot(n.x-carState.x,n.z-carState.z)<18)n.wave=2.0;
    });
  }
};

/* Parked showcase fleet across the open world so players discover cars naturally */
window.__parkedCars=[];
(function parkedShowcaseFleet(){
  var spots=[
    {k:'muscle',x:-33.5,z:-9.5,ry:0.4},   /* Dustfall Town square */
    {k:'suv',   x:-146,z:-64,ry:1.1},     /* Pinefall Hamlet */
    {k:'hyper', x:136,z:91,ry:0.0},       /* Neon City plaza */
    {k:'sedan', x:154,z:98,ry:Math.PI/2}  /* Neon City avenue */
  ];
  spots.forEach(function(sp){
    var m=buildCustomVehicleMesh(sp.k);
    m.name='parked-'+sp.k;
    m.position.set(sp.x,groundAt(sp.x,sp.z),sp.z);
    m.rotation.y=sp.ry;
    m.userData.streamDist=IS_DESKTOP?190:130;
    scene.add(m);
    if(typeof registerStreamable==='function')registerStreamable(m);
    else (window.__pendingStreamables=window.__pendingStreamables||[]).push(m);
    var col={x:sp.x,z:sp.z,r:1.7};
    colliders.push(col);
    window.__parkedCars.push({k:sp.k,x:sp.x,z:sp.z,ry:sp.ry,m:m,col:col});
  });
})();
/* damp patches along the road: dark matte earth, not sky mirrors
   (blue reflective discs on dry land read as water everywhere) */
(function puddles(){
  var list=[];
  for(var i=0;i<PATH.length-1;i++){
    var ax=PATH[i][0],az=PATH[i][1],bx=PATH[i+1][0],bz=PATH[i+1][1];
    var len=Math.hypot(bx-ax,bz-az),n=Math.floor(len/11);
    for(var j=0;j<n;j++){
      var t=(j+rnd())/n,x=lerp(ax,bx,t)+rr(-2.4,2.4),z=lerp(az,bz,t)+rr(-2.4,2.4);
      list.push({p:new THREE.Vector3(x,heightAt(x,z)+0.03,z),ry:rr(0,6.28),
        s:new THREE.Vector3(rr(0.7,1.5),1,rr(0.55,1.1))});
    }
  }
  var geo=new THREE.CircleGeometry(1,18);geo.rotateX(-Math.PI/2);
  var mat=std({color:0x3d3428,transparent:true,opacity:0.32,roughness:0.95,metalness:0});
  mat.envMapIntensity=0.04;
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




