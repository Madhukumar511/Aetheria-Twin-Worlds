/* AETHERIA — Twin Worlds · assets/js/realism.js — normal maps/AO + cloth physics.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- realism pass: procedural normal maps + AO ---------- */
function makeNormalMap(scale,strength,seedOff){
  var S=128,c=document.createElement('canvas');c.width=S;c.height=S;
  var g=c.getContext('2d'),img=g.createImageData(S,S);
  var H=new Float32Array(S*S);
  for(var y=0;y<S;y++)for(var x=0;x<S;x++)
    H[y*S+x]=fbm(x/S*scale+seedOff,y/S*scale+seedOff*1.7);
  function hgt(x,y){return H[(((y%S)+S)%S)*S+(((x%S)+S)%S)];}
  for(var yy=0;yy<S;yy++)for(var xx=0;xx<S;xx++){
    var dx=(hgt(xx+1,yy)-hgt(xx-1,yy))*strength;
    var dy=(hgt(xx,yy+1)-hgt(xx,yy-1))*strength;
    var inv=1/Math.sqrt(dx*dx+dy*dy+1);
    var i=(yy*S+xx)*4;
    img.data[i]=(-dx*inv*0.5+0.5)*255;
    img.data[i+1]=(dy*inv*0.5+0.5)*255;
    img.data[i+2]=(inv*0.5+0.5)*255;
    img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
  var t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}
var normalGround=makeNormalMap(9,2.6,3.1);
var normalWood=makeNormalMap(6,1.7,8.4);
var normalCloth=makeNormalMap(14,0.85,5.2);
var normalStone=makeNormalMap(7,2.2,11.7);
var normalWater=makeNormalMap(5,1.15,17.3);
(function applyNormals(){
  var seen=new Set();
  scene.traverse(function(o){
    if(!o.isMesh||!o.material||!o.material.isMeshStandardMaterial)return;
    var m=o.material;
    if(seen.has(m)||!m.map||m.alphaTest>0)return;
    /* scanned.js PBR (rock/bark/stone/wood/roof/terrain) already
       carries correlated normal/AO/roughness — never overwrite it
       with the generic noise normal below */
    if(m.userData&&m.userData.scanPBR)return;
    if(m.normalMap)return;
    seen.add(m);
    var src=normalCloth,strength=0.5,repeatOverride=0;
    /* terrain UVs span 0..1 over the whole 760 m land, so its
       normal detail must tile ~72x (about one tile per 10 m).
       Copying the meadow map's repeat (1,1) stretched one noise
       texture over the entire valley: giant smooth normal tilts
       made huge pale/dark blue patches that read as water. */
    if(m.vertexColors){src=normalGround;strength=0.5;repeatOverride=72;}
    else if(m===MAT.wood||m===MAT.woodDark||m===MAT.trunk){src=normalWood;strength=0.85;}
    else if(m===MAT.stone||m===MAT.rock){src=normalStone;strength=1.0;}
    else if(m===water.material){src=normalWater;strength=0.75;}
    var n=src.clone();
    if(repeatOverride)n.repeat.set(repeatOverride,repeatOverride);
    else n.repeat.copy(m.map.repeat);
    n.needsUpdate=true;
    m.normalMap=n;m.normalScale=new THREE.Vector2(strength,strength);
    /* NEVER roughnessMap=m.map: three.js multiplies roughness by
       the map's GREEN channel. The meadow texture's green averages
       0.36, so "roughness 0.96" terrain was really ~0.35 — glossy
       ground mirroring the blue sky like water/ice. The dark road
       texture was worse (~0.23). Dry land, road, wood and stone
       keep their authored matte roughness; only water reflects. */
    m.needsUpdate=true;
  });
})();
/* baked-style ambient occlusion: soft contact discs under trees, buildings, actors */
var texAO=canvasTex(128,128,function(g,w,h){
  var gr=g.createRadialGradient(64,64,4,64,64,62);
  gr.addColorStop(0,'rgba(12,8,4,0.85)');
  gr.addColorStop(0.55,'rgba(12,8,4,0.42)');
  gr.addColorStop(1,'rgba(12,8,4,0)');
  g.fillStyle=gr;g.fillRect(0,0,w,h);
});
texAO.wrapS=texAO.wrapT=THREE.ClampToEdgeWrapping;
var aoMat=new THREE.MeshBasicMaterial({map:texAO,transparent:true,opacity:0.24,depthWrite:false});
(function aoDiscs(){
  var geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
  var list=treePts.map(function(t){
    return{p:new THREE.Vector3(t.x,heightAt(t.x,t.z)+0.05,t.z),ry:0,
      s:new THREE.Vector3(3.3*t.s,1,3.3*t.s)};});
  boxes.forEach(function(b){
    list.push({p:new THREE.Vector3(b.x,heightAt(b.x,b.z)+0.05,b.z),ry:b.rot,
      s:new THREE.Vector3(b.hw*2+2.6,1,b.hd*2+2.6)});});
  var m=instanced(geo,aoMat,list,false);
  m.receiveShadow=false;m.renderOrder=1;
})();
function actorAO(radius){
  var geo=new THREE.PlaneGeometry(radius*2,radius*2);geo.rotateX(-Math.PI/2);
  var m=new THREE.Mesh(geo,aoMat.clone());
  m.material.opacity=0.55;m.renderOrder=2;scene.add(m);return m;
}
var playerAO=actorAO(0.5);
npcs.forEach(function(n){var d=actorAO(0.58);d.position.set(n.x,heightAt(n.x,n.z)+0.04,n.z);});
var horseAO=actorAO(1.5);
horseAO.position.set(horse.g.position.x,heightAt(horse.g.position.x,horse.g.position.z)+0.04,horse.g.position.z);


/* ---------- real-time cloth physics (verlet integration) ----------
   A browser cloth approximation: particles + distance constraints,
   wind, gravity and body/ground collision. (Not a neural model.) */
function makeCloth(cols,rows,spacing,material,pinnedTest){
  var count=cols*rows;
  var pos=new Float32Array(count*3),prev=new Float32Array(count*3);
  var pinned=new Uint8Array(count);
  var geo=new THREE.BufferGeometry();
  var uv=new Float32Array(count*2),idx=[];
  for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
    var i=r*cols+c;
    uv[i*2]=c/(cols-1);uv[i*2+1]=1-r/(rows-1);
    pinned[i]=pinnedTest(c,r)?1:0;
    if(c<cols-1&&r<rows-1){
      var a=i,b=i+1,d=i+cols,e=i+cols+1;
      idx.push(a,d,b,b,d,e);
    }
  }
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geo.setIndex(idx);
  var cons=[];
  function link(a,b){
    var dx=pos[a*3]-pos[b*3],dy=pos[a*3+1]-pos[b*3+1],dz=pos[a*3+2]-pos[b*3+2];
    cons.push([a,b,0]); /* rest length filled after seeding */
  }
  for(var r2=0;r2<rows;r2++)for(var c2=0;c2<cols;c2++){
    var i2=r2*cols+c2;
    if(c2<cols-1)link(i2,i2+1);
    if(r2<rows-1)link(i2,i2+cols);
    if(c2<cols-1&&r2<rows-1){link(i2,i2+cols+1);link(i2+1,i2+cols);}
    if(c2<cols-2&&r2%3===0)link(i2,i2+2);
  }
  var mesh=new THREE.Mesh(geo,material);
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
  scene.add(mesh);
  return{cols:cols,rows:rows,spacing:spacing,pos:pos,prev:prev,pinned:pinned,
    cons:cons,geo:geo,mesh:mesh,seeded:false,
    seed:function(fn){
      for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
        var i=r*cols+c,p=fn(c,r);
        pos[i*3]=p.x;pos[i*3+1]=p.y;pos[i*3+2]=p.z;
        prev[i*3]=p.x;prev[i*3+1]=p.y;prev[i*3+2]=p.z;
      }
      cons.forEach(function(k){
        var a=k[0],b=k[1];
        k[2]=Math.hypot(pos[a*3]-pos[b*3],pos[a*3+1]-pos[b*3+1],pos[a*3+2]-pos[b*3+2]);
      });
      this.seeded=true;this.sync();
    },
    sync:function(){
      geo.attributes.position.needsUpdate=true;
      geo.computeVertexNormals();
    },
    step:function(dt,wind,pinPos,spheres,useGround){
      if(!this.seeded)return;
      var sub=2,sdt=Math.min(dt,0.033)/sub;
      for(var s2=0;s2<sub;s2++){
        var i,k;
        for(i=0;i<count;i++){
          if(pinned[i])continue;
          var ix=i*3;
          var vx=(pos[ix]-prev[ix])*0.982,
              vy=(pos[ix+1]-prev[ix+1])*0.982,
              vz=(pos[ix+2]-prev[ix+2])*0.982;
          var sp=Math.hypot(vx,vy,vz);
          if(sp>0.14){var f=0.14/sp;vx*=f;vy*=f;vz*=f;}
          prev[ix]=pos[ix];prev[ix+1]=pos[ix+1];prev[ix+2]=pos[ix+2];
          var flutter=Math.sin(elapsed*7+i*0.37)*0.35;
          pos[ix]  +=vx+(wind.x+flutter*wind.z)*sdt*sdt*3.2;
          pos[ix+1]+=vy+(-8.6+wind.y+flutter*0.8)*sdt*sdt;
          pos[ix+2]+=vz+(wind.z-flutter*wind.x)*sdt*sdt*3.2;
        }
        for(var it=0;it<3;it++){
          for(k=0;k<cons.length;k++){
            var con=cons[k],a=con[0],b=con[1],rest=con[2];
            var ax=a*3,bx=b*3;
            var dx=pos[bx]-pos[ax],dy=pos[bx+1]-pos[ax+1],dz=pos[bx+2]-pos[ax+2];
            var d=Math.hypot(dx,dy,dz)||0.0001;
            var diff=(d-rest)/d;
            var wa=pinned[a]?0:0.5,wb=pinned[b]?0:0.5;
            if(pinned[a]&&!pinned[b])wb=1;
            if(pinned[b]&&!pinned[a])wa=1;
            pos[ax]+=dx*diff*wa;pos[ax+1]+=dy*diff*wa;pos[ax+2]+=dz*diff*wa;
            pos[bx]-=dx*diff*wb;pos[bx+1]-=dy*diff*wb;pos[bx+2]-=dz*diff*wb;
          }
          if(pinPos){
            for(i=0;i<count;i++){
              if(!pinned[i]||!pinPos[i])continue;
              pos[i*3]=pinPos[i].x;pos[i*3+1]=pinPos[i].y;pos[i*3+2]=pinPos[i].z;
              prev[i*3]=pinPos[i].x;prev[i*3+1]=pinPos[i].y;prev[i*3+2]=pinPos[i].z;
            }
          }
          if(spheres){
            for(i=0;i<count;i++){
              if(pinned[i])continue;
              for(var si=0;si<spheres.length;si++){
                var sph=spheres[si];
                var ddx=pos[i*3]-sph.c.x,ddy=pos[i*3+1]-sph.c.y,ddz=pos[i*3+2]-sph.c.z;
                var dd=Math.hypot(ddx,ddy,ddz);
                if(dd<sph.r&&dd>0.0001){
                  var push=(sph.r-dd)/dd;
                  pos[i*3]+=ddx*push;pos[i*3+1]+=ddy*push;pos[i*3+2]+=ddz*push;
                }
              }
            }
          }
          if(useGround){
            for(i=0;i<count;i++){
              if(pinned[i])continue;
              var gy=groundAt(pos[i*3],pos[i*3+2])+0.045;
              if(pos[i*3+1]<gy)pos[i*3+1]=gy;
            }
          }
        }
      }
      this.sync();
    }};
}
var _windOut=new THREE.Vector3(),_capeWind=new THREE.Vector3();
var _capePinPos={},_capeSpheres=[
  {c:new THREE.Vector3(),r:0.35},
  {c:new THREE.Vector3(),r:0.21},
  {c:new THREE.Vector3(),r:0.27}
];
function windNow(t){
  var gust=0.65+0.5*Math.sin(t*0.37)+0.3*Math.sin(t*1.13+2);
  return _windOut.set(2.5*gust,0.25*Math.sin(t*0.8),1.15*gust);
}
/* player's cape */
var texCape=canvasTex(256,384,function(g,w,h){
  g.fillStyle='#53231d';g.fillRect(0,0,w,h);
  for(var y=0;y<h;y+=4){g.fillStyle='rgba(30,8,5,.22)';g.fillRect(0,y,w,1);}
  for(var x=0;x<w;x+=4){g.fillStyle='rgba(255,190,150,.07)';g.fillRect(x,0,1,h);}
  g.strokeStyle='#c9973f';g.lineWidth=7;g.strokeRect(12,12,w-24,h-24);
  g.strokeStyle='rgba(243,233,210,.75)';g.lineWidth=2;g.strokeRect(25,25,w-50,h-50);
  g.fillStyle='#c9973f';g.beginPath();g.arc(w/2,h*0.34,27,0,7);g.fill();
  g.fillStyle='#53231d';g.beginPath();g.arc(w/2,h*0.34,18,0,7);g.fill();
  speckle(g,w,h,900,['rgba(30,8,5,1)','rgba(255,205,170,1)'],1,3);
});
texCape.wrapS=texCape.wrapT=THREE.ClampToEdgeWrapping;
var capeMat=std({map:texCape,roughness:0.9,side:THREE.DoubleSide});
capeMat.normalMap=normalCloth;capeMat.normalScale=new THREE.Vector2(0.5,0.5);
var capeCloth=makeCloth(9,10,0.064,capeMat,function(c,r){return r===0;});
capeCloth.seed(function(c,r){
  return{x:(c-4)*0.064*(0.68+r*0.045),y:heightAt(0,58)+1.6-r*0.064,z:58+0.21+r*0.016};
});
/* town + homestead flags */
var texFlag=canvasTex(256,160,function(g,w,h){
  g.fillStyle='#7e2a20';g.fillRect(0,0,w,h);
  g.fillStyle='#a83c2a';g.fillRect(0,0,w,h*0.34);
  g.fillStyle='#d9a441';g.fillRect(0,h*0.62,w,9);
  g.fillStyle='#f3e9d2';
  g.beginPath();g.arc(w*0.34,h*0.42,26,0,7);g.fill();
  g.fillStyle='#7e2a20';
  g.beginPath();g.arc(w*0.34,h*0.42,17,0,7);g.fill();
  g.fillStyle='#f3e9d2';
  g.beginPath();g.arc(w*0.34,h*0.42,8,0,7);g.fill();
  speckle(g,w,h,500,['rgba(40,14,8,1)','rgba(255,220,180,1)'],1,3);
});
texFlag.wrapS=texFlag.wrapT=THREE.ClampToEdgeWrapping;
var flagMat=std({map:texFlag,roughness:0.85,side:THREE.DoubleSide});
flagMat.normalMap=normalCloth;flagMat.normalScale=new THREE.Vector2(0.45,0.45);
var flags=[];
function makeFlag(x,z,poleH){
  var gy=heightAt(x,z);
  var pole=cyl(0.045,0.06,poleH,MAT.woodDark,x,gy+poleH/2,z,9);
  scene.add(pole);
  var finial=new THREE.Mesh(new THREE.SphereGeometry(0.085,12,10),MAT.brass);
  finial.position.set(x,gy+poleH+0.06,z);finial.castShadow=true;scene.add(finial);
  colliders.push({x:x,z:z,r:0.26});
  var cloth=makeCloth(14,8,0.092,flagMat,function(c){return c===0;});
  var topY=gy+poleH-0.18;
  cloth.seed(function(c,r){
    return{x:x+0.05+c*0.092,y:topY-r*0.092,z:z+Math.sin(c*0.7)*0.02};
  });
  flags.push({cloth:cloth,x:x,z:z,topY:topY});
}
makeFlag(-40.8,-8.6,5.4);
makeFlag(92.5,-49.5,4.8);
makeFlag(riverX(0)-18.6,-3.4,4.6);
function updateCloths(dt){
  var wind=windNow(elapsed);
  /* cape pins follow the shoulders (zero per-frame allocations) */
  var sinF=Math.sin(P.facing),cosF=Math.cos(P.facing);
  var bobY=player.body.position.y;
  var rideY=riding?riderLift:0;
  for(var c=0;c<capeCloth.cols;c++){
    var lx=(c-4)*0.0435;
    var pp=_capePinPos[c]||(_capePinPos[c]={x:0,y:0,z:0});
    pp.x=P.pos.x+lx*cosF-0.19*sinF;
    pp.y=P.pos.y+(riding?riderLift+1.6:1.6)+bobY-Math.abs(c-4)*0.006;
    pp.z=P.pos.z-lx*sinF-0.19*cosF;
  }
  _capeWind.copy(wind);
  _capeWind.x-=P.vel.x*2.6;_capeWind.z-=P.vel.z*2.6;
  _capeWind.y+=Math.max(0,-P.vy)*0.55;
  _capeSpheres[0].c.set(P.pos.x,P.pos.y+1.18+rideY,P.pos.z);
  _capeSpheres[1].c.set(P.pos.x,P.pos.y+1.82+rideY,P.pos.z);
  _capeSpheres[2].c.set(P.pos.x,P.pos.y+0.58+rideY,P.pos.z);
  capeCloth.step(dt,_capeWind,_capePinPos,_capeSpheres,true);
  var cx=camera.position.x,cz=camera.position.z;
  for(var fi=0;fi<flags.length;fi++){
    var f=flags[fi];
    var dx=f.x-cx,dz=f.z-cz;
    if(dx*dx+dz*dz>7225)continue; /* skip distant flag physics (>85 m) */
    if(!f.fp){
      f.fp={};
      for(var r=0;r<f.cloth.rows;r++)
        f.fp[r*f.cloth.cols]={x:f.x+0.05,y:f.topY-r*0.092,z:f.z};
    }
    f.cloth.step(dt,wind,f.fp,null,false);
  }
}



/* ---------- living world: falling leaves, pollen, tire smoke ----------
   All pooled/instanced and centred on the player, so density reads
   high everywhere at RTX-3050-friendly cost (a few hundred sprites
   and two Points clouds, no per-frame allocation). */
var leafPool=(function(){
  var N=IS_DESKTOP?180:48;
  var geo=new THREE.PlaneGeometry(0.14,0.09);
  var mat=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,
    transparent:true,opacity:0.72});
  var im=new THREE.InstancedMesh(geo,mat,N);
  im.frustumCulled=false;im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  var items=[],col=new THREE.Color();
  for(var i=0;i<N;i++){
    items.push({x:rr(-40,40),y:rr(0,9),z:rr(-40,40),ph:rr(0,9),
      fall:rr(0.35,0.8),spin:rr(1.5,4)});
    col.setHSL(rr(0.10,0.28),rr(0.38,0.62),rr(0.32,0.48));
    im.setColorAt(i,col);
  }
  scene.add(im);
  return{im:im,items:items,dummy:new THREE.Object3D()};
})();
var pollenPool=(function(){
  var N=IS_DESKTOP?180:0;
  var pos=new Float32Array(Math.max(1,N)*3),items=[];
  for(var i=0;i<N;i++)items.push({x:rr(-34,34),y:rr(0.3,5.5),z:rr(-34,34),ph:rr(0,9)});
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  var pts=new THREE.Points(geo,new THREE.PointsMaterial({map:texPuff,
    color:0xffe9b8,size:0.12,transparent:true,opacity:0.22,depthWrite:false}));
  pts.visible=N>0;
  pts.frustumCulled=false;scene.add(pts);
  return{pts:pts,items:items,pos:pos};
})();
/* volumetric-looking tire smoke: soft sprites that spawn at the
   rear contact patches, roll (material rotation), grow and fade */
var tireSmoke=(function(){
  var pool=[];
  for(var i=0;i<70;i++){
    var m=new THREE.SpriteMaterial({map:texPuff,color:0xd8d4cc,
      transparent:true,opacity:0,depthWrite:false});
    var s=new THREE.Sprite(m);s.visible=false;scene.add(s);
    pool.push({s:s,life:0,vx:0,vy:0,vz:0,rot:0,grow:1});
  }
  return{pool:pool,next:0,acc:0,active:0};
})();
function spawnTireSmoke(x,y,z,vx,vz,strength){
  var p=tireSmoke.pool[tireSmoke.next];
  tireSmoke.next=(tireSmoke.next+1)%tireSmoke.pool.length;
  if(p.life<=0)tireSmoke.active++;
  p.life=1;p.s.visible=true;
  p.s.position.set(x+rr(-0.2,0.2),y+rr(0,0.15),z+rr(-0.2,0.2));
  p.vx=vx*0.25+rr(-0.5,0.5);p.vz=vz*0.25+rr(-0.5,0.5);p.vy=rr(0.7,1.6);
  p.rot=rr(-2.4,2.4);p.grow=rr(2.2,3.6)*strength;
  p.s.scale.set(0.7,0.55,1);
  p.s.material.rotation=rr(0,6.28);
  p.s.material.opacity=0.34*strength;
}
function updateLivingWorld(dt,t){
  var dayVis=dayFactor>0.12;
  /* falling leaves swirl down around the player — skip completely at night
     and cache ground height per respawn instead of 180 groundAt() calls/frame */
  var lp=leafPool;
  lp.im.visible=dayVis;
  if(dayVis){
    var px=P.pos.x,pz=P.pos.z,py=P.pos.y;
    for(var i=0;i<lp.items.length;i++){
      var L=lp.items[i];
      L.y-=L.fall*dt;
      L.x+=Math.sin(t*1.7+L.ph)*dt*1.1+dt*0.55;
      L.z+=Math.cos(t*1.3+L.ph)*dt*0.9;
      if(L.gy===undefined||L.y<0||Math.abs(L.x)>46||Math.abs(L.z)>46){
        L.x=rr(-42,42);L.z=rr(-42,42);L.y=rr(5,10);
        L.gy=groundAt(px+L.x,pz+L.z)+0.25;
      }
      var lpy=L.gy+L.y;
      if(lpy<py-6)lpy=py+L.y*0.5;
      lp.dummy.position.set(px+L.x,lpy,pz+L.z);
      lp.dummy.rotation.set(t*L.spin+L.ph,L.ph+t*0.7,t*L.spin*0.6);
      lp.dummy.updateMatrix();
      lp.im.setMatrixAt(i,lp.dummy.matrix);
    }
    lp.im.instanceMatrix.needsUpdate=true;
  }
  /* pollen / dust motes drifting in the light */
  var pp=pollenPool;
  if(pp.items.length){
    pp.pts.visible=dayVis;
    if(dayVis){
      var ppx=P.pos.x,ppy=P.pos.y,ppz=P.pos.z;
      for(var j=0;j<pp.items.length;j++){
        var M=pp.items[j];
        M.x+=dt*(0.4+Math.sin(t*0.6+M.ph)*0.35);
        M.y+=Math.sin(t*0.9+M.ph*2)*dt*0.22;
        if(M.x>36)M.x=-36;
        pp.pos[j*3]=ppx+M.x;
        pp.pos[j*3+1]=ppy+M.y;
        pp.pos[j*3+2]=ppz+M.z;
      }
      pp.pts.geometry.attributes.position.needsUpdate=true;
      pp.pts.material.opacity=0.22*dayFactor;
    }
  }
  /* tire smoke lifecycle (zero work when idle, no closure allocation) */
  if(tireSmoke.active>0){
    var aliveS=0,dragY=Math.pow(0.4,dt),dragXZ=Math.pow(0.5,dt);
    var spPool=tireSmoke.pool;
    for(var si=0;si<spPool.length;si++){
      var p=spPool[si];
      if(p.life<=0)continue;
      p.life-=dt*0.85;
      if(p.life<=0){p.s.visible=false;p.s.material.opacity=0;continue;}
      aliveS++;
      p.s.position.x+=p.vx*dt;p.s.position.y+=p.vy*dt;p.s.position.z+=p.vz*dt;
      p.vy*=dragY;p.vx*=dragXZ;p.vz*=dragXZ;
      var sc=p.s.scale.x+p.grow*dt;
      p.s.scale.set(sc,sc*0.72,1);
      p.s.material.rotation+=p.rot*dt;
      p.s.material.opacity=0.34*Math.min(1,p.life*1.6)*Math.min(1,(1-p.life)*6+0.25);
    }
    tireSmoke.active=aliveS;
  }
  /* emit from rear wheels while drifting / burning out */
  if(driving&&typeof carDyn!=='undefined'){
    var slip=carDyn.slip||0;
    var burnout=Math.abs(carState.speed)>2&&Math.abs(carState.steer)>0.55
      &&P.speedNow>7;
    if((carDyn.drift||burnout)&&P.grounded){
      tireSmoke.acc+=dt*(14+slip*7);
      var sinF=Math.sin(P.facing),cosF=Math.cos(P.facing);
      var str=clamp(0.55+slip*0.14,0.55,1.25);
      while(tireSmoke.acc>1){
        tireSmoke.acc-=1;
        spawnTireSmoke(
          P.pos.x-sinF*1.55-cosF*0.82,P.pos.y+0.22,
          P.pos.z-cosF*1.55+sinF*0.82,
          P.vel.x,P.vel.z,str);
        spawnTireSmoke(
          P.pos.x-sinF*1.55+cosF*0.82,P.pos.y+0.22,
          P.pos.z-cosF*1.55-sinF*0.82,
          P.vel.x,P.vel.z,str);
      }
    }
  }
}
