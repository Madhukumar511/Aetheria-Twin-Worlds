/* AETHERIA — Twin Worlds · assets/js/city.js — Neon City + character switch.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- Neon City: GTA-style half of the open world ---------- */
var cityFacadeMats=[];
var activeChar='west';
var westernSlot={x:0,z:58,ry:Math.PI};
var citySlot=MAP_CITY.charSlot||{x:145,z:88,ry:Math.PI};
var charSwitch=null;
var cityChar=buildCharacter({coat:'#1d2733',shirt:'#e8ecf0',vest:'#141a22',
  pants:'#23272e',hat:'#101418',scarf:'#e8ecf0',boots:'#16181c',
  hair:0x14100c,skin:'#a06a42',rifle:false});
cityChar.root.position.set(citySlot.x,3,citySlot.z);
cityChar.root.rotation.y=citySlot.ry;
/* invisible until the real Nova GLB swaps in (models.js) */
cityChar.root.name='procedural-nova-HIDDEN-until-real-GLB';
cityChar.root.visible=false;
scene.add(cityChar.root);
(function buildCity(){
  var CX=MAP_CITY.center?MAP_CITY.center.x:145,CZ=MAP_CITY.center?MAP_CITY.center.z:95,GY=MAP_CITY.groundY!=null?MAP_CITY.groundY:3;
  var g=new THREE.Group();g.name='neon-city';scene.add(g);
  /* preset stream bounds: Box3 over city dressing (traffic,
     signs) put the centre near spawn, so the district never
     culled at title. Centre is the city, radius its plateau. */
  g.userData.streamCenter=new THREE.Vector3(CX,0,CZ);
  g.userData.streamRadius=72;
  g.userData.streamDist=IS_DESKTOP?230:135;
  /* facade textures with lit windows */
  function facadeMats(tint,repX,repY){
    var day=canvasTex(256,512,function(gg,w,h){
      gg.fillStyle=tint;gg.fillRect(0,0,w,h);
      speckle(gg,w,h,2600,['rgba(0,0,0,.18)','rgba(255,255,255,.14)'],1,3);
      for(var y=18;y<h-24;y+=42)for(var x=16;x<w-24;x+=38){
        var lit=rnd();
        gg.fillStyle=lit<0.55?'#1c2a36':lit<0.8?'#33505e':'#7fa8b8';
        gg.fillRect(x,y,24,28);
        gg.fillStyle='rgba(255,255,255,.35)';gg.fillRect(x,y,24,4);
        gg.fillStyle='rgba(0,0,0,.4)';gg.fillRect(x,y+24,24,4);
      }
    },repX,repY);
    var night=canvasTex(256,512,function(gg,w,h){
      gg.fillStyle='#000000';gg.fillRect(0,0,w,h);
      for(var y=18;y<h-24;y+=42)for(var x=16;x<w-24;x+=38){
        if(rnd()<0.52){
          gg.fillStyle=rnd()<0.75?'#ffca7a':'#bfe4ff';
          gg.fillRect(x,y,24,28);
        }
      }
    },repX,repY);
    var m=std({map:day,color:new THREE.Color(tint).lerp(new THREE.Color(0xffffff),0.55),
      roughness:0.42,metalness:0.18,
      emissive:0xffffff,emissiveMap:night,emissiveIntensity:0.24});
    m.envMapIntensity=1.25;
    cityFacadeMats.push(m);
    return m;
  }
  var facades=[facadeMats('#c8ced4',2,3),facadeMats('#dfd4c4',2,4),
    facadeMats('#9ab2c6',3,5),facadeMats('#d2c0ac',2,2)];
  var roofMat=std({color:0x58544e,roughness:0.86});
  var awningMats=[0xc83f2f,0x2b7cb3,0x2e9c64].map(function(c){
    return std({color:c,roughness:0.72});});
  /* streets */
  var streetTex=canvasTex(256,256,function(gg,w,h){
    gg.fillStyle='#38352f';gg.fillRect(0,0,w,h);
    speckle(gg,w,h,7000,['#2c2a25','#454138','#504c42'],1,3);
    gg.fillStyle='rgba(240,205,110,.85)';
    gg.fillRect(w/2-4,18,8,86);gg.fillRect(w/2-4,152,8,86);
    gg.fillStyle='rgba(238,238,230,.75)';
    gg.fillRect(12,0,6,h);gg.fillRect(w-18,0,6,h);
    for(var ci=0;ci<10;ci++){
      gg.strokeStyle='rgba(14,14,16,.8)';gg.lineWidth=rr(1,2.2);
      var cx=rnd()*w,cy=rnd()*h;gg.beginPath();gg.moveTo(cx,cy);
      for(var seg=0;seg<5;seg++){cx+=rr(-24,24);cy+=rr(8,34);gg.lineTo(cx,cy);}
      gg.stroke();
    }
  },1,14);
  var streetMat=new THREE.MeshPhysicalMaterial({
    map:streetTex,
    normalMap:(window.SCAN_PBR&&window.SCAN_PBR.gravel)?window.SCAN_PBR.gravel.normalMap:null,
    normalScale:new THREE.Vector2(0.4,0.4),
    roughness:0.84,metalness:0.08,clearcoat:0.22,clearcoatRoughness:0.25,
    polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4
  });
  streetMat.envMapIntensity=0.55;
  if(window.__wetRoadMats)window.__wetRoadMats.streets.push(streetMat);
  function street(x,z,w2,d2,ry){
    var m=new THREE.Mesh(new THREE.PlaneGeometry(w2,d2),streetMat);
    m.rotation.x=-Math.PI/2;m.rotation.z=ry||0;
    m.position.set(x,GY+0.12,z);m.receiveShadow=true;g.add(m);
    return m;
  }
  [105,145,185].forEach(function(ax){street(ax,101,11,134,0);});
  [55,95,135].forEach(function(sz){street(149,sz,138,11,Math.PI/2);});
  /* sidewalks (N-S AND E-W so every block has full pedestrian walkways!) */
  var walkMat=std({color:0x7c7870,roughness:0.92,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
  [98.5,111.5,138.5,151.5,178.5,191.5].forEach(function(sx){
    var sw=new THREE.Mesh(new THREE.PlaneGeometry(2.2,134),walkMat);
    sw.rotation.x=-Math.PI/2;sw.position.set(sx,GY+0.16,101);
    sw.receiveShadow=true;g.add(sw);
  });
  [48.5,61.5,88.5,101.5,128.5,141.5].forEach(function(sz){
    var sw=new THREE.Mesh(new THREE.PlaneGeometry(138,2.2),walkMat);
    sw.rotation.x=-Math.PI/2;sw.position.set(149,GY+0.16,sz);
    sw.receiveShadow=true;g.add(sw);
  });
  /* zebra crosswalk stripes at major intersections */
  var stripeMat=std({color:0xecebe2,roughness:0.86,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5});
  var stripeGeo=new THREE.PlaneGeometry(0.65,3.2);stripeGeo.rotateX(-Math.PI/2);
  var stripeList=[];
  [105,145,185].forEach(function(ax){
    [55,95,135].forEach(function(sz){
      for(var si=-2;si<=2;si++){
        stripeList.push({p:new THREE.Vector3(ax+si*1.6,GY+0.175,sz+7.1),s:new THREE.Vector3(1,1,1)});
        stripeList.push({p:new THREE.Vector3(ax+si*1.6,GY+0.175,sz-7.1),s:new THREE.Vector3(1,1,1)});
      }
    });
  });
  instanced(stripeGeo,stripeMat,stripeList,false);
  /* central plaza fountain inside plaza block (clear of traffic lanes!) */
  var fBase=cyl(2.8,3.1,0.58,std({color:0x666a70,roughness:0.75}),132,GY+0.29,82,18);g.add(fBase);
  var fWater=cyl(2.2,2.2,0.16,std({color:0x1b6d96,emissive:0x1688b8,emissiveIntensity:0.55,roughness:0.12,metalness:0.2}),132,GY+0.56,82,18);g.add(fWater);
  var fSpire=cyl(0.22,0.42,2.1,std({color:0x88909a,roughness:0.35,metalness:0.65}),132,GY+1.45,82,10);g.add(fSpire);
  colliders.push({x:132,z:82,r:3.0});
  /* city boulevard planter trees */
  var pTrunks=[],pCrowns=[];
  [105,145,185].forEach(function(ax){
    [40,70,115,150].forEach(function(pz){
      [ax-7.8,ax+7.8].forEach(function(px){
        if(Math.hypot(px-145,pz-95)<11)return;
        pTrunks.push({p:new THREE.Vector3(px,GY+1.4,pz),s:new THREE.Vector3(1,1,1)});
        pCrowns.push({p:new THREE.Vector3(px,GY+3.5,pz),s:new THREE.Vector3(1.1,1.0,1.1)});
        colliders.push({x:px,z:pz,r:0.45});
      });
    });
  });
  instanced(new THREE.CylinderGeometry(0.18,0.26,2.8,7),std({color:0x4a3726,roughness:0.95}),pTrunks,true);
  instanced(new THREE.DodecahedronGeometry(1.55,1),std({color:0x366434,roughness:0.88}),pCrowns,true);
  /* towers on ALL blocks (expanded radius fills empty half cleanly) */
  var acUnits=[],beacons=[],towerFins=[];
  var blockX=[85,125,165,205],blockZ=[35,75,115,155];
  blockX.forEach(function(bx){
    blockZ.forEach(function(bz){
      if(Math.hypot(bx-CX,bz-CZ)>106)return;
      var n=rnd()<0.65?2:1;
      for(var i=0;i<n;i++){
        var bw=rr(13,20),bd=rr(13,20);
        var bh=rr(13,30)+(Math.hypot(bx-CX,bz-CZ)<42?rr(8,20):0);
        /* footprint fully inside its block, clear of streets,
           sidewalks and the plateau edge (jitter + width used to
           push towers onto all three) */
        var xInt=bx<105?[81,97.5]:bx<145?[112.5,137.5]:
          bx<185?[152.5,177.5]:[192.5,217];
        var zInt=bz<55?[35,47.5]:bz<95?[62.5,87.5]:
          bz<135?[102.5,127.5]:[142.5,167];
        bw=Math.min(bw,xInt[1]-xInt[0]-1.5);
        bd=Math.min(bd,zInt[1]-zInt[0]-1.5);
        var px=clamp(bx+rr(-4,4),xInt[0]+bw/2,xInt[1]-bw/2);
        var pz=clamp(bz+rr(-4,4),zInt[0]+bd/2,zInt[1]-bd/2);
        if(Math.abs(px-145)<11&&Math.abs(pz-95)<11)continue;
        var overlap=false;
        for(var obi=0;obi<boxes.length;obi++){
          var ob=boxes[obi];
          if(Math.abs(ob.x-px)<ob.hw+bw/2+0.6&&
             Math.abs(ob.z-pz)<ob.hd+bd/2+0.6){overlap=true;break;}
        }
        if(overlap)continue;
        var tower=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bd),
          facades[Math.floor(rnd()*facades.length)]);
        tower.position.set(px,GY+bh/2,pz);
        tower.castShadow=true;tower.receiveShadow=true;g.add(tower);
        var cap=box(bw+0.5,0.7,bd+0.5,roofMat,px,GY+bh+0.35,pz);g.add(cap);
        g.add(box(bw+1.6,1.5,bd+1.6,roofMat,px,GY-0.55,pz)); /* plinth grounds tower on plateau edge */
        var lobby=box(bw*0.7,3.4,0.4,MAT.glassDark,px,GY+1.7,pz+bd/2+0.2);
        g.add(lobby);
        var awning=box(bw*0.76,0.14,2.2,awningMats[Math.floor(rnd()*3)],
          px,GY+3.7,pz+bd/2+1.1);
        awning.rotation.x=0.28;g.add(awning);
        boxes.push({x:px,z:pz,hw:bw/2+0.2,hd:bd/2+0.2,rot:0,y:GY,skirt:1.3,city:true});
        [-bw/2,bw/2].forEach(function(off){
          towerFins.push({p:new THREE.Vector3(px+off,GY+bh/2,pz+bd/2+0.12),
            s:new THREE.Vector3(1,bh,1)});
          towerFins.push({p:new THREE.Vector3(px+off,GY+bh/2,pz-bd/2-0.12),
            s:new THREE.Vector3(1,bh,1)});
        });
        for(var ai=0;ai<3;ai++)
          acUnits.push({p:new THREE.Vector3(px+rr(-bw/3,bw/3),GY+bh+1.05,
            pz+rr(-bd/3,bd/3)),ry:rr(0,3),s:new THREE.Vector3(1,1,1)});
        if(bh>24){
          var neonCols=[0x45e8ff,0xff4fb8,0xffca57];
          var stripM=new THREE.MeshBasicMaterial({color:neonCols[Math.floor(rnd()*neonCols.length)]});
          var strip=new THREE.Mesh(new THREE.BoxGeometry(bw+0.56,0.34,bd+0.56),stripM);
          strip.position.set(px,GY+bh-0.45,pz);g.add(strip);
        }
        if(bh>30){
          var beacon=new THREE.Mesh(new THREE.SphereGeometry(0.32,10,8),
            std({color:0x440d0d,emissive:0xff2233,emissiveIntensity:2}));
          beacon.position.set(px,GY+bh+1.6,pz);beacon.userData.noMerge=true;g.add(beacon);
          beacons.push(beacon);
          var mast=cyl(0.05,0.08,3.2,MAT.iron,px,GY+bh+1.6,pz,7);g.add(mast);
        }
      }
    });
  });
  instanced(new THREE.BoxGeometry(0.32,1,0.32),
    std({color:0x39424c,roughness:0.42,metalness:0.65}),towerFins,true);
  instanced(new THREE.BoxGeometry(1.7,0.9,1.3),
    std({color:0x8a9098,roughness:0.6,metalness:0.5}),acUnits,false);
  /* streetlights */
  var lampPoles=[],lampHeads=[];
  [105,145,185].forEach(function(ax){
    for(var lz=30;lz<=165;lz+=22){
      lampPoles.push({p:new THREE.Vector3(ax+6.2,GY+3.1,lz),
        s:new THREE.Vector3(1,1,1)});
      lampHeads.push({p:new THREE.Vector3(ax+5.2,GY+6.25,lz),
        s:new THREE.Vector3(1,1,1)});
    }
  });
  instanced(new THREE.CylinderGeometry(0.07,0.1,6.2,7),MAT.iron,lampPoles,true);
  lampPoles.forEach(function(pp){colliders.push({x:pp.p.x,z:pp.p.z,r:0.32});});
  instanced(new THREE.BoxGeometry(1.5,0.16,0.42),MAT.lampGlass,lampHeads,false);
  /* traffic lights: 9 shared phase materials (3 phases x 3
     colours) so lamps merge into a handful of draws instead of
     27 unique-material spheres; phase animation drives materials */
  var trafficLights=[];
  var lampMats=[0,1,2].map(function(){
    return [0xff2233,0xffb84e,0x2ee86a].map(function(col){
      return std({color:0x181818,emissive:col,emissiveIntensity:0.12});
    });
  });
  [105,145,185].forEach(function(ax){
    [55,95,135].forEach(function(sz){
      var pole=cyl(0.06,0.08,4.6,MAT.iron,ax+6.4,GY+2.3,sz+6.4,8);g.add(pole);
      colliders.push({x:ax+6.4,z:sz+6.4,r:0.34});
      var headBox=box(0.36,1.0,0.36,MAT.iron,ax+6.4,GY+4.9,sz+6.4);g.add(headBox);
      var phase0=(ax+sz)%3;
      [0,1,2].forEach(function(li){
        var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),
          lampMats[phase0][li]);
        lamp.position.set(ax+6.4,GY+5.22-li*0.32,sz+6.18);
        g.add(lamp);
      });
    });
  });
  /* traffic cars looping the blocks */
  var traffic=[];
  var trafficTire=std({color:0x141414,roughness:0.92});
  var trafficTail=std({color:0x440d0d,emissive:0xff2233,
    emissiveIntensity:1.4});
  var trafficHead=std({color:0xe8f2fa,emissive:0xcfe4ff,
    emissiveIntensity:1.1});
  function trafficCar(color){
    var cg=new THREE.Group();cg.userData.noMerge=true;
    var paint=new THREE.MeshPhysicalMaterial({color:color,roughness:0.22,metalness:0.78,
      clearcoat:1.0,clearcoatRoughness:0.06});
    paint.envMapIntensity=1.85;
    var bodyM=box(1.78,0.52,4.3,paint,0,0.55,0);cg.add(bodyM);
    var cab=box(1.6,0.5,2.1,MAT.glassDark,0,1.02,-0.15);cg.add(cab);
    cg.add(box(1.84,0.2,0.5,MAT.iron,0,0.32,2.1));
    var tail=box(1.6,0.12,0.06,trafficTail,0,0.68,-2.16);cg.add(tail);
    [-0.6,0.6].forEach(function(hx){
      cg.add(box(0.42,0.13,0.06,trafficHead,hx,0.66,2.16));
    });
    var wheels=[];
    [[-0.82,1.4],[0.82,1.4],[-0.82,-1.4],[0.82,-1.4]].forEach(function(wp){
      var w=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.26,16),
        trafficTire);
      w.rotation.z=Math.PI/2;w.position.set(wp[0],0.34,wp[1]);
      w.castShadow=true;cg.add(w);wheels.push(w);
    });
    cg.traverse(function(o){if(o.isMesh)o.castShadow=true;});
    g.add(cg);
    if(typeof mergeStatic==='function')mergeStatic(cg);
    return{g:cg,wheels:wheels};
  }
  var carCols=[0xc22318,0x2a5a9a,0xd8dee6,0x2a2e33,0xe8b13d,0x2a7a4c];
  for(var ti=0;ti<6;ti++){
    var tc=trafficCar(carCols[ti]);
    var tcol={x:CX,z:CZ,r:1.85};colliders.push(tcol);
    traffic.push({c:tc,t:ti/6,speed:rr(0.028,0.042),
      lane:ti%2?2.6:-2.6,rect:ti%3,col:tcol});
  }
  var rects=[
    {x1:105,z1:55,x2:145,z2:95},{x1:145,z1:95,x2:185,z2:135},
    {x1:105,z1:95,x2:185,z2:135}];
  function rectPoint(r,t,lane){
    var w=r.x2-r.x1,d=r.z2-r.z1,per=2*(w+d),dist=((t%1)+1)%1*per;
    if(dist<w)return{x:r.x1+dist,z:r.z1+lane,ry:Math.PI/2};
    dist-=w;
    if(dist<d)return{x:r.x2-lane,z:r.z1+dist,ry:0};
    dist-=d;
    if(dist<w)return{x:r.x2-dist,z:r.z2-lane,ry:-Math.PI/2};
    dist-=w;
    return{x:r.x1+lane,z:r.z2-dist,ry:Math.PI};
  }
  /* merge the static city (towers, caps, plinths, streets,
     sidewalks, poles) by material: ~150 individual meshes were
     drawn every frame even from the frontier. Traffic cars,
     beacons and traffic lamps stay live. */
  if(typeof mergeStatic==='function')mergeStatic(g,function(o){
    var n=o;
    while(n){if(n.userData&&n.userData.noMerge)return true;n=n.parent;}
    return false;
  });
  if(!IS_DESKTOP){
    g.traverse(function(o){if(o.isMesh)o.castShadow=false;});
  }
  surrealUpdaters.push(function(dt,t){
    beacons.forEach(function(b,i){
      b.material.emissiveIntensity=(Math.sin(t*2.4+i*1.8)>0.4)?2.6:0.15;
    });
    lampMats.forEach(function(mats,phase0){
      var phase=(Math.floor(t/4)+phase0)%3;
      mats.forEach(function(mat,li){
        mat.emissiveIntensity=li===phase?2.4:0.12;
      });
    });
    traffic.forEach(function(tc){
      tc.t+=dt*tc.speed;
      var pt=rectPoint(rects[tc.rect],tc.t,tc.lane);
      tc.c.g.position.set(pt.x,GY,pt.z);
      tc.c.g.rotation.y=pt.ry;
      tc.col.x=pt.x;tc.col.z=pt.z;
      tc.c.wheels.forEach(function(w){w.rotation.x+=dt*9;});
    });
  });
})();
/* ---------- GTA-style character switch ---------- */
function openSwitchWheel(){
  if(!started)startGame();
  $('switchWheel').style.display='flex';
}
function closeSwitchWheel(){$('switchWheel').style.display='none';}
function switchCharacter(target){
  closeSwitchWheel();
  if(transitioning||charSwitch)return;
  if(target===activeChar){
    toast(target==='city'?'Nova':'Wade','Already playing as '+(target==='city'?'Nova':'Wade'));
    return;
  }
  if(riding||driving||skydiving){
    toast('Character switch','Dismount / exit / land first, then switch');
    return;
  }
  if(gameMode!=='open'){
    toast('Character switch','Switching works in the Open World');
    return;
  }
  if(activeChar==='west'){
    westernSlot.x=P.pos.x;westernSlot.z=P.pos.z;westernSlot.ry=P.facing;
  }else{
    citySlot.x=P.pos.x;citySlot.z=P.pos.z;citySlot.ry=P.facing;
  }
  charSwitch={target:target,t:0,phase:'zoomOut',fromDist:camDist};
  $('portalLab').textContent=target==='city'?'Nova':'Wade';
  $('portalSub').textContent=target==='city'?'Neon City':'Aetheria Frontier';
  tone(392,0.6,0.045,'sine');tone(587,0.8,0.04,'sine',0.16);
}
function updateCharSwitch(dt){
  if(!charSwitch)return;
  charSwitch.t+=dt;
  if(charSwitch.phase==='zoomOut'){
    camDist=lerp(charSwitch.fromDist,58,clamp(charSwitch.t/0.85,0,1));
    camPitch=lerp(camPitch,1.05,clamp(dt*3,0,1));
    if(charSwitch.t>0.85){
      charSwitch.phase='fade';charSwitch.t=0;
      $('portalFade').style.opacity='1';
    }
  }else if(charSwitch.phase==='fade'){
    if(charSwitch.t>0.6){
      if(typeof cleanupModeState==='function')cleanupModeState();
      activeChar=charSwitch.target;
      var slot=activeChar==='city'?citySlot:westernSlot;
      P.pos.set(slot.x,groundAt(slot.x,slot.z),slot.z);
      if(window.__streamWorldNow)window.__streamWorldNow(slot.x,slot.z,420);
      if(window.__streamOuterNow)window.__streamOuterNow(slot.x,slot.z);
      P.vel.set(0,0,0);P.vy=0;P.facing=slot.ry;
      camYaw=slot.ry+Math.PI;camPitch=0.34;camDist=46;
      charSwitch.phase='zoomIn';charSwitch.t=0;
      $('portalFade').style.opacity='0';
      toast(activeChar==='city'?'Nova — Neon City':'Wade — Aetheria',
        activeChar==='city'?'City streets, traffic and the supercar':
        'Frontier, Ember and the gold trail');
      setObjective(activeChar==='city'
        ?'Nova in Neon City. Drive the streets, or press V to switch back to Wade.'
        :'Wade in Aetheria. Recover the gold nuggets, or press V to switch to Nova.',
        'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,7);
      if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState(
        activeChar==='city'?'city':'frontier',{manual:true,holdMs:1800});
      if(typeof showSubtitle==='function')showSubtitle(
        activeChar==='city'?'Nova':'Wade',
        activeChar==='city'?'Neon City. Same gold, brighter streets.':
        'Frontier again. Ember, dust and the gold trail.',3.6);
    }
  }else if(charSwitch.phase==='zoomIn'){
    camDist=lerp(46,7.6,clamp(charSwitch.t/0.9,0,1));
    if(charSwitch.t>0.95)charSwitch=null;
  }
}
function copyPose(from,to){
  if(typeof rigOK==='function'&&(!rigOK(from)||!rigOK(to)))return;
  to.body.position.copy(from.body.position);
  to.body.rotation.copy(from.body.rotation);
  to.head.rotation.copy(from.head.rotation);
  ['armL','armR'].forEach(function(k){
    to[k].sh.rotation.copy(from[k].sh.rotation);
    to[k].el.rotation.copy(from[k].el.rotation);
  });
  ['legL','legR'].forEach(function(k){
    to[k].hip.rotation.copy(from[k].hip.rotation);
    to[k].knee.rotation.copy(from[k].knee.rotation);
    if(to[k].ankle&&from[k].ankle)to[k].ankle.rotation.copy(from[k].ankle.rotation);
  });
}



