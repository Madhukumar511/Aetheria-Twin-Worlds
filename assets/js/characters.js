/* AETHERIA — Twin Worlds · assets/js/characters.js — character builder.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- character builder (articulated, textured) ---------- */
function limb(r1,r2,len,mat){
  var m=new THREE.Mesh(new THREE.CapsuleGeometry((r1+r2)/2,len,5,12),mat);
  m.scale.set(r1/((r1+r2)/2),1,r1/((r1+r2)/2));
  m.position.y=-len/2;m.castShadow=true;m.receiveShadow=true;return m;
}
function buildCharacter(cfg){
  cfg=cfg||{};
  var simple=!!cfg.simple; /* townsfolk: skip micro-meshes (fingers, hair strands, cartridges) — 116 draws each was pure waste at talking distance */
  var skinBase=cfg.skin||'#c68e64';
  var skinTex=canvasTex(256,256,function(g,w,h){
    g.fillStyle=skinBase;g.fillRect(0,0,w,h);
    for(var i=0;i<5200;i++){g.fillStyle=rnd()<0.5?'rgba(90,50,28,.20)':'rgba(255,225,195,.20)';
      g.fillRect(rnd()*w,rnd()*h,1.4,1.4);}
    for(var j=0;j<130;j++){g.fillStyle='rgba(96,54,30,.35)';
      g.beginPath();g.arc(rnd()*w,rnd()*h,rr(0.7,1.8),0,7);g.fill();}
    var gr=g.createLinearGradient(0,h*0.55,0,h);
    gr.addColorStop(0,'rgba(60,36,22,0)');gr.addColorStop(1,'rgba(60,36,22,.34)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
  },1,1);
  var skin=std({map:skinTex,roughness:0.46});
  skin.envMapIntensity=0.62;
  var coat=std({map:clothTex(cfg.coat||'#4a2d1d','rgba(30,18,10,1)'),roughness:0.78});
  coat.envMapIntensity=0.5;
  var shirt=std({map:clothTex(cfg.shirt||'#d8c9a8','rgba(150,132,96,1)'),roughness:0.85});
  var vest=std({map:clothTex(cfg.vest||'#3b2a1e','rgba(16,10,6,1)'),roughness:0.8});
  var pants=std({map:clothTex(cfg.pants||'#33404d','rgba(16,22,30,1)'),roughness:0.9});
  var leather=std({map:clothTex(cfg.boots||'#2e1f16','rgba(10,6,3,1)'),roughness:0.48});
  leather.envMapIntensity=0.75;
  var hairM=std({color:cfg.hair||0x2c1c11,roughness:0.72});
  hairM.envMapIntensity=0.55;
  var hatM=std({map:clothTex(cfg.hat||'#4a3421','rgba(24,14,7,1)'),roughness:0.9});
  var scarfM=std({map:clothTex(cfg.scarf||'#8e3226','rgba(70,18,12,1)'),roughness:0.85});

  var root=new THREE.Group();
  var body=new THREE.Group();root.add(body);

  /* legs */
  function leg(side){
    var hip=new THREE.Group();hip.position.set(0.115*side,0.98,0);body.add(hip);
    hip.add(limb(0.095,0.075,0.34,pants));
    var knee=new THREE.Group();knee.position.y=-0.44;hip.add(knee);
    knee.add(limb(0.072,0.058,0.3,pants));
    /* boot shaft stays on shin; foot hangs from ankle joint so
       heel-to-toe roll / toe-off can articulate (locomotion.js) */
    var shaft=cyl(0.075,0.068,0.3,leather,0,-0.28,0,12);knee.add(shaft);
    var ankle=new THREE.Group();ankle.position.y=-0.44;knee.add(ankle);
    var foot=box(0.105,0.085,0.29,leather,0,-0.025,0.055);ankle.add(foot);
    var toe=new THREE.Mesh(new THREE.SphereGeometry(0.055,12,9),leather);
    toe.scale.set(0.95,0.72,1.5);toe.position.set(0,-0.03,0.2);toe.castShadow=true;ankle.add(toe);
    ankle.add(box(0.09,0.07,0.07,leather,0,-0.06,-0.075));
    var spur=new THREE.Mesh(new THREE.TorusGeometry(0.035,0.008,6,14),MAT.brass);
    spur.position.set(0,-0.02,-0.13);ankle.add(spur);
    return{hip:hip,knee:knee,ankle:ankle};
  }
  var legL=leg(-1),legR=leg(1);

  /* coat skirt (open cone) + torso */
  var skirt=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.265,0.52,22,1,true),coat);
  skirt.material=coat;skirt.position.y=0.86;skirt.scale.z=0.78;
  skirt.castShadow=true;body.add(skirt);
  var skirtIn=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.25,0.52,22,1,true),
    std({color:0x2e2015,roughness:0.95,side:THREE.BackSide}));
  skirtIn.position.copy(skirt.position);skirtIn.scale.copy(skirt.scale);body.add(skirtIn);
  var hips=new THREE.Mesh(new THREE.SphereGeometry(0.2,18,13),pants);
  hips.scale.set(1.05,0.78,0.8);hips.position.y=1.02;hips.castShadow=true;body.add(hips);

  var chestPts=[];
  [[0.001,0],[0.185,0.02],[0.215,0.16],[0.235,0.34],[0.225,0.5],[0.17,0.62],[0.09,0.68],[0.001,0.7]]
    .forEach(function(p){chestPts.push(new THREE.Vector2(p[0],p[1]));});
  var chest=new THREE.Mesh(new THREE.LatheGeometry(chestPts,22),coat);
  chest.position.y=1.04;chest.scale.z=0.74;chest.castShadow=true;chest.receiveShadow=true;body.add(chest);
  /* shirt front + vest panels */
  var shirtFront=new THREE.Mesh(new THREE.CylinderGeometry(0.222,0.2,0.52,14,1,true,-0.62,1.24),shirt);
  shirtFront.position.y=1.36;shirtFront.scale.z=0.76;body.add(shirtFront);
  [-1,1].forEach(function(s){
    var panel=new THREE.Mesh(new THREE.CylinderGeometry(0.236,0.218,0.5,12,1,true,
      s>0?0.34:-1.28,0.94),vest);
    panel.position.y=1.35;panel.scale.z=0.76;panel.castShadow=true;body.add(panel);
    /* coat lapel */
    var lapel=box(0.09,0.34,0.025,coat,s*0.115,1.5,0.155);
    lapel.rotation.z=s*-0.32;lapel.rotation.y=s*0.3;body.add(lapel);
    /* brass buttons */
    for(var b=0;b<(simple?0:3);b++){
      var btn=new THREE.Mesh(new THREE.SphereGeometry(0.016,8,8),MAT.brass);
      btn.position.set(s*0.062,1.46-b*0.15,0.178-b*0.008);body.add(btn);
    }
  });
  /* belt + buckle + holster + satchel */
  var belt=cyl(0.222,0.228,0.1,leather,0,1.1,0,20);belt.scale.z=0.78;body.add(belt);
  body.add(box(0.11,0.075,0.03,MAT.brass,0,1.1,0.176));
  var holster=box(0.09,0.3,0.13,leather,0.245,0.92,0.02);holster.rotation.z=0.1;body.add(holster);
  var grip=box(0.045,0.13,0.06,MAT.woodDark,0.255,1.1,0.02);grip.rotation.z=-0.35;body.add(grip);
  var satchel=box(0.24,0.2,0.09,leather,-0.27,0.98,-0.05);satchel.rotation.z=-0.06;body.add(satchel);
  body.add(box(0.25,0.07,0.1,MAT.woodDark,-0.27,1.07,-0.05));
  /* rifle slung on back */
  if(cfg.rifle!==false){
    var rifle=new THREE.Group();rifle.position.set(0.05,1.38,-0.21);rifle.rotation.z=0.62;rifle.rotation.x=0.06;
    var barrel=cyl(0.016,0.016,0.72,MAT.iron,0,0.34,0,8);rifle.add(barrel);
    rifle.add(box(0.045,0.62,0.07,MAT.woodDark,0,-0.24,0));
    var stock=box(0.05,0.3,0.1,MAT.wood,0,-0.62,0.015);stock.rotation.x=0.18;rifle.add(stock);
    rifle.add(box(0.05,0.09,0.09,MAT.iron,0,0.02,0));
    body.add(rifle);
  }
  /* scarf */
  var scarf=new THREE.Mesh(new THREE.TorusGeometry(0.115,0.045,10,20),scarfM);
  scarf.rotation.x=Math.PI/2-0.18;scarf.position.y=1.685;scarf.castShadow=true;body.add(scarf);
  var scarfTail=box(0.1,0.3,0.028,scarfM,0.07,1.47,0.165);scarfTail.rotation.z=0.12;body.add(scarfTail);

  /* arms */
  function arm(side){
    var sh=new THREE.Group();sh.position.set(0.245*side,1.585,0);body.add(sh);
    var pad=new THREE.Mesh(new THREE.SphereGeometry(0.105,14,11),coat);
    pad.scale.set(1,0.9,1);pad.castShadow=true;sh.add(pad);
    sh.add(limb(0.078,0.064,0.24,coat));
    var el=new THREE.Group();el.position.y=-0.335;sh.add(el);
    el.add(limb(0.06,0.05,0.22,coat));
    var cuff=cyl(0.062,0.066,0.09,shirt,0,-0.285,0,12);el.add(cuff);
    var hand=new THREE.Mesh(new THREE.SphereGeometry(0.058,13,11),skin);
    hand.scale.set(0.82,1.25,0.95);hand.position.y=-0.385;hand.castShadow=true;el.add(hand);
    for(var f=0;f<(simple?0:4);f++){
      var fing=new THREE.Mesh(new THREE.CapsuleGeometry(0.0115,0.045,3,7),skin);
      fing.position.set(-0.03+f*0.02,-0.47,0.012);fing.castShadow=true;el.add(fing);
    }
    var thumb=new THREE.Mesh(new THREE.CapsuleGeometry(0.013,0.04,3,7),skin);
    thumb.position.set(-0.05*side,-0.42,0.03);thumb.rotation.z=0.6*side;el.add(thumb);
    sh.rotation.z=side*0.09;
    return{sh:sh,el:el};
  }
  var armL=arm(-1),armR=arm(1);

  /* head */
  var neck=new THREE.Group();neck.position.y=1.66;body.add(neck);
  neck.add(cyl(0.055,0.065,0.14,skin,0,0.03,0,12));
  var head=new THREE.Group();head.position.y=0.17;neck.add(head);
  var skull=new THREE.Mesh(new THREE.SphereGeometry(0.125,26,20),skin);
  skull.scale.set(0.88,1.08,0.95);skull.position.y=0.045;skull.castShadow=true;head.add(skull);
  var jaw=new THREE.Mesh(new THREE.SphereGeometry(0.095,20,14),skin);
  jaw.scale.set(0.85,0.8,0.9);jaw.position.set(0,-0.045,0.018);jaw.castShadow=true;head.add(jaw);
  /* beard + moustache */
  var beard=new THREE.Mesh(new THREE.SphereGeometry(0.102,20,14),hairM);
  beard.scale.set(0.88,0.92,0.92);beard.position.set(0,-0.062,0.03);beard.castShadow=true;head.add(beard);
  var chinSkin=new THREE.Mesh(new THREE.SphereGeometry(0.07,16,12),skin);
  chinSkin.scale.set(0.9,0.75,0.8);chinSkin.position.set(0,-0.028,0.062);head.add(chinSkin);
  var mo=new THREE.Mesh(new THREE.TorusGeometry(0.038,0.014,8,16,Math.PI),hairM);
  mo.position.set(0,-0.045,0.108);mo.rotation.z=Math.PI;mo.rotation.x=-0.25;head.add(mo);
  /* nose, eyes, brows, ears */
  var nose=new THREE.Mesh(new THREE.ConeGeometry(0.021,0.062,10),skin);
  nose.position.set(0,0.005,0.122);nose.rotation.x=1.25;nose.castShadow=true;head.add(nose);
  [-1,1].forEach(function(s){
    var eyeW=new THREE.Mesh(new THREE.SphereGeometry(0.0175,12,10),
      std({color:0xf4efe4,roughness:0.25}));
    eyeW.position.set(0.045*s,0.055,0.104);head.add(eyeW);
    var iris=new THREE.Mesh(new THREE.SphereGeometry(0.0085,10,8),
      std({color:0x3a2413,roughness:0.2}));
    iris.position.set(0.045*s,0.055,0.118);head.add(iris);
    var brow=box(0.052,0.011,0.014,hairM,0.047*s,0.088,0.108);
    brow.rotation.z=s*-0.14;head.add(brow);
    var ear=new THREE.Mesh(new THREE.SphereGeometry(0.028,10,8),skin);
    ear.scale.set(0.45,1,0.7);ear.position.set(0.108*s,0.03,0);head.add(ear);
    /* hair sides under hat */
    var sideHair=new THREE.Mesh(new THREE.SphereGeometry(0.075,12,10),hairM);
    sideHair.scale.set(0.42,1.25,0.95);sideHair.position.set(0.095*s,0.045,-0.02);
    sideHair.castShadow=true;head.add(sideHair);
  });
  var backHair=new THREE.Mesh(new THREE.SphereGeometry(0.115,16,12),hairM);
  backHair.scale.set(0.92,1.05,0.62);backHair.position.set(0,0.045,-0.062);head.add(backHair);
  /* hat: curved brim (lathe) + crown + band */
  var hat=new THREE.Group();hat.position.y=0.145;hat.rotation.x=0.045;head.add(hat);
  var brimPts=[];
  [[0.001,-0.012],[0.1,-0.01],[0.155,0.0],[0.205,0.02],[0.24,0.045]].forEach(function(p){
    brimPts.push(new THREE.Vector2(p[0],p[1]));});
  var brim=new THREE.Mesh(new THREE.LatheGeometry(brimPts,30),
    std({map:hatM.map,roughness:0.9,side:THREE.DoubleSide}));
  brim.castShadow=true;hat.add(brim);
  var crown=cyl(0.108,0.125,0.15,hatM,0,0.075,0,22);crown.scale.z=0.92;hat.add(crown);
  var crownTop=new THREE.Mesh(new THREE.SphereGeometry(0.108,20,10),hatM);
  crownTop.scale.set(1,0.42,0.92);crownTop.position.y=0.148;crownTop.castShadow=true;hat.add(crownTop);
  var band=cyl(0.128,0.13,0.042,leather,0,0.022,0,22);band.scale.z=0.92;hat.add(band);
  hat.add(box(0.045,0.035,0.012,MAT.brass,0,0.022,0.12));

  /* --- realism detail: face, hair strands, tailoring --- */
  var skinShade=std({color:new THREE.Color(skinBase).multiplyScalar(0.88),roughness:0.5});
  [-1,1].forEach(function(sd){
    var cheek=new THREE.Mesh(new THREE.SphereGeometry(0.042,12,10),skinShade);
    cheek.scale.set(0.9,0.75,0.55);cheek.position.set(0.062*sd,-0.005,0.088);head.add(cheek);
    var glint=new THREE.Mesh(new THREE.SphereGeometry(0.0038,6,6),
      new THREE.MeshBasicMaterial({color:0xffffff}));
    glint.position.set(0.045*sd+0.006,0.062,0.126);head.add(glint);
    var lash=box(0.04,0.006,0.008,hairM,0.045*sd,0.07,0.116);lash.rotation.z=sd*-0.1;head.add(lash);
    /* hair strands spilling from under the hat */
    for(var hs=0;hs<(simple?0:4);hs++){
      var strand=new THREE.Mesh(new THREE.CapsuleGeometry(0.009,rr(0.1,0.2),3,6),hairM);
      strand.position.set(sd*rr(0.085,0.105),rr(-0.02,0.05),rr(-0.075,0.045));
      strand.rotation.z=sd*rr(0.05,0.3);strand.rotation.x=rr(-0.15,0.15);
      strand.castShadow=true;head.add(strand);
    }
    /* coat pocket flaps + shoulder seam */
    var pocket=box(0.11,0.045,0.02,coat,sd*0.13,1.22,0.148);
    pocket.rotation.y=sd*0.42;body.add(pocket);
    var epau=box(0.15,0.028,0.11,vest,sd*0.215,1.66,0);
    epau.rotation.z=sd*-0.28;body.add(epau);
    var epBtn=new THREE.Mesh(new THREE.SphereGeometry(0.015,8,8),MAT.brass);
    epBtn.position.set(sd*0.27,1.645,0.045);body.add(epBtn);
  });
  for(var bs=0;bs<(simple?0:5);bs++){
    var bstrand=new THREE.Mesh(new THREE.CapsuleGeometry(0.01,rr(0.14,0.26),3,6),hairM);
    bstrand.position.set(rr(-0.075,0.075),rr(-0.03,0.04),-0.105);
    bstrand.rotation.x=rr(0.05,0.3);bstrand.castShadow=true;head.add(bstrand);
  }
  var lips=new THREE.Mesh(new THREE.TorusGeometry(0.026,0.009,8,16,Math.PI),
    std({color:0x8a5540,roughness:0.55}));
  lips.position.set(0,-0.062,0.104);lips.rotation.z=Math.PI;lips.rotation.x=-0.2;head.add(lips);
  /* raised coat collar */
  var collar=new THREE.Mesh(new THREE.CylinderGeometry(0.135,0.165,0.13,18,1,true,Math.PI*0.65,Math.PI*1.15),coat);
  collar.position.y=1.7;collar.scale.z=0.85;collar.castShadow=true;body.add(collar);
  /* cartridge loops on the belt */
  for(var ct=0;ct<(simple?0:7);ct++){
    var ca=-0.85+ct*0.24;
    var cart=cyl(0.013,0.013,0.062,MAT.brass,Math.sin(ca)*0.225,1.1,Math.cos(ca)*0.178,7);
    body.add(cart);
  }
  /* coat tail split panels that swing with the body */
  [-1,1].forEach(function(sd){
    var tailPanel=box(0.15,0.52,0.028,coat,sd*0.085,0.72,-0.215);
    tailPanel.rotation.x=0.14;tailPanel.rotation.z=sd*0.05;body.add(tailPanel);
  });
  root.traverse(function(o){if(o.isMesh){
    /* townsfolk: only body-sized parts cast (shadow pass draws) */
    o.castShadow=!simple||(o.geometry.boundingSphere||
      (o.geometry.computeBoundingSphere(),o.geometry.boundingSphere)).radius>0.09;
  }});
  jaw.userData.baseY=jaw.position.y;jaw.userData.baseScaleY=jaw.scale.y;
  lips.userData.baseY=lips.position.y;lips.userData.baseScaleY=lips.scale.y;
  return{root:root,body:body,head:head,neck:neck,jaw:jaw,lips:lips,
    armL:armL,armR:armR,legL:legL,legR:legR,hat:hat};
}
/* A rig with a missing joint (partial GLB load) must degrade to a
   still pose, never throw "Cannot read properties of null
   (reading 'rotation')" and freeze the frame loop. */
function rigOK(c){
  return !!(c&&c.root&&c.body&&c.head&&c.armL&&c.armR&&c.legL&&c.legR&&
    c.armL.sh&&c.armL.el&&c.armR.sh&&c.armR.el&&
    c.legL.hip&&c.legL.knee&&c.legR.hip&&c.legR.knee);
}
function poseIdle(c,t,phase){
  if(!rigOK(c))return;
  var b=Math.sin(t*1.6+phase)*0.012;
  c.body.position.y=b;c.body.rotation.x=0.01;
  c.armL.sh.rotation.x=Math.sin(t*1.6+phase)*0.05;
  c.armR.sh.rotation.x=-Math.sin(t*1.6+phase)*0.05;
  c.armL.el.rotation.x=-0.16;c.armR.el.rotation.x=-0.16;
  c.legL.hip.rotation.x=0;c.legR.hip.rotation.x=0;
  c.legL.knee.rotation.x=0.03;c.legR.knee.rotation.x=0.03;
  if(c.legL.ankle)c.legL.ankle.rotation.x=0;
  if(c.legR.ankle)c.legR.ankle.rotation.x=0;
  c.head.rotation.y=Math.sin(t*0.37+phase)*0.22;
}
function poseWalk(c,phase,amp,lean){
  if(!rigOK(c))return;
  var s=Math.sin(phase),s2=Math.sin(phase+Math.PI);
  c.legL.hip.rotation.x=s*0.6*amp;
  c.legR.hip.rotation.x=s2*0.6*amp;
  c.legL.knee.rotation.x=Math.max(0,-Math.cos(phase))*0.82*amp+0.04;
  c.legR.knee.rotation.x=Math.max(0,Math.cos(phase))*0.82*amp+0.04;
  c.armL.sh.rotation.x=s2*0.44*amp;
  c.armR.sh.rotation.x=s*0.44*amp;
  c.armL.el.rotation.x=-0.32-Math.max(0,s2)*0.36*amp;
  c.armR.el.rotation.x=-0.32-Math.max(0,s)*0.36*amp;
  c.body.position.y=Math.abs(Math.cos(phase))*0.055*amp;
  c.body.rotation.x=lean;
  c.body.rotation.y=s*0.07*amp;
  if(c.legL.ankle)c.legL.ankle.rotation.x=Math.sin(phase+0.9)*0.4*amp;
  if(c.legR.ankle)c.legR.ankle.rotation.x=Math.sin(phase+Math.PI+0.9)*0.4*amp;
  c.head.rotation.y=-s*0.05*amp;
  c.head.rotation.x=-lean*0.55;
}

/* player + townsfolk. The procedural build is ONLY an invisible
   joint rig for pose code until the real 2D-to-3D Wade GLB swaps in
   (models.js). It must never render: the user asked for the
   image-to-3D model, not this random stand-in. animation.js also
   gates visibility on window.__realWade every frame. */
var player=buildCharacter({});
player.root.name='procedural-wade-HIDDEN-until-real-GLB';
player.root.visible=false;
scene.add(player.root);
var npcs=[];
(function makeNPCs(){
  var defs=[
    {x:-38.5,z:-12.5,ry:2.6,name:'Martha',line:'Martha: "Nuggets, stranger? Old prospector dropped eight of \'em — trail, bridge, ridge, all over. Follow that gold glint."',
     cfg:{coat:'#6d3a4a',shirt:'#e6d7bd',vest:'#4a2c38',pants:'#4c4038',hat:'#7a5a34',scarf:'#b08a3e',hair:0x4a2c14,skin:'#d9a878',rifle:false}},
    {x:-33,z:-19,ry:-0.7,name:'Silas',line:'Silas: "Mind the river after dark, and keep an eye on the sun — lanterns come on at dusk. Press T to hurry time along."',
     cfg:{coat:'#2f3d33',shirt:'#cbb894',vest:'#23201c',pants:'#3a332a',hat:'#33261a',scarf:'#5a6e46',hair:0x777777,skin:'#b57e56'}},
    {x:93,z:-52,ry:2.2,name:'June',line:'June: "You made it out to the homestead! There\'s gold up on Pine Ridge if your legs are up for the climb."',
     cfg:{coat:'#7a4a26',shirt:'#e0d0ae',vest:'#54341e',pants:'#42506b',hat:'#8a6a3c',scarf:'#a03a2c',hair:0x1c120a,skin:'#a06a42',rifle:false}}
  ];
  defs.forEach(function(d,i){
    if(d.cfg.shirt.indexOf(' ')>=0)d.cfg.shirt='#cbb894';
    d.cfg.simple=true;
    var c=buildCharacter(d.cfg);
    c.root.userData.streamLive=true;c.root.userData.streamDist=75;
    c.root.position.set(d.x,heightAt(d.x,d.z),d.z);
    c.root.rotation.y=d.ry;
    scene.add(c.root);
    colliders.push({x:d.x,z:d.z,r:0.45});
    npcs.push({c:c,x:d.x,z:d.z,ry:d.ry,name:d.name,line:d.line,phase:i*2.1,wave:0});
  });
})();


