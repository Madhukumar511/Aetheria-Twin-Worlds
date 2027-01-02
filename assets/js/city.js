/* AETHERIA — Twin Worlds · assets/js/city.js — Living Neon City,
   high-detail architectural facades, enterable RDR2-style buildings,
   stealable traffic, walking/talking city NPCs, city helicopter,
   in-game smartphone, wardrobe outfits, and character switch.
   Classic script, loaded in order by assets/js/loader.js. Modules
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

window.__cityTraffic=[];
window.__cityNpcs=[];
window.__cityDoors=[];
window.__cityStations=[];
window.__cityPhoneUnlocked=false;
window.__cityHeli=null;
window.__cityBoulevardSpots=[];
window.__cityPlanterMeshes=[];

/* ---------- Helper: In-city check ---------- */
window.__isInCity=function(x,z){
  var cx=MAP_CITY.center?MAP_CITY.center.x:145;
  var cz=MAP_CITY.center?MAP_CITY.center.z:95;
  var px=(x!=null)?x:(typeof P!=='undefined'?P.pos.x:0);
  var pz=(z!=null)?z:(typeof P!=='undefined'?P.pos.z:0);
  return Math.hypot(px-cx,pz-cz)<112;
};

(function buildCity(){
  var CX=MAP_CITY.center?MAP_CITY.center.x:145;
  var CZ=MAP_CITY.center?MAP_CITY.center.z:95;
  var GY=MAP_CITY.groundY!=null?MAP_CITY.groundY:3;
  var g=new THREE.Group();g.name='neon-city';scene.add(g);
  g.userData.streamCenter=new THREE.Vector3(CX,0,CZ);
  g.userData.streamRadius=86;
  g.userData.streamDist=IS_DESKTOP?260:155;

  /* ---------- Soft Park Turf & Plaza Apron (fixes ugly bare dirt edge) ---------- */
  var parkMat=std({color:0x4b6a36,roughness:0.96,metalness:0.0,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  parkMat.envMapIntensity=0.22;
  var parkGeo=new THREE.CircleGeometry(102,42);
  parkGeo.rotateX(-Math.PI/2);
  var parkApron=new THREE.Mesh(parkGeo,parkMat);
  parkApron.position.set(CX+4,GY+0.04,CZ+4);
  parkApron.receiveShadow=true;
  g.add(parkApron);

  /* Soft outer grass blend ring softening City -> Forest transition */
  var blendTex=canvasTex(256,256,function(gg,w,h){
    var gr=gg.createRadialGradient(w/2,h/2,w*0.28,w/2,h/2,w*0.5);
    gr.addColorStop(0,'rgba(76,104,54,0.82)');
    gr.addColorStop(0.65,'rgba(68,94,48,0.42)');
    gr.addColorStop(1,'rgba(60,84,42,0.0)');
    gg.fillStyle=gr;gg.fillRect(0,0,w,h);
  });
  blendTex.wrapS=blendTex.wrapT=THREE.ClampToEdgeWrapping;
  var blendMat=std({color:0xffffff,map:blendTex,transparent:true,depthWrite:false,roughness:0.98,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  blendMat.envMapIntensity=0.18;
  var blendRing=new THREE.Mesh(new THREE.PlaneGeometry(250,250),blendMat);
  blendRing.rotation.x=-Math.PI/2;blendRing.position.set(CX+4,GY+0.025,CZ+4);
  blendRing.receiveShadow=true;g.add(blendRing);

  /* Downtown concrete plaza deck under the central blocks */
  var plazaTex=canvasTex(512,512,function(gg,w,h){
    gg.fillStyle='#8c8a84';gg.fillRect(0,0,w,h);
    speckle(gg,w,h,8500,['rgba(0,0,0,.09)','rgba(255,255,255,.10)'],1,3);
    gg.strokeStyle='rgba(48,46,42,.28)';gg.lineWidth=2;
    for(var i=0;i<=w;i+=64){gg.beginPath();gg.moveTo(i,0);gg.lineTo(i,h);gg.stroke();}
    for(var j=0;j<=h;j+=64){gg.beginPath();gg.moveTo(0,j);gg.lineTo(w,j);gg.stroke();}
  },12,12);
  var plazaMat=std({map:plazaTex,roughness:0.86,metalness:0.06,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  plazaMat.envMapIntensity=0.45;
  var plazaBase=new THREE.Mesh(new THREE.PlaneGeometry(132,128),plazaMat);
  plazaBase.rotation.x=-Math.PI/2;plazaBase.position.set(CX+2,GY+0.08,CZ+2);
  plazaBase.receiveShadow=true;g.add(plazaBase);

  /* ---------- Crisp 512x1024 Architectural Facade PBR Textures ---------- */
  function archFacade(style,tint,repX,repY){
    var W=IS_DESKTOP?512:256,H=IS_DESKTOP?1024:512;
    var day=canvasTex(W,H,function(gg,w,h){
      gg.fillStyle=tint;gg.fillRect(0,0,w,h);
      if(style==='brick'){
        speckle(gg,w,h,11000,['rgba(40,18,12,.14)','rgba(255,220,195,.09)'],1,3);
        gg.fillStyle='rgba(65,32,22,.16)';
        for(var by=0;by<h;by+=16){
          gg.fillRect(0,by,w,2);
          var off=(by/16%2)*24;
          for(var bx=off;bx<w;bx+=48)gg.fillRect(bx,by,2,16);
        }
      }else if(style==='glass'){
        var gr=gg.createLinearGradient(0,0,0,h);
        gr.addColorStop(0,'#2e546d');gr.addColorStop(0.55,'#1d384b');gr.addColorStop(1,'#142430');
        gg.fillStyle=gr;gg.fillRect(0,0,w,h);
      }else{
        speckle(gg,w,h,9000,['rgba(0,0,0,.12)','rgba(255,255,255,.11)'],1,3);
        /* concrete panel joints */
        gg.strokeStyle='rgba(0,0,0,.16)';gg.lineWidth=2;
        for(var py=0;py<h;py+=128){gg.beginPath();gg.moveTo(0,py);gg.lineTo(w,py);gg.stroke();}
        for(var px=0;px<w;px+=128){gg.beginPath();gg.moveTo(px,0);gg.lineTo(px,h);gg.stroke();}
      }
      /* subtle vertical grime near ground */
      var baseGr=gg.createLinearGradient(0,h-180,0,h);
      baseGr.addColorStop(0,'rgba(0,0,0,0)');baseGr.addColorStop(1,'rgba(18,16,14,.32)');
      gg.fillStyle=baseGr;gg.fillRect(0,h-180,w,180);

      var rows=style==='glass'?12:9,cols=style==='glass'?8:6;
      var padX=style==='glass'?8:22,padY=style==='glass'?10:26;
      var cellW=w/cols,cellH=(h-64)/rows;
      for(var r=0;r<rows;r++){
        /* floor slab cornice / ledge */
        gg.fillStyle=style==='glass'?'#273742':'rgba(24,22,20,.26)';
        gg.fillRect(0,r*cellH,w,style==='glass'?10:8);
        gg.fillStyle=style==='glass'?'rgba(210,235,255,.16)':'rgba(255,250,238,.24)';
        gg.fillRect(0,r*cellH+(style==='glass'?10:8),w,3);
        for(var c=0;c<cols;c++){
          var x=c*cellW+padX,y=r*cellH+padY,ww=cellW-padX*2,wh=cellH-padY*1.45;
          /* recessed outer frame */
          gg.fillStyle='#191e24';
          gg.fillRect(x-3,y-3,ww+6,wh+6);
          /* glass pane with sky-to-interior gradient */
          var pane=gg.createLinearGradient(x,y,x+ww,y+wh);
          var lit=rnd();
          if(lit<0.42){
            pane.addColorStop(0,'#2e4f68');pane.addColorStop(0.5,'#192b3a');pane.addColorStop(1,'#0d1720');
          }else if(lit<0.74){
            pane.addColorStop(0,'#5d8aa4');pane.addColorStop(0.45,'#2e4b5e');pane.addColorStop(1,'#182734');
          }else{
            pane.addColorStop(0,'#b8c7d2');pane.addColorStop(0.4,'#537388');pane.addColorStop(1,'#243644');
          }
          gg.fillStyle=pane;gg.fillRect(x,y,ww,wh);
          /* diagonal glass reflection sheen */
          gg.fillStyle='rgba(235,248,255,0.16)';
          gg.beginPath();gg.moveTo(x,y);gg.lineTo(x+ww*0.58,y);gg.lineTo(x,y+wh*0.68);gg.closePath();gg.fill();
          /* inner mullions */
          gg.fillStyle='rgba(16,20,26,.78)';
          gg.fillRect(x+ww*0.5-1.5,y,3,wh);
          if(style!=='glass')gg.fillRect(x,y+wh*0.52,ww,3);
          /* limestone sill on non-glass buildings */
          if(style!=='glass'){
            gg.fillStyle='#cfc8bc';gg.fillRect(x-5,y+wh+2,ww+10,6);
            gg.fillStyle='rgba(0,0,0,.35)';gg.fillRect(x-5,y+wh+8,ww+10,4);
          }
        }
      }
      /* subtle storefront band at bottom */
      gg.fillStyle='#24282f';gg.fillRect(0,h-64,w,64);
      gg.fillStyle='#2e4c60';gg.fillRect(16,h-50,w-32,42);
    },repX,repY);
    var night=canvasTex(W,H,function(gg,w,h){
      gg.fillStyle='#000000';gg.fillRect(0,0,w,h);
      var rows=style==='glass'?12:9,cols=style==='glass'?8:6;
      var padX=style==='glass'?8:22,padY=style==='glass'?10:26;
      var cellW=w/cols,cellH=(h-64)/rows;
      for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
        if(rnd()<0.34){
          var x=c*cellW+padX,y=r*cellH+padY,ww=cellW-padX*2,wh=cellH-padY*1.45;
          gg.fillStyle=rnd()<0.68?'#ffcb80':(rnd()<0.5?'#9ad8ff':'#ffe4c4');
          gg.fillRect(x+2,y+2,ww-4,wh-4);
          /* blinds variation so not every window is a flat rectangle */
          if(rnd()<0.45){gg.fillStyle='#000000';gg.fillRect(x,y,ww,wh*rr(0.28,0.52));}
        }
      }
    },repX,repY);
    var bump=canvasTex(W,H,function(gg,w,h){
      gg.fillStyle='#c8c8c8';gg.fillRect(0,0,w,h);
      var rows=style==='glass'?12:9,cols=style==='glass'?8:6;
      var padX=style==='glass'?8:22,padY=style==='glass'?10:26;
      var cellW=w/cols,cellH=(h-64)/rows;
      for(var r=0;r<rows;r++){
        gg.fillStyle='#f0f0f0';gg.fillRect(0,r*cellH,w,8);
        for(var c=0;c<cols;c++){
          var x=c*cellW+padX,y=r*cellH+padY,ww=cellW-padX*2,wh=cellH-padY*1.45;
          gg.fillStyle='#3a3a3a';gg.fillRect(x,y,ww,wh);
        }
      }
    },repX,repY);
    var m=std({
      map:day,bumpMap:bump,bumpScale:0.14,
      color:0xffffff,
      roughness:style==='glass'?0.22:0.52,
      metalness:style==='glass'?0.52:0.16,
      emissive:0xffffff,emissiveMap:night,emissiveIntensity:0.18
    });
    m.envMapIntensity=style==='glass'?1.65:0.85;
    cityFacadeMats.push(m);
    return m;
  }

  var facades=[
    archFacade('glass','#26455c',1,2),
    archFacade('stone','#c8beae',1,2),
    archFacade('concrete','#8b9298',1,2),
    archFacade('brick','#8f5342',1,2),
    archFacade('glass','#1e2f3d',2,2)
  ];
  var roofMat=std({color:0x4b4e52,roughness:0.88,metalness:0.1});
  var trimMat=std({color:0x2f353d,roughness:0.52,metalness:0.55});
  var awningMats=[0xc83f2f,0x2b7cb3,0x2e9c64,0xc88b2e].map(function(c){
    return std({color:c,roughness:0.74});});

  /* ---------- Streets, Sidewalks & Crosswalks ---------- */
  var streetTex=canvasTex(512,512,function(gg,w,h){
    gg.fillStyle='#2f3033';gg.fillRect(0,0,w,h);
    speckle(gg,w,h,12000,['#232426','#3b3d42','#46484e'],1,3);
    gg.fillStyle='rgba(242,202,94,.88)';
    gg.fillRect(w/2-5,18,10,92);gg.fillRect(w/2-5,152,10,92);
    gg.fillRect(w/2-5,286,10,92);gg.fillRect(w/2-5,416,10,80);
    gg.fillStyle='rgba(238,238,232,.78)';
    gg.fillRect(14,0,8,h);gg.fillRect(w-22,0,8,h);
    for(var ci=0;ci<14;ci++){
      gg.strokeStyle='rgba(12,12,14,.55)';gg.lineWidth=rr(1,2.2);
      var cx=rnd()*w,cy=rnd()*h;gg.beginPath();gg.moveTo(cx,cy);
      for(var seg=0;seg<5;seg++){cx+=rr(-26,26);cy+=rr(8,36);gg.lineTo(cx,cy);}
      gg.stroke();
    }
  },1,10);
  var streetMat=new THREE.MeshPhysicalMaterial({
    map:streetTex,
    normalMap:(window.SCAN_PBR&&window.SCAN_PBR.gravel)?window.SCAN_PBR.gravel.normalMap:null,
    normalScale:new THREE.Vector2(0.32,0.32),
    roughness:0.78,metalness:0.10,clearcoat:0.25,clearcoatRoughness:0.24,
    polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4
  });
  streetMat.envMapIntensity=0.6;
  if(window.__wetRoadMats)window.__wetRoadMats.streets.push(streetMat);
  function street(x,z,w2,d2,ry){
    var m=new THREE.Mesh(new THREE.PlaneGeometry(w2,d2),streetMat);
    m.rotation.x=-Math.PI/2;m.rotation.z=ry||0;
    m.position.set(x,GY+0.12,z);m.receiveShadow=true;g.add(m);
    return m;
  }
  [105,145,185].forEach(function(ax){street(ax,101,11.5,142,0);});
  [55,95,135].forEach(function(sz){street(149,sz,144,11.5,Math.PI/2);});

  /* Sidewalks with raised curb look */
  var walkTex=canvasTex(256,256,function(gg,w,h){
    gg.fillStyle='#9e9b95';gg.fillRect(0,0,w,h);
    speckle(gg,w,h,3600,['rgba(0,0,0,.09)','rgba(255,255,255,.12)'],1,2);
    gg.strokeStyle='rgba(54,52,48,.32)';gg.lineWidth=2;
    for(var i=0;i<=w;i+=64){gg.beginPath();gg.moveTo(i,0);gg.lineTo(i,h);gg.stroke();}
    for(var j=0;j<=h;j+=64){gg.beginPath();gg.moveTo(0,j);gg.lineTo(w,j);gg.stroke();}
  },1,18);
  var walkMat=std({map:walkTex,roughness:0.9,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
  var walkMatEW=walkMat.clone();walkMatEW.map=walkTex.clone();walkMatEW.map.needsUpdate=true;
  walkMatEW.map.repeat.set(18,1);
  [98.2,111.8,138.2,151.8,178.2,191.8].forEach(function(sx){
    var sw=new THREE.Mesh(new THREE.PlaneGeometry(2.6,142),walkMat);
    sw.rotation.x=-Math.PI/2;sw.position.set(sx,GY+0.16,101);
    sw.receiveShadow=true;g.add(sw);
  });
  [48.2,61.8,88.2,101.8,128.2,141.8].forEach(function(sz){
    var sw=new THREE.Mesh(new THREE.PlaneGeometry(144,2.6),walkMatEW);
    sw.rotation.x=-Math.PI/2;sw.position.set(149,GY+0.16,sz);
    sw.receiveShadow=true;g.add(sw);
  });

  /* Zebra crosswalk stripes */
  var stripeMat=std({color:0xf0efe8,roughness:0.84,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5});
  var stripeGeo=new THREE.PlaneGeometry(0.68,3.3);stripeGeo.rotateX(-Math.PI/2);
  var stripeList=[];
  [105,145,185].forEach(function(ax){
    [55,95,135].forEach(function(sz){
      for(var si=-2;si<=2;si++){
        stripeList.push({p:new THREE.Vector3(ax+si*1.65,GY+0.178,sz+7.4),s:new THREE.Vector3(1,1,1)});
        stripeList.push({p:new THREE.Vector3(ax+si*1.65,GY+0.178,sz-7.4),s:new THREE.Vector3(1,1,1)});
        stripeList.push({p:new THREE.Vector3(ax+7.4,GY+0.178,sz+si*1.65),ry:Math.PI/2,s:new THREE.Vector3(1,1,1)});
        stripeList.push({p:new THREE.Vector3(ax-7.4,GY+0.178,sz+si*1.65),ry:Math.PI/2,s:new THREE.Vector3(1,1,1)});
      }
    });
  });
  instanced(stripeGeo,stripeMat,stripeList,false);

  /* ---------- Central Plaza Fountain, Benches & Street Furniture ---------- */
  var fBase=cyl(3.0,3.3,0.62,std({color:0x74787f,roughness:0.72}),132,GY+0.31,82,22);g.add(fBase);
  var fWater=cyl(2.4,2.4,0.18,std({color:0x1b7ea8,emissive:0x1692c8,emissiveIntensity:0.55,roughness:0.10,metalness:0.25}),132,GY+0.60,82,22);g.add(fWater);
  var fSpire=cyl(0.24,0.46,2.3,std({color:0xa8b0ba,roughness:0.28,metalness:0.78}),132,GY+1.55,82,12);g.add(fSpire);
  var fJet=cyl(0.06,0.22,1.6,new THREE.MeshBasicMaterial({color:0xcff3ff,transparent:true,opacity:0.65}),132,GY+3.1,82,8);
  fJet.userData.noMerge=true;g.add(fJet);
  colliders.push({x:132,z:82,r:3.2});

  /* Park benches around plaza & avenues */
  var benchSeatMat=std({color:0x6a472b,roughness:0.86});
  var benchCoords=[[126,82,Math.PI/2],[138,82,-Math.PI/2],[132,76,0],[132,88,Math.PI],
    [139,103.5,0],[151,103.5,0],[139,86.5,Math.PI],[151,86.5,Math.PI]];
  benchCoords.forEach(function(bc){
    var bg=new THREE.Group();
    bg.add(box(1.9,0.09,0.52,benchSeatMat,0,0.48,0));
    bg.add(box(1.9,0.46,0.08,benchSeatMat,0,0.78,-0.22));
    bg.add(box(0.08,0.48,0.48,trimMat,-0.8,0.24,0));
    bg.add(box(0.08,0.48,0.48,trimMat,0.8,0.24,0));
    bg.position.set(bc[0],GY+0.14,bc[1]);bg.rotation.y=bc[2];
    g.add(bg);
    colliders.push({x:bc[0],z:bc[1],r:0.85});
  });

  /* Boulevard tree planter spots (real GLB trees replace placeholder bushes in models.js!) */
  var pTrunks=[],pCrowns=[];
  [105,145,185].forEach(function(ax){
    [40,70,118,152].forEach(function(pz){
      [ax-7.8,ax+7.8].forEach(function(px){
        if(Math.hypot(px-145,pz-95)<11)return;
        if(Math.hypot(px-132,pz-106)<10||Math.hypot(px-158,pz-106)<10||Math.hypot(px-158,pz-84)<10)return;
        /* stone planter curb */
        g.add(box(1.9,0.28,1.9,std({color:0x6a6e74,roughness:0.85}),px,GY+0.20,pz));
        g.add(box(1.5,0.22,1.5,std({color:0x3f5b2e,roughness:0.95}),px,GY+0.25,pz));
        window.__cityBoulevardSpots.push({x:px,z:pz,y:GY+0.22});
        pTrunks.push({p:new THREE.Vector3(px,GY+1.55,pz),s:new THREE.Vector3(1,1,1)});
        pCrowns.push({p:new THREE.Vector3(px,GY+3.55,pz),s:new THREE.Vector3(1.15,1.05,1.15)});
        colliders.push({x:px,z:pz,r:0.55});
      });
    });
  });
  var placeholderTrunks=instanced(new THREE.CylinderGeometry(0.16,0.24,2.8,7),std({color:0x4b3827,roughness:0.95}),pTrunks,true);
  var placeholderCrowns=instanced(new THREE.IcosahedronGeometry(1.45,1),std({color:0x31592d,roughness:0.9}),pCrowns,true);
  if(placeholderTrunks)window.__cityPlanterMeshes.push(placeholderTrunks);
  if(placeholderCrowns)window.__cityPlanterMeshes.push(placeholderCrowns);

  /* ---------- Helper: Neon Signboard Texture ---------- */
  function neonSignTex(title,sub,bgCol,accent){
    return canvasTex(512,160,function(gg,w,h){
      gg.fillStyle=bgCol||'#11161f';gg.fillRect(0,0,w,h);
      gg.strokeStyle=accent||'#45e8ff';gg.lineWidth=8;
      gg.strokeRect(8,8,w-16,h-16);
      gg.fillStyle=accent||'#45e8ff';
      gg.font='bold 54px system-ui,sans-serif';
      gg.textAlign='center';gg.textBaseline='middle';
      gg.fillText(title,w/2,sub?62:h/2);
      if(sub){
        gg.fillStyle='#f0ece2';
        gg.font='bold 24px system-ui,sans-serif';
        gg.fillText(sub,w/2,118);
      }
    });
  }

  /* ---------- 3 Enterable Walk-In City Buildings (RDR2-style hinged doors!) ---------- */
  function buildEnterableShop(cfg){
    var W=cfg.w,D=cfg.d,H=cfg.h,T=0.38,DW=2.3,DH=3.05;
    var sg=new THREE.Group();
    sg.position.set(cfg.x,GY+0.14,cfg.z);
    sg.rotation.y=cfg.ry;
    sg.userData.noMerge=true;
    g.add(sg);

    var wallExt=std({color:cfg.extColor,roughness:0.74});
    var wallInt=std({color:cfg.intColor,roughness:0.86,side:THREE.DoubleSide});
    var floorM=std({color:cfg.floorColor,roughness:0.65,metalness:0.08});
    /* interior floor */
    var fl=new THREE.Mesh(new THREE.BoxGeometry(W,0.16,D),floorM);
    fl.position.y=0.08;fl.receiveShadow=true;sg.add(fl);
    /* solid terrain-anchored foundation skirt + front doorway step */
    var sMinH=Math.min(
      heightAt(cfg.x-W/2,cfg.z-D/2),heightAt(cfg.x+W/2,cfg.z-D/2),
      heightAt(cfg.x-W/2,cfg.z+D/2),heightAt(cfg.x+W/2,cfg.z+D/2),GY
    );
    var sSkirtH=(GY+0.14-sMinH)+1.4;
    var sPlinth=box(W+0.55,sSkirtH,D+0.55,trimMat,0,-sSkirtH/2+0.08,0);
    sPlinth.receiveShadow=true;sg.add(sPlinth);
    var stepM=std({color:0x9c9890,roughness:0.78,metalness:0.06});
    sg.add(box(DW+1.2,0.12,0.62,stepM,0,0.06,D/2+0.30));
    /* roof + overhang canopy */
    var rf=box(W+0.6,0.45,D+0.6,trimMat,0,H+0.2,0);rf.castShadow=true;sg.add(rf);
    var canopy=box(W+0.4,0.18,1.9,trimMat,0,DH+0.55,D/2+0.88);canopy.castShadow=true;sg.add(canopy);
    /* glowing neon storefront sign */
    var signMat=new THREE.MeshBasicMaterial({map:neonSignTex(cfg.title,cfg.sub,'#0f141d',cfg.accent)});
    var signMesh=new THREE.Mesh(new THREE.PlaneGeometry(W*0.78,1.5),signMat);
    signMesh.position.set(0,DH+1.55,D/2+0.26);sg.add(signMesh);

    /* Back wall */
    sg.add(box(W,H,T,wallExt,0,H/2,-D/2+T/2));
    /* Left & right walls */
    sg.add(box(T,H,D,wallExt,-W/2+T/2,H/2,0));
    sg.add(box(T,H,D,wallExt,W/2-T/2,H/2,0));
    /* Front wall LEFT and RIGHT of the open doorway + lintel above */
    var sideW=(W-DW)/2;
    sg.add(box(sideW,H,T,wallExt,-(DW/2+sideW/2),H/2,D/2-T/2));
    sg.add(box(sideW,H,T,wallExt,(DW/2+sideW/2),H/2,D/2-T/2));
    sg.add(box(DW,H-DH,T,wallExt,0,DH+(H-DH)/2,D/2-T/2));
    /* Front display windows on left/right panels */
    var winGlass=std({color:0x36607d,emissive:cfg.accentInt,emissiveIntensity:0.52,roughness:0.09,metalness:0.70});
    winGlass.envMapIntensity=2.1;
    sg.add(box(sideW*0.68,2.2,0.08,winGlass,-(DW/2+sideW/2),1.75,D/2+0.02));
    sg.add(box(sideW*0.68,2.2,0.08,winGlass,(DW/2+sideW/2),1.75,D/2+0.02));

    /* Interior back accent wall & glowing ceiling light strip (no heavy pointLight tax!) */
    sg.add(box(W-T*2,H-0.4,0.12,wallInt,0,H/2,-D/2+T+0.06));
    var lightStrip=new THREE.Mesh(new THREE.BoxGeometry(W*0.6,0.1,D*0.5),
      new THREE.MeshBasicMaterial({color:cfg.lightColor||0xfff2d6}));
    lightStrip.position.set(0,H-0.12,0);sg.add(lightStrip);

    /* Hinged Door (RDR2-style smooth swing on approach or E key!) */
    var doorPivot=new THREE.Group();
    doorPivot.position.set(-DW/2+0.08,0,D/2-T/2);
    var doorFrame=box(DW-0.16,DH-0.06,0.10,std({color:cfg.doorColor||0x4b3322,roughness:0.62,metalness:0.2}),
      (DW-0.16)/2,DH/2,0);
    var doorPane=box(DW*0.55,DH*0.56,0.12,std({color:0x89c4e1,transparent:true,opacity:0.42,roughness:0.1,metalness:0.8}),
      (DW-0.16)/2,DH*0.60,0);
    var handle=box(0.08,0.42,0.18,std({color:0xd8b86a,roughness:0.22,metalness:0.9}),
      DW-0.42,1.15,0.05);
    doorPivot.add(doorFrame,doorPane,handle);
    sg.add(doorPivot);

    /* Build world-space thin wall colliders (leaving the doorway WIDE open!) */
    var cR=Math.cos(cfg.ry),sR=Math.sin(cfg.ry);
    function toW(lx,lz){return{x:cfg.x+lx*cR+lz*sR,z:cfg.z-lx*sR+lz*cR};}
    function addWallBox(lx,lz,hw,hd){
      var wp=toW(lx,lz);
      boxes.push({x:wp.x,z:wp.z,hw:hw,hd:hd,rot:cfg.ry,y:GY,city:true});
    }
    addWallBox(0,-D/2+T/2,W/2,T/2);
    addWallBox(-W/2+T/2,0,T/2,D/2);
    addWallBox(W/2-T/2,0,T/2,D/2);
    addWallBox(-(DW/2+sideW/2),D/2-T/2,sideW/2,T/2);
    addWallBox((DW/2+sideW/2),D/2-T/2,sideW/2,T/2);

    var doorWorld=toW(0,D/2);
    window.__cityDoors.push({
      id:cfg.id,title:cfg.title,x:doorWorld.x,z:doorWorld.z,
      pivot:doorPivot,angle:0,target:0,openDir:cfg.openDir||1,manualHold:0
    });

    /* Station marker & interior props */
    var stPos=toW(0,-D/2+2.3);
    var ringGeo=new THREE.RingGeometry(0.65,0.88,28);ringGeo.rotateX(-Math.PI/2);
    var ringMat=new THREE.MeshBasicMaterial({color:cfg.accent,transparent:true,opacity:0.78,side:THREE.DoubleSide});
    var ring=new THREE.Mesh(ringGeo,ringMat);
    ring.position.set(0,0.19,-D/2+2.3);sg.add(ring);

    if(cfg.kind==='wardrobe'){
      /* clothing rack + colorful hanging jackets */
      sg.add(box(3.8,0.08,0.08,trimMat,0,2.05,-D/2+1.25));
      sg.add(box(0.08,2.0,0.08,trimMat,-1.85,1.0,-D/2+1.25));
      sg.add(box(0.08,2.0,0.08,trimMat,1.85,1.0,-D/2+1.25));
      [0x223344,0xb82430,0xd8dde4,0x355c3c,0xd6a642,0x3e2d5a].forEach(function(col,i){
        sg.add(box(0.42,1.15,0.22,std({color:col,roughness:0.78}),-1.35+i*0.54,1.40,-D/2+1.25));
      });
      /* full-length mirror */
      sg.add(box(1.15,2.25,0.08,std({color:0xb8d4e8,roughness:0.05,metalness:0.95}),-W/2+1.2,1.2,-0.5));
    }else if(cfg.kind==='phone'){
      /* sleek display counter + glowing phones */
      sg.add(box(4.6,1.05,1.1,std({color:0xebeef2,roughness:0.25,metalness:0.2}),0,0.58,-D/2+1.65));
      for(var pi=-2;pi<=2;pi++){
        sg.add(box(0.18,0.34,0.04,std({color:0x101824,emissive:0x45e8ff,emissiveIntensity:0.85}),
          pi*0.78,1.28,-D/2+1.65));
      }
      /* wall tech screen */
      sg.add(box(3.8,1.9,0.08,new THREE.MeshBasicMaterial({color:0x10283d}),0,2.55,-D/2+0.55));
    }else if(cfg.kind==='cafe'){
      /* espresso counter + coffee machine + warm stools */
      sg.add(box(4.8,1.05,1.15,std({color:0x5a3924,roughness:0.72}),0,0.58,-D/2+1.7));
      sg.add(box(1.2,0.55,0.55,std({color:0x9ca4ac,roughness:0.28,metalness:0.82}),-0.9,1.35,-D/2+1.65));
      sg.add(box(0.45,0.45,0.45,std({color:0x452b1c,roughness:0.65}),1.1,1.32,-D/2+1.65));
      [-1.5,0,1.5].forEach(function(sx){
        sg.add(cyl(0.24,0.24,0.68,trimMat,sx,0.42,-D/2+2.95,12));
      });
    }

    window.__cityStations.push({
      id:cfg.id,kind:cfg.kind,label:cfg.stationLabel,
      x:stPos.x,z:stPos.z,ring:ring
    });
  }

  /* Place the 3 walk-in buildings right on the main central plaza avenue (145, 95) */
  buildEnterableShop({
    id:'boutique',kind:'wardrobe',title:'AETHERIA THREADS',sub:'WALK IN · CHANGE CLOTHES',
    stationLabel:'Change Outfit',x:126,z:109.5,ry:Math.PI,w:9.6,d:7.6,h:4.8,
    extColor:0x3c3430,intColor:0xe3d8c6,floorColor:0x78563a,
    accent:'#ffcb6b',accentInt:0x5e4214,doorColor:0x4e3522,lightColor:0xfff0d4
  });
  buildEnterableShop({
    id:'phones',kind:'phone',title:'NEXUS PHONES',sub:'WALK IN · GET CITY PHONE',
    stationLabel:'Get / Open City Phone',x:164,z:109.5,ry:Math.PI,w:9.6,d:7.6,h:4.8,
    extColor:0x2b3440,intColor:0xdbe3ea,floorColor:0xc8cfd6,
    accent:'#45e8ff',accentInt:0x104c5f,doorColor:0x1d2d3b,lightColor:0xe8f9ff
  });
  buildEnterableShop({
    id:'cafe',kind:'cafe',title:'SUNSET CAFE',sub:'WALK IN · COFFEE & HEAL',
    stationLabel:'Order Espresso (Heal)',x:164,z:80.5,ry:0,w:9.6,d:7.6,h:4.8,
    extColor:0x5d3d2f,intColor:0xd7c1a5,floorColor:0x60412c,
    accent:'#ff8a4c',accentInt:0x5c2e12,doorColor:0x523120,lightColor:0xffe4bc
  });

  /* ---------- Downtown Skyscrapers & Rooftop Helipad ---------- */
  var acUnits=[],beacons=[],towerFins=[];
  var blockX=[85,125,165,205],blockZ=[35,75,115,155];
  var helipadTowerPos=null;
  blockX.forEach(function(bx){
    blockZ.forEach(function(bz){
      if(Math.hypot(bx-CX,bz-CZ)>108)return;
      var n=rnd()<0.65?2:1;
      for(var i=0;i<n;i++){
        var bw=rr(13,19.5),bd=rr(13,19.5);
        var bh=rr(14,30)+(Math.hypot(bx-CX,bz-CZ)<44?rr(10,20):0);
        var xInt=bx<105?[81,97]:bx<145?[113,137]:
          bx<185?[153,177]:[193,217];
        var zInt=bz<55?[35,47]:bz<95?[63,87]:
          bz<135?[103,127]:[143,167];
        bw=Math.min(bw,xInt[1]-xInt[0]-1.6);
        bd=Math.min(bd,zInt[1]-zInt[0]-1.6);
        var px=clamp(bx+rr(-3.5,3.5),xInt[0]+bw/2,xInt[1]-bw/2);
        var pz=clamp(bz+rr(-3.5,3.5),zInt[0]+bd/2,zInt[1]-bd/2);
        /* keep central avenue, plaza fountain, and our 3 walk-in shops completely clear */
        if(Math.abs(px-145)<11&&Math.abs(pz-95)<11)continue;
        if(Math.hypot(px-132,pz-82)<11)continue;
        if(Math.hypot(px-126,pz-109.5)<13)continue;
        if(Math.hypot(px-164,pz-109.5)<13)continue;
        if(Math.hypot(px-164,pz-80.5)<13)continue;
        var overlap=false;
        for(var obi=0;obi<boxes.length;obi++){
          var ob=boxes[obi];
          if(Math.abs(ob.x-px)<ob.hw+bw/2+1.0&&
             Math.abs(ob.z-pz)<ob.hd+bd/2+1.0){overlap=true;break;}
        }
        if(overlap)continue;

        var fMat=facades[Math.floor(rnd()*facades.length)];
        var tMinH=Math.min(
          heightAt(px-bw/2-1,pz-bd/2-1),heightAt(px+bw/2+1,pz-bd/2-1),
          heightAt(px-bw/2-1,pz+bd/2+1),heightAt(px+bw/2+1,pz+bd/2+1),
          heightAt(px,pz),GY
        );
        var baseTop=GY+0.72;
        var baseBot=tMinH-2.2;
        var baseH=baseTop-baseBot;
        var tower=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bd),fMat);
        tower.position.set(px,baseTop+bh/2-0.08,pz);
        tower.castShadow=true;tower.receiveShadow=true;g.add(tower);
        /* recessed parapet + roof slab + deep terrain-anchored stepped base plinth */
        var cap=box(bw+0.6,0.75,bd+0.6,roofMat,px,baseTop+bh+0.28,pz);g.add(cap);
        var plinthDeep=box(bw+1.9,baseH,bd+1.9,trimMat,px,baseBot+baseH/2,pz);
        plinthDeep.receiveShadow=true;g.add(plinthDeep);
        var ledgeMat=std({color:0x7c7a74,roughness:0.64,metalness:0.14});
        var plinthLedge=box(bw+2.0,0.28,bd+2.0,ledgeMat,px,baseTop-0.14,pz);
        plinthLedge.receiveShadow=true;g.add(plinthLedge);
        var topY=baseTop+bh+0.68;
        /* penthouse box on taller towers */
        if(bh>20&&!helipadTowerPos){
          helipadTowerPos={x:px,y:topY+0.02,z:pz};
          var padTex=canvasTex(256,256,function(gg,w,h){
            gg.fillStyle='#3a3e44';gg.fillRect(0,0,w,h);
            gg.strokeStyle='#f5c442';gg.lineWidth=14;
            gg.beginPath();gg.arc(w/2,h/2,w*0.42,0,Math.PI*2);gg.stroke();
            gg.fillStyle='#f8fafc';gg.font='bold 148px system-ui,sans-serif';
            gg.textAlign='center';gg.textBaseline='middle';
            gg.fillText('H',w/2,h/2+6);
          });
          var pad=new THREE.Mesh(new THREE.PlaneGeometry(9.5,9.5),
            std({map:padTex,roughness:0.75}));
          pad.rotation.x=-Math.PI/2;pad.position.set(px,topY+0.02,pz);g.add(pad);
        }else if(bh>22){
          g.add(box(bw*0.45,2.6,bd*0.42,roofMat,px,topY+1.22,pz));
        }
        /* Framed reflective glass lobby + double doors + 4 granite entrance stairs + handrails */
        var lobbyW=bw*0.58,frontZ=pz+bd/2+0.02;
        var lobbyGlass=std({color:0x3e6c8c,roughness:0.08,metalness:0.72,emissive:0x23384c,emissiveIntensity:0.55});
        lobbyGlass.envMapIntensity=2.3;
        var doorFrame=box(lobbyW+0.56,3.55,0.52,trimMat,px,baseTop+1.74,frontZ+0.12);
        doorFrame.castShadow=true;g.add(doorFrame);
        var lobby=box(lobbyW,3.22,0.44,lobbyGlass,px,baseTop+1.62,frontZ+0.20);g.add(lobby);
        g.add(box(0.14,3.22,0.50,MAT.iron,px,baseTop+1.62,frontZ+0.24));
        [-0.28,0.28].forEach(function(hx){
          g.add(box(0.06,0.52,0.10,MAT.brass,px+hx,baseTop+1.28,frontZ+0.48));
        });
        var stairW=lobbyW*0.72,stairBaseY=GY+0.08,steps=4;
        var rise=(baseTop-stairBaseY)/steps,run=0.42;
        var stairStartZ=frontZ+0.08,stairRunLen=run*steps+0.42;
        for(var si=0;si<steps;si++){
          var sh=stairBaseY+rise*(si+1);
          var stDepth=run*(steps-si)+0.42;
          var stBox=box(stairW,sh-(tMinH-0.4),stDepth,ledgeMat,
            px,(sh+(tMinH-0.4))/2,stairStartZ+stDepth/2);
          stBox.receiveShadow=true;g.add(stBox);
        }
        var stairEndZ=stairStartZ+stairRunLen;
        [-1,1].forEach(function(sd){
          var rx=px+sd*(stairW/2+0.18);
          var cwH=baseTop-stairBaseY+0.45;
          g.add(box(0.34,cwH,stairRunLen,ledgeMat,
            rx,stairBaseY+cwH/2-0.08,stairStartZ+stairRunLen/2));
          var railLen=Math.hypot(stairRunLen,baseTop-stairBaseY);
          var railAng=Math.atan2(baseTop-stairBaseY,stairRunLen);
          var rail=box(0.07,0.07,railLen,MAT.iron,rx,
            (baseTop+stairBaseY)/2+0.68,stairStartZ+stairRunLen/2);
          rail.rotation.x=railAng;g.add(rail);
          g.add(box(0.07,0.72,0.07,MAT.iron,rx,stairBaseY+0.36,stairEndZ-0.08));
          g.add(box(0.07,0.72,0.07,MAT.iron,rx,baseTop+0.36,stairStartZ+0.12));
        });
        var awning=box(lobbyW+1.2,0.18,2.2,awningMats[Math.floor(rnd()*awningMats.length)],
          px,baseTop+3.72,frontZ+1.18);
        awning.rotation.x=0.22;g.add(awning);
        boxes.push({x:px,z:pz,hw:bw/2+0.45,hd:bd/2+0.45,rot:0,y:baseTop,skirt:baseH,city:true});
        [-bw/2,bw/2].forEach(function(off){
          towerFins.push({p:new THREE.Vector3(px+off,baseTop+bh/2-0.08,pz+bd/2+0.12),s:new THREE.Vector3(1,bh,1)});
          towerFins.push({p:new THREE.Vector3(px+off,baseTop+bh/2-0.08,pz-bd/2-0.12),s:new THREE.Vector3(1,bh,1)});
        });
        for(var ai=0;ai<3;ai++){
          acUnits.push({p:new THREE.Vector3(px+rr(-bw/3,bw/3),topY+0.45,pz+rr(-bd/3,bd/3)),
            ry:rr(0,3),s:new THREE.Vector3(1,1,1)});
        }
        if(bh>24){
          var neonCols=[0xffca72,0xffb156,0xffe8c2];
          var stripM=new THREE.MeshBasicMaterial({color:neonCols[Math.floor(rnd()*neonCols.length)]});
          var strip=new THREE.Mesh(new THREE.BoxGeometry(bw+0.64,0.34,bd+0.64),stripM);
          strip.position.set(px,baseTop+bh-0.46,pz);g.add(strip);
        }
        if(bh>29){
          var beacon=new THREE.Mesh(new THREE.SphereGeometry(0.34,10,8),
            std({color:0x440d0d,emissive:0xff2233,emissiveIntensity:2}));
          beacon.position.set(px,topY+1.6,pz);beacon.userData.noMerge=true;g.add(beacon);
          beacons.push(beacon);
          g.add(cyl(0.05,0.08,3.6,MAT.iron,px,topY+1.6,pz,7));
        }
      }
    });
  });
  instanced(new THREE.BoxGeometry(0.34,1,0.34),trimMat,towerFins,true);
  instanced(new THREE.BoxGeometry(1.7,0.9,1.3),std({color:0x8a9098,roughness:0.6,metalness:0.5}),acUnits,false);

  /* ---------- Streetlights & Traffic Signals ---------- */
  var lampPoles=[],lampHeads=[];
  [105,145,185].forEach(function(ax){
    for(var lz=32;lz<=164;lz+=22){
      lampPoles.push({p:new THREE.Vector3(ax+6.6,GY+3.1,lz),s:new THREE.Vector3(1,1,1)});
      lampHeads.push({p:new THREE.Vector3(ax+5.5,GY+6.25,lz),s:new THREE.Vector3(1,1,1)});
    }
  });
  instanced(new THREE.CylinderGeometry(0.07,0.1,6.2,7),MAT.iron,lampPoles,true);
  lampPoles.forEach(function(pp){colliders.push({x:pp.p.x,z:pp.p.z,r:0.32});});
  instanced(new THREE.BoxGeometry(1.5,0.16,0.42),MAT.lampGlass,lampHeads,false);

  var lampMats=[0,1,2].map(function(){
    return [0xff2233,0xffb84e,0x2ee86a].map(function(col){
      return std({color:0x181818,emissive:col,emissiveIntensity:0.12});
    });
  });
  [105,145,185].forEach(function(ax){
    [55,95,135].forEach(function(sz){
      var pole=cyl(0.06,0.08,4.8,MAT.iron,ax+6.6,GY+2.4,sz+6.6,8);g.add(pole);
      colliders.push({x:ax+6.6,z:sz+6.6,r:0.34});
      g.add(box(0.36,1.0,0.36,MAT.iron,ax+6.6,GY+5.0,sz+6.6));
      var phase0=(ax+sz)%3;
      [0,1,2].forEach(function(li){
        var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),lampMats[phase0][li]);
        lamp.position.set(ax+6.6,GY+5.32-li*0.32,sz+6.38);g.add(lamp);
      });
    });
  });

  /* ---------- Animated City Helicopter (patrols skyline!) ---------- */
  var heli=new THREE.Group();heli.name='city-helicopter';heli.userData.noMerge=true;
  var hBodyMat=new THREE.MeshPhysicalMaterial({color:0x1d2530,roughness:0.28,metalness:0.72,clearcoat:1,clearcoatRoughness:0.08});
  var hStripeMat=std({color:0xe83b3b,roughness:0.35,metalness:0.4});
  var hGlassMat=new THREE.MeshPhysicalMaterial({color:0x10283c,roughness:0.06,metalness:0.9,clearcoat:1,transparent:true,opacity:0.86});
  var hDark=std({color:0x181a1d,roughness:0.55,metalness:0.65});
  /* fuselage */
  var fuse=new THREE.Mesh(new THREE.CapsuleGeometry(0.95,2.4,8,14),hBodyMat);
  fuse.rotation.x=Math.PI/2;fuse.scale.set(0.92,1.0,0.88);fuse.position.set(0,0.6,0);heli.add(fuse);
  heli.add(box(1.78,0.22,2.6,hStripeMat,0,0.42,0.1));
  var noseGlass=new THREE.Mesh(new THREE.SphereGeometry(0.82,14,10),hGlassMat);
  noseGlass.scale.set(0.92,0.72,1.1);noseGlass.position.set(0,0.72,1.45);heli.add(noseGlass);
  /* tail boom + fin */
  var tailBoom=cyl(0.18,0.34,4.2,hBodyMat,0,0.85,-2.9,10);tailBoom.rotation.x=Math.PI/2;heli.add(tailBoom);
  heli.add(box(0.14,1.35,0.85,hStripeMat,0,1.25,-4.9));
  heli.add(box(1.7,0.10,0.42,hDark,0,0.85,-4.3));
  /* landing skids */
  [-0.92,0.92].forEach(function(sx){
    var skid=cyl(0.06,0.06,3.4,hDark,sx,-0.45,0.1,8);skid.rotation.x=Math.PI/2;heli.add(skid);
    heli.add(box(0.08,0.65,0.10,hDark,sx,-0.12,0.9));
    heli.add(box(0.08,0.65,0.10,hDark,sx,-0.12,-0.8));
  });
  /* main rotor */
  var mainRotor=new THREE.Group();mainRotor.position.set(0,1.72,0.15);
  mainRotor.add(cyl(0.12,0.16,0.55,hDark,0,-0.25,0,10));
  mainRotor.add(box(9.8,0.04,0.28,hDark,0,0,0));
  mainRotor.add(box(0.28,0.04,9.8,hDark,0,0,0));
  var rotorBlur=new THREE.Mesh(new THREE.CircleGeometry(4.9,28),
    new THREE.MeshBasicMaterial({color:0x15181c,transparent:true,opacity:0.14,side:THREE.DoubleSide}));
  rotorBlur.rotation.x=-Math.PI/2;mainRotor.add(rotorBlur);
  heli.add(mainRotor);
  /* tail rotor */
  var tailRotor=new THREE.Group();tailRotor.position.set(0.22,1.3,-4.9);
  tailRotor.add(box(0.05,1.65,0.14,hDark,0,0,0));
  tailRotor.add(box(0.05,0.14,1.65,hDark,0,0,0));
  heli.add(tailRotor);
  /* nav lights & subtle searchlight cone */
  var heliNavR=new THREE.Mesh(new THREE.SphereGeometry(0.12,8,6),new THREE.MeshBasicMaterial({color:0xff2233}));
  heliNavR.position.set(-1.1,0.4,0.2);heli.add(heliNavR);
  var heliNavG=new THREE.Mesh(new THREE.SphereGeometry(0.12,8,6),new THREE.MeshBasicMaterial({color:0x22ff77}));
  heliNavG.position.set(1.1,0.4,0.2);heli.add(heliNavG);
  var sConeGeo=new THREE.ConeGeometry(7.2,28,16,1,true);
  var sConeMat=new THREE.MeshBasicMaterial({color:0xfff0c4,transparent:true,opacity:0.06,
    depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  var sCone=new THREE.Mesh(sConeGeo,sConeMat);
  sCone.position.set(0,-13.5,3.2);sCone.rotation.x=-0.22;heli.add(sCone);
  heli.scale.setScalar(1.25);
  heli.position.set(CX,GY+38,CZ);
  g.add(heli);
  window.__cityHeli=heli;

  /* ---------- 8 Sleek Moving Traffic Cars (Stealable via E / USE!) ---------- */
  var trafficTire=std({color:0x141414,roughness:0.92});
  var trafficRim=std({color:0xc9d1d9,roughness:0.25,metalness:0.88});
  var trafficTail=std({color:0x440d0d,emissive:0xff1e33,emissiveIntensity:1.7});
  var trafficHead=std({color:0xeef6ff,emissive:0xd4ebff,emissiveIntensity:1.3});
  function sleekTrafficCar(color){
    var cg=new THREE.Group();cg.userData.noMerge=true;
    var paint=new THREE.MeshPhysicalMaterial({color:color,roughness:0.20,metalness:0.78,
      clearcoat:1.0,clearcoatRoughness:0.05});
    paint.envMapIntensity=1.9;
    /* lower sculpted body */
    var lower=box(1.92,0.50,4.55,paint,0,0.52,0);cg.add(lower);
    var hood=box(1.86,0.22,1.55,paint,0,0.82,1.35);hood.rotation.x=0.10;cg.add(hood);
    var trunk=box(1.86,0.20,1.0,paint,0,0.84,-1.62);trunk.rotation.x=-0.06;cg.add(trunk);
    /* sloped cabin + glass */
    var cab=box(1.66,0.54,2.15,MAT.glassDark,0,1.06,-0.15);cg.add(cab);
    var roof=box(1.58,0.08,1.55,paint,0,1.34,-0.22);cg.add(roof);
    /* spoiler + bumpers */
    cg.add(box(1.92,0.18,0.38,MAT.iron,0,0.30,2.18));
    cg.add(box(1.92,0.18,0.32,MAT.iron,0,0.30,-2.18));
    cg.add(box(1.82,0.07,0.28,MAT.iron,0,1.06,-2.05));
    /* LED light bars */
    cg.add(box(1.70,0.10,0.06,trafficTail,0,0.72,-2.29));
    [-0.62,0.62].forEach(function(hx){
      cg.add(box(0.46,0.12,0.06,trafficHead,hx,0.66,2.29));
    });
    var wheels=[];
    [[-0.90,1.42],[0.90,1.42],[-0.90,-1.42],[0.90,-1.42]].forEach(function(wp){
      var wg=new THREE.Group();
      var tire=new THREE.Mesh(new THREE.CylinderGeometry(0.36,0.36,0.26,14),trafficTire);
      tire.rotation.z=Math.PI/2;wg.add(tire);
      var rim=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,0.28,8),trafficRim);
      rim.rotation.z=Math.PI/2;wg.add(rim);
      wg.position.set(wp[0],0.36,wp[1]);cg.add(wg);wheels.push(wg);
    });
    g.add(cg);
    return{g:cg,wheels:wheels};
  }
  var carDefs=[
    {k:'muscle',c:0xc22318},{k:'sedan',c:0x2a5a9a},{k:'hyper',c:0xe8ebf0},
    {k:'suv',c:0x24282e},{k:'hyper',c:0xe8b13d},{k:'muscle',c:0x2a7a4c},
    {k:'sedan',c:0xd45a1e},{k:'hyper',c:0x6b3fa0}
  ];
  var rects=[
    {x1:105,z1:55,x2:145,z2:95},{x1:145,z1:95,x2:185,z2:135},
    {x1:105,z1:95,x2:185,z2:135},{x1:105,z1:55,x2:185,z2:135}
  ];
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
  carDefs.forEach(function(cd,ti){
    var tc=sleekTrafficCar(cd.c);
    var tcol={x:CX,z:CZ,hw:1.0,hd:2.3,rot:0,active:true,tag:'traffic-car'};
    window.__dynamicColliders=window.__dynamicColliders||[];
    window.__dynamicColliders.push(tcol);
    var rec={
      c:tc,t:ti/carDefs.length,speed:rr(0.026,0.044),
      lane:ti%2?2.85:-2.85,rect:ti%rects.length,col:tcol,
      k:cd.k,color:cd.c,x:CX,z:CZ,ry:0,active:true,respawnT:0
    };
    window.__cityTraffic.push(rec);
  });

  /* ---------- 12 Living Walking & Talking City NPCs ---------- */
  var npcDefs=[
    {name:'Maya',coat:'#c83d54',shirt:'#f2ece4',pants:'#242933',hair:0x1b120e,skin:'#b87c54',
      x1:111.8,z1:58,x2:111.8,z2:128,line:'Maya: "Try Aetheria Threads across the plaza — you can swap your whole outfit right inside!"'},
    {name:'Devon',coat:'#26466d',shirt:'#e8ecf0',pants:'#2e3338',hair:0x14100c,skin:'#6e462f',
      x1:138.2,z1:62,x2:138.2,z2:130,line:'Devon: "Hear that chopper overhead? Neon City never sleeps around here."'},
    {name:'Zoe',coat:'#2d7a64',shirt:'#fff5ea',pants:'#2b2b30',hair:0x3d2210,skin:'#e0b08a',
      x1:151.8,z1:60,x2:151.8,z2:128,line:'Zoe: "Nexus Phones just got the new City Phone — press P anytime once you pick it up!"'},
    {name:'Arjun',coat:'#353942',shirt:'#e68a2e',pants:'#1c2026',hair:0x120f0c,skin:'#a86c44',
      x1:178.2,z1:64,x2:178.2,z2:124,line:'Arjun: "Watch the traffic! Or just hit E next to a car if you feel like borrowing one..."'},
    {name:'Elena',coat:'#7c4668',shirt:'#f5ede0',pants:'#303842',hair:0x542c14,skin:'#d8a882',
      x1:112,z1:101.8,x2:176,z2:101.8,line:'Elena: "Sunset Cafe has the best espresso in town. Fixes you right up when you\'re beat."'},
    {name:'Marcus',coat:'#44523a',shirt:'#d9d2c4',pants:'#232428',hair:0x22201e,skin:'#8a5636',
      x1:114,z1:88.2,x2:178,z2:88.2,line:'Marcus: "Outside the city? Stay clear of the Swamp Brute and Lava Golem arenas!"'},
    {name:'Priya',coat:'#9c3838',shirt:'#f2e6d8',pants:'#282c36',hair:0x0f0b09,skin:'#a66840',
      x1:122,z1:104.2,x2:130,z2:104.2,line:'Priya: "Love the new jackets at Aetheria Threads. Go on inside, the door opens right up!"'},
    {name:'Kai',coat:'#1e5478',shirt:'#e0eef5',pants:'#22252b',hair:0x1a1410,skin:'#cf9d74',
      x1:160,z1:104.2,x2:168,z2:104.2,line:'Kai: "Need your supercar delivered? Grab the phone at Nexus Phones and call it in!"'},
    {name:'Sofia',coat:'#c48a34',shirt:'#faf2e6',pants:'#323842',hair:0x2e1a0c,skin:'#c99268',
      x1:160,z1:85.8,x2:168,z2:85.8,line:'Sofia: "Fresh roast just finished at Sunset Cafe — smell that?"'},
    {name:'Liam',coat:'#2e343c',shirt:'#d0dce6',pants:'#1c222a',hair:0x4b321b,skin:'#dfb38c',
      x1:128,z1:79,x2:136,z2:79,line:'Liam: "Ever seen Nova out here? She usually hangs near the central plaza."'},
    {name:'Nadia',coat:'#5c3e78',shirt:'#f0e6f5',pants:'#26262e',hair:0x171110,skin:'#8f5c3a',
      x1:112,z1:61.8,x2:176,z2:61.8,line:'Nadia: "The forest wraps right around the plateau — awesome ride out toward the lake."'},
    {name:'Rohan',coat:'#2a6446',shirt:'#e8ebe6',pants:'#24292e',hair:0x100d0a,skin:'#b07248',
      x1:112,z1:128.2,x2:176,z2:128.2,line:'Rohan: "Careful on the crosswalks! Drivers round here don\'t always hit the brakes."'}
  ];
  npcDefs.forEach(function(nd,i){
    var c=buildCharacter({
      coat:nd.coat,shirt:nd.shirt,vest:nd.coat,pants:nd.pants,
      hat:nd.coat,scarf:nd.shirt,boots:'#1a1c20',
      hair:nd.hair,skin:nd.skin,rifle:false,simple:true
    });
    if(c.hat)c.hat.visible=false; /* modern city residents without cowboy hats */
    c.root.userData.noMerge=true;
    c.root.userData.streamLive=true;
    c.root.userData.streamDist=IS_DESKTOP?95:46;
    if(!IS_DESKTOP){c.root.traverse(function(o){if(o.isMesh)o.castShadow=false;});}
    c.root.position.set(lerp(nd.x1,nd.x2,0.25),GY+0.16,lerp(nd.z1,nd.z2,0.25));
    scene.add(c.root);
    var rec={
      c:c,name:nd.name,line:nd.line,
      x:c.root.position.x,z:c.root.position.z,ry:0,
      x1:nd.x1,z1:nd.z1,x2:nd.x2,z2:nd.z2,
      t:rnd(),dir:rnd()<0.5?1:-1,speed:rr(1.3,1.85),
      phase:i*1.7,wave:0,pauseT:0,greetCD:rr(4,12),isCity:true
    };
    window.__cityNpcs.push(rec);
    if(typeof npcs!=='undefined')npcs.push(rec);
  });

  /* Merge static city meshes for crisp frame rates (keeps doors/cars/heli/beacons/lamps live!) */
  if(typeof mergeStatic==='function')mergeStatic(g,function(o){
    var n=o;
    while(n){if(n.userData&&n.userData.noMerge)return true;n=n.parent;}
    return false;
  });
  if(!IS_DESKTOP){
    g.traverse(function(o){if(o.isMesh)o.castShadow=false;});
  }

  /* ---------- Per-Frame City Simulation ---------- */
  surrealUpdaters.push(function(dt,t){
    beacons.forEach(function(b,i){
      b.material.emissiveIntensity=(Math.sin(t*2.4+i*1.8)>0.4)?2.6:0.15;
    });
    lampMats.forEach(function(mats,phase0){
      var phase=(Math.floor(t/4)+phase0)%3;
      mats.forEach(function(mat,li){mat.emissiveIntensity=li===phase?2.4:0.12;});
    });

    /* Helicopter flight loop + rotors */
    if(window.__cityHeli){
      var ang=t*0.16;
      var hx=CX+Math.cos(ang)*52;
      var hz=CZ+Math.sin(ang*2)*32;
      var hy=GY+34+Math.sin(t*0.45)*2.8;
      var nx=CX+Math.cos(ang+0.05)*52;
      var nz=CZ+Math.sin((ang+0.05)*2)*32;
      heli.position.set(hx,hy,hz);
      heli.rotation.y=Math.atan2(nx-hx,nz-hz);
      heli.rotation.z=Math.sin(ang*2)*0.12;
      heli.rotation.x=0.06;
      mainRotor.rotation.y+=dt*24;
      tailRotor.rotation.x+=dt*32;
      heliNavR.visible=(Math.sin(t*6.5)>0);
      heliNavG.visible=(Math.cos(t*6.5)>0);
      var darkK=(typeof timeOfDay!=='undefined')?clamp(1-Math.sin(Math.max(0,timeOfDay/24*Math.PI)),0,1):0.4;
      sConeMat.opacity=0.03+darkK*0.12;
    }

    /* Fountain jet pulse */
    fJet.scale.y=0.88+Math.sin(t*7.2)*0.14;

    /* RDR2-style smooth hinged doors */
    var px=(typeof P!=='undefined')?P.pos.x:0;
    var pz=(typeof P!=='undefined')?P.pos.z:0;
    window.__cityDoors.forEach(function(d){
      if(d.manualHold>0)d.manualHold-=dt;
      var near=Math.hypot(px-d.x,pz-d.z)<3.6||d.manualHold>0;
      d.target=near?(Math.PI*0.56*d.openDir):0;
      d.angle=lerp(d.angle,d.target,Math.min(1,dt*6.5));
      d.pivot.rotation.y=d.angle;
    });

    var distCity=Math.hypot(px-CX,pz-CZ);
    if(window.__cityHeli)heli.visible=distCity<(IS_DESKTOP?260:155);
    /* Traffic cars (distance-culled + stealable directly with zero model swap!) */
    window.__cityTraffic.forEach(function(tc){
      var isDriven=window.__activeDrivenCar&&window.__activeDrivenCar.ref===tc;
      if(isDriven){
        tc.c.g.visible=true;
        if(tc.col)tc.col.active=false;
        return;
      }
      if(tc.stolen){
        var dSt=Math.hypot(px-tc.x,pz-tc.z);
        tc.c.g.visible=dSt<(IS_DESKTOP?220:130);
        if(tc.col){tc.col.x=tc.x;tc.col.z=tc.z;tc.col.rot=tc.ry;tc.col.active=true;}
        return;
      }
      if(!tc.active){
        tc.respawnT-=dt;
        if(tc.respawnT<=0){
          tc.active=true;tc.c.g.visible=true;tc.col.active=true;
        }
        return;
      }
      var distP=Math.hypot(px-tc.x,pz-tc.z);
      var visCar=distP<(IS_DESKTOP?180:95);
      tc.c.g.visible=visCar;
      var mult=(distP<8.0&&!driving)?0.12:(distP<14.0?0.45:1.0);
      tc.t+=dt*tc.speed*mult;
      var pt=rectPoint(rects[tc.rect],tc.t,tc.lane);
      tc.x=pt.x;tc.z=pt.z;tc.ry=pt.ry;
      tc.col.x=pt.x;tc.col.z=pt.z;tc.col.rot=pt.ry;
      if(!visCar)return;
      tc.c.g.position.set(pt.x,groundAt(pt.x,pt.z),pt.z);
      tc.c.g.rotation.y=pt.ry;
      tc.c.wheels.forEach(function(w){w.rotation.x+=dt*9*mult;});
    });

    /* Walking & talking city NPCs (distance LOD) */
    var npcCullDist=IS_DESKTOP?95:46;
    window.__cityNpcs.forEach(function(n){
      var distP=Math.hypot(px-n.x,pz-n.z);
      n.c.root.visible=distP<npcCullDist;
      if(!n.c.root.visible)return;
      if(n.greetCD>0)n.greetCD-=dt;
      if(n.wave>0){
        n.wave-=dt;
        n.c.root.rotation.y=Math.atan2(px-n.x,pz-n.z);
        poseIdle(n.c,t,n.phase);
        if(n.c.armR&&n.c.armR.sh)n.c.armR.sh.rotation.z=-2.2+Math.sin(t*10)*0.3;
        return;
      }
      /* auto-greet casually when Wade walks close */
      if(distP<5.2&&n.greetCD<=0&&!driving){
        n.greetCD=rr(18,32);
        n.wave=2.0;
        if(typeof activeSpeaker!=='undefined'&&!activeSpeaker&&typeof showSubtitle==='function'){
          showSubtitle(n.name,n.line,3.8);
        }
      }
      if(distP<3.0){
        n.c.root.rotation.y=Math.atan2(px-n.x,pz-n.z);
        poseIdle(n.c,t,n.phase);
        return;
      }
      var segLen=Math.max(0.5,Math.hypot(n.x2-n.x1,n.z2-n.z1));
      if(n.pauseT>0){
        n.pauseT-=dt;
        poseIdle(n.c,t,n.phase);
        return;
      }
      n.t+=n.dir*dt*(n.speed/segLen);
      if(n.t>=1){n.t=1;n.dir=-1;n.pauseT=rr(1.2,3.4);}
      else if(n.t<=0){n.t=0;n.dir=1;n.pauseT=rr(1.2,3.4);}
      var nx=lerp(n.x1,n.x2,n.t),nz=lerp(n.z1,n.z2,n.t);
      n.ry=Math.atan2((n.x2-n.x1)*n.dir,(n.z2-n.z1)*n.dir);
      n.x=nx;n.z=nz;
      n.c.root.position.set(nx,groundAt(nx,nz),nz);
      n.c.root.rotation.y=n.ry;
      poseWalk(n.c,t*4.6+n.phase,0.72,0.04);
    });

    /* Pulse shop station rings + show Phone HUD button inside city */
    window.__cityStations.forEach(function(st,i){
      var s=0.92+Math.sin(t*3.5+i)*0.1;
      st.ring.scale.set(s,s,1);
    });
    var pBtn=document.getElementById('cityPhoneBtn');
    if(pBtn){
      var showP=(typeof started!=='undefined'&&started)&&(window.__cityPhoneUnlocked||window.__isInCity());
      pBtn.style.display=showP?'flex':'none';
    }
  });
})();

/* ---------- Swap Real GLB Trees into City Boulevard Planters ---------- */
window.__upgradeCityTrees=function(treeModels){
  if(!treeModels||!window.__cityBoulevardSpots.length)return;
  var pool=['tree-maple','tree-oak','tree-cherry','tree-birch'].filter(function(k){return !!treeModels[k];});
  if(!pool.length)return;
  window.__cityPlanterMeshes.forEach(function(m){if(m&&m.parent)m.parent.remove(m);});
  window.__cityPlanterMeshes=[];
  window.__cityBoulevardSpots.forEach(function(sp,i){
    var key=pool[i%pool.length];
    var clone=treeModels[key].clone(true);
    clone.scale.setScalar(rr(0.72,0.92));
    clone.position.set(sp.x,sp.y,sp.z);
    clone.rotation.y=rr(0,6.28);
    clone.userData.streamDist=IS_DESKTOP?240:140;
    clone.traverse(function(o){
      if(o.isMesh){
        o.castShadow=IS_DESKTOP&&i<6;
        o.receiveShadow=true;
      }
    });
    scene.add(clone);
    if(typeof registerStreamable==='function')registerStreamable(clone);
  });
};

/* ---------- Wardrobe Outfit System (tints Wade's rigged GLB cleanly) ---------- */
window.__WARDROBE_OUTFITS=[
  {id:'classic',name:'Frontier Classic',desc:'Wade\'s original signature coat & hat',tint:null,accent:'#d8a84a'},
  {id:'specops',name:'Midnight Spec-Ops',desc:'Stealth matte charcoal tactical gear',tint:0x363d48,accent:'#45e8ff'},
  {id:'crimson',name:'Crimson Ronin',desc:'Deep scarlet & obsidian duelist look',tint:0xa82834,accent:'#ff5c6c'},
  {id:'arctic', name:'Arctic Explorer',desc:'Frost white & slate highland wear',tint:0xd8e4ee,accent:'#9be0ff'},
  {id:'neon',   name:'Neon Street',desc:'Electric cyan & dark city jacket',tint:0x2d6884,accent:'#45e8ff'},
  {id:'nomad',  name:'Golden Nomad',desc:'Warm amber desert cloak & trim',tint:0xc89a42,accent:'#ffcb6b'}
];
window.__applyWadeOutfit=function(id){
  var out=window.__WARDROBE_OUTFITS.find(function(o){return o.id===id;})||window.__WARDROBE_OUTFITS[0];
  var targets=[window.__realWade,player&&player.root];
  targets.forEach(function(root){
    if(!root)return;
    root.traverse(function(o){
      if(!o.isMesh||!o.material)return;
      var mats=Array.isArray(o.material)?o.material:[o.material];
      mats.forEach(function(m){
        if(!m||!m.color)return;
        if(!m.userData.__origColor)m.userData.__origColor=m.color.clone();
        if(!out.tint){
          m.color.copy(m.userData.__origColor);
        }else{
          /* keep skin/eyes/face natural if material name hints at it */
          var nm=(m.name||'').toLowerCase();
          if(nm.indexOf('skin')>=0||nm.indexOf('face')>=0||nm.indexOf('eye')>=0)return;
          m.color.copy(m.userData.__origColor).lerp(new THREE.Color(out.tint),0.68);
        }
      });
    });
  });
  window.__currentOutfit=out.id;
  if(typeof toast==='function')toast('Wardrobe',out.name+' equipped!');
  if(typeof tone==='function'){tone(523,0.16,0.04,'triangle');tone(659,0.22,0.04,'triangle',0.1);}
};

/* ---------- City Phone & Wardrobe Overlay DOM (realistic smartphone UI) ---------- */
(function buildCityUI(){
  var style=document.createElement('style');
  style.textContent=[
    '#cityPhoneBtn{position:fixed;left:16px;top:66px;z-index:42;display:none;align-items:center;justify-content:center;',
    'width:42px;height:42px;border-radius:13px;padding:0;',
    'background:linear-gradient(155deg,rgba(24,28,36,.88),rgba(12,15,20,.92));',
    'border:1px solid rgba(255,255,255,.24);color:#f2f6fb;cursor:pointer;',
    'backdrop-filter:blur(10px);box-shadow:0 6px 18px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.18);',
    'transition:transform .12s,border-color .15s;}',
    '#cityPhoneBtn:active{transform:scale(.92);}',
    '#cityPhoneBtn:hover{border-color:rgba(125,211,252,.7);}',
    '#cityPhoneBtn .cpDot{position:absolute;top:6px;right:6px;width:7px;height:7px;border-radius:50%;',
    'background:#34d399;box-shadow:0 0 6px #34d399;}',
    '#cityPhoneModal,#wardrobeModal{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;',
    'background:rgba(4,7,12,.48);backdrop-filter:blur(4px);padding:10px;}',
    '.phShell{position:relative;width:274px;max-width:88vw;max-height:92vh;border-radius:42px;padding:9px;',
    'background:linear-gradient(145deg,#3e434d,#1b1e24 45%,#30353e);',
    'box-shadow:0 28px 70px rgba(0,0,0,.78),0 0 0 1px rgba(255,255,255,.22),inset 0 1px 2px rgba(255,255,255,.35);}',
    '.phSideL{position:absolute;left:-3px;top:76px;width:3px;height:28px;border-radius:3px 0 0 3px;background:#484d58;}',
    '.phSideL2{position:absolute;left:-3px;top:116px;width:3px;height:42px;border-radius:3px 0 0 3px;background:#484d58;}',
    '.phSideR{position:absolute;right:-3px;top:98px;width:3px;height:48px;border-radius:0 3px 3px 0;background:#484d58;}',
    '.phScreen{position:relative;border-radius:34px;overflow:hidden;display:flex;flex-direction:column;',
    'padding:10px 14px 10px;min-height:460px;max-height:calc(92vh - 18px);',
    'background:radial-gradient(circle at 20% 15%,#3b2654 0%,rgba(59,38,84,0) 52%),',
    'radial-gradient(circle at 85% 28%,#d97b43 0%,rgba(217,123,67,0) 48%),',
    'linear-gradient(175deg,#131b30 0%,#1f2942 52%,#111622 100%);',
    'color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}',
    '.phTop{display:flex;align-items:center;justify-content:space-between;font-size:10.5px;font-weight:700;',
    'letter-spacing:.2px;padding:0 4px;position:relative;z-index:2;height:22px;}',
    '.phIsland{position:absolute;left:50%;top:0;transform:translateX(-50%);width:82px;height:22px;border-radius:999px;',
    'background:#050608;display:flex;align-items:center;justify-content:flex-end;padding-right:8px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);}',
    '.phCam{width:7px;height:7px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#3b82f6,#0f172a 70%);}',
    '.phBat{display:inline-flex;align-items:center;gap:4px;}',
    '.phBatBox{width:19px;height:9.5px;border:1px solid rgba(255,255,255,.72);border-radius:2.5px;padding:1px;display:flex;}',
    '.phBatFill{flex:1;background:#4ade80;border-radius:1px;}',
    '.phWidget{margin:16px 2px 14px;padding:12px 14px;border-radius:20px;',
    'background:rgba(255,255,255,.11);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(14px);',
    'display:flex;align-items:center;justify-content:space-between;}',
    '.phBigClock{font-size:28px;font-weight:700;letter-spacing:-0.8px;line-height:1;}',
    '.phSub{font-size:10px;opacity:.82;margin-top:3px;text-transform:uppercase;letter-spacing:.6px;}',
    '.phWeather{text-align:right;font-size:11px;font-weight:600;}',
    '.phApps{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 8px;padding:2px 2px;flex:1;}',
    '.phApp{display:flex;flex-direction:column;align-items:center;gap:5px;background:none;border:none;color:#f4f7fb;',
    'cursor:pointer;padding:2px 0;font-family:inherit;transition:transform .12s;}',
    '.phApp:active{transform:scale(.90);}',
    '.phIco{width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;',
    'font-size:21px;box-shadow:0 6px 14px rgba(0,0,0,.32),inset 0 1px 0 rgba(255,255,255,.32);}',
    '.phLbl{font-size:10px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,.65);letter-spacing:.15px;}',
    '.phDock{margin-top:12px;padding:8px 12px;border-radius:22px;background:rgba(255,255,255,.14);',
    'border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(16px);',
    'display:flex;align-items:center;justify-content:space-around;}',
    '.phDockBtn{width:40px;height:40px;border-radius:12px;border:none;cursor:pointer;font-size:17px;',
    'display:flex;align-items:center;justify-content:center;color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.28);}',
    '.phHome{width:96px;height:4px;border-radius:99px;background:rgba(255,255,255,.78);margin:9px auto 0;}',
    '@media (max-height:540px) and (orientation:landscape){',
    '  .phShell{width:246px;padding:7px;border-radius:34px;}',
    '  .phScreen{min-height:0;padding:8px 11px 8px;border-radius:28px;}',
    '  .phWidget{margin:8px 0 8px;padding:8px 11px;}',
    '  .phBigClock{font-size:22px;}',
    '  .phApps{gap:7px 6px;}',
    '  .phIco{width:38px;height:38px;border-radius:11px;font-size:17px;}',
    '  .phDock{margin-top:8px;padding:6px 10px;}',
    '  .phDockBtn{width:34px;height:34px;font-size:15px;}',
    '}',
    '.wbShell{width:296px;max-width:92vw;max-height:92vh;overflow-y:auto;border-radius:28px;background:linear-gradient(165deg,#171c26,#0e1218);',
    'border:1.5px solid rgba(255,203,107,.5);box-shadow:0 24px 60px rgba(0,0,0,.72);padding:16px;color:#edf4fa;font-family:system-ui,sans-serif;}',
    '@media (max-height:540px) and (orientation:landscape){.wbShell{padding:11px 14px;width:320px;}.wbRow{padding:7px 10px;}.wbList{gap:6px;}.wbHead{margin-bottom:8px;font-size:14px;}}',
    '.wbHead{display:flex;justify-content:space-between;align-items:center;font-size:16px;font-weight:700;margin-bottom:12px;}',
    '.cpClose{background:rgba(255,255,255,.10);border:none;color:#dbe4ee;width:28px;height:28px;border-radius:50%;font-size:14px;cursor:pointer;}',
    '.wbList{display:flex;flex-direction:column;gap:8px;}',
    '.wbRow{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:13px;',
    'background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);color:#f5f7fa;cursor:pointer;text-align:left;}',
    '.wbSwatch{width:18px;height:18px;border-radius:50%;border:2px solid #fff;flex-shrink:0;}'
  ].join('');
  document.head.appendChild(style);

  var pBtn=document.createElement('button');
  pBtn.id='cityPhoneBtn';pBtn.type='button';pBtn.setAttribute('aria-label','City Phone');
  pBtn.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><line x1="10" y1="18" x2="14" y2="18"/></svg><span class="cpDot"></span>';
  pBtn.onclick=function(){window.toggleCityPhone();};
  document.body.appendChild(pBtn);

  var pMod=document.createElement('div');
  pMod.id='cityPhoneModal';
  pMod.innerHTML=[
    '<div class="phShell">',
    '<div class="phSideL"></div><div class="phSideL2"></div><div class="phSideR"></div>',
    '<div class="phScreen">',
    '<div class="phTop">',
    '<span>5G</span>',
    '<div class="phIsland"><span class="phCam"></span></div>',
    '<span class="phBat"><span id="cpBatPct">98%</span><span class="phBatBox"><span class="phBatFill"></span></span></span>',
    '</div>',
    '<div class="phWidget">',
    '<div><div class="phBigClock" id="cpTime">--:--</div><div class="phSub" id="cpStats">Gold 0/8 · HP 100</div></div>',
    '<div class="phWeather" id="cpWeather">CLEAR<br><span style="opacity:.75;font-weight:500">Neon City</span></div>',
    '</div>',
    '<div class="phApps">',
    '<button class="phApp" data-app="wardrobe"><span class="phIco" style="background:linear-gradient(145deg,#f59e0b,#b45309)">👕</span><span class="phLbl">Wardrobe</span></button>',
    '<button class="phApp" data-app="car"><span class="phIco" style="background:linear-gradient(145deg,#ef4444,#991b1b)">🏎️</span><span class="phLbl">Valet GT</span></button>',
    '<button class="phApp" data-app="horse"><span class="phIco" style="background:linear-gradient(145deg,#d97706,#78350f)">🐎</span><span class="phLbl">Ember</span></button>',
    '<button class="phApp" data-app="weather"><span class="phIco" style="background:linear-gradient(145deg,#38bdf8,#1d4ed8)">⛅</span><span class="phLbl">Weather</span></button>',
    '<button class="phApp" data-app="time"><span class="phIco" style="background:linear-gradient(145deg,#fb923c,#c2410c)">🌅</span><span class="phLbl">Time +6h</span></button>',
    '<button class="phApp" data-app="map"><span class="phIco" style="background:linear-gradient(145deg,#34d399,#047857)">🗺️</span><span class="phLbl">World Map</span></button>',
    '<button class="phApp" data-app="plaza"><span class="phIco" style="background:linear-gradient(145deg,#a78bfa,#5b21b6)">🏙️</span><span class="phLbl">City Plaza</span></button>',
    '<button class="phApp" data-app="spawn"><span class="phIco" style="background:linear-gradient(145deg,#4ade80,#166534)">🌲</span><span class="phLbl">Frontier</span></button>',
    '<button class="phApp" data-app="boss"><span class="phIco" style="background:linear-gradient(145deg,#fb7185,#881337)">⚔️</span><span class="phLbl">Boss Arena</span></button>',
    '</div>',
    '<div class="phDock">',
    '<button class="phDockBtn" data-app="wardrobe" style="background:linear-gradient(145deg,#f59e0b,#b45309)" title="Wardrobe">👕</button>',
    '<button class="phDockBtn" data-app="car" style="background:linear-gradient(145deg,#ef4444,#991b1b)" title="Call GT">🏎️</button>',
    '<button class="phDockBtn" data-app="map" style="background:linear-gradient(145deg,#10b981,#047857)" title="Map">🗺️</button>',
    '<button class="phDockBtn" id="cpCloseBtn" style="background:linear-gradient(145deg,#475569,#1e293b)" title="Lock Phone">✕</button>',
    '</div>',
    '<div class="phHome"></div>',
    '</div></div>'
  ].join('');
  document.body.appendChild(pMod);

  var wMod=document.createElement('div');
  wMod.id='wardrobeModal';
  var wbHtml=window.__WARDROBE_OUTFITS.map(function(o){
    return '<button class="wbRow" data-outfit="'+o.id+'"><div><div style="font-weight:700;font-size:13px">'+o.name+
      '</div><div style="font-size:11px;opacity:.72">'+o.desc+'</div></div>'+
      '<span class="wbSwatch" style="background:'+o.accent+'"></span></button>';
  }).join('');
  wMod.innerHTML='<div class="wbShell">'+
    '<div class="wbHead"><span>👕 Aetheria Wardrobe</span><button class="cpClose" id="wbCloseBtn" type="button">✕</button></div>'+
    '<div class="wbList">'+wbHtml+'</div></div>';
  document.body.appendChild(wMod);

  document.getElementById('cpCloseBtn').onclick=function(){pMod.style.display='none';};
  document.getElementById('wbCloseBtn').onclick=function(){wMod.style.display='none';};
  pMod.addEventListener('click',function(e){if(e.target===pMod)pMod.style.display='none';});
  wMod.addEventListener('click',function(e){if(e.target===wMod)wMod.style.display='none';});

  function syncPhoneHeader(){
    var ct=document.getElementById('cpTime');
    if(ct&&typeof timeHours==='number'){
      var hh=Math.floor(timeHours),mm=Math.floor((timeHours-hh)*60);
      ct.textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
    }
    var st=document.getElementById('cpStats');
    if(st&&typeof P!=='undefined'){
      st.textContent='Gold '+(P.gold||0)+'/8 · HP '+Math.round(P.hp||100);
    }
    var cw=document.getElementById('cpWeather');
    if(cw){
      var wAct=(typeof weatherState!=='undefined'&&weatherState.active)||'clear';
      var place=window.__isInCity&&window.__isInCity()?'Neon City':'Frontier';
      cw.innerHTML=String(wAct).toUpperCase()+'<br><span style="opacity:.75;font-weight:500">'+place+'</span>';
    }
  }
  window.__syncPhoneHeader=syncPhoneHeader;

  pMod.querySelectorAll('[data-app]').forEach(function(btn){
    btn.onclick=function(){
      var app=btn.getAttribute('data-app');
      if(app==='wardrobe'){pMod.style.display='none';window.openWardrobe();}
      else if(app==='car'){
        pMod.style.display='none';
        if(typeof carState!=='undefined'&&typeof P!=='undefined'){
          carState.x=P.pos.x+Math.cos(P.facing+Math.PI/2)*4.5;
          carState.z=P.pos.z-Math.sin(P.facing+Math.PI/2)*4.5;
          carState.ry=P.facing;carState.speed=0;
          if(typeof carGroup!=='undefined'){carGroup.position.set(carState.x,groundAt(carState.x,carState.z),carState.z);carGroup.rotation.y=carState.ry;}
          if(window.__syncDynamicColliders)window.__syncDynamicColliders();
          toast('Nexus Valet','Your supercar just pulled up!');
        }
      }else if(app==='horse'){
        pMod.style.display='none';
        if(typeof horseState!=='undefined'&&typeof P!=='undefined'){
          horseState.x=P.pos.x+Math.cos(P.facing-Math.PI/2)*4.0;
          horseState.z=P.pos.z-Math.sin(P.facing-Math.PI/2)*4.0;
          horseState.ry=P.facing;
          if(window.__syncDynamicColliders)window.__syncDynamicColliders();
          toast('Ember','On her way right beside you!');
        }
      }else if(app==='weather'){
        var list=['clear','fog','rain','storm','snow'];
        var cur=(typeof weatherState!=='undefined'&&weatherState.active)||'clear';
        var nxt=list[(list.indexOf(cur)+1)%list.length];
        if(typeof setWeather==='function')setWeather(nxt);
        syncPhoneHeader();
      }else if(app==='time'){
        if(typeof timeHours==='number'){
          timeHours=(timeHours+6)%24;
          syncPhoneHeader();
          toast('Clock App','Time set to '+String(Math.floor(timeHours)).padStart(2,'0')+':00');
        }
      }else if(app==='map'){
        pMod.style.display='none';
        var wm=document.getElementById('worldMapOverlay');
        if(wm)wm.classList.add('open');
        if(typeof window.openWorldMap==='function')window.openWorldMap();
      }else if(app==='plaza'){
        pMod.style.display='none';
        if(typeof P!=='undefined'){P.pos.set(145,groundAt(145,95),95);P.vel.set(0,0,0);}
      }else if(app==='spawn'){
        pMod.style.display='none';
        if(typeof P!=='undefined'){P.pos.set(0,groundAt(0,58),58);P.vel.set(0,0,0);}
      }else if(app==='boss'){
        pMod.style.display='none';
        if(typeof P!=='undefined'&&typeof boss!=='undefined'){P.pos.set(boss.x+18,groundAt(boss.x+18,boss.z+18),boss.z+18);P.vel.set(0,0,0);}
      }
    };
  });
  wMod.querySelectorAll('[data-outfit]').forEach(function(btn){
    btn.onclick=function(){
      window.__applyWadeOutfit(btn.getAttribute('data-outfit'));
    };
  });
})();

window.toggleCityPhone=function(){
  var m=document.getElementById('cityPhoneModal');
  if(!m)return;
  var show=m.style.display!=='flex';
  m.style.display=show?'flex':'none';
  if(show&&window.__syncPhoneHeader)window.__syncPhoneHeader();
};
window.openWardrobe=function(){
  var m=document.getElementById('wardrobeModal');
  if(m)m.style.display='flex';
};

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
        activeChar==='city'?'City streets, traffic, shops & helicopter':
        'Frontier, Ember and the gold trail');
      setObjective(activeChar==='city'
        ?'Nova in Neon City. Walk into shops, steal traffic, press P for Phone!'
        :'Wade in Aetheria. Recover the gold nuggets, or press V to switch to Nova.',
        'Gold '+P.gold+' / 8 · Landmarks '+P.found+' / '+landmarks.length,7);
      if(window.AETHERIA_AUDIO)window.AETHERIA_AUDIO.setState(
        activeChar==='city'?'city':'frontier',{manual:true,holdMs:1800});
      if(typeof showSubtitle==='function')showSubtitle(
        activeChar==='city'?'Nova':'Wade',
        activeChar==='city'?'Neon City. Grab a coffee, check the shops, or press P for your phone.':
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
