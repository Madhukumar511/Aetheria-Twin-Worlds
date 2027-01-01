/* AETHERIA — Twin Worlds · assets/js/modes.js — modes, car circuit map, transitions.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- modes: Open World / Car Mode / Sky Dive + portals ---------- */
var gameMode='open',transitioning=null,skydiving=false,chuteOut=false;
var CM=MAP_CIRCUIT.center||{x:0,z:3400,y:8}; /* far outside the big world */
var carCheckpoint=0,carLap=1,carLapStart=0,skyRingsGot=0;
var trafficCars=[],nearMissScore=0,nearMissCombo=0;
var portalGroup=new THREE.Group();portalGroup.name='portal';
(function buildPortal(){
  var ring=new THREE.Mesh(new THREE.TorusGeometry(1.65,0.09,12,44),
    std({color:0x3a2a12,emissive:0xd9a441,emissiveIntensity:1.8,roughness:0.3}));
  ring.position.y=1.75;portalGroup.add(ring);
  var ring2=new THREE.Mesh(new THREE.TorusGeometry(1.42,0.045,10,40),
    std({color:0x3a2c10,emissive:0xffc95e,emissiveIntensity:2.0,roughness:0.3}));
  ring2.position.y=1.75;portalGroup.add(ring2);
  var swirlTex=canvasTex(256,256,function(g,w,h){
    g.clearRect(0,0,w,h);
    for(var i=0;i<70;i++){
      g.strokeStyle='rgba(255,'+(190+Math.floor(rnd()*50))+','+
        (90+Math.floor(rnd()*70))+','+rr(0.25,0.8)+')';
      g.lineWidth=rr(1.5,4.5);
      g.beginPath();
      g.arc(w/2,h/2,rr(14,118),rnd()*6.28,rnd()*6.28+rr(0.8,2.4));
      g.stroke();
    }
    var gr=g.createRadialGradient(128,128,4,128,128,126);
    gr.addColorStop(0,'rgba(255,255,255,.85)');
    gr.addColorStop(0.4,'rgba(255,205,110,.35)');
    gr.addColorStop(1,'rgba(217,164,65,0)');
    g.fillStyle=gr;g.beginPath();g.arc(128,128,126,0,7);g.fill();
  });
  swirlTex.wrapS=swirlTex.wrapT=THREE.ClampToEdgeWrapping;
  var disc=new THREE.Mesh(new THREE.CircleGeometry(1.58,40),
    new THREE.MeshBasicMaterial({map:swirlTex,transparent:true,opacity:0.92,
      depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
  disc.position.y=1.75;portalGroup.add(disc);
  portalGroup.userData.disc=disc;
  portalGroup.userData.ring=ring;
  var gl=glowSprite(0xffc95e,7.5,0.55);gl.position.y=1.75;portalGroup.add(gl);
  var pl=new THREE.PointLight(0xffc95e,26,20,1.8);
  pl.visible=false;
  pl.position.y=1.9;portalGroup.add(pl);
  portalGroup.visible=false;
  scene.add(portalGroup);
})();
/* parachute (orange canopy) attached to the player */
var chuteGroup=new THREE.Group();chuteGroup.name='chute';
(function buildChute(){
  var stripeTex=canvasTex(256,128,function(g,w,h){
    for(var i=0;i<8;i++){
      g.fillStyle=i%2?'#f2f2ea':'#e86a1e';
      g.fillRect(i*w/8,0,w/8,h);
    }
  },1,1);
  var canopy=new THREE.Mesh(
    new THREE.SphereGeometry(1.65,20,10,0,Math.PI*2,0,Math.PI/2),
    std({map:stripeTex,roughness:0.75,side:THREE.DoubleSide}));
  canopy.scale.y=0.52;canopy.position.y=3.25;canopy.castShadow=true;
  chuteGroup.add(canopy);
  for(var i=0;i<8;i++){
    var a=i/8*Math.PI*2;
    var cord=cyl(0.008,0.008,1.95,MAT.woodDark,
      Math.cos(a)*0.82,2.32,Math.sin(a)*0.82,4);
    cord.rotation.z=Math.cos(a)*0.72;
    cord.rotation.x=-Math.sin(a)*0.72;
    chuteGroup.add(cord);
  }
  chuteGroup.visible=false;
  scene.add(chuteGroup);
})();
/* jump plane for the sky-dive exit */
var jumpPlane=new THREE.Group();jumpPlane.name='jumpPlane';
(function buildPlane(){
  var white=std({color:0xe8ecf0,roughness:0.32,metalness:0.35});
  white.envMapIntensity=1.3;
  var orange=std({color:0xe86a1e,roughness:0.4,metalness:0.2});
  var fus=new THREE.Mesh(new THREE.CylinderGeometry(1.05,0.82,9.5,18),white);
  fus.rotation.x=Math.PI/2;fus.castShadow=true;jumpPlane.add(fus);
  var nose=new THREE.Mesh(new THREE.SphereGeometry(1.02,18,13),white);
  nose.scale.z=1.25;nose.position.z=4.7;jumpPlane.add(nose);
  var cockpit=box(1.35,0.55,1.5,MAT.glassDark,0,0.62,4.15);jumpPlane.add(cockpit);
  var stripe=box(2.14,0.34,8.6,orange,0,-0.18,0);jumpPlane.add(stripe);
  var wing=box(13.5,0.16,1.9,white,0,0.92,0.7);jumpPlane.add(wing);
  [-1,1].forEach(function(sd){
    var tip=box(0.16,0.85,1.7,orange,sd*6.7,1.2,0.7);jumpPlane.add(tip);
    var engine=cyl(0.42,0.38,1.7,white,sd*3.1,0.55,1.15,14);
    engine.rotation.x=Math.PI/2;jumpPlane.add(engine);
    var prop=new THREE.Group();prop.position.set(sd*3.1,0.55,2.15);
    for(var bi=0;bi<3;bi++){
      var blade=box(0.13,1.65,0.04,MAT.woodDark,0,0,0);
      blade.rotation.z=bi*Math.PI*2/3;prop.add(blade);
    }
    jumpPlane.add(prop);
    (jumpPlane.userData.props=jumpPlane.userData.props||[]).push(prop);
    var door=box(0.06,1.5,1.05,MAT.iron,sd*1.04,0,-2.9);jumpPlane.add(door);
  });
  var tailWing=box(4.6,0.13,1.15,white,0,0.55,-4.55);jumpPlane.add(tailWing);
  var fin=box(0.13,1.9,1.5,orange,0,1.25,-4.55);jumpPlane.add(fin);
  jumpPlane.visible=false;
  scene.add(jumpPlane);
})();
var planeState={active:false,t:0};
/* cloud layer to fall through */
var diveClouds=[];
(function makeDiveClouds(){
  for(var i=0;i<42;i++){
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xfff2e2,
      transparent:true,opacity:rr(0.4,0.75),depthWrite:false}));
    s.position.set(rr(-150,150),rr(95,225),rr(-40,210));
    var w=rr(45,105);s.scale.set(w,w*0.36,1);
    s.visible=false;
    scene.add(s);diveClouds.push(s);
  }
})();
/* sky rings */
var skyRings=[];
(function makeSkyRings(){
  var spots=[[0,215,112],[-16,168,72],[14,126,36],[-10,86,8],[6,48,-16]];
  spots.forEach(function(sp,i){
    var ring=new THREE.Mesh(new THREE.TorusGeometry(4.6,0.24,10,36),
      std({color:0x4a2c10,emissive:0xffa63e,emissiveIntensity:1.7,roughness:0.35}));
    ring.position.set(sp[0],sp[1],sp[2]);
    ring.rotation.x=Math.PI/2.6;
    ring.visible=false;
    scene.add(ring);
    skyRings.push({mesh:ring,x:sp[0],y:sp[1],z:sp[2],got:false});
  });
})();
/* ---------- Car Mode map: coastal circuit ---------- */
var trackCheckpoints=[];
var circuitGroup=null;
(function buildCarMap(){
  var g=new THREE.Group();scene.add(g);
  circuitGroup=g;
  /* the circuit island sits far outside the 2,560 m world: it must
     not render (or frustum-test) during Open World / Sky Dive */
  g.visible=false;
  var island=new THREE.Mesh(new THREE.CircleGeometry(172,48),
    std({color:0x5d7a3e,roughness:0.95}));
  island.rotation.x=-Math.PI/2;island.position.set(CM.x,CM.y-0.06,CM.z);
  island.receiveShadow=true;g.add(island);
  var sand=new THREE.Mesh(new THREE.RingGeometry(158,176,48),
    std({color:0xd8c096,roughness:0.95}));
  sand.rotation.x=-Math.PI/2;sand.position.set(CM.x,CM.y-0.03,CM.z);
  sand.receiveShadow=true;g.add(sand);
  var sea=new THREE.Mesh(new THREE.CircleGeometry(420,40),
    std({color:0x2e7d96,transparent:true,opacity:0.9,roughness:0.06,metalness:0.1}));
  sea.material.envMapIntensity=2.0;
  sea.rotation.x=-Math.PI/2;sea.position.set(CM.x,CM.y-1.6,CM.z);
  g.add(sea);
  /* track ribbon (ellipse circuit) */
  var trackTex=canvasTex(512,512,function(gg,w,h){
    gg.fillStyle='#34373b';gg.fillRect(0,0,w,h);
    speckle(gg,w,h,13000,['#282a2d','#42464a','#4e5257'],1,3);
    for(var ci=0;ci<20;ci++){
      gg.strokeStyle='rgba(14,14,16,.85)';gg.lineWidth=rr(1,2.4);
      var cx=rnd()*w,cy=rnd()*h;gg.beginPath();gg.moveTo(cx,cy);
      for(var seg=0;seg<6;seg++){cx+=rr(-30,30);cy+=rr(8,40);gg.lineTo(cx,cy);}
      gg.stroke();
    }
    gg.fillStyle='rgba(240,240,232,.9)';
    gg.fillRect(16,0,8,h);gg.fillRect(w-24,0,8,h);
    gg.fillStyle='rgba(240,205,110,.85)';
    gg.fillRect(w/2-5,30,10,140);
    for(var di=0;di<1800;di++){
      gg.fillStyle='rgba(120,96,64,.3)';
      gg.fillRect(rnd()<0.5?rnd()*44:w-rnd()*44,rnd()*h,rr(1,5),rr(1,4));
    }
  },1,1);
  trackTex.wrapS=THREE.ClampToEdgeWrapping;
  trackTex.wrapT=THREE.RepeatWrapping;
  var RX=(MAP_CIRCUIT.radii?MAP_CIRCUIT.radii.x:96),RZ=(MAP_CIRCUIT.radii?MAP_CIRCUIT.radii.z:58),N=140,positions=[],uvs=[],indices=[];
  for(var i=0;i<=N;i++){
    var a=i/N*Math.PI*2;
    var cx=CM.x+Math.cos(a)*RX,cz=CM.z+Math.sin(a)*RZ;
    var nx=Math.cos(a),nz=Math.sin(a);
    [-7.5,7.5].forEach(function(off,k){
      positions.push(cx+nx*off,CM.y+0.05,cz+nz*off);
      uvs.push(k,i/N*46);
    });
    if(i>0){var b=(i-1)*2;indices.push(b,b+2,b+1,b+1,b+2,b+3);}
  }
  var tGeo=new THREE.BufferGeometry();
  tGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  tGeo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  tGeo.setIndex(indices);tGeo.computeVertexNormals();
  /* matte asphalt circuit: dry track, no sky mirror */
  var track=new THREE.Mesh(tGeo,std({map:trackTex,roughness:0.9,metalness:0,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  track.material.envMapIntensity=0.1;
  track.receiveShadow=true;g.add(track);
  /* dark damp sections on the tarmac (matte) */
  var wetPatches=[];
  for(var wpi=0;wpi<90;wpi++){
    var wa=rnd()*Math.PI*2,woff=rr(-4.6,4.6);
    wetPatches.push({
      p:new THREE.Vector3(CM.x+Math.cos(wa)*(RX+woff),CM.y+0.075,
        CM.z+Math.sin(wa)*(RZ+woff*0.72)),
      ry:-wa+rr(-0.25,0.25),
      s:new THREE.Vector3(rr(1.2,2.6),1,rr(3.2,7.5))});
  }
  var wetGeo2=new THREE.CircleGeometry(1,20);wetGeo2.rotateX(-Math.PI/2);
  var wetMat2=std({color:0x20262c,transparent:true,opacity:0.35,
    roughness:0.9,metalness:0,depthWrite:false});
  wetMat2.envMapIntensity=0.05;
  var wetMesh2=instanced(wetGeo2,wetMat2,wetPatches,false);
  wetMesh2.renderOrder=1;wetMesh2.receiveShadow=false;
  /* kerbs + barriers + cones */
  var kerbs=[],barriers=[],cones=[];
  for(var ki=0;ki<110;ki++){
    var ka=ki/110*Math.PI*2;
    [-8.3,8.3].forEach(function(off){
      kerbs.push({p:new THREE.Vector3(CM.x+Math.cos(ka)*(RX+off),CM.y+0.09,
        CM.z+Math.sin(ka)*(RZ+off*0.72)),ry:-ka,
        s:new THREE.Vector3(1,1,1),
        c:new THREE.Color(ki%2?0xc22318:0xf2f2ea)});
    });
  }
  for(var bi2=0;bi2<72;bi2++){
    var ba=bi2/72*Math.PI*2;
    barriers.push({p:new THREE.Vector3(CM.x+Math.cos(ba)*(RX+11.5),CM.y+0.55,
      CM.z+Math.sin(ba)*(RZ+9)),ry:-ba+Math.PI/2,s:new THREE.Vector3(1,1,1),
      c:new THREE.Color(bi2%2?0xd8dee6:0x8a2a22)});
    if(bi2%3===0)cones.push({p:new THREE.Vector3(
      CM.x+Math.cos(ba)*(RX-9.5),CM.y+0.32,CM.z+Math.sin(ba)*(RZ-8)),
      s:new THREE.Vector3(1,1,1)});
  }
  instanced(new THREE.BoxGeometry(4.6,0.16,0.9),
    std({color:0xffffff,roughness:0.7}),kerbs,false,{maxDist:280});
  instanced(new THREE.BoxGeometry(7.6,1.05,0.5),
    std({color:0xffffff,roughness:0.55,metalness:0.25}),barriers,true,{maxDist:280});
  barriers.forEach(function(bp){
    colliders.push({x:bp.p.x,z:bp.p.z,r:1.35});
  });
  instanced(new THREE.ConeGeometry(0.3,0.68,10),
    std({color:0xe86a1e,roughness:0.7}),cones,false,{maxDist:240});
  /* start gantry */
  var gantry=new THREE.Group();
  gantry.position.set(CM.x,CM.y,CM.z-RZ);g.add(gantry);
  [-9,9].forEach(function(off){
    gantry.add(cyl(0.32,0.38,7.5,MAT.iron,off,3.75,0,12));
  });
  var banner=box(19,1.7,0.4,std({color:0x161a21,roughness:0.4,metalness:0.4}),0,7.4,0);
  gantry.add(banner);
  var bannerGlow=box(18.4,0.32,0.44,
    std({color:0x331111,emissive:0xff3344,emissiveIntensity:1.8}),0,6.75,0);
  gantry.add(bannerGlow);
  for(var si=0;si<9;si++)
    gantry.add(box(0.95,0.95,0.42,
      std({color:si%2?0x111111:0xf2f2ea,roughness:0.6}),-8+si*2,8.45,0));
  /* grandstand + floodlights + palms */
  var stand=new THREE.Group();stand.position.set(CM.x-30,CM.y,CM.z-RZ-26);
  boxes.push({x:CM.x-30,z:CM.z-RZ-30,hw:17,hd:7,rot:0});
  g.add(stand);
  for(var row=0;row<5;row++)
    stand.add(box(34,0.8,2.2,MAT.stone,0,0.6+row*0.95,-row*1.9));
  var standRoof=box(36,0.24,13,MAT.roof,0,7.6,-4);standRoof.rotation.x=0.16;
  stand.add(standRoof);
  [-16,16].forEach(function(off){stand.add(cyl(0.22,0.26,7.6,MAT.iron,off,3.8,1.5,10));});
  var crowd=[];
  for(var ci2=0;ci2<260;ci2++){
    var r2=Math.floor(rnd()*5);
    crowd.push({p:new THREE.Vector3(CM.x-30+rr(-16,16),CM.y+1.35+r2*0.95,
      CM.z-RZ-26-r2*1.9+rr(-0.5,0.5)),s:new THREE.Vector3(1,1.25,1),
      c:tmpCol.setHSL(rnd(),rr(0.35,0.7),rr(0.35,0.65)).clone()});
  }
  instanced(new THREE.SphereGeometry(0.24,8,7),
    std({color:0xffffff,roughness:0.85}),crowd,false,{maxDist:240});
  [[-RX-24,-RZ],[RX+24,-RZ],[-RX-24,RZ],[RX+24,RZ],[0,RZ+30]].forEach(function(fp){
    var fx=CM.x+fp[0],fz=CM.z+fp[1];
    var pole=cyl(0.14,0.2,13,MAT.iron,fx,CM.y+6.5,fz,10);g.add(pole);
    colliders.push({x:fx,z:fz,r:0.45});
    var head=box(2.4,0.9,0.3,std({color:0x22262c,emissive:0xfff2cc,
      emissiveIntensity:0.7,roughness:0.4}),fx,CM.y+13.2,fz);
    head.lookAt(CM.x,CM.y,CM.z);g.add(head);
  });
  var palmTrunks=[],palmCrowns=[];
  for(var pi=0;pi<36;pi++){
    var pa=rr(0,6.28),pr=rr(118,152);
    var px=CM.x+Math.cos(pa)*pr,pz=CM.z+Math.sin(pa)*pr*0.82;
    palmTrunks.push({p:new THREE.Vector3(px,CM.y+2.6,pz),rz:rr(-0.16,0.16),
      ry:rr(0,6.28),s:new THREE.Vector3(1,rr(0.85,1.35),1)});
    palmCrowns.push({p:new THREE.Vector3(px,CM.y+5.6,pz),ry:rr(0,6.28),
      s:new THREE.Vector3(rr(2.2,3.1),0.75,rr(2.2,3.1)),
      c:tmpCol.setHSL(0.3,0.42,rr(0.55,0.8)).clone()});
  }
  var palmGeo=new THREE.CylinderGeometry(0.13,0.24,5.6,8);
  instanced(palmGeo,MAT.trunk,palmTrunks,true);
  palmTrunks.forEach(function(pp){colliders.push({x:pp.p.x,z:pp.p.z,r:0.42});});
  instanced(new THREE.IcosahedronGeometry(1,0),MAT.leaf,palmCrowns,true);
  /* checkpoints */
  (MAP_CIRCUIT.checkpoints||[0.25,0.5,0.75,1.0]).forEach(function(frac,i){
    var a=frac*Math.PI*2-Math.PI/2;
    var cxp=CM.x+Math.cos(a)*RX,czp=CM.z+Math.sin(a)*RZ;
    var ring=new THREE.Mesh(new THREE.TorusGeometry(6.4,0.3,10,36),
      std({color:0x3a2c10,emissive:0xffc95e,emissiveIntensity:1.6,roughness:0.35}));
    ring.position.set(cxp,CM.y+4.6,czp);
    ring.rotation.y=-a;
    g.add(ring);
    trackCheckpoints.push({mesh:ring,x:cxp,z:czp});
  });
  /* --- Vale-style circuit dressing: guardrails, forest/mountain
     ring, suspension bridge stretch, city skyline, traffic --- */
  var railMat=std({color:0xb9c2cc,roughness:0.28,metalness:0.9});
  railMat.envMapIntensity=1.6;
  var railPosts=[],railBars=[];
  for(var gi=0;gi<150;gi++){
    var ga2=gi/150*Math.PI*2;
    [-9.6,9.6].forEach(function(off){
      var gx=CM.x+Math.cos(ga2)*(RX+off),gz=CM.z+Math.sin(ga2)*(RZ+off*0.72);
      if(gi%2===0)railPosts.push({p:new THREE.Vector3(gx,CM.y+0.42,gz),
        ry:-ga2,s:new THREE.Vector3(1,1,1)});
      railBars.push({p:new THREE.Vector3(gx,CM.y+0.78,gz),
        ry:-ga2+Math.PI/2,s:new THREE.Vector3(1,1,1)});
      railBars.push({p:new THREE.Vector3(gx,CM.y+0.5,gz),
        ry:-ga2+Math.PI/2,s:new THREE.Vector3(1,0.7,1)});
    });
  }
  instanced(new THREE.BoxGeometry(0.14,0.85,0.14),MAT.iron,railPosts,false);
  instanced(new THREE.BoxGeometry(4.35,0.3,0.07),railMat,railBars,false);
  /* forest ring: layered pines outside the rails + inside island */
  var pineTrunks=[],pineCrowns=[];
  for(var fi2=0;fi2<(SOFTWARE_GL?110:(IS_DESKTOP?420:220));fi2++){
    var fa2=rr(0,6.283),fr2=rnd()<0.72?rr(118,158):rr(18,62);
    var fx2=CM.x+Math.cos(fa2)*fr2,fz2=CM.z+Math.sin(fa2)*fr2*0.84;
    var onTrack=Math.abs(Math.hypot((fx2-CM.x)/RX,(fz2-CM.z)/RZ)-1)<0.16;
    if(onTrack)continue;
    var fh=rr(7,13);
    pineTrunks.push({p:new THREE.Vector3(fx2,CM.y+fh*0.16,fz2),
      ry:rr(0,6.28),rz:rr(-0.04,0.04),
      s:new THREE.Vector3(1,fh*0.34,1)});
    pineCrowns.push({p:new THREE.Vector3(fx2,CM.y+fh*0.62,fz2),
      ry:rr(0,6.28),s:new THREE.Vector3(fh*0.3,fh*0.78,fh*0.3),
      c:tintCol(0.6+rnd()*0.25,0.92,0.62+rnd()*0.16,rr(0.75,1.15))});
  }
  var pineTrunkGeo=new THREE.CylinderGeometry(0.14,0.3,1,7);
  instanced(pineTrunkGeo,MAT.trunk,pineTrunks,true);
  var pineCrownGeo=new THREE.ConeGeometry(1,1,10,3);
  (function jitterCone(geo){
    var pp=geo.attributes.position;
    for(var vi=0;vi<pp.count;vi++){
      var vy=pp.getY(vi);
      if(vy>-0.45&&vy<0.45){
        pp.setX(vi,pp.getX(vi)*(1+(hash2(vi,5)-0.5)*0.42));
        pp.setZ(vi,pp.getZ(vi)*(1+(hash2(vi,9)-0.5)*0.42));
      }
    }
    geo.computeVertexNormals();
  })(pineCrownGeo);
  var pineCrownMesh=instanced(pineCrownGeo,MAT.pine,pineCrowns,true);
  pineCrownMesh.receiveShadow=true;
  /* mountain ring in the fog: noise-warped ridges, not cones */
  var hillMat=std({color:0x5a6a72,roughness:1});
  var hillGeo=new THREE.ConeGeometry(1,1,26,7);
  (function warpHill(geo){
    var pp=geo.attributes.position;
    for(var vi=0;vi<pp.count;vi++){
      var hx=pp.getX(vi),hz=pp.getZ(vi),hy=pp.getY(vi);
      var ang=Math.atan2(hz,hx);
      var warp=1+(fbm(Math.cos(ang)*1.7+6,Math.sin(ang)*1.7+hy*1.8)-0.5)*0.85;
      pp.setX(vi,hx*warp+(fbm(hy*3+2,ang)-0.5)*0.16);
      pp.setZ(vi,hz*warp+(fbm(ang,hy*3+8)-0.5)*0.16);
      if(hy>0.42)pp.setY(vi,hy-(fbm(Math.cos(ang)*3+1,Math.sin(ang)*3)-0.5)*0.14);
    }
    geo.computeVertexNormals();
  })(hillGeo);
  for(var hi2=0;hi2<26;hi2++){
    var ha2=hi2/26*Math.PI*2+rr(-0.08,0.08),hr=rr(300,430);
    var hill=new THREE.Mesh(hillGeo,hillMat);
    var hw=rr(80,150),hh=rr(46,98);
    hill.scale.set(hw,hh,hw*rr(0.7,1.05));
    hill.position.set(CM.x+Math.cos(ha2)*hr,CM.y+hh/2-6,CM.z+Math.sin(ha2)*hr);
    hill.rotation.y=rr(0,6.28);
    g.add(hill);
  }
  /* suspension bridge over the east stretch of the circuit */
  var bridgeMat=std({color:0xd8dee6,roughness:0.35,metalness:0.7});
  bridgeMat.envMapIntensity=1.3;
  var cableMat=std({color:0x2c3138,roughness:0.4,metalness:0.85});
  [-0.32,0.32].forEach(function(ba3){
    var bx=CM.x+Math.cos(ba3)*RX,bz=CM.z+Math.sin(ba3)*RZ;
    [-10.5,10.5].forEach(function(off){
      var tx2=bx+Math.cos(ba3)*off,tz2=bz+Math.sin(ba3)*off*0.72;
      var tower=box(0.9,26,0.9,bridgeMat,tx2,CM.y+13,tz2);
      g.add(tower);
      colliders.push({x:tx2,z:tz2,r:1.1});
    });
    var beam=box(22,0.8,0.8,bridgeMat,bx,CM.y+25.4,bz);
    beam.rotation.y=-ba3;g.add(beam);
  });
  for(var ci3=0;ci3<=40;ci3++){
    var ca3=lerp(-0.32,0.32,ci3/40);
    var sag=25.4-Math.cos((ca3/0.32)*Math.PI/2)*13;
    [-10.5,10.5].forEach(function(off){
      var cx3=CM.x+Math.cos(ca3)*(RX+off),cz3=CM.z+Math.sin(ca3)*(RZ+off*0.72);
      var hanger=cyl(0.035,0.035,sag,cableMat,cx3,CM.y+sag/2+0.4,cz3,5);
      g.add(hanger);
      if(ci3<40){
        var na=lerp(-0.32,0.32,(ci3+1)/40);
        var nsag=25.4-Math.cos((na/0.32)*Math.PI/2)*13;
        var nx3=CM.x+Math.cos(na)*(RX+off),nz3=CM.z+Math.sin(na)*(RZ+off*0.72);
        var segLen=Math.hypot(nx3-cx3,nsag-sag,nz3-cz3);
        var cable=cyl(0.06,0.06,segLen,cableMat,
          (cx3+nx3)/2,CM.y+(sag+nsag)/2+0.4,(cz3+nz3)/2,5);
        cable.lookAt(nx3,CM.y+nsag+0.4,nz3);
        cable.rotateX(Math.PI/2);
        g.add(cable);
      }
    });
  }
  /* distant city skyline across the water */
  var cityMat=std({color:0x39434f,roughness:0.7,metalness:0.3,
    emissive:0xffc98a,emissiveIntensity:0.22});
  for(var si2=0;si2<34;si2++){
    var sa2=lerp(2.5,3.75,si2/33)+rr(-0.02,0.02),sr=rr(255,320);
    var sh=rr(22,68);
    var tower2=box(rr(12,22),sh,rr(12,22),cityMat,
      CM.x+Math.cos(sa2)*sr,CM.y+sh/2-3,CM.z+Math.sin(sa2)*sr,rr(0,3));
    tower2.castShadow=false;
    g.add(tower2);
  }
  /* highway signs */
  [0.7,2.2,3.9,5.4].forEach(function(sa3){
    var sx=CM.x+Math.cos(sa3)*(RX+12.5),sz=CM.z+Math.sin(sa3)*(RZ+9.5);
    var pole=cyl(0.09,0.11,5.2,MAT.iron,sx,CM.y+2.6,sz,8);g.add(pole);
    var sign=box(3.4,1.5,0.1,std({color:0x14532d,roughness:0.5,
      emissive:0x1d7a44,emissiveIntensity:0.35}),sx,CM.y+5.4,sz);
    sign.rotation.y=-sa3+Math.PI/2;g.add(sign);
    colliders.push({x:sx,z:sz,r:0.4});
  });
  /* traffic: simple glossy cars circulating both lanes */
  var trafficCols=[0xb8bcc2,0x7a1f1f,0x1f3a6e,0x2e2e33,0xc7c9cc,0x14532d,0x8a5a1d];
  for(var ti=0;ti<7;ti++){
    var tc=new THREE.Group();
    var tPaint=new THREE.MeshPhysicalMaterial({
      color:trafficCols[ti%trafficCols.length],metalness:0.65,
      roughness:0.3,clearcoat:1,clearcoatRoughness:0.05});
    tPaint.envMapIntensity=1.8;
    var tbody=box(1.82,0.52,4.35,tPaint,0,0.55,0);tc.add(tbody);
    var tcab=box(1.6,0.48,2.1,std({color:0x0a1016,roughness:0.08,metalness:0.6}),
      0,1.0,-0.15);tc.add(tcab);
    var ttail=box(1.66,0.11,0.06,std({color:0x4a0d0d,emissive:0xff1a2e,
      emissiveIntensity:2.6,roughness:0.3}),0,0.72,-2.2);tc.add(ttail);
    var thead=box(1.6,0.1,0.06,std({color:0xdfeaf2,emissive:0xbfe0ff,
      emissiveIntensity:1.6,roughness:0.2}),0,0.66,2.2);tc.add(thead);
    [[-0.82,1.42],[0.82,1.42],[-0.82,-1.42],[0.82,-1.42]].forEach(function(wp){
      var wheel=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.26,16),
        std({color:0x141414,roughness:0.92}));
      wheel.rotation.z=Math.PI/2;
      wheel.position.set(wp[0],0.34,wp[1]);
      wheel.castShadow=true;tc.add(wheel);
    });
    var tglow=glowSprite(0xff2438,2.6,0.42);
    tglow.position.set(0,0.72,-2.4);tc.add(tglow);
    tc.visible=false;tc.userData.noMerge=true;
    g.add(tc);
    trafficCars.push({g:tc,a:ti/7*Math.PI*2+rr(0,0.5),
      lane:ti%2?3.4:-3.4,speed:rr(0.055,0.085)*(ti%2?1:1),
      dir:1,nearMissCd:0,x:0,z:0});
  }
  /* merge the static circuit (gantry, stand, palms, bridge,
     signs...) by material: 300+ meshes -> a few dozen draws.
     Traffic cars (noMerge) stay articulated. */
  if(typeof mergeStatic==='function')mergeStatic(g,function(o){
    var n=o;
    while(n){if(n.userData&&n.userData.noMerge)return true;n=n.parent;}
    return false;
  });
})();
/* ---------- mode transitions ---------- */
var nearMissTimer=null;
function showNearMiss(big,small){
  var el=document.getElementById('nearMiss');
  if(!el)return;
  el.querySelector('.big').textContent=big;
  el.querySelector('.small').textContent=small||'';
  el.classList.add('show');
  clearTimeout(nearMissTimer);
  nearMissTimer=setTimeout(function(){el.classList.remove('show');},1900);
}
function cleanupModeState(){
  keys={};joyVec.x=0;joyVec.y=0;gpVec.x=0;gpVec.y=0;jumpQueued=false;
  if(typeof combat!=='undefined'){
    combat.attack=0;combat.blocking=false;combat.lockOn=false;
    combat.dodge=0;combat.comboCount=0;
  }
  if(typeof hideSubtitle==='function')hideSubtitle();
  if(window.__engineGain)window.__engineGain.gain.value=0;
  if(typeof updateCamera!=='undefined'){
    updateCamera.camFree=1;updateCamera.smoothTarget=null;
  }
  P.vel.set(0,0,0);P.vy=0;P.speedNow=0;
}
window.cleanupModeState=cleanupModeState;
function setModeButtons(){
  if($('modeOpen'))$('modeOpen').classList.toggle('on',gameMode==='open');
  if($('modeCar'))$('modeCar').classList.toggle('on',gameMode==='car');
  if($('modeSky'))$('modeSky').classList.toggle('on',gameMode==='sky');
}
function startModeTransition(target){
  if(transitioning)return;
  if(!started)startGame();
  if(target===gameMode&&!skydiving){
    toast(target==='car'?'Car Mode':target==='sky'?'Sky Dive':'Open World',
      'You are already here');
    return;
  }
  var driveIn=driving&&target==='sky';
  if(riding){riding=false;horseState.x=P.pos.x;horseState.z=P.pos.z;
    horseState.ry=P.facing;
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();}
  if(driving&&!driveIn){
    driving=false;carState.x=P.pos.x;carState.z=P.pos.z;carState.ry=P.facing;carState.speed=0;
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    $('speedo').style.display='none';
    if(window.__engineGain)window.__engineGain.gain.value=0;
    var ex=window.__findSafeExit?window.__findSafeExit(P.pos.x,P.pos.z,P.facing,2.05)
      :{x:P.pos.x+Math.cos(P.facing)*2.05,z:P.pos.z-Math.sin(P.facing)*2.05};
    P.pos.x=ex.x;P.pos.z=ex.z;
    P.pos.y=groundAt(P.pos.x,P.pos.z);
  }
  skydiving=false;chuteOut=false;chuteGroup.visible=false;
  var dirX=Math.sin(P.facing),dirZ=Math.cos(P.facing);
  var px=P.pos.x+dirX*7.5,pz=P.pos.z+dirZ*7.5;
  var py=(gameMode==='car'?CM.y:groundAt(px,pz));
  portalGroup.position.set(px,py,pz);
  portalGroup.rotation.y=P.facing;
  portalGroup.visible=true;
  portalGroup.scale.setScalar(0.2);
  $('portalLab').textContent=target==='car'?'Car Mode':
    target==='sky'?'Sky Dive':'Open World';
  $('portalSub').textContent=target==='car'?'Through the portal · sit in the car':
    target==='sky'?(driveIn?'Drive into the portal':'Run into the portal'):
    'Through the portal · back to Aetheria';
  transitioning={target:target,t:0,phase:'approach',driveIn:driveIn,
    dirX:dirX,dirZ:dirZ,px:px,pz:pz};
  tone(523,0.7,0.05,'sine');tone(784,0.9,0.045,'sine',0.18);
  tone(1046,1.1,0.04,'sine',0.36);
}
function applyMode(target){
  cleanupModeState();
  gameMode=target;
  setModeButtons();
  skydiving=false;chuteOut=false;chuteGroup.visible=false;
  jumpPlane.visible=false;planeState.active=false;
  if(circuitGroup)circuitGroup.visible=(target==='car');
  diveClouds.forEach(function(c){c.visible=target==='sky';});
  skyRings.forEach(function(r){r.mesh.visible=target==='sky';r.got=false;});
  if(target!=='car')trafficCars.forEach(function(tc){tc.g.visible=false;});
  if(target==='open'){
    driving=false;riding=false;
    $('speedo').style.display='none';
    P.pos.set(0,heightAt(0,58),58);P.vel.set(0,0,0);P.vy=0;
    P.facing=Math.PI;camYaw=0;camPitch=0.34;camDist=7.6;
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    if(window.__streamWorldNow)window.__streamWorldNow(0,58,420);
    if(window.__streamOuterNow)window.__streamOuterNow(0,58);
    toast('Aetheria','Open world — Ember and the supercar wait nearby');
    refreshObjective();
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState(
      activeChar==='city'?'city':'frontier',{manual:true,holdMs:1500});
  }else if(target==='car'){
    riding=false;driving=true;
    carState.x=CM.x-7;carState.z=CM.z-57.4;carState.ry=Math.PI/2;
    carState.speed=0;carState.steer=0;
    if(window.__syncDynamicColliders)window.__syncDynamicColliders();
    P.pos.set(carState.x,CM.y,carState.z);
    P.vel.set(0,0,0);P.facing=carState.ry;
    /* low chase camera, close behind the taillight bar */
    camYaw=P.facing+Math.PI;camPitch=0.15;camDist=8.4;
    trafficCars.forEach(function(tc){tc.g.visible=true;});
    nearMissScore=0;nearMissCombo=0;
    carCheckpoint=0;carLap=1;carLapStart=elapsed;
    trackCheckpoints.forEach(function(cp,i){
      cp.mesh.material.emissive.set(i===0?0xffa63e:0xd9a441);
    });
    $('speedo').style.display='block';
    $('speedUnit').textContent='KM/H';
    toast('Car Mode','Coastal circuit — hit every glowing checkpoint');
    setObjective('Car Mode: drive the coastal circuit. Follow the orange checkpoint ring.',
      'Lap 1 · Checkpoint 1 / 4',7);
    noiseBurst(0.35,160,0.1);tone(98,0.7,0.08,'sawtooth');
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('car',
      {manual:true,holdMs:1500});
  }else if(target==='sky'){
    driving=false;riding=false;
    if(window.__engineGain)window.__engineGain.gain.value=0;
    timeHours=16.8; /* late-afternoon dive: warm light, land still readable below */
    skydiving=true;skyRingsGot=0;
    P.pos.set(2,268,150);
    P.vel.set(0,-6,-16);P.vy=-6;
    P.facing=Math.PI;camYaw=0;camPitch=0.22;camDist=11;
    jumpPlane.position.set(7.5,269.5,158);
    jumpPlane.rotation.y=Math.PI;
    jumpPlane.visible=true;
    planeState.active=true;planeState.t=0;
    $('speedo').style.display='block';
    $('speedUnit').textContent='M ALT';
    toast('Sky Dive','Steer with A/D · W dive · S flare · Space parachute');
    setObjective('Sky Dive: steer through the golden rings, then deploy the parachute with Space.',
      'Rings 0 / 5 · Altitude 268 m',8);
    noiseBurst(0.8,900,0.08);
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('sky',
      {manual:true,holdMs:1500});
  }
}
function transitionPhysics(dt){
  var tr=transitioning;
  tr.t+=dt;
  portalGroup.scale.setScalar(Math.min(1,portalGroup.scale.x+dt*2.2));
  portalGroup.userData.disc.rotation.z+=dt*2.6;
  if(tr.phase==='approach'){
    var speed=tr.driveIn?11:(tr.target==='sky'?6.4:3.4);
    P.facing=Math.atan2(tr.dirX,tr.dirZ);
    P.pos.x+=tr.dirX*speed*dt;
    P.pos.z+=tr.dirZ*speed*dt;
    P.pos.y=lerp(P.pos.y,gameMode==='car'?CM.y:groundAt(P.pos.x,P.pos.z),
      clamp(dt*8,0,1));
    P.speedNow=speed;
    P.phase+=dt*speed*1.62;
    P.vel.set(tr.dirX*speed,0,tr.dirZ*speed);
    if(tr.driveIn){
      carState.x=P.pos.x;carState.z=P.pos.z;carState.ry=P.facing;
      carState.speed=speed;carState.wheelSpin+=speed*dt/0.37;
    }
    if(Math.random()<dt*20)
      spawnBurst(tr.px,portalGroup.position.y+1.75,tr.pz,2,1.2,0.6,0xffc95e);
    var dist=Math.hypot(tr.px-P.pos.x,tr.pz-P.pos.z);
    if(dist<1.1||tr.t>3.2){
      tr.phase='fade';tr.t=0;
      $('portalFade').style.opacity='1';
      noiseBurst(0.7,1400,0.09);
      tone(1318,0.9,0.05,'sine');
    }
  }else if(tr.phase==='fade'){
    P.speedNow=0;
    if(tr.t>0.75){
      applyMode(tr.target);
      tr.phase='reveal';tr.t=0;
      $('portalFade').style.opacity='0';
      portalGroup.visible=false;
    }
  }else if(tr.phase==='reveal'){
    if(tr.t>0.8)transitioning=null;
  }
}
function skyPhysics(dt){
  var fwd=0,str=0;
  if(keys.KeyW||keys.ArrowUp)fwd+=1;
  if(keys.KeyS||keys.ArrowDown)fwd-=1;
  if(keys.KeyD||keys.ArrowRight)str+=1;
  if(keys.KeyA||keys.ArrowLeft)str-=1;
  fwd+=joyVec.y+gpVec.y;str+=joyVec.x+gpVec.x;
  fwd=clamp(fwd,-1,1);str=clamp(str,-1,1);
  P.skySteer=str;P.skyFwd=fwd;
  if(P.chuteDeployT>0)P.chuteDeployT-=dt;
  if(jumpQueued){
    jumpQueued=false;
    if(!chuteOut){
      chuteOut=true;chuteGroup.visible=true;P.chuteDeployT=0.9;
      toast('Parachute','Steer your landing with A/D and W/S');
      noiseBurst(0.5,700,0.1);
      spawnBurst(P.pos.x,P.pos.y+2.6,P.pos.z,18,1.6,0.8,0xffffff);
    }
  }
  var fx=-Math.sin(camYaw),fz=-Math.cos(camYaw);
  var rx=-fz,rz=fx;
  var steerPower=chuteOut?7.5:15;
  var targetVX=(fx*fwd+rx*str)*steerPower;
  var targetVZ=(fz*fwd+rz*str)*steerPower;
  if(!chuteOut){targetVX+=fx*9;targetVZ+=fz*9;}
  var blend=clamp(dt*(chuteOut?1.6:0.85),0,1);
  P.vel.x=lerp(P.vel.x,targetVX,blend);
  P.vel.z=lerp(P.vel.z,targetVZ,blend);
  var terminal=chuteOut?-6.2:(fwd>0.3?-58:fwd<-0.3?-30:-44);
  P.vy=lerp(P.vy,terminal,clamp(dt*(chuteOut?2.2:0.55),0,1));
  P.pos.x+=P.vel.x*dt;
  P.pos.z+=P.vel.z*dt;
  P.pos.y+=P.vy*dt;
  var hSpeed=Math.hypot(P.vel.x,P.vel.z);
  if(hSpeed>1.5)P.facing=angleLerp(P.facing,Math.atan2(P.vel.x,P.vel.z),dt*2.4);
  P.speedNow=hSpeed;
  P.phase+=dt*4;
  var rad=Math.hypot(P.pos.x,P.pos.z);
  var playR2=window.PLAY_RADIUS||1140;
  if(rad>playR2){P.pos.x*=playR2/rad;P.pos.z*=playR2/rad;}
  var g=groundAt(P.pos.x,P.pos.z);
  if(P.pos.y<=g+0.05){
    P.pos.y=g;
    var impact=-P.vy;
    skydiving=false;chuteGroup.visible=false;
    $('speedo').style.display='none';
    if(impact>15){
      P.hp=Math.max(10,P.hp-(impact-15)*2.2);
      toast('Hard landing','Deploy the parachute earlier next time');
      spawnBurst(P.pos.x,g+0.3,P.pos.z,24,1.6,1.6,0xd8c49a);
      noiseBurst(0.35,180,0.16);
    }else{
      toast('Touchdown','Rings '+skyRingsGot+' / 5 · Sky Dive again from the top menu');
      spawnBurst(P.pos.x,g+0.3,P.pos.z,16,1.1,1.2,0xffffff);
      tone(523,0.5,0.05,'triangle');tone(784,0.7,0.045,'triangle',0.15);
    }
    if(window.AETHERIA_WATER&&g<window.AETHERIA_WATER.level)
      window.AETHERIA_WATER.impact({type:'actor',x:P.pos.x,z:P.pos.z,
        speed:impact,radius:2.6,strength:clamp(impact/18,0.35,1.4)});
    P.vel.set(0,0,0);P.vy=0;P.grounded=true;
    keys={};jumpQueued=false;
    if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState('frontier',
      {manual:true,holdMs:1500});
    if(typeof animPlay==='function')
      animPlay(impact>9?'jump-land-hard':'sky-chuteLand',0.92);
    setObjective('Landed in Aetheria. Use the top menu for Car Mode or another Sky Dive.',
      'Gold '+P.gold+' / 8 · Rings '+skyRingsGot+' / 5',8);
  }
  if(windGain&&soundOn)windGain.gain.value=0.3+clamp(-P.vy/58,0,1)*0.4;
}
function updateModes(dt,t){
  if(portalGroup.visible&&!transitioning)portalGroup.visible=false;
  if(planeState.active){
    planeState.t+=dt;
    jumpPlane.position.z-=dt*34;
    jumpPlane.position.y+=dt*1.6;
    jumpPlane.position.x+=dt*3.5;
    (jumpPlane.userData.props||[]).forEach(function(pr){pr.rotation.z+=dt*38;});
    if(planeState.t>6){planeState.active=false;jumpPlane.visible=false;}
  }
  if(skydiving){
    $('speedVal').textContent=Math.max(0,Math.round(P.pos.y-groundAt(P.pos.x,P.pos.z)));
    skyRings.forEach(function(r){
      if(r.got)return;
      r.mesh.rotation.z+=dt*0.8;
      var d=Math.hypot(r.x-P.pos.x,r.y-P.pos.y,r.z-P.pos.z);
      if(d<5.4){
        r.got=true;r.mesh.visible=false;skyRingsGot++;
        toast('Ring '+skyRingsGot+' of 5','Altitude '+Math.round(P.pos.y)+' m');
        tone(880,0.35,0.06,'sine');tone(1318,0.5,0.05,'sine',0.1);
        spawnBurst(r.x,r.y,r.z,20,1.8,1.2,0xffc46b);
      }
    });
    if(chuteGroup.visible){
      chuteGroup.rotation.z=Math.sin(t*1.3)*0.08;
      chuteGroup.rotation.x=Math.cos(t*1.1)*0.06;
    }
  }
  if(gameMode==='car'&&driving&&trackCheckpoints.length){
    var cp=trackCheckpoints[carCheckpoint];
    cp.mesh.rotation.z+=dt*0.9;
    var d2=Math.hypot(cp.x-P.pos.x,cp.z-P.pos.z);
    if(d2<10){
      carCheckpoint++;
      if(carCheckpoint>=trackCheckpoints.length){
        carCheckpoint=0;
        var lapTime=(elapsed-carLapStart).toFixed(1);
        toast('Lap '+carLap+' complete',lapTime+' s · Lap '+(carLap+1)+' begins');
        tone(659,0.4,0.06,'triangle');tone(988,0.6,0.055,'triangle',0.14);
        carLap++;carLapStart=elapsed;
      }else{
        toast('Checkpoint '+carCheckpoint+' of 4','Lap '+carLap);
        tone(880,0.3,0.055,'sine');
      }
      trackCheckpoints.forEach(function(c,i){
        c.mesh.material.emissive.set(i===carCheckpoint?0xffa63e:0xd9a441);
      });
      setObjective('Car Mode: drive the coastal circuit. Follow the orange checkpoint ring.',
        'Lap '+carLap+' · Checkpoint '+(carCheckpoint+1)+' / 4',6);
    }
    if(Math.hypot(P.pos.x-CM.x,P.pos.z-CM.z)>168){
      P.pos.set(CM.x,CM.y,CM.z-58);P.facing=Math.PI/2;
      carState.speed=0;carState.x=P.pos.x;carState.z=P.pos.z;
      toast('Back on track','Stay on the island circuit');
    }
  }
  /* traffic circulation + near-miss scoring */
  if(gameMode==='car'){
    var RX2=(MAP_CIRCUIT.radii?MAP_CIRCUIT.radii.x:96);
    var RZ2=(MAP_CIRCUIT.radii?MAP_CIRCUIT.radii.z:58);
    trafficCars.forEach(function(tc){
      tc.a+=tc.speed*dt;
      var tx=CM.x+Math.cos(tc.a)*(RX2+tc.lane);
      var tz=CM.z+Math.sin(tc.a)*(RZ2+tc.lane*0.72);
      var nx=CM.x+Math.cos(tc.a+0.02)*(RX2+tc.lane);
      var nz=CM.z+Math.sin(tc.a+0.02)*(RZ2+tc.lane*0.72);
      tc.x=tx;tc.z=tz;
      tc.g.position.set(tx,CM.y+0.02,tz);
      tc.g.rotation.y=Math.atan2(nx-tx,nz-tz);
      if(tc.nearMissCd>0)tc.nearMissCd-=dt;
      if(driving){
        var dx=P.pos.x-tx,dz=P.pos.z-tz;
        var dist=Math.hypot(dx,dz);
        if(dist<2.7){
          /* contact: shove + scrub speed */
          var push=(2.7-dist)||0.1;
          P.pos.x+=dx/(dist||1)*push;P.pos.z+=dz/(dist||1)*push;
          P.vel.x*=0.55;P.vel.z*=0.55;carState.speed*=0.55;
          nearMissCombo=0;
          if(tc.nearMissCd<=0){
            tc.nearMissCd=2.5;
            showNearMiss('CONTACT','combo lost');
            noiseBurst(0.25,150,0.14);
          }
        }else if(dist<4.6&&P.speedNow>13&&tc.nearMissCd<=0){
          tc.nearMissCd=3.5;
          nearMissCombo++;
          var pts=100*nearMissCombo+Math.round(P.speedNow*3.6);
          nearMissScore+=pts;
          showNearMiss('NEAR MISS +'+pts,
            'combo x'+nearMissCombo+' · score '+nearMissScore);
          tone(1174,0.22,0.05,'triangle');
          tone(1568,0.3,0.045,'triangle',0.08);
        }
      }
    });
  }
  /* wide FOV in freefall / at driving speed, normal otherwise */
  var targetFov=skydiving&&!chuteOut?72
    :driving?58+clamp((P.speedNow-10)/26,0,1)*16:58;
  if(Math.abs(camera.fov-targetFov)>0.05){
    camera.fov=lerp(camera.fov,targetFov,clamp(dt*2.2,0,1));
    camera.updateProjectionMatrix();
  }
}


