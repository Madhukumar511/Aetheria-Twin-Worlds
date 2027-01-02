/* AETHERIA — Twin Worlds · assets/js/textures.js — procedural + photo textures.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- procedural textures ---------- */
function canvasTex(w,h,draw,rx,ry){
  var mScale=(typeof SOFTWARE_GL!=='undefined'&&SOFTWARE_GL&&w>=512)?0.5:1;
  var cw=Math.max(64,Math.round(w*mScale)),ch=Math.max(64,Math.round(h*mScale));
  var c=document.createElement('canvas');c.width=cw;c.height=ch;
  var ctx=c.getContext('2d');
  if(mScale!==1)ctx.scale(mScale,mScale);
  draw(ctx,w,h);
  var t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);
  t.anisotropy=MAX_ANISO;t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
/* Photo textures (assets/textures/*.webp) are preloaded as Images by
   loader.js so this module can build synchronously. */
function imageTex(img,rx,ry){
  if(!img)return null;
  var t=new THREE.Texture(img);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);
  t.anisotropy=MAX_ANISO;
  t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;
}
var __texImgs=window.AETHERIA_TEXTURES||{};
var texMeadow=imageTex(__texImgs.meadow,1,1),
    texOakPhoto=imageTex(__texImgs.oakLeaves,3.6,3.6),
    texFacadePhoto=imageTex(__texImgs.cityFacade,1,1);
function speckle(g,w,h,n,cols,smin,smax){
  var cnt=(typeof IS_DESKTOP!=='undefined'&&!IS_DESKTOP)?Math.max(120,Math.round(n*0.48)):n;
  var szMul=(typeof IS_DESKTOP!=='undefined'&&!IS_DESKTOP)?1.25:1;
  for(var i=0;i<cnt;i++){g.fillStyle=cols[Math.floor(rnd()*cols.length)];
    g.globalAlpha=rr(0.25,0.85);var s=rr(smin,smax)*szMul;
    g.fillRect(rnd()*w,rnd()*h,s,s*rr(0.5,1.6));}
  g.globalAlpha=1;
}
var groundDetail=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#e9e4d8';g.fillRect(0,0,w,h);
  speckle(g,w,h,9000,['#cfc6b2','#f6f1e4','#b9ae96','#ddd4c0','#a99c80'],1,4);
  for(var pi=0;pi<700;pi++){g.fillStyle=rnd()<0.5?'rgba(90,78,60,.55)':'rgba(240,235,220,.5)';
    g.beginPath();g.ellipse(rnd()*w,rnd()*h,rr(1.5,4.5),rr(1,3),rnd()*3,0,7);g.fill();}
  for(var tw=0;tw<160;tw++){g.strokeStyle='rgba(96,72,44,.6)';g.lineWidth=rr(0.8,1.8);
    var tx=rnd()*w,ty=rnd()*h;g.beginPath();g.moveTo(tx,ty);
    g.lineTo(tx+rr(-16,16),ty+rr(-7,7));g.stroke();}
  for(var i=0;i<2600;i++){g.strokeStyle=rnd()<0.5?'rgba(120,110,80,.5)':'rgba(255,252,240,.55)';
    var x=rnd()*w,y=rnd()*h;g.beginPath();g.moveTo(x,y);g.lineTo(x+rr(-2,2),y-rr(3,7));g.stroke();}
},110,110);
/* Ground detail set for the land splat shader (world.js):
   one readable surface per biome in assets/maps/land-biomes.json.
   Colours are mid-tone and saturated enough to read in plain
   daylight without grade/fog help. */
var texDirt=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#6b4e33';g.fillRect(0,0,w,h);
  speckle(g,w,h,11000,['#573d27','#7d5c3d','#8a6a45','#4a3320','#96754e'],1,4);
  for(var i=0;i<420;i++){g.fillStyle=rnd()<0.5?'rgba(60,42,26,.5)':'rgba(150,118,80,.45)';
    g.beginPath();g.ellipse(rnd()*w,rnd()*h,rr(2,6),rr(1.4,4),rnd()*3,0,7);g.fill();}
  for(var j=0;j<220;j++){g.strokeStyle='rgba(46,32,18,.55)';g.lineWidth=rr(0.8,1.8);
    var x=rnd()*w,y=rnd()*h;g.beginPath();g.moveTo(x,y);
    g.lineTo(x+rr(-20,20),y+rr(-6,6));g.stroke();}
},1,1);
var texSand=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#b49b72';g.fillRect(0,0,w,h);
  speckle(g,w,h,14000,['#c4ab82','#a3895f','#d0ba94','#8f7752','#e0cda6'],1,3);
  for(var i=0;i<520;i++){g.fillStyle=['#8a7a5e','#6e6250','#9c8a6a'][Math.floor(rnd()*3)];
    g.beginPath();g.ellipse(rnd()*w,rnd()*h,rr(1.6,5),rr(1.2,3.4),rnd()*3,0,7);g.fill();}
},1,1);
var texDryGrass=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#7f7a3e';g.fillRect(0,0,w,h); /* olive-dry, not desert tan */
  speckle(g,w,h,5000,['#6e6c34','#94884a','#5f6530','#a89a58'],2,6);
  for(var i=0;i<5200;i++){
    g.strokeStyle=['rgba(178,164,92,.8)','rgba(122,122,62,.8)','rgba(200,182,110,.7)','rgba(96,104,52,.8)'][Math.floor(rnd()*4)];
    g.lineWidth=rr(0.7,1.5);
    var x=rnd()*w,y=rnd()*h,a=rr(-0.7,0.7)-1.57,l=rr(5,13);
    g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();}
},1,1);
var texCliff=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#756a5c';g.fillRect(0,0,w,h); /* warm rock: grey-blue cliff read as blue slope */
  for(var y=0;y<h;y+=rr(14,34)){
    /* faint strata only: strong horizontal bands turned every
       steep slope into a banded pyramid */
    g.fillStyle='hsl('+(28+rnd()*18)+','+(7+rnd()*13)+'%,'+(36+rnd()*13)+'%)';
    g.globalAlpha=0.55;g.fillRect(0,y,w,rr(8,26));g.globalAlpha=1;
    g.fillStyle='rgba(30,26,22,.16)';g.fillRect(0,y,w,2.4);
    g.fillStyle='rgba(235,228,214,.07)';g.fillRect(0,y+2.4,w,2);
  }
  speckle(g,w,h,9000,['#5d5347','#8a7d6c','#50463b','#9c8d78'],1,4);
  for(var i=0;i<90;i++){g.strokeStyle='rgba(34,30,26,.65)';g.lineWidth=rr(0.8,2.2);
    var x=rnd()*w,y2=rnd()*h;g.beginPath();g.moveTo(x,y2);
    for(var seg=0;seg<5;seg++){x+=rr(-16,16);y2+=rr(10,34);g.lineTo(x,y2);}g.stroke();}
},1,1);
var texForestFloor=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#4a3d28';g.fillRect(0,0,w,h);
  speckle(g,w,h,7000,['#3c3020','#5a4a30','#2f3a22','#66552f'],1,4);
  for(var i=0;i<2400;i++){
    g.fillStyle='hsl('+(24+rnd()*70)+','+(30+rnd()*36)+'%,'+(16+rnd()*24)+'%)';
    g.save();g.translate(rnd()*w,rnd()*h);g.rotate(rnd()*6.28);
    g.beginPath();g.ellipse(0,0,rr(3,8),rr(1.6,3.6),0,0,7);g.fill();g.restore();}
  for(var j=0;j<160;j++){g.strokeStyle='rgba(40,30,18,.7)';g.lineWidth=rr(1,2.4);
    var x=rnd()*w,y=rnd()*h;g.beginPath();g.moveTo(x,y);
    g.lineTo(x+rr(-26,26),y+rr(-10,10));g.stroke();}
},1,1);
var texSnow=canvasTex(256,256,function(g,w,h){
  g.fillStyle='#f0eee8';g.fillRect(0,0,w,h);
  speckle(g,w,h,2600,['#e2ded2','#f8f6f0','#d8d2c2','#ffffff'],1,3);
},1,1);
function woodTex(base,dark,light){
  return canvasTex(512,512,function(g,w,h){
    g.fillStyle=base;g.fillRect(0,0,w,h);
    var rows=6,rh=h/rows;
    for(var r=0;r<rows;r++){
      g.fillStyle='rgba(0,0,0,'+rr(0.02,0.14)+')';g.fillRect(0,r*rh,w,rh);
      for(var i=0;i<46;i++){g.strokeStyle=rnd()<0.6?dark:light;g.globalAlpha=rr(0.12,0.4);
        g.lineWidth=rr(0.6,1.8);var y=r*rh+rnd()*rh;g.beginPath();g.moveTo(0,y);
        for(var x=0;x<=w;x+=32)g.lineTo(x,y+Math.sin(x*0.02+r)*2.2);g.stroke();}
      g.globalAlpha=1;g.fillStyle='rgba(20,10,4,.85)';g.fillRect(0,r*rh-2,w,3.5);
      g.fillStyle='rgba(255,230,190,.16)';g.fillRect(0,r*rh+1.5,w,2);
      if(rnd()<0.8){var kx=rnd()*w,ky=r*rh+rh/2;
        for(var k=5;k>0;k--){g.strokeStyle=dark;g.globalAlpha=0.5;g.beginPath();g.ellipse(kx,ky,k*2.4,k*1.5,0,0,7);g.stroke();}g.globalAlpha=1;}
    }
    speckle(g,w,h,900,[dark,light],1,3);
  },1,1);
}
var texWood=woodTex('#7d5a38','rgba(52,32,16,1)','rgba(214,178,128,1)');
var texWoodDark=woodTex('#5d4026','rgba(34,20,10,1)','rgba(170,132,88,1)');
var texBark=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#4e3826';g.fillRect(0,0,w,h);
  /* deep vertical fissures with lit ridge edges */
  for(var i=0;i<150;i++){
    var x=rnd()*w,wid=rr(4,17);
    g.fillStyle=rnd()<0.55?'rgba(26,15,8,.85)':'rgba(146,112,78,.6)';
    g.beginPath();g.moveTo(x,-8);
    for(var y=0;y<=h+16;y+=24)g.lineTo(x+Math.sin(y*0.018+i*1.7)*7,y);
    for(var y2=h+16;y2>=-16;y2-=24)g.lineTo(x+wid+Math.sin(y2*0.018+i*1.7)*7,y2);
    g.closePath();g.fill();
    g.strokeStyle='rgba(196,158,112,.5)';g.lineWidth=1.6;
    g.beginPath();
    for(var y3=0;y3<=h;y3+=24){
      var lx=x+wid+Math.sin(y3*0.018+i*1.7)*7;
      if(y3===0)g.moveTo(lx,y3);else g.lineTo(lx,y3);
    }
    g.stroke();
  }
  /* horizontal cracks + knots */
  for(var j=0;j<900;j++){g.fillStyle=rnd()<0.5?'rgba(18,10,5,.55)':'rgba(178,144,102,.42)';
    g.fillRect(rnd()*w,rnd()*h,rr(1,3.4),rr(7,34));}
  for(var k=0;k<26;k++){
    var kx=rnd()*w,ky=rnd()*h;
    for(var ring=6;ring>0;ring--){
      g.strokeStyle=ring%2?'rgba(30,18,10,.8)':'rgba(150,116,80,.65)';
      g.lineWidth=2;g.beginPath();
      g.ellipse(kx,ky,ring*2.6,ring*3.8,0,0,7);g.stroke();
    }
  }
  for(var m=0;m<70;m++){g.fillStyle='rgba(86,110,52,.38)';
    g.beginPath();g.ellipse(rnd()*w,rnd()*h,rr(4,16),rr(8,28),0,0,7);g.fill();}
},2,2);
var texLeaves=canvasTex(256,256,function(g,w,h){
  g.fillStyle='#3d5c26';g.fillRect(0,0,w,h);
  for(var i=0;i<1500;i++){
    var x=rnd()*w,y=rnd()*h,a=rnd()*6.28,l=rr(6,15);
    g.fillStyle='hsl('+(82+rnd()*46)+','+(38+rnd()*34)+'%,'+(17+rnd()*24)+'%)';
    g.save();g.translate(x,y);g.rotate(a);
    g.beginPath();g.ellipse(0,0,l,l*0.36,0,0,7);g.fill();g.restore();
  }
  for(var j=0;j<260;j++){g.fillStyle='rgba(255,246,200,.35)';
    g.beginPath();g.ellipse(rnd()*w,rnd()*h,rr(2,5),rr(1,2.4),rnd()*3,0,7);g.fill();}
},2,2);
var texNeedles=canvasTex(256,256,function(g,w,h){
  g.fillStyle='#223d22';g.fillRect(0,0,w,h);
  for(var i=0;i<2400;i++){
    var x=rnd()*w,y=rnd()*h,a=rr(-0.9,0.9)+1.57,l=rr(8,20);
    g.strokeStyle='hsl('+(105+rnd()*40)+','+(30+rnd()*30)+'%,'+(13+rnd()*20)+'%)';
    g.lineWidth=rr(0.8,1.8);
    g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();
  }
},2,2);
var texRoof=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#4c3a2c';g.fillRect(0,0,w,h);
  var rows=9,rh=h/rows,cols=7,cw=w/cols;
  for(var r=0;r<rows;r++)for(var cix=-1;cix<cols+1;cix++){
    var x=cix*cw+(r%2?cw/2:0);
    g.fillStyle='hsl('+(24+rnd()*10)+','+(26+rnd()*16)+'%,'+(20+rnd()*13)+'%)';
    g.fillRect(x+1.5,r*rh,cw-3,rh+7);
    g.fillStyle='rgba(0,0,0,.5)';g.fillRect(x+1.5,r*rh+rh+3,cw-3,4);
    g.fillStyle='rgba(255,225,180,.13)';g.fillRect(x+1.5,r*rh,cw-3,2.5);
  }
  speckle(g,w,h,1200,['#2e2118','#6b5138'],1,3);
},2,2);
var texStone=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#62594d';g.fillRect(0,0,w,h);
  for(var i=0;i<130;i++){var x=rnd()*w,y=rnd()*h,sw=rr(34,96),sh=rr(24,56);
    g.fillStyle='hsl('+(30+rnd()*30)+','+(6+rnd()*12)+'%,'+(34+rnd()*24)+'%)';
    g.beginPath();g.roundRect(x,y,sw,sh,9);g.fill();
    g.fillStyle='rgba(255,255,255,.14)';g.fillRect(x+3,y+2,sw-6,3);
    g.fillStyle='rgba(0,0,0,.28)';g.fillRect(x+3,y+sh-5,sw-6,4);}
  speckle(g,w,h,2600,['#3f3b34','#8a8478','#6e675c'],1,3);
},1.6,1.6);
function clothTex(base,weave){
  return canvasTex(256,256,function(g,w,h){
    g.fillStyle=base;g.fillRect(0,0,w,h);
    g.globalAlpha=0.16;g.fillStyle=weave;
    for(var y=0;y<h;y+=3)g.fillRect(0,y,w,1);
    for(var x=0;x<w;x+=3)g.fillRect(x,0,1,h);
    g.globalAlpha=1;speckle(g,w,h,700,[weave,base],1,3);
  },2,2);
}
var texWater=canvasTex(512,512,function(g,w,h){
  g.fillStyle='#7fa8ad';g.fillRect(0,0,w,h);
  for(var i=0;i<340;i++){g.strokeStyle=rnd()<0.5?'rgba(255,255,255,.5)':'rgba(30,70,80,.45)';
    g.lineWidth=rr(0.7,2.2);var x=rnd()*w,y=rnd()*h,l=rr(14,74);
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+l/2,y+rr(-4,4),x+l,y);g.stroke();}
},46,46);
var texGrassBlade=canvasTex(256,256,function(g,w,h){
  g.clearRect(0,0,w,h);
  for(var i=0;i<38;i++){var x=10+rnd()*(w-20),bend=rr(-34,34),top=rr(8,88);
    var grad=g.createLinearGradient(0,h,0,top);
    grad.addColorStop(0,'#4f7e28');grad.addColorStop(0.55,'#82b940');grad.addColorStop(1,'#c2eb6c');
    g.fillStyle=grad;g.beginPath();
    g.moveTo(x-5.8,h);g.quadraticCurveTo(x-1.8,h*0.52,x+bend,top);
    g.quadraticCurveTo(x+2.4,h*0.52,x+5.8,h);g.closePath();g.fill();}
});
texGrassBlade.wrapS=texGrassBlade.wrapT=THREE.ClampToEdgeWrapping;
var texPuff=canvasTex(128,128,function(g,w,h){
  g.clearRect(0,0,w,h);
  var gr=g.createRadialGradient(w*0.5,h*0.5,0,w*0.5,h*0.5,w*0.48);
  gr.addColorStop(0,'rgba(255,255,255,0.65)');
  gr.addColorStop(0.45,'rgba(255,255,255,0.28)');
  gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr;g.beginPath();g.arc(w*0.5,h*0.5,w*0.48,0,7);g.fill();
});
texPuff.wrapS=texPuff.wrapT=THREE.ClampToEdgeWrapping;
/* sun glare + core: depth-tested so terrain/houses block them,
   plus analytic occlusion fade from tree canopies and buildings */
var sunGlare=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xfff0c0,
  transparent:true,opacity:0,depthWrite:false,depthTest:true,fog:false,
  blending:THREE.AdditiveBlending}));
sunGlare.scale.set(115,115,1);scene.add(sunGlare);
var sunCore=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xffffff,
  transparent:true,opacity:0,depthWrite:false,depthTest:true,fog:false,
  blending:THREE.AdditiveBlending}));
sunCore.scale.set(34,34,1);scene.add(sunCore);
var __occluders=null,__sunOccAt=0,__sunOccCur=0,__sunOccTarget=0;
function sunOcclusion(){
  if(!__occluders){
    __occluders=[];
    treePts.forEach(function(t){
      __occluders.push({x:t.x,y:heightAt(t.x,t.z)+4.4*t.s*t.hs,z:t.z,r:2.5*t.s});
    });
    boxes.forEach(function(b){
      __occluders.push({x:b.x,y:heightAt(b.x,b.z)+2.7,z:b.z,
        r:Math.max(b.hw,b.hd)+0.7});
    });
    __occluders.push({x:-30,y:heightAt(-30,30)+12,z:30,r:7.2});
    __occluders.push({x:-22,y:heightAt(-22,-16)+8.5,z:-16,r:2.6});
  }
  var now=performance.now();
  if(now-__sunOccAt>=95){
    __sunOccAt=now;
    var occ=0,cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
    var sx=sunDir.x,sy=sunDir.y,sz=sunDir.z;
    for(var i=0;i<__occluders.length;i++){
      var o=__occluders[i];
      var rx=o.x-cx,ry=o.y-cy,rz=o.z-cz;
      var t=rx*sx+ry*sy+rz*sz;
      if(t<2.5||t>200)continue;
      var d2=rx*rx+ry*ry+rz*rz-t*t;
      var r2=o.r*o.r;
      if(d2<r2){
        var f=(1-Math.sqrt(Math.max(d2,0))/o.r)*clamp(1.15-t/200,0.25,1);
        if(f>occ)occ=f;
        if(occ>0.96)break;
      }
    }
    __sunOccTarget=clamp(occ,0,1);
  }
  __sunOccCur=lerp(__sunOccCur,__sunOccTarget,0.22);
  return __sunOccCur;
}

function std(o){var m=new THREE.MeshStandardMaterial(o);m.envMapIntensity=0.18;return m;}
var MAT={
  wood:std({map:texWood,color:0xb28a68,roughness:0.85}),
  woodDark:std({map:texWoodDark,color:0x9a7a5e,roughness:0.88}),
  roof:std({map:texRoof,color:0xa88972,roughness:0.72,metalness:0.06}),
  stone:std({map:texStone,color:0x8f8a82,roughness:0.88}),
  iron:std({color:0x3a3d42,roughness:0.42,metalness:0.85}),
  brass:std({color:0xc9973f,roughness:0.28,metalness:0.95}),
  gold:std({color:0xffc63e,roughness:0.22,metalness:1,emissive:0x8a5a00,emissiveIntensity:0.55}),
  glassDark:std({color:0x1b2d38,roughness:0.09,metalness:0.55}),
  windowLit:std({color:0x4b5c66,roughness:0.16,metalness:0.35,emissive:0xffa63e,emissiveIntensity:0}),
  lampGlass:std({color:0x6b4c1c,roughness:0.3,emissive:0xffb84e,emissiveIntensity:0.15}),
  rock:std({map:texStone,color:0x8a7c6a,roughness:0.97}),
  trunk:std({map:texBark,color:0x8a6f55,roughness:0.97}),
  pine:std({map:texNeedles,color:0x5f7f52,roughness:1}),
  leaf:std({map:texOakPhoto||texLeaves,color:0xffffff,roughness:1})
};
MAT.gold.envMapIntensity=1.45;MAT.brass.envMapIntensity=1.25;
MAT.iron.envMapIntensity=1.35;MAT.glassDark.envMapIntensity=1.95;
MAT.wood.envMapIntensity=0.34;MAT.woodDark.envMapIntensity=0.30;
MAT.roof.envMapIntensity=0.45;MAT.stone.envMapIntensity=0.28;MAT.leaf.envMapIntensity=0.05;MAT.pine.envMapIntensity=0.1;
MAT.windowLit.envMapIntensity=1.65;


