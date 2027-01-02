/* AETHERIA — Twin Worlds · assets/js/valley.js — surreal valley.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- surreal valley: world tree, waterfall, meadows, herd, aurora ---------- */
var surrealUpdaters=[];
var riding=false;
function glowSprite(color,scale,opacity){
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:color,
    transparent:true,opacity:opacity,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  sp.scale.set(scale,scale,1);return sp;
}
/* the ancient World Tree */
(function worldTree(){
  var x=-30,z=30,gy=heightAt(x,z);
  var g=new THREE.Group();g.position.set(x,gy,z);scene.add(g);
  var trunk=new THREE.Mesh(new THREE.CylinderGeometry(1.05,2.35,11.5,13,6),MAT.trunk);
  var tp=trunk.geometry.attributes.position;
  for(var vi=0;vi<tp.count;vi++){
    var vy=tp.getY(vi);
    tp.setX(vi,tp.getX(vi)+Math.sin(vy*0.42)*0.55);
    tp.setZ(vi,tp.getZ(vi)+Math.cos(vy*0.3)*0.35);
  }
  trunk.geometry.computeVertexNormals();
  trunk.position.y=5.4;trunk.castShadow=true;trunk.receiveShadow=true;g.add(trunk);
  for(var ri=0;ri<8;ri++){
    var ra=ri/8*Math.PI*2+0.4;
    var root=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.5,4.6,8),MAT.trunk);
    root.position.set(Math.cos(ra)*2.1,0.55,Math.sin(ra)*2.1);
    root.rotation.z=Math.cos(ra)*1.15;root.rotation.x=-Math.sin(ra)*1.15;
    root.castShadow=true;g.add(root);
  }
  var canopy=new THREE.Group();canopy.position.y=11.2;g.add(canopy);
  for(var bi=0;bi<9;bi++){
    var ba=bi/9*Math.PI*2;
    var branch=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.34,6.4,8),MAT.trunk);
    branch.position.set(Math.cos(ba)*2.6,0.9,Math.sin(ba)*2.6);
    branch.rotation.z=Math.cos(ba)*1.05;branch.rotation.x=-Math.sin(ba)*1.05;
    branch.castShadow=true;canopy.add(branch);
  }
  var leafMats=[MAT.leaf,MAT.leaf,
    std({map:texLeaves,color:0xffd9e4,roughness:0.92,flatShading:true})];
  var glows=[];
  for(var ci=0;ci<30;ci++){
    var th=rr(0,6.28),ph=Math.acos(rr(-0.55,1)),cr=rr(1.2,6.4);
    var cl=new THREE.Mesh(new THREE.IcosahedronGeometry(rr(1.5,2.9),0),
      leafMats[ci%5===4?2:ci%2]);
    cl.position.set(Math.sin(ph)*Math.cos(th)*cr,Math.cos(ph)*cr*0.52+1.6,
      Math.sin(ph)*Math.sin(th)*cr);
    cl.scale.y=0.72;cl.rotation.set(rr(0,3),rr(0,3),0);
    cl.castShadow=true;canopy.add(cl);
    if(ci%3===0){
      var orb=new THREE.Mesh(new THREE.SphereGeometry(0.13,12,10),
        std({color:0x6b4c1c,emissive:0xffb84e,emissiveIntensity:1.6,roughness:0.4}));
      orb.position.set(cl.position.x*1.02,cl.position.y-rr(1.1,2.1),cl.position.z*1.02);
      canopy.add(orb);
      var gl=glowSprite(0xffc46b,1.7,0.4);gl.position.copy(orb.position);
      canopy.add(gl);glows.push(gl);
      var rope=cyl(0.012,0.012,1.1,MAT.woodDark,orb.position.x,orb.position.y+0.62,orb.position.z,5);
      canopy.add(rope);
    }
  }
  /* swing */
  var swing=new THREE.Group();swing.position.set(3.4,9.6,1.2);g.add(swing);
  [-0.32,0.32].forEach(function(off){
    swing.add(cyl(0.016,0.016,4.4,MAT.woodDark,off,-2.2,0,5));
  });
  swing.add(box(0.95,0.07,0.34,MAT.wood,0,-4.45,0));
  /* god-ray shafts */
  var shaftMat=new THREE.MeshBasicMaterial({color:0xffe9b0,transparent:true,
    opacity:0.055,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
  for(var si=0;si<5;si++){
    var shaft=new THREE.Mesh(new THREE.ConeGeometry(rr(1.4,2.4),13,10,1,true),shaftMat);
    shaft.position.set(rr(-4,4),6.4,rr(-4,4));shaft.rotation.z=0.32;
    g.add(shaft);
  }
  colliders.push({x:x,z:z,r:2.5});
  surrealUpdaters.push(function(dt,t){
    canopy.rotation.y=Math.sin(t*0.11)*0.02;
    canopy.position.y=11.2+Math.sin(t*0.5)*0.07;
    swing.rotation.x=Math.sin(t*0.85)*0.17;
    glows.forEach(function(gl,i){
      gl.material.opacity=(0.22+0.55*(1-dayFactor))*(0.8+Math.sin(t*2.2+i*1.7)*0.2);
    });
    shaftMat.opacity=0.06*dayFactor;
  });
})();
/* waterfall + rainbow on the east cliffs */
(function waterfall(){
  var cx=69,cz=14,baseY=heightAt(63,cz);
  var rockList=[];
  for(var i=0;i<26;i++){
    var fy=i/26,ang=rr(-0.9,0.9);
    var rx=cx+rr(-1.5,3.5)+fy*3,rz=cz+Math.sin(ang)*rr(2,7.5);
    var rs=rr(1.8,4.2);
    rockList.push({p:new THREE.Vector3(rx,baseY+fy*12.5+rr(-0.6,0.6),rz),
      ry:rr(0,6.28),rx:rr(-0.4,0.4),
      s:new THREE.Vector3(rs,rs*rr(0.8,1.25),rs),
      c:tmpCol.setHSL(0.07,rr(0.08,0.2),rr(0.4,0.6)).clone()});
    if(fy<0.45)colliders.push({x:rx,z:rz,r:rs*0.72});
  }
  instanced(window.SCAN_ROCK.lod1,MAT.scanRock,rockList,true,{maxDist:300});
  colliders.push({x:cx+2,z:cz,r:4.6});
  var fallTex=canvasTex(128,256,function(g,w,h){
    g.clearRect(0,0,w,h);
    var bg=g.createLinearGradient(0,0,w,0);
    bg.addColorStop(0,'rgba(190,228,248,0.0)');
    bg.addColorStop(0.18,'rgba(205,238,255,0.42)');
    bg.addColorStop(0.5,'rgba(232,248,255,0.58)');
    bg.addColorStop(0.82,'rgba(205,238,255,0.42)');
    bg.addColorStop(1,'rgba(190,228,248,0.0)');
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    for(var i=0;i<150;i++){
      g.strokeStyle='rgba(245,252,255,'+rr(0.32,0.88)+')';
      g.lineWidth=rr(0.9,2.8);
      var x=rr(w*0.08,w*0.92),y=rnd()*h;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+rr(-2,2),y+rr(32,96));g.stroke();
    }
  },1,2);
  fallTex.wrapS=THREE.ClampToEdgeWrapping;
  fallTex.wrapT=THREE.RepeatWrapping;
  var fallAlpha=canvasTex(64,128,function(g,w,h){
    var gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'#000000');
    gr.addColorStop(0.12,'#ffffff');
    gr.addColorStop(0.84,'#ffffff');
    gr.addColorStop(1,'#000000');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
  },1,1);
  fallAlpha.wrapS=fallAlpha.wrapT=THREE.ClampToEdgeWrapping;
  var fallMat=new THREE.MeshBasicMaterial({map:fallTex,alphaMap:fallAlpha,transparent:true,opacity:0.86,
    depthWrite:false,side:THREE.DoubleSide});
  var falls=new THREE.Mesh(new THREE.PlaneGeometry(3.8,12.6,1,8),fallMat);
  falls.position.set(cx-2.6,baseY+6.1,cz);falls.rotation.y=-Math.PI/2-0.12;
  scene.add(falls);
  var falls2=new THREE.Mesh(new THREE.PlaneGeometry(2.3,12.2),fallMat.clone());
  falls2.material.opacity=0.58;
  falls2.position.set(cx-3.15,baseY+5.9,cz+0.4);falls2.rotation.y=-Math.PI/2+0.2;
  scene.add(falls2);
  /* pool surface draped on the basin: the old flat disc sliced
     through the bank slope as a blue ellipse floating on land */
  var poolGeo=new THREE.PlaneGeometry(11.4,11.4,26,26);
  poolGeo.rotateX(-Math.PI/2);
  var poolY=heightAt(cx-6.4,cz)+0.3,pp=poolGeo.attributes.position;
  for(var pvi=0;pvi<pp.count;pvi++){
    var pvx=cx-6.4+pp.getX(pvi),pvz=cz+pp.getZ(pvi);
    pp.setY(pvi,Math.max(poolY,heightAt(pvx,pvz)+0.045)-poolY);
  }
  poolGeo.computeVertexNormals();
  var poolAlpha=canvasTex(128,128,function(g,w,h){
    var gr=g.createRadialGradient(64,64,8,64,64,63);
    gr.addColorStop(0,'#ffffff');gr.addColorStop(0.78,'#ffffff');
    gr.addColorStop(1,'#000000');g.fillStyle=gr;g.fillRect(0,0,w,h);
  },1,1);
  poolAlpha.wrapS=poolAlpha.wrapT=THREE.ClampToEdgeWrapping;
  var pool=new THREE.Mesh(poolGeo,
    std({color:0x2e8b96,transparent:true,opacity:0.86,roughness:0.08,
      alphaMap:poolAlpha,depthWrite:false}));
  pool.material.envMapIntensity=1.6;
  pool.position.set(cx-6.4,poolY,cz);pool.renderOrder=2;
  pool.receiveShadow=true;scene.add(pool);
  if(window.__registerSmallWater)window.__registerSmallWater(cx-6.4,poolY+0.03,cz,5.5,'pool');
  var mists=[];
  for(var mi=0;mi<9;mi++){
    var ms=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xeaf6ff,
      transparent:true,opacity:0.3,depthWrite:false}));
    ms.position.set(cx-4.4+rr(-1.6,1.6),baseY+rr(0.5,2.2),cz+rr(-2.4,2.4));
    var msc=rr(3.4,6.4);ms.scale.set(msc,msc*0.55,1);
    scene.add(ms);mists.push(ms);
  }
  /* Soft continuous spectral rainbow arch (replaces harsh 6-ring torus hoops) */
  var rInner=6.4,rOuter=9.6;
  var rbMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,
    uniforms:{uOpacity:{value:0.18},uInner:{value:rInner},uOuter:{value:rOuter}},
    vertexShader:'varying vec2 vLP;void main(){vLP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:[
      'varying vec2 vLP;',
      'uniform float uOpacity,uInner,uOuter;',
      'vec3 spec(float t){',
      '  vec3 c=mix(vec3(0.52,0.34,0.92),vec3(0.22,0.58,1.00),smoothstep(0.00,0.22,t));',
      '  c=mix(c,vec3(0.28,0.88,0.68),smoothstep(0.22,0.40,t));',
      '  c=mix(c,vec3(0.95,0.92,0.36),smoothstep(0.40,0.58,t));',
      '  c=mix(c,vec3(1.00,0.62,0.24),smoothstep(0.58,0.78,t));',
      '  c=mix(c,vec3(0.98,0.32,0.28),smoothstep(0.78,1.00,t));',
      '  return c;}',
      'void main(){',
      '  float r=length(vLP);',
      '  float t=clamp((r-uInner)/(uOuter-uInner),0.0,1.0);',
      '  float band=smoothstep(0.0,0.22,t)*(1.0-smoothstep(0.78,1.0,t));',
      '  float footFade=smoothstep(0.02,0.34,clamp(vLP.y/max(r,0.001),0.0,1.0));',
      '  float a=band*footFade*uOpacity;',
      '  if(a<0.004)discard;',
      '  gl_FragColor=vec4(spec(t),a);}'
    ].join('\n')
  });
  var rainbow=new THREE.Mesh(new THREE.RingGeometry(rInner,rOuter,72,1,0,Math.PI),rbMat);
  rainbow.position.set(cx-8.4,baseY+0.6,cz);
  rainbow.rotation.y=Math.PI/2;
  rainbow.renderOrder=3;
  scene.add(rainbow);
  surrealUpdaters.push(function(dt,t){
    /* +offset.y shifts UV sampling upward so water streaks visibly pour DOWN into the pool */
    fallTex.offset.y+=dt*1.85;
    mists.forEach(function(ms,i){
      ms.position.y+=Math.sin(t*0.9+i*2.1)*dt*0.35;
      ms.material.opacity=0.2+0.14*Math.sin(t*1.3+i)+0.08*dayFactor;
    });
    var wBoost=(typeof weatherState!=='undefined'&&(weatherState.active==='rain'||weatherState.active==='storm'))?1.35:1.0;
    rbMat.uniforms.uOpacity.value=clamp(0.16*dayFactor*wBoost,0,0.24);
  });
})();
/* standing stones + floating crystal */
(function standingStones(){
  var cx=26,cz=88,gy=heightAt(cx,cz);
  for(var i=0;i<7;i++){
    var a=i/7*Math.PI*2,sx=cx+Math.cos(a)*6.2,sz=cz+Math.sin(a)*6.2;
    var stone=new THREE.Mesh(window.SCAN_ROCK.lod1,MAT.scanRock);
    stone.scale.set(rr(0.8,1.1),rr(1.9,2.7),rr(0.55,0.8));
    stone.position.set(sx,heightAt(sx,sz)+1.5,sz);
    stone.rotation.set(rr(-0.1,0.1),-a,rr(-0.12,0.12));
    stone.castShadow=true;stone.receiveShadow=true;scene.add(stone);
    var rune=new THREE.Mesh(new THREE.PlaneGeometry(0.3,0.85),
      new THREE.MeshBasicMaterial({color:0x7fe8e0,transparent:true,opacity:0.75,
        blending:THREE.AdditiveBlending,depthWrite:false}));
    rune.position.set(cx+Math.cos(a)*5.35,heightAt(sx,sz)+1.7,cz+Math.sin(a)*5.35);
    rune.rotation.y=-a-Math.PI/2;scene.add(rune);
    colliders.push({x:sx,z:sz,r:0.95});
  }
  var crystal=new THREE.Mesh(new THREE.OctahedronGeometry(0.62,0),
    std({color:0x9fe8e0,emissive:0x2e9a94,emissiveIntensity:1.5,roughness:0.15,flatShading:true}));
  crystal.scale.y=1.7;crystal.position.set(cx,gy+2.1,cz);
  crystal.castShadow=true;scene.add(crystal);
  var cGlow=glowSprite(0x7fe8e0,4.6,0.42);
  cGlow.position.copy(crystal.position);scene.add(cGlow);
  surrealUpdaters.push(function(dt,t){
    crystal.rotation.y=t*0.55;
    crystal.position.y=gy+2.1+Math.sin(t*1.15)*0.24;
    cGlow.position.y=crystal.position.y;
    cGlow.material.opacity=0.3+0.22*Math.sin(t*2.3)+0.25*(1-dayFactor);
  });
})();
/* lavender + wheat meadows, reeds, lily pads */
(function meadows(){
  function field(centers,count,geo,mat,yOff,hMin,hMax){
    var list=[],tries=0;
    while(list.length<count&&tries++<count*7){
      var c=centers[Math.floor(rnd()*centers.length)];
      var x=c[0]+(rnd()+rnd()-1)*c[2],z=c[1]+(rnd()+rnd()-1)*c[2];
      var h=heightAt(x,z);
      if(h<0.45||h>16||pathDist(x,z)<2||Math.abs(x-riverX(z))<9)continue;
      list.push({p:new THREE.Vector3(x,h+yOff,z),ry:rr(0,6.28),rz:rr(-0.13,0.13),
        s:new THREE.Vector3(rr(0.8,1.3),rr(hMin,hMax),rr(0.8,1.3)),
        c:tmpCol.setHSL(c[3]+rr(-0.02,0.02),c[3]>0.6?rr(0.2,0.3):rr(0.34,0.48),c[3]>0.6?rr(0.36,0.46):rr(0.28,0.4)).clone()});
    }
    instanced(geo,mat,list,false,{maxDist:190,cell:65});
  }
  /* low sage clumps with a hint of muted lavender — the old tall
     saturated-purple spikes read as a crystal field at spawn */
  var lavGeo=new THREE.IcosahedronGeometry(0.24,0);lavGeo.scale(1.15,0.55,1.15);lavGeo.translate(0,0.16,0);
  field([[-18,74,15,0.27],[20,36,13,0.27],[-60,50,14,0.75],[36,-40,12,0.27],[-8,96,13,0.75]],
    Math.round(520*QF),lavGeo,std({color:0xffffff,roughness:0.9,flatShading:true}),0,0.55,0.95);
  var wheatGeo=new THREE.ConeGeometry(0.09,1.25,6);wheatGeo.translate(0,0.75,0);
  field([[26,68,14,0.11],[-72,-4,15,0.1],[58,-54,13,0.11],[12,104,12,0.1]],
    Math.round(900*QF),wheatGeo,std({color:0xffffff,roughness:0.9,flatShading:true}),0,0.85,1.4);
  /* reeds + cattails along the river */
  var reedGeo=new THREE.CylinderGeometry(0.014,0.026,1.5,5);reedGeo.translate(0,0.75,0);
  var reeds=[],heads=[];
  for(var i=0;i<440;i++){
    var z=rr(-175,155),side=rnd()<0.5?-1:1;
    var x=riverX(z)+side*rr(6.4,9.6),h=heightAt(x,z);
    if(h<-0.5||h>2.6)continue;
    var sc=rr(0.75,1.45);
    reeds.push({p:new THREE.Vector3(x,h-0.08,z),ry:rr(0,6.28),rz:rr(-0.13,0.13),
      s:new THREE.Vector3(1,sc,1),
      c:tmpCol.setHSL(0.26+rnd()*0.05,rr(0.42,0.58),rr(0.3,0.46)).clone()});
    if(rnd()<0.42)heads.push({p:new THREE.Vector3(x,h+1.42*sc,z),
      s:new THREE.Vector3(1,1,1)});
  }
  instanced(reedGeo,std({color:0xffffff,roughness:0.92}),reeds,false,{maxDist:170,cell:65});
  var headGeo=new THREE.CapsuleGeometry(0.045,0.24,4,8);
  instanced(headGeo,std({color:0x5d3d22,roughness:0.95}),heads,false,{maxDist:170,cell:65});
  /* lily pads */
  var pads=[],blooms=[];
  for(var j=0;j<110;j++){
    var lz=rr(-150,140),lx=riverX(lz)+rr(-5.5,5.5);
    pads.push({p:new THREE.Vector3(lx,-0.15,lz),ry:rr(0,6.28),
      s:new THREE.Vector3(rr(0.5,1.15),1,rr(0.5,1.15)),
      c:tmpCol.setHSL(0.3,rr(0.42,0.58),rr(0.3,0.46)).clone()});
    if(rnd()<0.24)blooms.push({p:new THREE.Vector3(lx+0.15,-0.02,lz+0.1),
      s:new THREE.Vector3(1,0.75,1),
      c:new THREE.Color(rnd()<0.5?0xffa8c8:0xfff3d6)});
  }
  var padGeo=new THREE.CircleGeometry(0.42,11);padGeo.rotateX(-Math.PI/2);
  instanced(padGeo,std({color:0xffffff,roughness:0.65,side:THREE.DoubleSide}),pads,false,{maxDist:190,cell:65});
  instanced(new THREE.IcosahedronGeometry(0.11,0),
    std({color:0xffffff,roughness:0.55,emissive:0x332211}),blooms,false);
})();
/* lake shoreline: reeds, shore rocks, lily pads and a wooden
   dock from the lake trail. Shore points are found by scanning
   rays out of the lake centre for the waterline crossing, so
   dressing follows the noise-warped shoreline exactly. */
(function lakeShore(){
  if(typeof LAKE==='undefined')return;
  var reeds=[],heads=[],rocks=[],pads=[],blooms=[];
  for(var ai=0;ai<150;ai++){
    var ang=ai/150*Math.PI*2+rr(-0.02,0.02);
    var ca=Math.cos(ang),sa=Math.sin(ang),shoreR=0;
    for(var r=6;r<64;r+=0.8){
      if(heightAt(LAKE.x+ca*r,LAKE.z+sa*r)>-0.05){shoreR=r;break;}
    }
    if(!shoreR)continue;
    /* reed clumps in the shallows just off the beach */
    if(rnd()<0.72){
      var n=2+Math.floor(rnd()*4);
      for(var k=0;k<n;k++){
        var rr2=shoreR-rr(0.4,2.6),a2=ang+rr(-0.035,0.035);
        var x=LAKE.x+Math.cos(a2)*rr2,z=LAKE.z+Math.sin(a2)*rr2;
        var h=heightAt(x,z);if(h<-1.1||h>0.5)continue;
        var sc=rr(0.8,1.5);
        reeds.push({p:new THREE.Vector3(x,h-0.06,z),ry:rr(0,6.28),
          rz:rr(-0.12,0.12),s:new THREE.Vector3(1,sc,1),
          c:tmpCol.setHSL(0.26+rnd()*0.05,rr(0.42,0.58),rr(0.3,0.46)).clone()});
        if(rnd()<0.4)heads.push({p:new THREE.Vector3(x,h+1.42*sc,z),
          s:new THREE.Vector3(1,1,1)});
      }
    }
    /* boulders scattered along the beach ring */
    if(rnd()<0.4){
      var br=shoreR+rr(-0.6,2.2);
      var bx=LAKE.x+ca*br,bz=LAKE.z+sa*br,bh=heightAt(bx,bz);
      var bs=rr(0.35,1.25);
      rocks.push({p:new THREE.Vector3(bx,bh+bs*0.32,bz),ry:rr(0,6.28),
        rx:rr(-0.3,0.3),s:new THREE.Vector3(bs,bs*rr(0.62,0.9),bs),
        c:tmpCol.setHSL(0.08,rr(0.06,0.16),rr(0.42,0.6)).clone()});
    }
    /* lily pads drifting in the quiet water inside the reeds */
    if(rnd()<0.55){
      var pr=shoreR*rr(0.45,0.82);
      var px=LAKE.x+ca*pr,pz=LAKE.z+sa*pr;
      if(heightAt(px,pz)<-0.85){
        pads.push({p:new THREE.Vector3(px,-0.16,pz),ry:rr(0,6.28),
          s:new THREE.Vector3(rr(0.6,1.3),1,rr(0.6,1.3)),
          c:tmpCol.setHSL(0.3,rr(0.42,0.58),rr(0.3,0.46)).clone()});
        if(rnd()<0.3)blooms.push({p:new THREE.Vector3(px+0.16,-0.04,pz+0.1),
          s:new THREE.Vector3(1,0.75,1),
          c:new THREE.Color(rnd()<0.5?0xffa8c8:0xfff3d6)});
      }
    }
  }
  var reedGeo=new THREE.CylinderGeometry(0.014,0.026,1.5,5);
  reedGeo.translate(0,0.75,0);
  instanced(reedGeo,std({color:0xffffff,roughness:0.92}),reeds,false,
    {maxDist:190,cell:65});
  var headGeo=new THREE.CapsuleGeometry(0.045,0.24,4,8);
  instanced(headGeo,std({color:0x5d3d22,roughness:0.95}),heads,false,
    {maxDist:190,cell:65});
  instanced(window.SCAN_ROCK.lod1,MAT.scanRock,rocks,true,
    {maxDist:230,cell:65});
  var padGeo=new THREE.CircleGeometry(0.42,11);padGeo.rotateX(-Math.PI/2);
  var padMesh=instanced(padGeo,
    std({color:0xffffff,roughness:0.6,side:THREE.DoubleSide}),pads,false,
    {maxDist:190,cell:65});
  padMesh.traverse(function(o){o.renderOrder=3;});
  instanced(new THREE.IcosahedronGeometry(0.11,0),
    std({color:0xffffff,roughness:0.55,emissive:0x332211}),blooms,false);
  /* dock: planks on posts from the trail end out over the water.
     Deck heights match the groundAt() dock profile in core.js. */
  var ax=-36,az=102.5,bx2=-47.5,bz2=106.2;
  var dx=bx2-ax,dz=bz2-az,len=Math.hypot(dx,dz);
  var ux=dx/len,uz=dz/len,pxn=-uz,pzn=ux;
  var dock=new THREE.Group();scene.add(dock);
  var plankGeo=new THREE.BoxGeometry(2.3,0.09,0.62);
  for(var pi=0;pi<=17;pi++){
    var t=pi/17;
    var cx=ax+dx*t,cz=az+dz*t;
    var cy=lerp(2.0,0.62,t)-0.045;
    var plank=new THREE.Mesh(plankGeo,MAT.wood);
    plank.position.set(cx,cy,cz);
    plank.rotation.y=Math.atan2(ux,uz)+Math.PI/2+rr(-0.012,0.012);
    plank.castShadow=true;plank.receiveShadow=true;dock.add(plank);
  }
  [-1,1].forEach(function(side){
    var rail=cyl(0.035,0.035,len,MAT.woodDark,0,0,0,7);
    rail.position.set((ax+bx2)/2+pxn*side*1.08,
      (2.0+0.62)/2+0.02,(az+bz2)/2+pzn*side*1.08);
    rail.rotation.z=Math.PI/2;rail.rotation.y=-Math.atan2(uz,ux);
    rail.castShadow=true;dock.add(rail);
  });
  for(var qi=0;qi<=5;qi++){
    var qt=qi/5,qx=ax+dx*qt,qz=az+dz*qt,qy=lerp(2.0,0.62,qt);
    [-1,1].forEach(function(side){
      var post=cyl(0.07,0.085,qy+1.6,MAT.woodDark,
        qx+pxn*side*1.02,(qy-1.6)/2+0.1,qz+pzn*side*1.02,8);
      post.castShadow=true;dock.add(post);
    });
  }
  /* moored rowboat at the dock end */
  var boat=new THREE.Group();
  boat.position.set(bx2+pxn*1.9,-0.12,bz2+pzn*1.9);
  boat.rotation.y=Math.atan2(ux,uz)+0.4;scene.add(boat);window.__rowboat=boat;
  var hull=new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.34,3.4,10,1),
    MAT.wood);
  hull.rotation.x=Math.PI/2;hull.scale.set(1,1,0.55);
  hull.castShadow=true;boat.add(hull);
  var rimB=new THREE.Mesh(new THREE.TorusGeometry(0.6,0.05,7,18),MAT.woodDark);
  rimB.rotation.x=Math.PI/2;rimB.scale.set(1,2.7,1);rimB.position.y=0.16;
  boat.add(rimB);
  [-0.8,0.25].forEach(function(off){
    boat.add(box(1.05,0.06,0.34,MAT.wood,0,0.14,off));
  });
  surrealUpdaters.push(function(dt,t){
    boat.position.y=-0.12+Math.sin(t*0.9)*0.035;
    boat.rotation.z=Math.sin(t*0.7+1)*0.03;
    boat.rotation.x=Math.sin(t*0.55)*0.02;
  });
})();
/* mushrooms in the groves (crystals belong to the boss arena only) */
(function glowFlora(){
  var caps=[],stems=[];
  var groves=[[-30,30],[-118,64],[26,88],[-86,-96],[63,14]];
  for(var i=0;i<190;i++){
    var gv=groves[Math.floor(rnd()*groves.length)];
    var x=gv[0]+rr(-11,11),z=gv[1]+rr(-11,11),h=heightAt(x,z);
    if(h<0.3||pathDist(x,z)<1.8)continue;
    var sc=rr(0.6,1.7);
    stems.push({p:new THREE.Vector3(x,h+0.14*sc,z),s:new THREE.Vector3(sc,sc,sc)});
    caps.push({p:new THREE.Vector3(x,h+0.3*sc,z),ry:rr(0,6.28),
      s:new THREE.Vector3(sc,sc*0.75,sc),
      c:new THREE.Color([0xb85c38,0xd8c9a8,0x9a6a42,0xc47a4a][Math.floor(rnd()*4)])});
  }
  instanced(new THREE.CylinderGeometry(0.05,0.075,0.3,7),
    std({color:0xe8dcc4,roughness:0.9}),stems,false);
  instanced(new THREE.ConeGeometry(0.2,0.24,10),
    std({color:0xffffff,roughness:0.85}),caps,false);
})();
/* red-rock mesas on the horizon: irregular buttes with noise-
   warped walls and strata banding, not 8-sided pyramids */
(function mesas(){
  var mesaGeo=new THREE.CylinderGeometry(0.66,1.05,1,30,7);
  var mp=mesaGeo.attributes.position;
  var mcol=new Float32Array(mp.count*3);
  for(var vi=0;vi<mp.count;vi++){
    var mx=mp.getX(vi),mz=mp.getZ(vi),my=mp.getY(vi);
    var ang=Math.atan2(mz,mx);
    var warp=1+(fbm(Math.cos(ang)*1.8+4,Math.sin(ang)*1.8+my*2.2)-0.5)*0.62
      +(fbm(Math.cos(ang)*4.5+9,Math.sin(ang)*4.5-my*3)-0.5)*0.2;
    if(Math.abs(mx)+Math.abs(mz)>0.01){mp.setX(vi,mx*warp);mp.setZ(vi,mz*warp);}
    /* strata: alternating rock bands up the wall, pale cap */
    var band=0.93+0.13*(0.5+0.5*Math.sin(my*17+fbm(Math.cos(ang)*3,Math.sin(ang)*3)*7));
    var cap=my>0.46?1.18:1;
    mcol[vi*3]=band*cap;mcol[vi*3+1]=band*(0.92+my*0.1)*cap;
    mcol[vi*3+2]=band*0.86*cap;
  }
  mesaGeo.setAttribute('color',new THREE.BufferAttribute(mcol,3));
  mesaGeo.computeVertexNormals();
  var mesaMat=std({color:0xffffff,roughness:1,vertexColors:true});
  var list=[];
  /* distant buttes on the horizon: far, low and wide so they read
     as background geology, not a smooth pyramid beside spawn */
  var spots=[[-1230,-460,150,78],[-1340,265,165,66],[-1035,860,140,60],[1230,-660,160,84],
    [1375,175,150,69],[945,980,135,57],[-350,-1340,170,81],[485,-1290,150,69]];
  spots.forEach(function(sp){
    list.push({p:new THREE.Vector3(sp[0],sp[3]/2-16,sp[1]),ry:rr(0,6.28),
      s:new THREE.Vector3(sp[2],sp[3],sp[2]*rr(0.68,0.9)),
      c:tmpCol.setHSL(rr(0.03,0.07),rr(0.38,0.52),rr(0.34,0.46)).clone()});
  });
  instanced(mesaGeo,mesaMat,list,false);
})();
/* windmill at the homestead + market stalls + signposts + hay bales */
(function homesteadExtras(){
  var x=104,z=-48,gy=heightAt(x,z);
  var tower=new THREE.Mesh(new THREE.CylinderGeometry(0.85,1.5,7.6,10),MAT.stone);
  tower.position.set(x,gy+3.8,z);tower.castShadow=true;scene.add(tower);
  var cap=new THREE.Mesh(new THREE.ConeGeometry(1.35,1.5,10),MAT.roof);
  cap.position.set(x,gy+8.3,z);cap.castShadow=true;scene.add(cap);
  var blades=new THREE.Group();blades.position.set(x-1.15,gy+7.5,z);
  blades.rotation.y=-Math.PI/2;scene.add(blades);
  for(var i=0;i<4;i++){
    var blade=box(0.62,3.1,0.05,MAT.wood,0,1.85,0);
    var holder=new THREE.Group();holder.rotation.z=i*Math.PI/2+0.4;
    holder.add(blade);blades.add(holder);
  }
  var hub=new THREE.Mesh(new THREE.SphereGeometry(0.24,12,10),MAT.iron);
  blades.add(hub);
  colliders.push({x:x,z:z,r:1.8});
  surrealUpdaters.push(function(dt){blades.rotation.z+=dt*0.55;});
  /* market stalls in town */
  var stripeTex=canvasTex(256,128,function(g,w,h){
    for(var sx=0;sx<8;sx++){
      g.fillStyle=sx%2?'#a83c2a':'#f3e9d2';g.fillRect(sx*w/8,0,w/8,h);
    }
    speckle(g,w,h,400,['rgba(60,30,14,1)'],1,3);
  },1,1);
  stripeTex.wrapS=stripeTex.wrapT=THREE.ClampToEdgeWrapping;
  [[-38,-9.5,0.25],[-44.5,-13.5,1.15],[-33.5,-14.5,-0.85]].forEach(function(st){
    var sg=new THREE.Group();
    sg.position.set(st[0],heightAt(st[0],st[1]),st[1]);sg.rotation.y=st[2];
    sg.add(box(2.7,0.85,1.15,MAT.wood,0,0.55,0));
    [[-1.25,-0.5],[1.25,-0.5],[-1.25,0.5],[1.25,0.5]].forEach(function(pp){
      sg.add(cyl(0.045,0.055,2.5,MAT.woodDark,pp[0],1.25,pp[1],7));
    });
    var awn=box(3.1,0.06,1.8,std({map:stripeTex,roughness:0.9}),0,2.55,0.1);
    awn.rotation.x=0.24;sg.add(awn);
    for(var gi=0;gi<9;gi++){
      var good=new THREE.Mesh(new THREE.SphereGeometry(rr(0.11,0.17),10,8),
        std({color:[0xd96a3d,0xc23b2e,0xe8b13d,0x7fa84c][gi%4],roughness:0.55}));
      good.position.set(-1.05+gi*0.26,1.1,rr(-0.3,0.3));
      good.castShadow=true;sg.add(good);
    }
    scene.add(sg);
    colliders.push({x:st[0],z:st[1],r:1.65});
  });
  /* signposts */
  [[10.2,48,0.65],[-24,2,2.4],[riverX(0)-19,4.5,-1.2],[84,-30,0.9]].forEach(function(sp){
    var sy=heightAt(sp[0],sp[1]);
    scene.add(cyl(0.055,0.07,2.3,MAT.woodDark,sp[0],sy+1.15,sp[1],8));
    var board=box(1.35,0.26,0.05,MAT.wood,sp[0],sy+1.95,sp[1]);
    board.rotation.y=sp[2];scene.add(board);
    var board2=box(1.1,0.24,0.05,MAT.wood,sp[0],sy+1.6,sp[1]);
    board2.rotation.y=sp[2]+1.9;scene.add(board2);
    colliders.push({x:sp[0],z:sp[1],r:0.28});
  });
  /* hay bales */
  var hayMat=std({color:0xc7a44e,roughness:1});
  [[30,60],[36,74],[-64,8],[62,-44],[54,-64],[-16,88]].forEach(function(hb){
    var bale=cyl(0.85,0.85,1.25,hayMat,hb[0],heightAt(hb[0],hb[1])+0.85,hb[1],16);
    bale.rotation.z=Math.PI/2;bale.rotation.y=rr(0,3);
    scene.add(bale);colliders.push({x:hb[0],z:hb[1],r:1.0});
  });
})();
/* wild horse herd + rabbits */
var herd=[];
(function wildHerd(){
  var coats=[['#4a3220',0x170d06],['#8a5a34',0x2c1a0c],['#c8b096',0x6b543a],
    ['#33302e',0x0e0c0a],['#a06a42',0x3a2412]];
  coats.slice(0,3).forEach(function(cc,i){
    var h=buildLightHorse(cc[0],cc[1],{socks:i===2});
    var x=70+i*6.5,z=34+(i%3)*7;
    h.g.position.set(x,heightAt(x,z),z);
    if(i===2)h.g.scale.setScalar(0.6);
    h.g.userData.streamLive=true;h.g.userData.streamDist=IS_DESKTOP?105:70;
    scene.add(h.g);
    var col={x:x,z:z,r:1.0};colliders.push(col);
    herd.push({h:h,x:x,z:z,tx:x,tz:z,ry:rr(0,6.28),phase:rr(0,9),
      state:'graze',timer:rr(2,8),col:col,foal:i===2});
  });
  surrealUpdaters.push(function(dt,t){
    herd.forEach(function(m){
      m.timer-=dt;
      var pd=Math.hypot(m.x-P.pos.x,m.z-P.pos.z);
      if(pd<12&&m.state!=='flee'){
        m.state='flee';m.timer=3;
        var a=Math.atan2(m.x-P.pos.x,m.z-P.pos.z);
        m.tx=m.x+Math.sin(a)*42;m.tz=m.z+Math.cos(a)*42;
      }
      if(m.timer<=0){
        if(m.state==='graze'){m.state='walk';m.timer=rr(4,8);
          m.tx=clamp(m.x+rr(-30,30),52,118);m.tz=clamp(m.z+rr(-26,26),-6,72);}
        else{m.state='graze';m.timer=rr(4,10);}
      }
      var moving=0;
      if(m.state!=='graze'){
        var dx=m.tx-m.x,dz=m.tz-m.z,dist=Math.hypot(dx,dz);
        if(dist>1.4){
          var sp=m.state==='flee'?(m.foal?7.5:10.5):1.9;
          m.x+=dx/dist*sp*dt;m.z+=dz/dist*sp*dt;moving=sp;
          m.ry=angleLerp(m.ry,Math.atan2(dx,dz),dt*3.2);
        }else if(m.state==='flee'){m.state='graze';m.timer=rr(3,7);}
      }
      m.phase+=dt*(moving?moving*1.25:0);
      m.h.g.position.set(m.x,heightAt(m.x,m.z)+(moving>6?Math.abs(Math.sin(m.phase))*0.14:0),m.z);
      m.h.g.rotation.y=m.ry;
      m.col.x=m.x;m.col.z=m.z;
      m.h.neck.rotation.x=moving>6?-0.08:(moving?0.14:0.58+Math.sin(t*0.5+m.phase)*0.24);
      m.h.head.rotation.x=moving?-0.05:-0.3+Math.sin(t*0.5+m.phase+0.7)*0.14;
      m.h.tail.rotation.z=Math.sin(t*1.9+m.phase)*0.42;
      m.h.tail.rotation.x=moving>6?0.55:0.14;
      m.h.legs.forEach(function(l,li){
        var off=(li===0||li===3)?0:Math.PI;
        l.hip.rotation.x=moving?Math.sin(m.phase+off)*(moving>6?0.72:0.42):0;
        l.knee.rotation.x=moving?Math.max(0,Math.cos(m.phase+off))*(moving>6?0.95:0.55):0;
        l.fet.rotation.x=moving?Math.sin(m.phase+off+0.7)*0.4:0;
      });
      m.h.body.position.y=moving>6?Math.sin(m.phase*2)*0.05:Math.sin(t*1.4+m.phase)*0.012;
    });
  });
})();
(function rabbits(){
  var bunnies=[];
  for(var i=0;i<5;i++){
    var g=new THREE.Group();
    var fur=std({color:[0x9a8468,0xb59a7d,0x7d6a54][i%3],roughness:0.95});
    var bd=new THREE.Mesh(new THREE.SphereGeometry(0.17,13,10),fur);
    bd.scale.set(0.85,0.8,1.25);bd.position.y=0.16;bd.castShadow=IS_DESKTOP;g.add(bd);
    var hd=new THREE.Mesh(new THREE.SphereGeometry(0.11,12,10),fur);
    hd.position.set(0,0.27,0.19);hd.castShadow=IS_DESKTOP;g.add(hd);
    [-1,1].forEach(function(sd){
      var ear=new THREE.Mesh(new THREE.CapsuleGeometry(0.03,0.17,4,8),fur);
      ear.position.set(sd*0.05,0.47,0.15);ear.rotation.z=sd*-0.16;g.add(ear);
      var eye=new THREE.Mesh(new THREE.SphereGeometry(0.016,8,8),
        std({color:0x140d08,roughness:0.25}));
      eye.position.set(sd*0.075,0.3,0.26);g.add(eye);
    });
    var tailB=new THREE.Mesh(new THREE.SphereGeometry(0.06,10,8),
      std({color:0xf2ead9,roughness:0.95}));
    tailB.position.set(0,0.2,-0.22);g.add(tailB);
    var x=rr(-22,24),z=rr(38,78);
    scene.add(g);
    bunnies.push({g:g,x:x,z:z,ry:rr(0,6.28),timer:rr(0.5,3),hop:0,tx:x,tz:z});
  }
  surrealUpdaters.push(function(dt,t){
    bunnies.forEach(function(b){
      b.timer-=dt;
      var pd=Math.hypot(b.x-P.pos.x,b.z-P.pos.z);
      if(pd<6&&b.hop<=0){
        var a=Math.atan2(b.x-P.pos.x,b.z-P.pos.z);
        b.tx=b.x+Math.sin(a)*9;b.tz=b.z+Math.cos(a)*9;b.hop=1;
        b.ry=Math.atan2(b.tx-b.x,b.tz-b.z);
      }
      if(b.timer<=0&&b.hop<=0){
        b.timer=rr(1.2,4);
        b.tx=b.x+rr(-7,7);b.tz=b.z+rr(-7,7);b.hop=1;
        b.ry=Math.atan2(b.tx-b.x,b.tz-b.z);
      }
      var hopY=0;
      if(b.hop>0){
        var dx=b.tx-b.x,dz=b.tz-b.z,dist=Math.hypot(dx,dz);
        if(dist>0.25){
          b.x+=dx/dist*3.4*dt;b.z+=dz/dist*3.4*dt;
          hopY=Math.abs(Math.sin(t*11+b.x))*0.22;
        }else b.hop=0;
      }
      b.g.position.set(b.x,heightAt(b.x,b.z)+hopY,b.z);
      b.g.rotation.y=b.ry;
    });
  });
})();
/* drifting mist, pollen / fireflies, aurora */
(function atmosphere(){
  var mists=[];
  for(var i=0;i<16;i++){
    var ms=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xe8eef2,
      transparent:true,opacity:rr(0.07,0.16),depthWrite:false}));
    var mz=rr(-160,150);
    ms.position.set(riverX(mz)+rr(-26,26),rr(1.2,4.6),mz);
    ms.scale.set(rr(42,86),rr(7,14),1);
    ms.userData.v=rr(0.25,0.7);
    scene.add(ms);mists.push(ms);
  }
  var N=320,pGeo2=new THREE.BufferGeometry();
  var pPos2=new Float32Array(N*3),pBase=new Float32Array(N*3);
  for(var pi=0;pi<N;pi++){
    var px=rr(-120,120),pz=rr(-120,110);
    pBase[pi*3]=px;pBase[pi*3+1]=heightAt(px,pz)+rr(0.4,3.4);pBase[pi*3+2]=pz;
  }
  pGeo2.setAttribute('position',new THREE.BufferAttribute(pPos2,3));
  var pMat=new THREE.PointsMaterial({map:texPuff,color:0xffd98a,size:0.22,
    transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending});
  var motes=new THREE.Points(pGeo2,pMat);
  motes.frustumCulled=false;scene.add(motes);
  var auroraTex=canvasTex(512,128,function(g,w,h){
    g.clearRect(0,0,w,h);
    var gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'rgba(140,90,255,0)');
    gr.addColorStop(0.35,'rgba(90,255,190,.55)');
    gr.addColorStop(0.62,'rgba(70,220,255,.4)');
    gr.addColorStop(1,'rgba(70,255,170,0)');
    g.fillStyle=gr;
    for(var x=0;x<w;x+=4){
      var sway=Math.sin(x*0.02)*16+Math.sin(x*0.007+2)*22;
      g.globalAlpha=0.5+0.5*Math.sin(x*0.013+1);
      g.fillRect(x,18+sway,4,h-36);
    }
    g.globalAlpha=1;
  },3,1);
  var auroras=[];
  for(var ai=0;ai<3;ai++){
    var geo=new THREE.PlaneGeometry(1500,110,48,1);
    var gp=geo.attributes.position;
    for(var vi=0;vi<gp.count;vi++)
      gp.setY(vi,gp.getY(vi)+Math.sin(gp.getX(vi)*0.012+ai*2)*17);
    geo.computeVertexNormals();
    var am=new THREE.MeshBasicMaterial({map:auroraTex,transparent:true,opacity:0,
      depthWrite:false,side:THREE.DoubleSide,fog:false,
      blending:THREE.AdditiveBlending});
    var ribbon=new THREE.Mesh(geo,am);
    ribbon.position.set(rr(-60,60),205+ai*26,-430-ai*50);
    ribbon.rotation.x=0.32+ai*0.08;ribbon.rotation.z=rr(-0.05,0.05);
    scene.add(ribbon);auroras.push(ribbon);
  }
  var goldC=new THREE.Color(0xffd98a),fireC=new THREE.Color(0xa8ff9a);
  surrealUpdaters.push(function(dt,t){
    mists.forEach(function(ms){
      ms.position.x+=ms.userData.v*dt;
      if(ms.position.x>190)ms.position.x=-190;
      ms.material.opacity=(0.05+0.11*(1-dayFactor))*(0.75+Math.sin(t*0.21+ms.position.z)*0.25);
    });
    var nightK=Math.max(0,1-dayFactor*1.45);
    motes.visible=nightK>0.03;
    if(motes.visible){
      var arr=pGeo2.attributes.position.array;
      for(var k=0;k<N;k++){
        arr[k*3]=pBase[k*3]+Math.sin(t*0.32+k*1.7)*1.6;
        arr[k*3+1]=pBase[k*3+1]+Math.sin(t*0.85+k*2.3)*0.42;
        arr[k*3+2]=pBase[k*3+2]+Math.cos(t*0.27+k)*1.6;
      }
      pGeo2.attributes.position.needsUpdate=true;
      pMat.color.copy(goldC).lerp(fireC,1-dayFactor);
      pMat.opacity=nightK*0.65;
      pMat.size=0.18;
    }
    auroras.forEach(function(r,i){
      r.material.opacity=(1-dayFactor)*(0.5-i*0.11);
      r.rotation.z=Math.sin(t*0.05+i*2)*0.045;
      if(typeof P!=='undefined'){
        r.position.x=P.pos.x; /* aurora follows across the big world */
        r.position.z=P.pos.z-760-i*90;
      }
    });
    auroraTex.offset.x+=dt*0.008;
  });
})();



