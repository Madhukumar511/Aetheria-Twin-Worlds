/* AETHERIA — Twin Worlds · assets/js/roads.js — paved road ribbon.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- paved road ribbon: cracks, patches, markings, debris ---------- */
(function buildRoad(){
  var roadMarkings=function(g,w,h){
    /* worn edge lines */
    g.fillStyle='rgba(232,228,214,.78)';
    g.fillRect(28,0,14,h);g.fillRect(w-42,0,14,h);
    /* faded centre dashes */
    g.fillStyle='rgba(240,205,110,.82)';
    g.fillRect(w/2-10,52,20,300);
    /* dirt + wear over the paint */
    for(var di=0;di<2600;di++){
      g.fillStyle=rnd()<0.6?'rgba(120,96,64,.30)':'rgba(20,20,20,.26)';
      var edge=rnd()<0.62;
      var dx=edge?(rnd()<0.5?rnd()*104:w-rnd()*104):rnd()*w;
      g.fillRect(dx,rnd()*h,rr(2,8),rr(2,6));
    }
    for(var wi=0;wi<300;wi++){
      g.fillStyle='rgba(60,62,64,.75)';
      g.fillRect(rnd()<0.5?24+rnd()*20:w-44+rnd()*20,rnd()*h,rr(4,12),rr(4,14));
    }
  };
  var roadTex=canvasTex(1024,1024,function(g,w,h){
    g.fillStyle='#403d37'; /* warm asphalt: blue-grey read as a blue slope in shade */g.fillRect(0,0,w,h);
    speckle(g,w,h,18000,['#322f2a','#4c4840','#57534a','#28251f'],1,4);
    /* patched repairs */
    for(var pi=0;pi<7;pi++){
      g.fillStyle='rgba(24,25,27,.72)';
      var px=rnd()*w*0.8,py=rnd()*h;
      g.fillRect(px,py,rr(100,300),rr(68,180));
      g.strokeStyle='rgba(12,12,13,.8)';g.lineWidth=4;
      g.strokeRect(px,py,rr(100,300),rr(68,180));
    }
    /* cracks */
    for(var ci=0;ci<26;ci++){
      g.strokeStyle='rgba(16,16,18,.85)';g.lineWidth=rr(1.5,3.5);
      var cx=rnd()*w,cy=rnd()*h;
      g.beginPath();g.moveTo(cx,cy);
      for(var seg=0;seg<7;seg++){cx+=rr(-68,68);cy+=rr(16,84);g.lineTo(cx,cy);}
      g.stroke();
    }
    roadMarkings(g,w,h);
  },1,1);
  roadTex.wrapS=THREE.ClampToEdgeWrapping;
  roadTex.wrapT=THREE.RepeatWrapping;
  /* sample the path polyline */
  var samples=[],totalLen=0;
  for(var i=0;i<PATH.length-1;i++){
    var ax=PATH[i][0],az=PATH[i][1],bx=PATH[i+1][0],bz=PATH[i+1][1];
    var segLen=Math.hypot(bx-ax,bz-az),steps=Math.max(2,Math.round(segLen/1.7));
    for(var j=(i===0?0:1);j<=steps;j++){
      var t=j/steps;
      samples.push({x:lerp(ax,bx,t),z:lerp(az,bz,t),
        dx:(bx-ax)/segLen,dz:(bz-az)/segLen,dist:totalLen+segLen*t});
    }
    totalLen+=segLen;
  }
  /* 5 verts across, each draped on the terrain: the old 2-vert
     ribbon bridged every cross-slope as one flat grey ramp that
     floated on one edge and buried the other */
  var W=2.75,ACROSS=[-W,-W/2,0,W/2,W],positions=[],uvs=[],indices=[];
  samples.forEach(function(sm,idx){
    var nx=-sm.dz,nz=sm.dx;
    ACROSS.forEach(function(off,k){
      var vx=sm.x+nx*off,vz=sm.z+nz*off;
      var vy=(Math.abs(vx-riverX(0))<18&&Math.abs(sm.z)<6)
        ?bridgeDeckY(vx)+0.07:groundAt(vx,vz)+0.06;
      positions.push(vx,vy,vz);
      uvs.push(k/(ACROSS.length-1),sm.dist/9);
    });
    if(idx>0){
      var a=(idx-1)*ACROSS.length,b=idx*ACROSS.length;
      for(var q=0;q<ACROSS.length-1;q++)
        indices.push(a+q,b+q,a+q+1,a+q+1,b+q,b+q+1);
    }
  });
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  /* PBR road surface: height-derived micro-aggregate normal + roughness
     upgraded live with 2K Poly Haven asphalt_albedo & asphalt_normal. */
  var roadPBR=null;
  if(window.SCAN_PBR&&window.SCAN_PBR.gravel){
    roadPBR=window.SCAN_PBR.gravel;
  }
  var mat=new THREE.MeshPhysicalMaterial({
    map:roadTex,
    normalMap:roadPBR?roadPBR.normalMap:null,
    normalScale:new THREE.Vector2(0.75,0.75),
    roughness:0.86,
    metalness:0.06,
    clearcoat:0.18,
    clearcoatRoughness:0.28,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
  });
  mat.envMapIntensity=0.45;
  if(typeof THREE!=='undefined'&&THREE.TextureLoader&&!SOFTWARE_GL){
    var rdV=(typeof window!=='undefined'&&window.AETHERIA_ASSET_V)||'';
    var rdLoader=new THREE.TextureLoader();
    rdLoader.load('assets/textures/pbr/asphalt_albedo.jpg'+rdV,function(loaded){
      if(!loaded||!loaded.image||!roadTex.image)return;
      var c=roadTex.image,g=c.getContext('2d');
      g.drawImage(loaded.image,0,0,c.width,c.height);
      g.fillStyle='rgba(44,40,34,0.28)';
      g.fillRect(0,0,c.width,c.height);
      roadMarkings(g,c.width,c.height);
      roadTex.needsUpdate=true;
    });
    rdLoader.load('assets/textures/pbr/asphalt_normal.jpg'+rdV,function(loaded){
      if(!loaded||!loaded.image)return;
      loaded.wrapS=THREE.ClampToEdgeWrapping;
      loaded.wrapT=THREE.RepeatWrapping;
      loaded.anisotropy=MAX_ANISO;
      mat.normalMap=loaded;
      mat.needsUpdate=true;
    });
  }
  var road=new THREE.Mesh(geo,mat);
  road.receiveShadow=true;
  scene.add(road);
  /* Reflective wet road puddles: clear-coat sky/HDRI mirrors that deepen
     dramatically when weather shifts to rain or storm. */
  var wetList=[];
  for(var wi2=0;wi2<samples.length;wi2+=2){
    if(rnd()<0.38)continue;
    var sm3=samples[wi2],off3=rr(-1.5,1.5);
    var wx2=sm3.x-sm3.dz*off3,wz2=sm3.z+sm3.dx*off3;
    var wy2=groundAt(wx2,wz2)+0.088;
    var sx2=rr(1.0,1.9),sz2=rr(2.4,4.9);
    wetList.push({p:new THREE.Vector3(wx2,wy2,wz2),
      ry:Math.atan2(sm3.dx,sm3.dz)+rr(-0.2,0.2),
      s:new THREE.Vector3(sx2,1,sz2)});
    if(window.__registerSmallWater)window.__registerSmallWater(wx2,wy2+0.02,wz2,Math.max(sx2,sz2)*0.72,'puddle');
  }
  var wetGeo=new THREE.CircleGeometry(1,16);wetGeo.rotateX(-Math.PI/2);
  var wetAlpha=canvasTex(128,128,function(g,w,h){
    var gr=g.createRadialGradient(w/2,h/2,w*0.1,w/2,h/2,w*0.49);
    gr.addColorStop(0,'rgba(255,255,255,0.92)');
    gr.addColorStop(0.55,'rgba(255,255,255,0.45)');
    gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
  });
  wetAlpha.wrapS=wetAlpha.wrapT=THREE.ClampToEdgeWrapping;
  var wetMat=new THREE.MeshPhysicalMaterial({
    color:0x1b222a,alphaMap:wetAlpha,transparent:true,opacity:0.42,
    roughness:0.11,metalness:0.35,clearcoat:1.0,clearcoatRoughness:0.04,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3
  });
  wetMat.envMapIntensity=2.1;
  var wetMesh=instanced(wetGeo,wetMat,wetList,false);
  wetMesh.renderOrder=1;wetMesh.receiveShadow=false;
  window.__wetRoadMats={road:mat,puddle:wetMat,streets:[]};
  /* dirt shoulders + debris along the edges */
  var debris=[],twigs=[];
  for(var di2=0;di2<520;di2++){
    var sm2=samples[Math.floor(rnd()*samples.length)];
    var side=rnd()<0.5?-1:1,off=side*rr(2.5,3.6);
    var dx2=sm2.x-sm2.dz*off+rr(-0.6,0.6),dz2=sm2.z+sm2.dx*off+rr(-0.6,0.6);
    var dy=groundAt(dx2,dz2);
    if(rnd()<0.6)debris.push({p:new THREE.Vector3(dx2,dy+0.05,dz2),
      ry:rr(0,6.28),s:new THREE.Vector3(rr(0.06,0.18),rr(0.05,0.11),rr(0.06,0.18)),
      c:tmpCol.setHSL(0.08,rr(0.05,0.16),rr(0.34,0.58)).clone()});
    else twigs.push({p:new THREE.Vector3(dx2,dy+0.05,dz2),ry:rr(0,6.28),
      rz:Math.PI/2+rr(-0.1,0.1),s:new THREE.Vector3(1,rr(0.6,1.5),1)});
  }
  instanced(window.SCAN_ROCK.lod2,MAT.scanRock,debris,false);
  instanced(new THREE.CylinderGeometry(0.018,0.028,0.8,5),MAT.trunk,twigs,false);
})();



