/* AETHERIA — Twin Worlds · assets/js/twiggy.js
   Twiggy-EQUIVALENT procedural plant generator (honest label: this
   is NOT a Twiggy export — hyper-ish.com/apps/twiggy is a browser
   alpha with no API, so no GLB batch could be pulled from it here).
   It implements the same idea in-engine: seeded species growth
   rules (oak / beech / birch / willow / pine / spruce / shrub),
   recursive tapered branches, root flare, geometric leaf quads
   (no blob spheres), bark texture + vertex-colour foliage, and
   hierarchical vertex wind via patchLeafWind (vegetation.js) as
   the wind-bones equivalent. Biome scatter by moisture/elevation
   lives in models.js where these templates are instanced. */
function twigRng(seed){
  var a=seed>>>0||1;
  return function(){
    a|=0;a=a+0x6D2B79F5|0;
    var t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return((t^t>>>14)>>>0)/4294967296;
  };
}
var TWIG_SPECIES={
  oak:   {form:'broad',height:10.5,trunkR:0.34,spread:1.0,levels:4,
          bark:[0.42,0.33,0.24],leaf:[[0.28, 0.53, 0.18],[0.40, 0.70, 0.24],[0.65, 0.90, 0.35]]},
  beech: {form:'broad',height:11.5,trunkR:0.27,spread:0.82,levels:4,
          bark:[0.55,0.50,0.44],leaf:[[0.25, 0.56, 0.21],[0.38, 0.77, 0.29],[0.70, 0.98, 0.41]]},
  birch: {form:'broad',height:10.0,trunkR:0.19,spread:0.62,levels:4,
          bark:[0.82,0.80,0.74],leaf:[[0.53, 0.84, 0.32],[0.70, 0.95, 0.42],[0.96, 0.98, 0.55]]},
  willow:{form:'willow',height:8.5,trunkR:0.36,spread:1.15,levels:3,
          bark:[0.38,0.30,0.22],leaf:[[0.49, 0.81, 0.28],[0.67, 0.95, 0.38],[0.93, 0.98, 0.52]]},
  pine:  {form:'conifer',height:13.0,trunkR:0.30,spread:0.72,whorls:9,
          bark:[0.45,0.30,0.20],leaf:[[0.18, 0.42, 0.21],[0.26, 0.58, 0.29],[0.43, 0.72, 0.38]]},
  spruce:{form:'conifer',height:14.0,trunkR:0.26,spread:0.55,whorls:13,
          bark:[0.36,0.27,0.20],leaf:[[0.14, 0.35, 0.19],[0.21, 0.51, 0.27],[0.35, 0.65, 0.35]]},
  shrub: {form:'shrub',height:2.2,trunkR:0.07,spread:1.0,levels:3,
          bark:[0.40,0.32,0.24],leaf:[[0.32, 0.60, 0.23],[0.48, 0.80, 0.32],[0.75, 0.98, 0.43]]}
};
function makeTwiggyTree(species,seed){
  var P=TWIG_SPECIES[species]||TWIG_SPECIES.oak;
  var R=twigRng(seed||1234);
  function rr(a,b){return a+R()*(b-a);}
  var bark={pos:[],norm:[],col:[],uv:[]};
  var leaf={pos:[],norm:[],col:[],uv:[]};
  var V=function(x,y,z){return new THREE.Vector3(x,y,z);};
  function pushTri(buf,a,b,c,col,uvs){
    var n=new THREE.Vector3().subVectors(b,a)
      .cross(new THREE.Vector3().subVectors(c,a)).normalize();
    [a,b,c].forEach(function(p,i){
      buf.pos.push(p.x,p.y,p.z);buf.norm.push(n.x,n.y,n.z);
      buf.col.push(col[0],col[1],col[2]);
      buf.uv.push(uvs?uvs[i][0]:0,uvs?uvs[i][1]:0);
    });
  }
  /* tapered branch segment with bark colour variation + UVs */
  function segment(p0,p1,r0,r1){
    var dir=new THREE.Vector3().subVectors(p1,p0);
    var len=dir.length();if(len<0.01)return;
    dir.normalize();
    var ref=Math.abs(dir.y)>0.9?V(1,0,0):V(0,1,0);
    var u=new THREE.Vector3().crossVectors(dir,ref).normalize();
    var v=new THREE.Vector3().crossVectors(dir,u).normalize();
    var radial=r0>0.16?8:(r0>0.06?6:5);
    var shade=rr(0.82,1.08);
    var col=[P.bark[0]*shade,P.bark[1]*shade,P.bark[2]*shade];
    for(var i=0;i<radial;i++){
      var a0=i/radial*Math.PI*2,a1=(i+1)/radial*Math.PI*2;
      function ring(p,r,a){
        return p.clone()
          .addScaledVector(u,Math.cos(a)*r*(1+0.12*Math.sin(a*3+p.y*2)))
          .addScaledVector(v,Math.sin(a)*r);
      }
      var q0=ring(p0,r0,a0),q1=ring(p0,r0,a1),
          q2=ring(p1,r1,a1),q3=ring(p1,r1,a0);
      var v0=p0.y*0.35,v1=p1.y*0.35;
      pushTri(bark,q0,q1,q2,col,[[i/radial,v0],[(i+1)/radial,v0],[(i+1)/radial,v1]]);
      pushTri(bark,q0,q2,q3,col,[[i/radial,v0],[(i+1)/radial,v1],[i/radial,v1]]);
    }
  }
  /* one geometric leaf: bent diamond quad, colour by height/light */
  function leafQuad(c,size,elong){
    var th=R()*Math.PI*2,ph=Math.acos(rr(-1,1));
    var n=V(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th));
    var ref=Math.abs(n.y)>0.9?V(1,0,0):V(0,1,0);
    var u=new THREE.Vector3().crossVectors(n,ref).normalize();
    var v=new THREE.Vector3().crossVectors(n,u).normalize();
    var t=clamp(c.y/P.height,0,1);
    var base=t<0.55?P.leaf[0]:(t<0.82?P.leaf[1]:P.leaf[2]);
    var sh=rr(0.78,1.22);
    var col=[base[0]*sh,base[1]*sh,base[2]*sh];
    var L=size*(elong||1),W=size*0.55;
    var tip=c.clone().addScaledVector(v,L).addScaledVector(n,size*0.18);
    var tail=c.clone().addScaledVector(v,-L*0.7);
    var left=c.clone().addScaledVector(u,-W);
    var right=c.clone().addScaledVector(u,W);
    pushTri(leaf,tail,left,tip,col);
    pushTri(leaf,tail,tip,right,col);
  }
  function leafCluster(c,radius,count,size,elong){
    for(var i=0;i<count;i++){
      var th=R()*Math.PI*2,ph=Math.acos(rr(-0.85,1));
      var d=radius*Math.pow(R(),0.4);
      leafQuad(V(c.x+Math.sin(ph)*Math.cos(th)*d,
                 c.y+Math.cos(ph)*d*0.72,
                 c.z+Math.sin(ph)*Math.sin(th)*d),
               size*rr(0.75,1.3),elong);
    }
  }
  function bendDir(dir,amount,upBias){
    var d=dir.clone();
    d.x+=rr(-amount,amount);d.z+=rr(-amount,amount);
    d.y+=rr(-amount,amount)*0.6+(upBias||0);
    return d.normalize();
  }
  /* recursive broadleaf growth */
  function grow(p,dir,len,r,depth){
    var mid=p.clone().addScaledVector(dir,len*0.55);
    var dir2=bendDir(dir,0.16,depth>1?0.05:0.12);
    var end=mid.clone().addScaledVector(dir2,len*0.45);
    segment(p,mid,r,r*0.78);
    segment(mid,end,r*0.78,r*0.6);
    if(depth<=0||r<0.02){
      leafCluster(end,rr(0.55,0.95)*P.spread+0.3,
        IS_DESKTOP?15:10,0.30,1.15);
      return;
    }
    var kids=depth>=3?3:2;
    for(var i=0;i<kids;i++){
      var nd=bendDir(dir2,i===0?0.22:0.62,0.10);
      grow(end,nd,len*rr(0.62,0.78),r*rr(0.52,0.66),depth-1);
    }
    if(depth===2&&R()<0.7)
      leafCluster(mid,0.6,IS_DESKTOP?8:5,0.28,1.1);
  }
  function roots(base,r){
    var n=6;
    for(var i=0;i<n;i++){
      var a=i/n*Math.PI*2+rr(-0.3,0.3);
      var mid=V(base.x+Math.cos(a)*r*2.1,base.y+0.16,base.z+Math.sin(a)*r*2.1);
      var end=V(base.x+Math.cos(a)*r*4.2,base.y-0.28,base.z+Math.sin(a)*r*4.2);
      segment(V(base.x,base.y+0.55,base.z),mid,r*0.55,r*0.34);
      segment(mid,end,r*0.34,r*0.10);
    }
  }
  var base=V(0,-0.25,0);
  if(P.form==='broad'){
    roots(base,P.trunkR);
    var trunkTop=P.height*rr(0.34,0.42);
    grow(base,V(rr(-0.05,0.05),1,rr(-0.05,0.05)).normalize(),
         trunkTop,P.trunkR,P.levels);
  }else if(P.form==='willow'){
    roots(base,P.trunkR);
    var top=V(0,P.height*0.52,0);
    segment(base,V(0.1,P.height*0.28,0),P.trunkR,P.trunkR*0.8);
    segment(V(0.1,P.height*0.28,0),top,P.trunkR*0.8,P.trunkR*0.55);
    var limbs=7;
    for(var li=0;li<limbs;li++){
      var a=li/limbs*Math.PI*2+rr(-0.3,0.3);
      var p=top.clone(),dir=V(Math.cos(a)*0.85,0.55,Math.sin(a)*0.85).normalize();
      var r=P.trunkR*0.42;
      for(var s=0;s<5;s++){
        var np=p.clone().addScaledVector(dir,P.height*0.16);
        segment(p,np,r,r*0.72);
        leafCluster(np,0.55,IS_DESKTOP?11:7,0.34,1.7);
        dir.y-=0.34; /* arch over and droop */
        dir.x+=rr(-0.08,0.08);dir.z+=rr(-0.08,0.08);
        dir.normalize();p=np;r*=0.72;
      }
    }
    leafCluster(top.clone().add(V(0,0.7,0)),1.0,IS_DESKTOP?16:10,0.34,1.6);
  }else if(P.form==='conifer'){
    roots(base,P.trunkR);
    var H=P.height;
    segment(base,V(0,H*0.55,0),P.trunkR,P.trunkR*0.55);
    segment(V(0,H*0.55,0),V(0,H,0),P.trunkR*0.55,0.03);
    for(var w=0;w<P.whorls;w++){
      var ft=w/(P.whorls-1);
      var y=H*(0.16+ft*0.76);
      var blen=(1-ft*0.78)*H*0.30*P.spread*rr(0.9,1.1);
      var nb=species==='spruce'?7:6;
      for(var bi=0;bi<nb;bi++){
        var ba=bi/nb*Math.PI*2+w*0.85+rr(-0.2,0.2);
        var p0=V(0,y,0);
        var dir=V(Math.cos(ba),species==='pine'?-0.10:-0.30,Math.sin(ba)).normalize();
        var p1=p0.clone().addScaledVector(dir,blen*0.55);
        var dir2=dir.clone();dir2.y+=species==='pine'?0.22:0.10;dir2.normalize();
        var p2=p1.clone().addScaledVector(dir2,blen*0.45);
        segment(p0,p1,0.055*(1-ft*0.5),0.032);
        segment(p1,p2,0.032,0.012);
        var needles=IS_DESKTOP?13:8;
        for(var ni=0;ni<needles;ni++){
          var tt=ni/needles;
          var c=p0.clone().lerp(p2,tt);
          c.x+=rr(-0.22,0.22);c.y+=rr(-0.10,0.16);c.z+=rr(-0.22,0.22);
          leafQuad(c,0.34*(1-ft*0.3),2.1);
        }
      }
    }
    leafCluster(V(0,H-0.2,0),0.4,8,0.3,2.0);
  }else{ /* shrub: multi-stem */
    var stems=6;
    for(var si=0;si<stems;si++){
      var sa=si/stems*Math.PI*2+rr(-0.4,0.4);
      grow(base,V(Math.cos(sa)*0.55,1,Math.sin(sa)*0.55).normalize(),
           P.height*0.42,P.trunkR,P.levels);
    }
  }
  function buildMesh(buf,mat){
    var g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(buf.pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(buf.norm,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(buf.col,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(buf.uv,2));
    var m=new THREE.Mesh(g,mat);
    m.castShadow=!SOFTWARE_GL;m.receiveShadow=true;
    return m;
  }
  var barkMat=new THREE.MeshStandardMaterial({
    map:(typeof texBark!=='undefined')?texBark:null,
    vertexColors:true,roughness:0.97});
  barkMat.name='bark';
  var leafMat=new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:0.94,side:THREE.DoubleSide,
    emissive:new THREE.Color(0x16280f),emissiveIntensity:0.38});
  leafMat.name='leaves';
  var group=new THREE.Group();
  group.name='twiggy-equivalent-'+species;
  group.add(buildMesh(bark,barkMat));
  group.add(buildMesh(leaf,leafMat));
  group.userData.twiggyEquivalent=true;
  group.userData.species=species;
  return group;
}
window.__twiggyEquivalent=true; /* honest label: not a Twiggy export */
