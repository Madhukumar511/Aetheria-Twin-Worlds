/* AETHERIA — Twin Worlds · assets/js/buildings.js — buildings & props (procedural).
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- buildings & props ---------- */
var lanternLights=[],smokeSources=[];
/* Merge a static group's meshes by material into a handful of
   draw calls (a cabin was ~35 meshes, the bridge ~70, every
   lantern/barrel 4-5; hundreds of tiny draws were a real CPU
   cost on phones). Transforms are baked in group-local space;
   animated children (wheels, lamps with own materials) can be
   excluded. Materials stay shared, so emissive animation via
   MAT.windowLit / MAT.lampGlass keeps working. */
function mergeStatic(group,exclude){
  group.updateMatrixWorld(true);
  var inv=new THREE.Matrix4().copy(group.matrixWorld).invert();
  var buckets={},order=[],removable=[];
  group.traverse(function(o){
    if(!o.isMesh||o.isInstancedMesh)return;
    if(exclude&&exclude(o))return;
    if(Array.isArray(o.material))return;
    var key=o.material.uuid+'|'+(o.castShadow?1:0)+(o.receiveShadow?1:0);
    if(!buckets[key]){
      buckets[key]={mat:o.material,cast:o.castShadow,
        recv:o.receiveShadow,pos:[],nor:[],uv:[]};
      order.push(key);
    }
    var b=buckets[key];
    var geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry;
    var m=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);
    var nm=new THREE.Matrix3().getNormalMatrix(m);
    var pa=geo.attributes.position,na=geo.attributes.normal,
        ua=geo.attributes.uv;
    var v=new THREE.Vector3(),nv=new THREE.Vector3();
    for(var i=0;i<pa.count;i++){
      v.fromBufferAttribute(pa,i).applyMatrix4(m);
      b.pos.push(v.x,v.y,v.z);
      if(na){nv.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();
        b.nor.push(nv.x,nv.y,nv.z);}
      else b.nor.push(0,1,0);
      if(ua)b.uv.push(ua.getX(i),ua.getY(i));else b.uv.push(0,0);
    }
    removable.push(o);
  });
  removable.forEach(function(o){if(o.parent)o.parent.remove(o);});
  order.forEach(function(key){
    var b=buckets[key];
    var g=new THREE.BufferGeometry();
    g.setAttribute('position',
      new THREE.Float32BufferAttribute(b.pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(b.nor,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));
    g.computeBoundingSphere();
    var mesh=new THREE.Mesh(g,b.mat);
    mesh.castShadow=b.cast;mesh.receiveShadow=b.recv;
    group.add(mesh);
  });
  return group;
}
function box(w,h,d,mat,x,y,z,ry){
  var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  m.position.set(x,y,z);if(ry)m.rotation.y=ry;
  m.castShadow=true;m.receiveShadow=true;return m;
}
function cyl(rt,rb,h,mat,x,y,z,seg){
  var m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg||12),mat);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;
}
function roofPrism(w,h,d,mat){
  var shape=new THREE.Shape();
  shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(0,h);shape.closePath();
  var geo=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
  geo.translate(0,0,-d/2);
  var m=new THREE.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;return m;
}
function cabin(x,z,ry,w,d,wallH,opts){
  opts=opts||{};
  var g=new THREE.Group();
  var gy=heightAt(x,z);
  g.position.set(x,gy,z);g.rotation.y=ry;
  var walls=box(w,wallH,d,opts.stone?MAT.stone:MAT.wood,0,wallH/2-0.25,0);g.add(walls);
  var roof=roofPrism(w+1.1,wallH*0.62,d+1.2,MAT.roof);roof.position.y=wallH-0.25;g.add(roof);
  /* gable ends */
  [-1,1].forEach(function(s){
    var tri=new THREE.Shape();tri.moveTo(-w/2,0);tri.lineTo(w/2,0);tri.lineTo(0,wallH*0.6);tri.closePath();
    var tg=new THREE.Mesh(new THREE.ShapeGeometry(tri),MAT.woodDark);
    tg.position.set(0,wallH-0.26,s*(d/2+0.01));if(s<0)tg.rotation.y=Math.PI;
    tg.castShadow=true;g.add(tg);
  });
  /* corner posts + front beam break up the flat walls */
  [-1,1].forEach(function(sx){[-1,1].forEach(function(sz){
    g.add(box(0.18,wallH,0.18,MAT.woodDark,sx*(w/2-0.02),wallH/2-0.2,sz*(d/2-0.02)));
  });});
  g.add(box(w+0.12,0.2,0.14,MAT.woodDark,0,wallH-0.38,d/2+0.04));
  g.add(box(w+0.12,0.16,0.12,MAT.woodDark,0,0.42,d/2+0.04));
  /* porch */
  var porch=box(w*0.92,0.16,1.7,MAT.woodDark,0,0.12,d/2+0.85);g.add(porch);
  var proof=box(w*0.98,0.09,2.0,MAT.roof,0,wallH*0.78,d/2+0.9);proof.rotation.x=0.16;g.add(proof);
  [-1,1].forEach(function(s){g.add(cyl(0.07,0.08,wallH*0.78+0.9,MAT.woodDark,s*w*0.42,wallH*0.39-0.45,d/2+1.62,8));});
  /* door + step */
  g.add(box(0.96,2.05,0.09,MAT.woodDark,opts.doorX||0,1.02,d/2+0.05));
  g.add(box(0.8,0.07,0.05,MAT.iron,(opts.doorX||0),1.62,d/2+0.11));
  var knob=new THREE.Mesh(new THREE.SphereGeometry(0.045,10,8),MAT.brass);
  knob.position.set((opts.doorX||0)+0.34,1.02,d/2+0.12);g.add(knob);
  /* windows with frames + warm glass */
  function win(wx,wy,wz,wry){
    var wg=new THREE.Group();wg.position.set(wx,wy,wz);wg.rotation.y=wry;
    wg.add(box(0.86,1.06,0.07,MAT.woodDark,0,0,0));
    var glass=box(0.68,0.88,0.04,MAT.windowLit,0,0,0.035);glass.castShadow=false;wg.add(glass);
    wg.add(box(0.05,0.88,0.05,MAT.woodDark,0,0,0.06));
    wg.add(box(0.68,0.05,0.05,MAT.woodDark,0,0,0.06));
    g.add(wg);
  }
  win(-w*0.3,1.65,d/2+0.04,0);win(w*0.32,1.65,d/2+0.04,0);
  win(-w/2-0.04,1.65,0,-Math.PI/2);win(w/2+0.04,1.65,-d*0.18,Math.PI/2);
  win(0,1.7,-d/2-0.04,Math.PI);
  /* foundation, ridge beam, shutters, porch rails */
  g.add(box(w+0.35,1.5,d+0.35,MAT.stone,0,-0.62,0)); /* deep skirt: corners never float */
  var ridge=cyl(0.07,0.07,d+1.25,MAT.woodDark,0,wallH-0.25+wallH*0.62,0,8);
  ridge.rotation.x=Math.PI/2;g.add(ridge);
  [-1,1].forEach(function(sd){
    [-w*0.3,w*0.32].forEach(function(wx){
      var shutter=box(0.3,1.02,0.045,MAT.woodDark,wx+sd*0.62,1.65,d/2+0.06);
      g.add(shutter);
    });
  });
  var railTop=box(w*0.9,0.06,0.06,MAT.wood,0,0.92,d/2+1.58);g.add(railTop);
  var railMid=box(w*0.9,0.045,0.045,MAT.wood,0,0.55,d/2+1.58);g.add(railMid);
  /* chimney + smoke */
  var chim=box(0.62,2.3,0.62,MAT.stone,w*0.28,wallH+wallH*0.32,0);g.add(chim);
  g.add(box(0.78,0.14,0.78,MAT.stone,w*0.28,wallH+wallH*0.32+1.18,0));
  scene.add(g);
  var wp=new THREE.Vector3(w*0.28,wallH+wallH*0.32+1.3,0);
  g.localToWorld(wp);smokeSources.push(wp);
  mergeStatic(g);
  boxes.push({x:x,z:z,hw:w/2+0.25,hd:d/2+0.9,rot:ry,y:gy,skirt:1.35});
  return g;
}
function barrel(x,z){
  var g=new THREE.Group();g.position.set(x,heightAt(x,z),z);
  var body=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.86,14),MAT.wood);
  body.scale.set(1,1,1);body.position.y=0.43;body.castShadow=true;body.receiveShadow=true;g.add(body);
  var bulge=new THREE.Mesh(new THREE.SphereGeometry(0.345,14,10),MAT.wood);
  bulge.scale.set(1,1.24,1);bulge.position.y=0.43;bulge.castShadow=true;g.add(bulge);
  [0.14,0.43,0.72].forEach(function(y){
    var band=new THREE.Mesh(new THREE.TorusGeometry(y===0.43?0.35:0.315,0.018,6,22),MAT.iron);
    band.rotation.x=Math.PI/2;band.position.y=y;g.add(band);
  });
  propBatchAdd(g);colliders.push({x:x,z:z,r:0.42});
}
/* barrels + crates batch into one merged prop group (wood /
   woodDark / iron = ~3 draws instead of 2 per prop) */
var __propBatch=null,__propTimer=null;
function propBatchAdd(obj){
  if(!__propBatch){
    __propBatch=new THREE.Group();__propBatch.name='props-merged';
    scene.add(__propBatch);
  }
  __propBatch.add(obj);
  if(!__propTimer)__propTimer=setTimeout(function(){
    __propTimer=null;
    if(__propBatch){mergeStatic(__propBatch);__propBatch=null;}
  },80);
}
function crate(x,z,ry,s){
  s=s||0.72;
  var m=box(s,s,s,MAT.wood,x,heightAt(x,z)+s/2,z,ry);
  propBatchAdd(m);colliders.push({x:x,z:z,r:s*0.62});
  var edge=box(s*1.02,s*0.1,s*1.02,MAT.woodDark,x,heightAt(x,z)+s*0.5,z,ry);
  propBatchAdd(edge);
}
/* Lanterns batch into ONE merged group (~3 draws total instead
   of ~3 per lantern): village + road lanterns were ~27 draws. */
var __lanternBatch=null,__lanternTimer=null;
function flushLanterns(){
  __lanternTimer=null;
  if(__lanternBatch){mergeStatic(__lanternBatch);__lanternBatch=null;}
}
function lantern(x,z,withLight){
  var gy=heightAt(x,z),g=new THREE.Group();g.position.set(x,gy,z);
  g.add(cyl(0.05,0.07,2.7,MAT.woodDark,0,1.35,0,8));
  g.add(box(0.34,0.42,0.34,MAT.iron,0,2.86,0));
  var glass=box(0.24,0.32,0.24,MAT.lampGlass,0,2.86,0);glass.castShadow=false;g.add(glass);
  var cap=new THREE.Mesh(new THREE.ConeGeometry(0.32,0.24,4),MAT.iron);
  cap.position.y=3.18;cap.rotation.y=Math.PI/4;cap.castShadow=true;g.add(cap);
  if(!__lanternBatch){
    __lanternBatch=new THREE.Group();
    __lanternBatch.name='lanterns-merged';
    scene.add(__lanternBatch);
  }
  __lanternBatch.add(g);
  if(!__lanternTimer)__lanternTimer=setTimeout(flushLanterns,80);
  colliders.push({x:x,z:z,r:0.24});
  if(withLight&&lanternLights.length<(IS_PHONE?2:5)){
    var pl=new THREE.PointLight(0xffa64e,0,17,1.8);
    pl.visible=false;
    pl.position.set(x,gy+2.86,z);scene.add(pl);lanternLights.push(pl);
  }
}
/* fence posts/rails batch across runs: each run used to cost
   2 instanced draws, and the authored village has many short
   gated runs. Colliders stay immediate; meshes flush together. */
var __fencePosts=[],__fenceRails=[],__fenceTimer=null;
function flushFences(){
  __fenceTimer=null;
  if(__fencePosts.length)
    instanced(new THREE.BoxGeometry(0.13,1.15,0.13),MAT.woodDark,
      __fencePosts,true);
  if(__fenceRails.length)
    instanced(new THREE.BoxGeometry(1,0.09,0.05),MAT.wood,
      __fenceRails,true);
  __fencePosts=[];__fenceRails=[];
}
function fenceRun(x1,z1,x2,z2){
  var len=Math.hypot(x2-x1,z2-z1),n=Math.max(2,Math.round(len/2.1));
  var posts=__fencePosts,rails=__fenceRails;
  var prev=null;
  for(var i=0;i<=n;i++){
    var t=i/n,x=lerp(x1,x2,t),z=lerp(z1,z2,t);
    var gy=heightAt(x,z);
    /* never fence across the road, the river or open water */
    if(pathDist(x,z)<1.7||gy<0.35){prev=null;continue;}
    var cur={x:x,z:z,gy:gy};
    posts.push({p:new THREE.Vector3(x,gy+0.46,z),ry:rr(-0.05,0.05),
      rz:rr(-0.04,0.04),s:new THREE.Vector3(1,1,1)});
    colliders.push({x:x,z:z,r:0.34});
    if(prev){
      /* rails per segment, pitched to the ground between posts —
         the old single straight rail floated/sank on every slope */
      var mx=(prev.x+x)/2,mz=(prev.z+z)/2;
      var segLen=Math.hypot(x-prev.x,z-prev.z);
      var yaw=-Math.atan2(z-prev.z,x-prev.x);
      var pitch=Math.atan2(gy-prev.gy,segLen);
      [0.92,0.54].forEach(function(hh){
        rails.push({p:new THREE.Vector3(mx,(prev.gy+gy)/2+hh,mz),
          ry:yaw,rz:pitch,
          s:new THREE.Vector3(segLen+0.14,1,1)});
      });
    }
    prev=cur;
  }
  if(!__fenceTimer)__fenceTimer=setTimeout(flushFences,60);
}
/* Framed wooden entrance gate (twin taller posts + iron hinges + angled open gate leaf) */
function fenceGate(x,z,yaw,width){
  width=width||3.8;
  var gy=heightAt(x,z);
  if(gy<0.35)return;
  var gg=new THREE.Group();
  gg.position.set(x,gy,z);
  gg.rotation.y=yaw||0;
  var half=width/2;
  [-half,half].forEach(function(sx){
    var p=box(0.22,1.62,0.22,MAT.woodDark,sx,0.72,0);p.castShadow=true;gg.add(p);
    gg.add(box(0.28,0.10,0.28,MAT.stone,sx,1.56,0));
    colliders.push({x:x+sx*Math.cos(yaw||0),z:z-sx*Math.sin(yaw||0),r:0.34});
  });
  /* Open hinged wooden gate leaf (swung inward so player/car can walk right through) */
  var leafW=width*0.48;
  var leaf=new THREE.Group();
  leaf.position.set(-half+0.08,0,0);
  leaf.rotation.y=1.08;
  leaf.add(box(leafW,0.10,0.06,MAT.wood,leafW/2,0.98,0));
  leaf.add(box(leafW,0.10,0.06,MAT.wood,leafW/2,0.52,0));
  leaf.add(box(leafW*1.02,0.08,0.05,MAT.woodDark,leafW/2,0.75,0));
  leaf.add(box(0.08,0.78,0.07,MAT.woodDark,leafW-0.06,0.74,0));
  leaf.add(box(0.20,0.07,0.09,MAT.iron,0.12,0.98,0));
  leaf.add(box(0.20,0.07,0.09,MAT.iron,0.12,0.52,0));
  gg.add(leaf);
  var leafR=new THREE.Group();
  leafR.position.set(half-0.08,0,0);
  leafR.rotation.y=-1.02;
  leafR.add(box(leafW,0.10,0.06,MAT.wood,-leafW/2,0.98,0));
  leafR.add(box(leafW,0.10,0.06,MAT.wood,-leafW/2,0.52,0));
  leafR.add(box(leafW*1.02,0.08,0.05,MAT.woodDark,-leafW/2,0.75,0));
  leafR.add(box(0.08,0.78,0.07,MAT.woodDark,-leafW+0.06,0.74,0));
  leafR.add(box(0.20,0.07,0.09,MAT.iron,-0.12,0.98,0));
  leafR.add(box(0.20,0.07,0.09,MAT.iron,-0.12,0.52,0));
  gg.add(leafR);
  scene.add(gg);
  if(typeof mergeStatic==='function')mergeStatic(gg);
}
function fenceRunGated(x1,z1,x2,z2,gateFrac,gateW){
  gateFrac=(gateFrac==null)?0.5:gateFrac;
  gateW=gateW||4.0;
  var dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz);
  if(len<gateW+3.0){fenceRun(x1,z1,x2,z2);return;}
  var ux=dx/len,uz=dz/len;
  var gc=clamp(gateFrac*len,gateW/2+1.2,len-gateW/2-1.2);
  var ax=x1+ux*(gc-gateW/2),az=z1+uz*(gc-gateW/2);
  var bx=x1+ux*(gc+gateW/2),bz=z1+uz*(gc+gateW/2);
  fenceRun(x1,z1,ax,az);
  fenceRun(bx,bz,x2,z2);
  fenceGate(x1+ux*gc,z1+uz*gc,-Math.atan2(dz,dx),gateW);
}
(function buildTown(){
  /* Dustfall village plan (mapdesign.js): aligned street lots,
     plaza, stable yard — buildings front the main street with
     walkable alleys, nothing at a random angle. */
  var DESIGN=window.WORLD_DESIGN||{};
  var VILLAGE=DESIGN.village||{lots:[]};
  VILLAGE.lots.forEach(function(lot){
    cabin(lot.x,lot.z,lot.ry,lot.w,lot.d,lot.wallH,
      {doorX:lot.doorX||0,stone:!!lot.stone});
  });
  cabin(96,-58,0.7,6.2,5,2.9,{});                        /* far homestead */
  cabin(-118,64,-0.5,6,4.8,2.85,{stone:true});           /* old hill cabin */

  /* ---- authored ground: main street, cross lane, plaza and
     dirt trail ribbons, draped on the terrain benches land.js
     carved for exactly these alignments (mapdesign paths) ---- */
  function dirtTex(base,speck,ruts){
    var tex=canvasTex(256,256,function(g,w,h){
      g.fillStyle=base;g.fillRect(0,0,w,h);
      speckle(g,w,h,9000,speck,1,3);
      if(ruts){ /* wheel ruts + worn centre */
        g.fillStyle='rgba(70,52,32,.4)';
        g.fillRect(w*0.24,0,w*0.09,h);g.fillRect(w*0.67,0,w*0.09,h);
        g.fillStyle='rgba(214,192,150,.28)';
        g.fillRect(w*0.44,0,w*0.12,h);
      }else{
        var gr=g.createLinearGradient(0,0,w,0);
        gr.addColorStop(0,'rgba(0,0,0,0)');
        gr.addColorStop(0.5,'rgba(226,204,160,.34)');
        gr.addColorStop(1,'rgba(0,0,0,0)');
        g.fillStyle=gr;g.fillRect(0,0,w,h);
      }
    },1,1);
    tex.wrapS=THREE.ClampToEdgeWrapping;
    tex.wrapT=THREE.RepeatWrapping;
    return tex;
  }
  var streetMat=std({map:dirtTex('#8a7350',
    ['#755f40','#9c855e','#665136','#b39a6e'],true),
    roughness:0.97,polygonOffset:true,polygonOffsetFactor:-2,
    polygonOffsetUnits:-2});
  streetMat.envMapIntensity=0.05;
  var trailMat=std({map:dirtTex('#7d6745',
    ['#6a5638','#8f7752','#59462c'],false),
    roughness:0.98,polygonOffset:true,polygonOffsetFactor:-2,
    polygonOffsetUnits:-2});
  trailMat.envMapIntensity=0.05;
  function ribbonGeo(list,pts,width,yOff){
    var samples=[],dist=0;
    for(var i=0;i<pts.length-1;i++){
      var ax=pts[i][0],az=pts[i][1],bx=pts[i+1][0],bz=pts[i+1][1];
      var len=Math.hypot(bx-ax,bz-az),steps=Math.max(2,Math.round(len/1.6));
      for(var j=(i===0?0:1);j<=steps;j++){
        var t=j/steps;
        samples.push({x:lerp(ax,bx,t),z:lerp(az,bz,t),
          dx:(bx-ax)/len,dz:(bz-az)/len,dist:dist+len*t});
      }
      dist+=len;
    }
    var base=list.pos.length/3;
    samples.forEach(function(sm,idx){
      var nx=-sm.dz,nz=sm.dx;
      [-0.5,0,0.5].forEach(function(f,k){
        var vx=sm.x+nx*width*f,vz=sm.z+nz*width*f;
        list.pos.push(vx,groundAt(vx,vz)+yOff,vz);
        list.uv.push(k/2,sm.dist/7);
      });
      if(idx>0){
        var a=base+(idx-1)*3,b=base+idx*3;
        list.idx.push(a,b,a+1,a+1,b,b+1,a+1,b+1,a+2,a+2,b+1,b+2);
      }
    });
  }
  function ribbonMesh(list,mat,name){
    var geo=new THREE.BufferGeometry();
    geo.setAttribute('position',
      new THREE.Float32BufferAttribute(list.pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(list.uv,2));
    geo.setIndex(list.idx);
    geo.computeVertexNormals();
    var mesh=new THREE.Mesh(geo,mat);
    mesh.receiveShadow=true;mesh.name=name;
    scene.add(mesh);
    return mesh;
  }
  var streetList={pos:[],uv:[],idx:[]};
  ribbonGeo(streetList,[[-40,8],[-40,-34]],8.6,0.045);
  ribbonGeo(streetList,[[-58,-14],[-20,-14]],5.6,0.04);
  ribbonGeo(streetList,[[-40,-7.5],[-40,-20.5]],15,0.035); /* plaza */
  ribbonMesh(streetList,streetMat,'dustfall-streets-plaza');
  var trailList={pos:[],uv:[],idx:[]};
  (DESIGN.paths||[]).forEach(function(p){
    if(p.kind==='trail'||p.kind==='spur')
      ribbonGeo(trailList,p.pts,p.width,0.05);
  });
  if(trailList.pos.length)
    ribbonMesh(trailList,trailMat,'authored-dirt-trails');
  /* boardwalks in front of the street lots (one instanced draw) */
  var planks=[];
  for(var pz=-32;pz<=2;pz+=0.56){
    [-44.3,-35.7].forEach(function(px){
      planks.push({p:new THREE.Vector3(px,groundAt(px,pz)+0.09,pz),
        ry:0,s:new THREE.Vector3(1,1,1)});
    });
  }
  instanced(new THREE.BoxGeometry(1.7,0.09,0.48),MAT.wood,planks,false);
  /* plaza well + market stalls + junction signposts, merged */
  (function plazaFurniture(){
    var g=new THREE.Group();g.name='dustfall-plaza';
    var wx=-43,wz=-19.5,wy=heightAt(wx,wz);
    var ring=cyl(0.85,0.95,0.85,MAT.stone,wx,wy+0.42,wz,12);g.add(ring);
    [-0.8,0.8].forEach(function(o){
      g.add(cyl(0.06,0.07,2.1,MAT.woodDark,wx+o,wy+1.05,wz,7));});
    var wroof=roofPrism(2.3,0.7,1.7,MAT.roof);
    wroof.position.set(wx,wy+2.05,wz);g.add(wroof);
    colliders.push({x:wx,z:wz,r:1.05});
    [[-36.8,-19.5,-Math.PI/2],[-43.2,-8.5,Math.PI/2]].forEach(function(st){
      var sx=st[0],sz=st[1],sy=heightAt(sx,sz);
      var stall=new THREE.Group();
      stall.position.set(sx,sy,sz);stall.rotation.y=st[2];
      stall.add(box(2.6,0.12,1.4,MAT.wood,0,0.95,0));
      [[-1.2,-0.6],[1.2,-0.6],[-1.2,0.6],[1.2,0.6]].forEach(function(o){
        stall.add(cyl(0.05,0.06,2.2,MAT.woodDark,o[0],1.1,o[1],7));});
      var canopy=box(3.0,0.07,1.9,MAT.roof,0,2.3,0);
      canopy.rotation.x=0.14;stall.add(canopy);
      stall.add(box(0.6,0.5,0.6,MAT.wood,-0.7,1.28,0));
      stall.add(box(0.5,0.42,0.5,MAT.woodDark,0.55,1.24,0.1));
      g.add(stall);
      colliders.push({x:sx,z:sz,r:1.45});
    });
    /* signposts at the junctions a traveller actually reaches */
    [[-35.6,4.5,0.5],[11.8,53.5,-0.7],[-46,-31.5,2.4],
     [-24,-11,1.2]].forEach(function(sg){
      var sx2=sg[0],sz2=sg[1],sy2=heightAt(sx2,sz2);
      var post=cyl(0.06,0.08,2.5,MAT.woodDark,sx2,sy2+1.25,sz2,7);
      g.add(post);
      [2.15,1.72].forEach(function(hh,bi){
        var board=box(1.5,0.26,0.06,MAT.wood,sx2,sy2+hh,sz2);
        board.rotation.y=sg[2]+bi*1.15;
        board.position.x+=Math.sin(board.rotation.y)*0.55;
        board.position.z+=Math.cos(board.rotation.y)*0.55;
        g.add(board);
      });
      colliders.push({x:sx2,z:sz2,r:0.28});
    });
    scene.add(g);mergeStatic(g);
  })();
  /* water tower */
  (function(){
    var x=-22,z=-16,gy=heightAt(x,z),g=new THREE.Group();g.position.set(x,gy,z);
    [[-1.5,-1.5],[1.5,-1.5],[-1.5,1.5],[1.5,1.5]].forEach(function(p){
      var leg=cyl(0.11,0.13,7.6,MAT.woodDark,p[0]*0.82,3.8,p[1]*0.82,8);
      leg.rotation.z=-p[0]*0.045;leg.rotation.x=p[1]*0.045;g.add(leg);
    });
    [1.6,3.6,5.6].forEach(function(y){
      g.add(box(3.3,0.12,0.1,MAT.wood,0,y,-1.32));g.add(box(3.3,0.12,0.1,MAT.wood,0,y,1.32));
      g.add(box(0.1,0.12,3.3,MAT.wood,-1.32,y,0));g.add(box(0.1,0.12,3.3,MAT.wood,1.32,y,0));
    });
    var tank=cyl(2.05,2.05,3.1,MAT.wood,0,9.1,0,18);g.add(tank);
    [7.9,9.1,10.3].forEach(function(y){
      var band=new THREE.Mesh(new THREE.TorusGeometry(2.07,0.035,6,30),MAT.iron);
      band.rotation.x=Math.PI/2;band.position.y=y;g.add(band);
    });
    var cone=new THREE.Mesh(new THREE.ConeGeometry(2.5,1.5,18),MAT.roof);
    cone.position.y=11.4;cone.castShadow=true;g.add(cone);
    var spout=cyl(0.09,0.09,2.4,MAT.iron,0,6.4,0,8);g.add(spout);
    scene.add(g);mergeStatic(g);colliders.push({x:x,z:z,r:2.1});
  })();
  /* bridge */
  (function(){
    var cx=riverX(0),g=new THREE.Group();
    for(var x=cx-16;x<=cx+16;x+=1.02){
      var y=bridgeDeckY(x);
      var plank=box(0.94,0.13,4.3,MAT.wood,x,y-0.07,0);
      plank.rotation.z=Math.atan2(bridgeDeckY(x+0.5)-bridgeDeckY(x-0.5),1);
      g.add(plank);
    }
    [-1,1].forEach(function(side){
      for(var px=cx-16;px<=cx+16;px+=3.2){
        g.add(cyl(0.07,0.08,1.05,MAT.woodDark,px,bridgeDeckY(px)+0.5,side*2.02,7));
      }
      for(var sx=cx-16;sx<cx+16;sx+=3.2){
        var mx=sx+1.6,my=(bridgeDeckY(sx)+bridgeDeckY(sx+3.2))/2+1.0;
        var rail=box(3.25,0.09,0.07,MAT.wood,mx,my,side*2.02);
        rail.rotation.z=Math.atan2(bridgeDeckY(sx+3.2)-bridgeDeckY(sx),3.2);
        g.add(rail);
        var rail2=box(3.25,0.07,0.06,MAT.wood,mx,my-0.48,side*2.02);
        rail2.rotation.z=rail.rotation.z;g.add(rail2);
      }
    });
    [cx-9,cx,cx+9].forEach(function(px){
      [-1.7,1.7].forEach(function(pz){
        var post=cyl(0.16,0.19,5.4,MAT.woodDark,px,bridgeDeckY(px)-2.6,pz,9);g.add(post);
      });
      g.add(box(0.24,0.24,4.1,MAT.woodDark,px,bridgeDeckY(px)-0.42,0));
    });
    [-1,1].forEach(function(side){
      for(var px2=cx-16;px2<=cx+16;px2+=2.1)
        colliders.push({x:px2,z:side*2.02,r:0.3});
    });
    scene.add(g);mergeStatic(g);
  })();
  /* wagon */
  (function(){
    var x=-31,z=-4,gy=heightAt(x,z),g=new THREE.Group();
    g.position.set(x,gy,z);g.rotation.y=Math.PI/2; /* stable yard, street-aligned */
    g.add(box(2.9,0.16,1.5,MAT.wood,0,0.92,0));
    [-1,1].forEach(function(s){
      g.add(box(2.9,0.55,0.09,MAT.wood,0,1.28,s*0.72));
      g.add(box(0.09,0.55,1.5,MAT.wood,s*1.42,1.28,0));
    });
    function wheel(wx,wz,r){
      var wg=new THREE.Group();wg.position.set(wx,r,wz);
      var rim=new THREE.Mesh(new THREE.TorusGeometry(r,0.055,8,26),MAT.woodDark);
      rim.castShadow=true;wg.add(rim);
      for(var i=0;i<6;i++){var sp=box(0.05,r*1.92,0.05,MAT.wood,0,0,0);sp.rotation.z=i*Math.PI/6;wg.add(sp);}
      var hub=cyl(0.13,0.13,0.2,MAT.iron,0,0,0,10);hub.rotation.x=Math.PI/2;wg.add(hub);
      g.add(wg);
    }
    wheel(-1.05,0.82,0.62);wheel(-1.05,-0.82,0.62);wheel(1.1,0.8,0.46);wheel(1.1,-0.8,0.46);
    var hay=new THREE.Mesh(new THREE.SphereGeometry(0.95,12,9),std({color:0xc2a354,roughness:1}));
    hay.scale.set(1.35,0.62,0.78);hay.position.y=1.62;hay.castShadow=true;g.add(hay);
    scene.add(g);mergeStatic(g);colliders.push({x:x,z:z,r:1.7});
  })();
  /* props live against the buildings they belong to: store
     barrels on the boardwalk, saloon crates in the alley,
     stable-yard barrel by the wagon */
  barrel(-45.1,-11.6);barrel(-45.1,-12.5);barrel(-27.8,-7.2);
  barrel(93.5,-54.5);
  crate(-45.2,-20.6,Math.PI/2);crate(-45.2,-19.8,Math.PI/2,0.58);
  crate(-34.9,-23.5,-Math.PI/2,0.62);
  crate(-45.2,-20.2,Math.PI/2,0.52);
  scene.children[scene.children.length-1].position.y+=0.72;
  (VILLAGE.lanterns||[]).forEach(function(l,i){
    lantern(l.x,l.z,i<2);
  });
  lantern(riverX(0)-17.5,3,true);lantern(riverX(0)+17.5,-3,false);
  lantern(2,50,false);
  /* ---- dense trail layering (reference art direction): the one
     routed ride gets foreground/midground dressing the whole way —
     lantern posts alternating sides (warm pools at golden hour),
     edge stones, shrubs, and wet-mud puddles that catch the sky.
     Instanced, so the layering costs a handful of draw calls. ---- */
  (function trailDressing(){
    var stones=[],shrubs=[],puddles=[],dist=0,side=1,lit=0;
    /* damp trail patches: dark and matte, not sky mirrors */
    var puddleMat=std({color:0x3a3128,roughness:0.9,metalness:0,
      transparent:true,opacity:0.55});
    puddleMat.envMapIntensity=0.05;
    puddleMat.polygonOffset=true;puddleMat.polygonOffsetFactor=-2;
    for(var seg=0;seg<PATH.length-1;seg++){
      var ax=PATH[seg][0],az=PATH[seg][1],
          bx=PATH[seg+1][0],bz=PATH[seg+1][1];
      var segLen=Math.hypot(bx-ax,bz-az);
      var dx=(bx-ax)/segLen,dz=(bz-az)/segLen;
      for(var d=3;d<segLen;d+=3.4){
        dist+=3.4;
        var px=ax+dx*d,pz=az+dz*d;
        if(Math.abs(px-riverX(pz))<13)continue; /* bridge span */
        var ox=-dz,oz=dx;
        /* edge stones + shrubs, alternating, jittered */
        side=-side;
        var ex=px+ox*side*rr(2.6,4.6),ez=pz+oz*side*rr(2.6,4.6);
        if(heightAt(ex,ez)>0.4)
          stones.push({p:new THREE.Vector3(ex,heightAt(ex,ez)+0.08,ez),
            ry:rr(0,6.28),s:new THREE.Vector3(rr(0.14,0.4),rr(0.1,0.24),rr(0.14,0.4))});
        var sx=px-ox*side*rr(3.4,6.2),sz=pz-oz*side*rr(3.4,6.2);
        if(heightAt(sx,sz)>0.5&&Math.abs(sx-riverX(sz))>11)
          shrubs.push({p:new THREE.Vector3(sx,heightAt(sx,sz)+rr(0.3,0.55),sz),
            ry:rr(0,6.28),s:new THREE.Vector3(rr(0.7,1.5),rr(0.55,1.05),rr(0.7,1.5))});
        /* lantern post every ~24 m, real light every third one */
        if(dist>24){
          dist=0;
          var lx=px+ox*side*3.1,lz=pz+oz*side*3.1;
          if(heightAt(lx,lz)>0.4){
            lantern(lx,lz,lit<(IS_PHONE?1:2)&&(stones.length%3===0));
            if(stones.length%3===0)lit++;
          }
        }
        /* wet puddle in the wheel line every ~17 m on flat ground */
        if((stones.length+shrubs.length)%5===0){
          var ux=px+ox*rr(-1.1,1.1),uz=pz+oz*rr(-1.1,1.1);
          var uh=heightAt(ux,uz);
          if(uh>0.45&&Math.abs(heightAt(ux+2,uz)-uh)<0.35)
            puddles.push({p:new THREE.Vector3(ux,uh+0.035,uz),
              rx:-Math.PI/2,ry:rr(0,6.28),
              s:new THREE.Vector3(rr(0.9,1.9),rr(0.55,1.1),1)});
        }
      }
    }
    if(stones.length)
      instanced(window.SCAN_ROCK.lod2,MAT.scanRock,stones,true);
    if(shrubs.length)
      instanced(smoothGeo(new THREE.IcosahedronGeometry(0.8,1)),
        MAT.leaf,shrubs,false);
    if(puddles.length){
      var pm=instanced(new THREE.CircleGeometry(1,20),puddleMat,
        puddles,false);
      pm.receiveShadow=true;
    }
    window.__trailDressing={stones:stones.length,shrubs:shrubs.length,
      puddles:puddles.length,litLanterns:lit};
  })();
  /* fences with framed entrance gates: stable yard (gate to the street),
     back garden behind the west lots (gate at the cross lane),
     village south boundary (gate at the main street), far homestead */
  fenceRun(-25.5,-9,-25.5,1);fenceRun(-36,1,-25.5,1);
  fenceRun(-36,-9,-25.5,-9);
  fenceRun(-35,-9,-35,-6.5);fenceRun(-35,-1.5,-35,1);
  fenceGate(-35,-4.0,Math.PI/2,4.4);
  fenceRun(-54,-32,-54,-16.5);fenceRun(-54,-11.5,-54,2);
  fenceGate(-54,-14.0,Math.PI/2,4.4);
  fenceRun(-54,2,-44,2);
  fenceRun(-56,-34,-44.5,-34);fenceRun(-35.5,-34,-24,-34);
  fenceGate(-40.0,-34,0,4.6);
  fenceRunGated(84,-44,108,-44,0.45,4.2);
  fenceRun(108,-44,108,-70);
  fenceRun(84,-70,108,-70);
  fenceRun(84,-44,84,-70);
  /* hitching rail + trough */
  (function(){
    var x=-34.8,z=-10,gy=heightAt(x,z);
    [-1.6,1.6].forEach(function(o){scene.add(cyl(0.06,0.07,1.1,MAT.woodDark,x,gy+0.55,z+o,7));});
    var rail=cyl(0.045,0.045,3.4,MAT.wood,x,gy+1.05,z,8);rail.rotation.x=Math.PI/2;scene.add(rail);
    var trough=box(0.55,0.42,1.9,MAT.woodDark,x+0.9,gy+0.21,z);scene.add(trough);
    var tw=box(0.42,0.05,1.74,std({color:0x3f7d88,roughness:0.12}),x+0.9,gy+0.4,z);
    tw.castShadow=false;scene.add(tw);
    colliders.push({x:x+0.4,z:z,r:1.2});
  })();
  /* campfire ring near spawn */
  (function(){
    var x=6,z=47,gy=heightAt(x,z);
    for(var i=0;i<9;i++){var a=i/9*6.28;
      var st=new THREE.Mesh(window.SCAN_ROCK.lod2,MAT.scanRock);
      st.scale.setScalar(0.24);st.rotation.y=rr(0,6.28);
      st.position.set(x+Math.cos(a)*0.85,gy+0.12,z+Math.sin(a)*0.85);
      st.castShadow=true;scene.add(st);}
    for(var j=0;j<5;j++){
      var log=cyl(0.06,0.07,0.95,MAT.woodDark,x+rr(-0.15,0.15),gy+0.14,z+rr(-0.15,0.15),7);
      log.rotation.z=Math.PI/2;log.rotation.y=rr(0,3);scene.add(log);
    }
    colliders.push({x:x,z:z,r:1.0});
    window.__campfire={x:x,y:gy,z:z};
  })();
})();



