/* AETHERIA — Twin Worlds · assets/js/animals.js — animals.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- animals ---------- */
function buildHorse(color,mane,opts){
  opts=opts||{};
  var tack=opts.tack!==false, simple=!!opts.simple, isDeer=!!opts.deer;
  var coatTex=canvasTex(256,256,function(g,w,h){
    g.fillStyle=color;g.fillRect(0,0,w,h);
    for(var i=0;i<240;i++){
      g.fillStyle=rnd()<0.5?'rgba(0,0,0,.10)':'rgba(255,235,210,.09)';
      g.beginPath();g.ellipse(rnd()*w,rnd()*h,rr(6,26),rr(4,15),rr(0,3),0,7);g.fill();
    }
    for(var j=0;j<2600;j++){
      g.strokeStyle=rnd()<0.55?'rgba(20,10,4,.22)':'rgba(255,240,220,.16)';
      var x=rnd()*w,y=rnd()*h;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+rr(-1.5,1.5),y+rr(4,9));g.stroke();
    }
  },2,2);
  var coatM=std({map:coatTex,roughness:0.58});
  coatM.envMapIntensity=0.65;
  var darkM=std({color:new THREE.Color(color).multiplyScalar(0.52),roughness:0.66});
  var maneM=std({color:mane,roughness:0.82});maneM.envMapIntensity=0.4;
  var whiteM=std({color:0xf2ead9,roughness:0.7});
  var hoofM=std({color:0x33291f,roughness:0.38});hoofM.envMapIntensity=0.8;
  var leatherM=std({map:clothTex('#5d3d22','rgba(30,18,10,1)'),roughness:0.5});
  leatherM.envMapIntensity=0.7;
  var g=new THREE.Group();
  var bodyG=new THREE.Group();g.add(bodyG);
  function ell(r,sx,sy,sz,x,y,z,mat,parent){
    var m=new THREE.Mesh(new THREE.SphereGeometry(r,22,16),mat||coatM);
    m.scale.set(sx,sy,sz);m.position.set(x,y,z);
    m.castShadow=true;m.receiveShadow=true;(parent||bodyG).add(m);return m;
  }
  /* barrel, chest, rump, withers — overlapping muscle masses */
  ell(0.62,0.74,0.82,1.62,0,1.37,0);
  ell(0.47,0.84,0.98,1.0,0,1.31,0.76);
  ell(0.5,0.9,0.94,1.06,0,1.42,-0.78);
  ell(0.5,0.72,0.7,1.3,0,1.14,-0.05);
  ell(0.3,0.62,0.8,1.0,0,1.68,0.55);
  ell(0.34,0.8,0.72,0.95,0,1.66,-0.82);
  [-1,1].forEach(function(sd){
    var sh=ell(0.3,0.55,1.15,0.95,sd*0.3,1.28,0.68);sh.rotation.x=0.18;
    var th=ell(0.36,0.52,1.18,1.0,sd*0.31,1.3,-0.8);th.rotation.x=-0.22;
  });
  /* neck + head */
  var neckG=new THREE.Group();neckG.position.set(0,1.56,0.9);bodyG.add(neckG);
  var neckM=new THREE.Mesh(new THREE.CapsuleGeometry(0.21,0.56,6,16),coatM);
  neckM.position.set(0,0.3,0.17);neckM.rotation.x=0.6;neckM.scale.x=0.76;
  neckM.castShadow=true;neckG.add(neckM);
  var crest=new THREE.Mesh(new THREE.CapsuleGeometry(0.13,0.52,5,12),coatM);
  crest.position.set(0,0.36,0.02);crest.rotation.x=0.6;crest.scale.x=0.6;neckG.add(crest);
  var maneStrands=[];
  var maneN=simple?5:16;
  for(var mi=0;mi<maneN;mi++){
    var mt=mi/(maneN-1),mlen=rr(0.34,0.62)*(0.75+mt*0.45);
    var strand=new THREE.Mesh(new THREE.ConeGeometry(0.052,mlen,6),maneM);
    strand.scale.z=0.42;
    strand.position.set(0.085,0.06+mt*0.6-mlen*0.32,-0.1+mt*0.36);
    strand.rotation.set(0.42,0,2.92);
    strand.castShadow=true;neckG.add(strand);maneStrands.push(strand);
  }
  var headG=new THREE.Group();headG.position.set(0,0.7,0.5);neckG.add(headG);
  ell(0.21,0.68,0.92,1.28,0,0.02,0.02,coatM,headG);
  var face=new THREE.Mesh(new THREE.CylinderGeometry(0.088,0.15,0.6,14),coatM);
  face.position.set(0,-0.14,0.34);face.rotation.x=1.12;face.scale.x=0.78;
  face.castShadow=true;headG.add(face);
  ell(0.14,0.78,0.82,1.05,0,-0.16,0.12,coatM,headG);
  ell(0.105,0.82,0.78,1.1,0,-0.3,0.56,darkM,headG);
  if(opts.blaze!==false&&!isDeer){
    var blaze=box(0.085,0.5,0.018,whiteM,0,-0.07,0.395);
    blaze.rotation.x=-0.62;blaze.castShadow=false;headG.add(blaze);
  }
  var ears=[];
  [-1,1].forEach(function(sd){
    var nostril=ell(0.034,0.8,1.15,0.7,sd*0.058,-0.3,0.65,
      std({color:0x1d110a,roughness:0.45}),headG);
    nostril.rotation.z=sd*0.4;
    var eye=new THREE.Mesh(new THREE.SphereGeometry(0.035,14,11),
      std({color:0x170d06,roughness:0.14}));
    eye.material.envMapIntensity=1.5;
    eye.position.set(sd*0.128,0.075,0.13);headG.add(eye);
    var glint=new THREE.Mesh(new THREE.SphereGeometry(0.007,6,6),
      new THREE.MeshBasicMaterial({color:0xffffff}));
    glint.position.set(sd*0.145,0.095,0.158);headG.add(glint);
    var lid=ell(0.045,0.55,0.5,1.15,sd*0.122,0.115,0.12,coatM,headG);
    lid.rotation.z=sd*0.25;
    var earG=new THREE.Group();earG.position.set(sd*0.088,0.22,-0.05);
    earG.rotation.z=sd*-0.16;earG.rotation.x=-0.1;headG.add(earG);
    var ear=new THREE.Mesh(new THREE.ConeGeometry(isDeer?0.065:0.05,isDeer?0.27:0.21,9),coatM);
    ear.position.y=0.09;ear.scale.z=0.55;ear.castShadow=true;earG.add(ear);
    var inner=new THREE.Mesh(new THREE.ConeGeometry(0.028,0.13,8),
      std({color:0x9a6a58,roughness:0.8}));
    inner.position.set(0,0.07,0.022);inner.scale.z=0.4;earG.add(inner);
    ears.push(earG);
  });
  var mouth=box(0.11,0.014,0.03,darkM,0,-0.375,0.6);headG.add(mouth);
  for(var fi=0;fi<(simple?3:6);fi++){
    var fore=new THREE.Mesh(new THREE.ConeGeometry(0.035,rr(0.2,0.34),6),maneM);
    fore.scale.z=0.45;
    fore.position.set(rr(-0.05,0.05),0.1,0.1+fi*0.012);
    fore.rotation.x=2.75;headG.add(fore);maneStrands.push(fore);
  }
  /* legs with shoulder/hip, knee/hock, fetlock, hoof */
  var legs=[];
  [[-0.27,0.7,false],[0.27,0.7,false],[-0.29,-0.8,true],[0.29,-0.8,true]].forEach(function(p){
    var hind=p[2];
    var hip=new THREE.Group();hip.position.set(p[0],1.18,p[1]);g.add(hip);
    if(hind){
      var thigh=ell(0.27,0.55,1.3,0.95,0,-0.26,0.02,coatM,hip);thigh.rotation.x=0.3;
      var gaskin=new THREE.Mesh(new THREE.CapsuleGeometry(0.085,0.3,5,11),coatM);
      gaskin.position.set(0,-0.48,-0.1);gaskin.rotation.x=-0.42;gaskin.castShadow=true;hip.add(gaskin);
    }else{
      var fore2=ell(0.2,0.6,1.35,0.85,0,-0.22,0,coatM,hip);fore2.rotation.x=0.1;
      var forearm=new THREE.Mesh(new THREE.CapsuleGeometry(0.082,0.3,5,11),coatM);
      forearm.position.y=-0.42;forearm.castShadow=true;hip.add(forearm);
    }
    var knee=new THREE.Group();knee.position.set(0,-0.62,hind?-0.14:0);hip.add(knee);
    var sockM=(opts.socks&&!isDeer)?whiteM:darkM;
    var cannon=new THREE.Mesh(new THREE.CapsuleGeometry(0.052,0.3,5,10),
      (opts.socks&&!isDeer)?coatM:darkM);
    cannon.position.y=-0.2;cannon.castShadow=true;knee.add(cannon);
    var fet=new THREE.Group();fet.position.y=-0.42;knee.add(fet);
    var pastern=new THREE.Mesh(new THREE.CapsuleGeometry(0.045,0.1,4,9),sockM);
    pastern.position.set(0,-0.04,0.015);pastern.rotation.x=0.35;fet.add(pastern);
    if(!simple&&!isDeer){
      var feather=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.16,7),maneM);
      feather.position.set(0,-0.03,-0.055);feather.rotation.x=2.9;fet.add(feather);
    }
    var hoof=new THREE.Mesh(new THREE.CylinderGeometry(0.068,0.078,0.11,13),hoofM);
    hoof.position.set(0,-0.115,0.035);hoof.scale.z=1.28;hoof.castShadow=true;fet.add(hoof);
    var shoe=new THREE.Mesh(new THREE.TorusGeometry(0.066,0.011,6,16),MAT.iron);
    shoe.rotation.x=Math.PI/2;shoe.position.set(0,-0.168,0.04);shoe.scale.y=1.25;fet.add(shoe);
    legs.push({hip:hip,knee:knee,fet:fet,hind:hind});
  });
  /* tail: dock + flowing strands */
  var tail=new THREE.Group();tail.position.set(0,1.68,-1.22);bodyG.add(tail);
  var dock=new THREE.Mesh(new THREE.CapsuleGeometry(0.07,0.22,5,10),coatM);
  dock.position.set(0,-0.08,-0.05);dock.rotation.x=0.5;tail.add(dock);
  var tailStrands=[];
  var tailN=isDeer?3:(simple?4:13);
  for(var ti=0;ti<tailN;ti++){
    var tlen=isDeer?0.34:rr(0.8,1.18);
    var tstrand=new THREE.Mesh(new THREE.ConeGeometry(0.05,tlen,6),maneM);
    tstrand.scale.z=0.5;
    tstrand.position.set(rr(-0.055,0.055),-tlen/2-0.06,rr(-0.05,0.02));
    tstrand.rotation.set(Math.PI+rr(-0.1,0.16),0,rr(-0.14,0.14));
    tstrand.castShadow=true;tail.add(tstrand);tailStrands.push(tstrand);
  }
  if(isDeer){
    var spotM=std({color:0xf4ecd8,roughness:0.85});
    for(var si=0;si<10;si++){
      var ssd=si%2?1:-1;
      var spot=new THREE.Mesh(new THREE.CircleGeometry(rr(0.025,0.05),9),spotM);
      spot.position.set(ssd*0.452,rr(1.25,1.62),rr(-0.75,0.55));
      spot.rotation.y=ssd*Math.PI/2;bodyG.add(spot);
    }
    var antlerM=std({color:0xc9b18c,roughness:0.8});
    [-1,1].forEach(function(sd){
      var beam=new THREE.Group();beam.position.set(sd*0.07,0.26,-0.06);headG.add(beam);
      var main=new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.026,0.52,7),antlerM);
      main.position.set(sd*0.1,0.24,-0.05);main.rotation.z=sd*-0.42;main.rotation.x=0.22;
      main.castShadow=true;beam.add(main);
      [[0.05,0.14,0.06,-0.9],[0.13,0.3,0.02,-0.7],[0.2,0.44,-0.04,-0.5]].forEach(function(tp){
        var tine=new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.014,0.24,6),antlerM);
        tine.position.set(sd*tp[0],tp[1],tp[2]);
        tine.rotation.z=sd*tp[3];tine.rotation.x=-0.35;tine.castShadow=true;beam.add(tine);
      });
    });
  }
  if(tack){
    var blanketTex=canvasTex(256,256,function(g2,w,h){
      g2.fillStyle='#7e2a20';g2.fillRect(0,0,w,h);
      g2.fillStyle='#a83c2a';g2.fillRect(0,28,w,34);g2.fillRect(0,h-62,w,34);
      g2.fillStyle='#d9a441';g2.fillRect(0,70,w,8);g2.fillRect(0,h-78,w,8);
      g2.strokeStyle='#f3e9d2';g2.lineWidth=5;
      for(var dx=32;dx<w;dx+=64){
        g2.beginPath();g2.moveTo(dx,h/2-30);g2.lineTo(dx+30,h/2);
        g2.lineTo(dx,h/2+30);g2.lineTo(dx-30,h/2);g2.closePath();g2.stroke();
      }
      speckle(g2,w,h,700,['rgba(40,14,8,1)','rgba(255,220,180,1)'],1,3);
    },1,1);
    var blanketM=std({map:blanketTex,roughness:0.9});
    bodyG.add(box(0.94,0.06,1.04,blanketM,0,1.85,-0.02));
    [-1,1].forEach(function(sd){
      var panel=box(0.035,0.42,1.0,blanketM,sd*0.47,1.66,-0.02);
      panel.rotation.z=sd*0.1;bodyG.add(panel);
      for(var fr=0;fr<9;fr++)
        bodyG.add(box(0.02,0.09,0.03,blanketM,sd*0.5,1.42,-0.46+fr*0.115));
      var fender=ell(0.3,0.16,1.05,0.85,sd*0.4,1.58,0.06,leatherM,bodyG);
      fender.rotation.z=sd*0.08;
      bodyG.add(box(0.035,0.52,0.07,leatherM,sd*0.46,1.28,0.08));
      var iron=new THREE.Mesh(new THREE.TorusGeometry(0.095,0.015,7,18),MAT.iron);
      iron.position.set(sd*0.48,1.0,0.08);iron.rotation.y=Math.PI/2;iron.scale.y=1.3;
      iron.castShadow=true;bodyG.add(iron);
      var bag=box(0.17,0.34,0.42,leatherM,sd*0.44,1.74,-0.52);bodyG.add(bag);
      bodyG.add(box(0.19,0.1,0.44,darkM,sd*0.44,1.93,-0.52));
      bodyG.add(box(0.03,0.09,0.09,MAT.brass,sd*0.535,1.8,-0.52));
    });
    var seat=ell(0.34,1.0,0.4,1.3,0,1.95,-0.02,leatherM,bodyG);
    var cantle=ell(0.27,1.05,0.62,0.42,0,2.04,-0.4,leatherM,bodyG);
    cantle.rotation.x=-0.35;
    var pommel=ell(0.2,1.0,0.55,0.6,0,2.02,0.36,leatherM,bodyG);
    var horn=cyl(0.032,0.042,0.15,leatherM,0,2.14,0.38,10);bodyG.add(horn);
    var hornCap=new THREE.Mesh(new THREE.SphereGeometry(0.055,12,9),leatherM);
    hornCap.scale.y=0.55;hornCap.position.set(0,2.22,0.38);bodyG.add(hornCap);
    var girth=new THREE.Mesh(new THREE.TorusGeometry(0.56,0.04,8,28),darkM);
    girth.position.set(0,1.35,0.1);girth.scale.set(0.84,1,1);bodyG.add(girth);
    var breast=new THREE.Mesh(new THREE.TorusGeometry(0.44,0.032,8,26),leatherM);
    breast.position.set(0,1.36,0.74);breast.rotation.x=0.32;breast.scale.set(0.85,1,1);
    bodyG.add(breast);
    [-1,1].forEach(function(sd){
      var concho=cyl(0.045,0.045,0.02,MAT.brass,sd*0.4,1.42,0.78,12);
      concho.rotation.z=Math.PI/2;bodyG.add(concho);
    });
    var bedroll=cyl(0.11,0.11,0.64,std({map:clothTex('#5a6e46','rgba(30,40,20,1)'),roughness:0.9}),0,2.06,-0.62,14);
    bedroll.rotation.z=Math.PI/2;bodyG.add(bedroll);
    [-0.18,0.18].forEach(function(bx){
      var strap=new THREE.Mesh(new THREE.TorusGeometry(0.115,0.016,6,18),darkM);
      strap.position.set(bx,2.06,-0.62);strap.rotation.y=Math.PI/2;bodyG.add(strap);
    });
    var scabbard=cyl(0.055,0.07,0.85,leatherM,0.47,1.55,0.42,10);
    scabbard.rotation.x=0.5;bodyG.add(scabbard);
    /* bridle + reins */
    var noseband=new THREE.Mesh(new THREE.TorusGeometry(0.118,0.017,7,20),leatherM);
    noseband.position.set(0,-0.24,0.5);noseband.rotation.x=1.08;noseband.scale.x=0.8;
    headG.add(noseband);
    headG.add(box(0.24,0.035,0.02,leatherM,0,0.13,0.17));
    [-1,1].forEach(function(sd){
      var cheek=box(0.018,0.42,0.035,leatherM,sd*0.135,-0.05,0.28);
      cheek.rotation.x=0.55;headG.add(cheek);
      var bit=new THREE.Mesh(new THREE.TorusGeometry(0.04,0.009,6,14),MAT.brass);
      bit.position.set(sd*0.13,-0.3,0.52);bit.rotation.y=Math.PI/2;headG.add(bit);
      var curve=new THREE.CatmullRomCurve3([
        new THREE.Vector3(sd*0.13,1.98,1.78),
        new THREE.Vector3(sd*0.21,1.82,1.18),
        new THREE.Vector3(sd*0.17,1.94,0.72),
        new THREE.Vector3(sd*0.05,2.1,0.4)
      ]);
      var rein=new THREE.Mesh(new THREE.TubeGeometry(curve,20,0.014,6),darkM);
      rein.castShadow=true;bodyG.add(rein);
    });
  }
  g.traverse(function(o){if(o.isMesh)o.castShadow=IS_DESKTOP;});
  return{g:g,body:bodyG,neck:neckG,head:headG,tail:tail,legs:legs,
    ears:ears,maneStrands:maneStrands,tailStrands:tailStrands};
}

var horse=buildHorse('#6e4525',0x1f1207,{socks:true});
var horseState={x:-9.2,z:52.8,ry:0.65,phase:0,speed:0};
horse.g.position.set(horseState.x,heightAt(horseState.x,horseState.z),horseState.z);
horse.g.rotation.y=horseState.ry;
/* invisible until the real 2D-to-3D horse GLB swaps in (models.js);
   never show the procedural stand-in */
horse.g.name='procedural-horse-HIDDEN-until-real-GLB';
horse.g.visible=false;
scene.add(horse.g);
var _hs0=Math.sin(horseState.ry),_hc0=Math.cos(horseState.ry);
var horseCollider={x:horseState.x,z:horseState.z,r:0};
var horseColliderFore={x:horseState.x+_hs0*0.68,z:horseState.z+_hc0*0.68,r:0.58,active:true,tag:'horse'};
var horseColliderRear={x:horseState.x-_hs0*0.68,z:horseState.z-_hc0*0.68,r:0.58,active:true,tag:'horse'};
window.__dynamicColliders=window.__dynamicColliders||[];
window.__dynamicColliders.push(horseColliderFore,horseColliderRear);

/* Lightweight articulated horse for wild herds (valley.js): ~14 draws
   with merged body vs 67 unmerged shadow-casting meshes per horse. */
function buildLightHorse(color,mane,opts){
  opts=opts||{};
  var g=new THREE.Group();
  var bodyG=new THREE.Group();g.add(bodyG);
  var coatM=std({color:color,roughness:0.68,metalness:0.04});
  var maneM=std({color:mane||0x1f1207,roughness:0.86});
  var darkM=std({color:0x1b1511,roughness:0.82});
  var sockM=opts.socks?std({color:0xe8dfd0,roughness:0.82}):coatM;
  var barrel=new THREE.Mesh(new THREE.CapsuleGeometry(0.46,1.18,5,10),coatM);
  barrel.rotation.x=Math.PI/2;barrel.position.set(0,1.42,0);bodyG.add(barrel);
  var chest=new THREE.Mesh(new THREE.SphereGeometry(0.44,10,8),coatM);
  chest.position.set(0,1.44,0.58);bodyG.add(chest);
  var rump=new THREE.Mesh(new THREE.SphereGeometry(0.46,10,8),coatM);
  rump.position.set(0,1.46,-0.58);bodyG.add(rump);
  var neckG=new THREE.Group();neckG.position.set(0,1.62,0.62);bodyG.add(neckG);
  var neck=new THREE.Mesh(new THREE.CapsuleGeometry(0.22,0.62,4,8),coatM);
  neck.position.set(0,0.34,0.16);neck.rotation.x=0.46;neckG.add(neck);
  var maneRidge=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.62,0.14),maneM);
  maneRidge.position.set(0,0.44,0.02);maneRidge.rotation.x=0.46;neckG.add(maneRidge);
  var headG=new THREE.Group();headG.position.set(0,0.68,0.36);neckG.add(headG);
  var head=new THREE.Mesh(new THREE.CapsuleGeometry(0.14,0.34,4,8),coatM);
  head.rotation.x=1.22;head.position.set(0,-0.06,0.16);headG.add(head);
  var muzzle=new THREE.Mesh(new THREE.SphereGeometry(0.095,7,6),darkM);
  muzzle.position.set(0,-0.16,0.36);headG.add(muzzle);
  var ears=[];
  [-1,1].forEach(function(sd){
    var e=new THREE.Group();e.position.set(sd*0.1,0.13,-0.02);
    var em=new THREE.Mesh(new THREE.ConeGeometry(0.045,0.18,5),coatM);
    em.position.y=0.08;em.rotation.z=sd*-0.22;e.add(em);headG.add(e);ears.push(e);
  });
  var tail=new THREE.Group();tail.position.set(0,1.52,-0.88);bodyG.add(tail);
  var tm=new THREE.Mesh(new THREE.ConeGeometry(0.11,0.68,6),maneM);
  tm.position.set(0,-0.32,-0.08);tm.rotation.x=2.85;tail.add(tm);
  var legs=[];
  [[-0.24,0.52,false],[0.24,0.52,false],[-0.25,-0.56,true],[0.25,-0.56,true]].forEach(function(p,li){
    var hip=new THREE.Group();hip.position.set(p[0],1.22,p[1]);g.add(hip);
    var up=new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.068,0.64,7),coatM);
    up.position.y=-0.3;hip.add(up);
    var knee=new THREE.Group();knee.position.y=-0.6;hip.add(knee);
    var lo=new THREE.Mesh(new THREE.CylinderGeometry(0.058,0.046,0.56,6),li>=2&&opts.socks?sockM:coatM);
    lo.position.y=-0.27;knee.add(lo);
    var fet=new THREE.Group();fet.position.y=-0.56;knee.add(fet);
    var hoof=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.065,0.11,6),darkM);
    hoof.position.y=-0.04;fet.add(hoof);
    legs.push({hip:hip,knee:knee,fet:fet,hind:p[2]});
  });
  g.traverse(function(o){if(o.isMesh){o.castShadow=IS_DESKTOP;o.receiveShadow=true;}});
  if(typeof mergeStatic==='function')mergeStatic(bodyG);
  return{g:g,body:bodyG,neck:neckG,head:headG,tail:tail,legs:legs,ears:ears,maneStrands:[],tailStrands:[]};
}

var deer=[];
function buildLightDeer(color){
  var g=new THREE.Group();
  var bodyG=new THREE.Group();g.add(bodyG);
  var coatM=std({color:color,roughness:0.78});
  var darkM=std({color:0x4a3826,roughness:0.86});
  var whiteM=std({color:0xf2ead9,roughness:0.8});
  var antlerM=std({color:0xc9b18c,roughness:0.82});
  /* sleek body, chest, rump */
  var barrel=new THREE.Mesh(new THREE.CapsuleGeometry(0.32,0.88,4,8),coatM);
  barrel.rotation.x=Math.PI/2;barrel.position.set(0,1.25,0);bodyG.add(barrel);
  var neckG=new THREE.Group();neckG.position.set(0,1.45,0.52);bodyG.add(neckG);
  var neck=new THREE.Mesh(new THREE.CapsuleGeometry(0.13,0.48,4,7),coatM);
  neck.position.set(0,0.24,0.12);neck.rotation.x=0.45;neckG.add(neck);
  var headG=new THREE.Group();headG.position.set(0,0.52,0.28);neckG.add(headG);
  var head=new THREE.Mesh(new THREE.CapsuleGeometry(0.11,0.24,4,7),coatM);
  head.rotation.x=1.25;head.position.set(0,-0.02,0.12);headG.add(head);
  var nose=new THREE.Mesh(new THREE.SphereGeometry(0.06,6,5),darkM);
  nose.position.set(0,-0.08,0.28);headG.add(nose);
  var ears=[];
  [-1,1].forEach(function(sd){
    var e=new THREE.Group();e.position.set(sd*0.09,0.1,-0.02);
    var em=new THREE.Mesh(new THREE.ConeGeometry(0.045,0.2,5),coatM);
    em.position.y=0.08;em.rotation.z=sd*-0.3;e.add(em);headG.add(e);ears.push(e);
    var ant=new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.018,0.42,5),antlerM);
    ant.position.set(sd*0.14,0.24,-0.02);ant.rotation.z=sd*-0.45;headG.add(ant);
  });
  var tail=new THREE.Group();tail.position.set(0,1.32,-0.62);bodyG.add(tail);
  var tm=new THREE.Mesh(new THREE.ConeGeometry(0.07,0.24,5),whiteM);
  tm.position.set(0,-0.08,-0.05);tm.rotation.x=2.4;tail.add(tm);
  var legs=[];
  [[-0.18,0.42,false],[0.18,0.42,false],[-0.19,-0.46,true],[0.19,-0.46,true]].forEach(function(p){
    var hip=new THREE.Group();hip.position.set(p[0],1.1,p[1]);g.add(hip);
    var up=new THREE.Mesh(new THREE.CylinderGeometry(0.065,0.045,0.58,6),coatM);
    up.position.y=-0.28;hip.add(up);
    var knee=new THREE.Group();knee.position.y=-0.54;hip.add(knee);
    var lo=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.032,0.54,6),darkM);
    lo.position.y=-0.26;knee.add(lo);
    var fet=new THREE.Group();fet.position.y=-0.52;knee.add(fet);
    legs.push({hip:hip,knee:knee,fet:fet,hind:p[2]});
  });
  g.traverse(function(o){if(o.isMesh){o.castShadow=IS_DESKTOP;o.receiveShadow=true;}});
  if(typeof mergeStatic==='function')mergeStatic(bodyG);
  return{g:g,body:bodyG,neck:neckG,head:headG,tail:tail,legs:legs,ears:ears,maneStrands:[],tailStrands:[]};
}
(function makeDeer(){
  for(var i=0;i<3;i++){
    var h=buildLightDeer(0x9a7a52);
    h.g.scale.setScalar(0.88);
    var x=rr(-90,90),z=rr(-110,40);
    if(!scatterOK(x,z,{town:44,path:6})) {x=60+i*8;z=-90+i*6;}
    h.g.userData.streamLive=true;h.g.userData.streamDist=IS_DESKTOP?95:70;
    h.g.position.set(x,heightAt(x,z),z);
    scene.add(h.g);
    deer.push({h:h,x:x,z:z,tx:x,tz:z,state:'graze',timer:rr(2,7),ry:rr(0,6.28),phase:rr(0,9)});
  }
})();

/* birds + butterflies */
var birds=[];
(function makeBirds(){
  var mat=std({color:0x2c2c34,roughness:0.9,side:THREE.DoubleSide});
  for(var i=0;i<15;i++){
    var b=new THREE.Group();
    var wl=new THREE.Mesh(new THREE.PlaneGeometry(1.15,0.34),mat);
    wl.position.x=-0.57;var pl=new THREE.Group();pl.add(wl);b.add(pl);
    var wr=new THREE.Mesh(new THREE.PlaneGeometry(1.15,0.34),mat);
    wr.position.x=0.57;var pr=new THREE.Group();pr.add(wr);b.add(pr);
    var bd=new THREE.Mesh(new THREE.CapsuleGeometry(0.09,0.42,4,8),mat);
    bd.rotation.x=Math.PI/2;b.add(bd);
    scene.add(b);
    birds.push({g:b,pl:pl,pr:pr,cx:rr(-60,80),cz:rr(-90,30),r:rr(35,95),h:rr(34,58),sp:rr(0.05,0.1)*(rnd()<0.5?1:-1),ph:rr(0,9)});
  }
})();
var butterflies=[];
(function makeButterflies(){
  var cols=[0xe8a33d,0x7fa8d9,0xd96a8a,0xf2e3a0];
  for(var i=0;i<26;i++){
    var mat=new THREE.MeshBasicMaterial({color:cols[i%4],side:THREE.DoubleSide});
    var g=new THREE.Group();
    var wl=new THREE.Mesh(new THREE.PlaneGeometry(0.16,0.12),mat);wl.position.x=-0.08;
    var pl=new THREE.Group();pl.add(wl);g.add(pl);
    var wr=new THREE.Mesh(new THREE.PlaneGeometry(0.16,0.12),mat);wr.position.x=0.08;
    var pr=new THREE.Group();pr.add(wr);g.add(pr);
    scene.add(g);
    butterflies.push({g:g,pl:pl,pr:pr,cx:rr(-30,40),cz:rr(-10,60),ph:rr(0,9),r:rr(3,9)});
  }
})();

/* campfire flames + light */
var fireLight=new THREE.PointLight(0xff8a3d,0,15,1.9);
fireLight.visible=false;
var fireFlames=[];
(function campfire(){
  var cf=window.__campfire;
  fireLight.position.set(cf.x,cf.y+0.8,cf.z);scene.add(fireLight);
  for(var i=0;i<7;i++){
    var fm=new THREE.Mesh(new THREE.ConeGeometry(0.16-i*0.012,0.62,8),
      new THREE.MeshBasicMaterial({color:i%2?0xffa63e:0xff7126,transparent:true,opacity:0.75}));
    fm.position.set(cf.x+rr(-0.18,0.18),cf.y+0.36,cf.z+rr(-0.18,0.18));
    scene.add(fm);fireFlames.push(fm);
  }
  var ember=new THREE.Mesh(new THREE.SphereGeometry(0.3,10,8),
    std({color:0x2c1408,emissive:0xff5a14,emissiveIntensity:1.6,roughness:1}));
  ember.scale.y=0.4;ember.position.set(cf.x,cf.y+0.12,cf.z);scene.add(ember);
})();

/* smoke puffs */
var smokePuffs=[];
(function smoke(){
  smokeSources.forEach(function(src){
    for(var i=0;i<7;i++){
      var s=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xcfd4d8,transparent:true,opacity:0.32,depthWrite:false}));
      s.userData={src:src,t:i/7};
      scene.add(s);smokePuffs.push(s);
    }
  });
})();


