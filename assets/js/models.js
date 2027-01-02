/* AETHERIA — Twin Worlds · assets/js/models.js — GLB model loading: characters, horse, car, trees, buildings, props.
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- generated GLB models: characters, horse, car, trees, buildings ----------
   Models live in assets/models/ (sculpted geometry, generated-image textures
   baked in). Joint nodes match the procedural rigs so all animation, riding,
   driving and collision code keeps working. Procedural versions stay as
   fallback if a model fails to load. */
var modelStats={trees:0,buildings:0,zones:{}};
function prepModel(root,env){
  root.traverse(function(o){
    if(o.isMesh){
      o.castShadow=!SOFTWARE_GL;o.receiveShadow=true;
      var mats=Array.isArray(o.material)?o.material:[o.material];
      mats.forEach(function(m){
        if(!m)return;
        m.envMapIntensity=env==null?0.55:env;
        if(m.map)m.map.anisotropy=MAX_ANISO;
      });
    }
  });
  return root;
}
function nodeByName(root,name){
  var found=null;
  root.traverse(function(o){if(o.name===name)found=o;});
  return found;
}
/* Missing joint nodes become invisible dummy groups. Pose code can
   then always read .rotation — a partial/renamed GLB degrades to a
   still limb instead of crashing the frame loop with
   "Cannot read properties of null (reading 'rotation')". */
function jointOrDummy(node){
  return node||new THREE.Group();
}
function charRigFromGLB(sceneRoot){
  prepModel(sceneRoot,0.6);
  function limb(nm){return{hip:jointOrDummy(nodeByName(sceneRoot,nm+'_hip')),
    knee:jointOrDummy(nodeByName(sceneRoot,nm+'_knee')),
    ankle:jointOrDummy(nodeByName(sceneRoot,nm+'_ankle'))};}
  function arm(nm){return{sh:jointOrDummy(nodeByName(sceneRoot,nm+'_sh')),
    el:jointOrDummy(nodeByName(sceneRoot,nm+'_el'))};}
  return{root:sceneRoot,body:jointOrDummy(nodeByName(sceneRoot,'body')),
    head:jointOrDummy(nodeByName(sceneRoot,'head')),
    neck:jointOrDummy(nodeByName(sceneRoot,'neck')),armL:arm('armL'),armR:arm('armR'),
    legL:limb('legL'),legR:limb('legR'),hat:jointOrDummy(nodeByName(sceneRoot,'hat'))};
}
function horseRigFromGLB(sceneRoot){
  prepModel(sceneRoot,0.65);
  var legs=[['legFL',false],['legFR',false],['legHL',true],['legHR',true]].map(function(d){
    return{hip:jointOrDummy(nodeByName(sceneRoot,d[0]+'_hip')),
      knee:jointOrDummy(nodeByName(sceneRoot,d[0]+'_knee')),
      fet:jointOrDummy(nodeByName(sceneRoot,d[0]+'_fet')),hind:d[1]};
  });
  var mane=[],tailStrands=[];
  sceneRoot.traverse(function(o){
    if(/^mane_/.test(o.name)){o.userData.baseZ=o.rotation.z;o.userData.baseX=o.rotation.x;mane.push(o);}
    if(/^tailStrand_/.test(o.name)){o.userData.baseZ=o.rotation.z;tailStrands.push(o);}
  });
  var ears=[jointOrDummy(nodeByName(sceneRoot,'earL')),
            jointOrDummy(nodeByName(sceneRoot,'earR'))];
  ears.forEach(function(e){e.userData.baseX=e.rotation.x;});
  return{g:sceneRoot,body:jointOrDummy(nodeByName(sceneRoot,'body')),
    neck:jointOrDummy(nodeByName(sceneRoot,'neck')),
    head:jointOrDummy(nodeByName(sceneRoot,'head')),
    tail:jointOrDummy(nodeByName(sceneRoot,'tail')),
    legs:legs,ears:ears,maneStrands:mane,tailStrands:tailStrands};
}
/* patchLeafWind + __windUniform are defined in vegetation.js
   (loaded before this module) and shared by GLB tree leaves. */
/* Fetch a GLB with a hard timeout and real byte progress, then
   parse. The old GLTFLoader.loadAsync had no timeout on heroes:
   one stalled connection hung the Play gate forever. Aborting and
   retrying is the fix; progress drives the loading bar. */
async function fetchGLB(url,timeoutMs,onProgress,bypassCache){
  var v=(typeof window!=='undefined'&&window.AETHERIA_ASSET_V)||'';
  var full=url+(url.indexOf('?')<0?v:'');
  var ctl=('AbortController' in window)?new AbortController():null;
  var timer=ctl&&setTimeout(function(){ctl.abort();},timeoutMs);
  try{
    /* Wade: bytes may already be downloading/downloaded since page
       load (loader.js) — use them instead of fetching again */
    if(!bypassCache&&url.indexOf('wade.glb')>=0&&window.__wadeParse){
      var earlyScene=await Promise.race([window.__wadeParse,
        new Promise(function(res){
          setTimeout(function(){res(null);},timeoutMs);})]);
      if(earlyScene){if(onProgress)onProgress(1);return earlyScene;}
      window.__wadeParse=null; /* fall through to normal paths */
    }
    if(!bypassCache&&url.indexOf('wade.glb')>=0&&window.__wadeBytes){
      var poll=setInterval(function(){
        if(onProgress)onProgress(window.__wadeFrac||0);
      },200);
      var early=await Promise.race([window.__wadeBytes,
        new Promise(function(res){
          setTimeout(function(){res(null);},timeoutMs);})]);
      clearInterval(poll);
      if(early){
        if(timer)clearTimeout(timer);
        if(onProgress)onProgress(1);
        var epath=full.slice(0,full.lastIndexOf('/')+1);
        var egltf=await new THREE.GLTFLoader().parseAsync(early,epath);
        if(egltf&&egltf.scene){
          if(egltf.animations&&egltf.animations.length)egltf.scene.userData.__animations=egltf.animations;
          return egltf.scene;
        }
        return null;
      }
      window.__wadeBytes=null; /* fall through to a fresh fetch */
    }
    /* credentials:'omit' matches the crossorigin=anonymous preload
       in loader.js; a mismatch makes Chrome download Wade twice */
    if(bypassCache){
      full=full+(full.indexOf('?')>=0?'&':'?')+'cb='+Date.now();
      if(url.indexOf('wade.glb')>=0&&window.__purgeWadeCache)
        window.__purgeWadeCache();
    }
    var r=await fetch(full,{credentials:'omit',
      cache:bypassCache?'reload':'default',
      signal:ctl?ctl.signal:undefined});
    if(!r.ok)throw new Error(url+' HTTP '+r.status);
    var total=+r.headers.get('content-length')||0;
    var buf;
    if(r.body&&r.body.getReader&&total){
      var reader=r.body.getReader(),chunks=[],got=0;
      for(;;){
        var part=await reader.read();
        if(part.done)break;
        chunks.push(part.value);got+=part.value.length;
        if(onProgress)onProgress(Math.min(1,got/total));
      }
      buf=new Uint8Array(got);var off=0;
      chunks.forEach(function(c){buf.set(c,off);off+=c.length;});
      buf=buf.buffer;
    }else{
      buf=await r.arrayBuffer();
      if(onProgress)onProgress(1);
    }
    if(timer)clearTimeout(timer);
    var path=full.slice(0,full.lastIndexOf('/')+1);
    var gltf=await new THREE.GLTFLoader().parseAsync(buf,path);
    if(gltf&&gltf.scene){
      if(gltf.animations&&gltf.animations.length)gltf.scene.userData.__animations=gltf.animations;
      return gltf.scene;
    }
    return null;
  }catch(e){
    if(timer)clearTimeout(timer);
    throw e;
  }
}
async function loadGLB(url,tries){
  tries=tries||3;
  for(var attempt=0;attempt<tries;attempt++){
    try{
      var scene=await fetchGLB(url,SOFTWARE_GL?15000:30000);
      if(scene)return scene;
    }catch(e){
      if(window.console)console.warn('GLB retry',url,attempt+1,e&&e.message);
    }
    if(attempt<tries-1)
      await new Promise(function(res){setTimeout(res,900*(attempt+1));});
  }
  return null;
}
/* Merge a static template's primitives by material (buildings were
   15-19 draw calls EACH, ~110 placed = the 1400-draw flood).
   Falls back to the original template on any mismatch. */
function mergeTemplate(root){
  try{
    var utils=THREE.BufferGeometryUtils;
    if(!utils||!utils.mergeGeometries)return root;
    root.updateMatrixWorld(true);
    var inv=new THREE.Matrix4().copy(root.matrixWorld).invert();
    var byMat=new Map(),order=[];
    root.traverse(function(o){
      if(!o.isMesh)return;
      var mats=Array.isArray(o.material)?o.material:[o.material];
      var groups=(o.geometry.groups&&o.geometry.groups.length&&mats.length>1)
        ?o.geometry.groups:[{start:0,count:Infinity,materialIndex:0}];
      groups.forEach(function(gr){
        var mat=mats[gr.materialIndex]||mats[0];
        if(!mat)return;
        var geo=o.geometry.clone();
        if(gr.count!==Infinity){
          var idx=geo.index?geo.index.array:null;
          if(!idx)return;
          var sub=Array.prototype.slice.call(idx,gr.start,gr.start+gr.count);
          geo.setIndex(sub);
        }
        geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));
        /* normalise attributes so merge never fails on COLOR_0 etc. */
        Object.keys(geo.attributes).forEach(function(k){
          if(k!=='position'&&k!=='normal'&&k!=='uv')geo.deleteAttribute(k);
        });
        if(!geo.attributes.normal)geo.computeVertexNormals();
        if(!geo.attributes.uv){
          var n=geo.attributes.position.count;
          geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));
        }
        if(!byMat.has(mat.uuid)){byMat.set(mat.uuid,{mat:mat,geos:[]});order.push(mat.uuid);}
        byMat.get(mat.uuid).geos.push(geo);
      });
    });
    if(!order.length)return root;
    var out=new THREE.Group();out.name=root.name;
    order.forEach(function(k){
      var entry=byMat.get(k);
      var merged=entry.geos.length===1?entry.geos[0]
        :utils.mergeGeometries(entry.geos,false);
      if(!merged)throw new Error('merge failed');
      var mesh=new THREE.Mesh(merged,entry.mat);
      mesh.castShadow=!SOFTWARE_GL;mesh.receiveShadow=true;
      out.add(mesh);
    });
    return out;
  }catch(e){
    if(window.console)console.warn('template merge fallback',e&&e.message);
    return root;
  }
}
function flatSpot(x,z,maxSlope){
  var h=heightAt(x,z);
  if(h<0.6||h>17)return false;
  if(Math.abs(x-riverX(z))<13)return false;
  if(Math.hypot(x-145,z-95)<86)return false;
  var e=3,slope=Math.max(Math.abs(heightAt(x+e,z)-h),Math.abs(heightAt(x,z+e)-h),
    Math.abs(heightAt(x,z)-heightAt(x-e,z)),Math.abs(heightAt(x,z)-heightAt(x,z-e)))/e;
  return slope<(maxSlope||0.34);
}
function findSpot(cx,cz){
  if(flatSpot(cx,cz))return[cx,cz];
  for(var r=8;r<=64;r+=8){
    for(var a=0;a<12;a++){
      var x=cx+Math.cos(a/12*6.283)*r,z=cz+Math.sin(a/12*6.283)*r;
      if(flatSpot(x,z))return[x,z];
    }
  }
  return null;
}
var BUILDING_FOOT={cabin:[3.4,3.4],barn:[4.4,6],storefront:[4.6,4.2],house:[6.2,3.6],church:[3.8,7.2]};
/* Ground height range under a rotated footprint. */
function footprintHeights(x,z,hw,hd,ry){
  var cos=Math.cos(ry),sin=Math.sin(ry),mn=1e9,mx=-1e9;
  [[-hw,-hd],[hw,-hd],[-hw,hd],[hw,hd],[0,0]].forEach(function(c){
    var h=heightAt(x+c[0]*cos-c[1]*sin,z+c[0]*sin+c[1]*cos);
    if(h<mn)mn=h;if(h>mx)mx=h;
  });
  return{min:mn,max:mx};
}
function placeBuilding(template,kind,x,z,ry,scale){
  scale=scale||1;
  var f=BUILDING_FOOT[kind]||[3.5,3.5];
  var hw=f[0]*scale,hd=f[1]*scale;
  /* placement validation: never on the road, in the river/water,
     on a cliff, or overlapping another building */
  var fh=footprintHeights(x,z,hw,hd,ry);
  if(fh.min<0.35)return null;
  if(fh.max-fh.min>2.6)return null;
  if(pathDist(x,z)<Math.max(hw,hd)+2.2)return null;
  if(Math.abs(x-riverX(z))<Math.max(hw,hd)+6)return null;
  for(var bi=0;bi<boxes.length;bi++){
    var ob=boxes[bi];
    if(Math.hypot(ob.x-x,ob.z-z)<Math.max(ob.hw,ob.hd)+Math.max(hw,hd)+1.5)
      return null;
  }
  var holder=new THREE.Group();
  var b=template.clone(true);
  /* floor sits on the HIGHEST footprint corner; a stone plinth
     skirt fills the downhill gap. The old centre-height base
     left downhill corners floating and uphill walls buried. */
  var baseY=fh.max-0.08;
  b.position.set(0,baseY,0);
  b.rotation.y=ry;b.scale.setScalar(scale);
  if(!template.userData._reflTuned){
    template.userData._reflTuned=true;
    template.traverse(function(o){
      if(!o.isMesh||!o.material)return;
      var mats=Array.isArray(o.material)?o.material:[o.material];
      mats.forEach(function(m){
        if(!m)return;
        var nm=(m.name||'').toLowerCase();
        if(nm.indexOf('glass')>=0||nm.indexOf('win')>=0||nm.indexOf('pane')>=0){
          m.envMapIntensity=1.85;
          if(m.roughness!==undefined)m.roughness=Math.min(m.roughness,0.16);
          if(m.metalness!==undefined)m.metalness=Math.max(m.metalness,0.45);
        }else if(nm.indexOf('metal')>=0||nm.indexOf('iron')>=0||nm.indexOf('brass')>=0){
          m.envMapIntensity=1.35;
        }else if(nm.indexOf('roof')>=0||nm.indexOf('shingle')>=0){
          m.envMapIntensity=0.45;
          if(m.roughness!==undefined)m.roughness=Math.min(m.roughness,0.74);
        }else{
          m.envMapIntensity=Math.max(m.envMapIntensity||0.2,0.34);
        }
      });
    });
  }
  holder.add(b);
  var skirtH=(baseY-fh.min)+1.5;
  var plinth=new THREE.Mesh(new THREE.BoxGeometry(hw*2+0.35,skirtH,hd*2+0.35),
    MAT.stone);
  plinth.position.set(0,baseY-skirtH/2+0.12,0);
  plinth.rotation.y=ry;
  plinth.castShadow=false;plinth.receiveShadow=true;
  holder.add(plinth);
  boxes.push({x:x,z:z,hw:hw,hd:hd,rot:ry,y:baseY,skirt:skirtH});
  var aoDisc=new THREE.Mesh(new THREE.CircleGeometry(1,24),
    new THREE.MeshBasicMaterial({color:0x0a0805,transparent:true,opacity:0.3,depthWrite:false}));
  aoDisc.rotation.x=-Math.PI/2;aoDisc.rotation.z=-ry;
  aoDisc.scale.set(hw*1.22,hd*1.22,1);
  aoDisc.position.set(0,fh.min+0.06,0);
  aoDisc.name='contactAO';aoDisc.renderOrder=1;
  holder.add(aoDisc);
  holder.position.set(x,0,z);
  scene.add(holder);
  /* async-placed buildings missed the one-time streaming registry
     in animation.js, so every hamlet/farm drew every frame */
  holder.userData.streamDist=IS_DESKTOP?165:140;
  if(typeof registerStreamable==='function')registerStreamable(holder);
  else (window.__pendingStreamables=window.__pendingStreamables||[]).push(holder);
  modelStats.buildings++;
  return b;
}
function nextFrame(){
  return new Promise(function(r){
    if(window.requestAnimationFrame)requestAnimationFrame(function(){setTimeout(r,0);});
    else setTimeout(r,16);
  });
}
/* Compile shaders + upload textures for everything loaded so far,
   during a loading stage instead of on the first gameplay frame
   that sees a new material (the classic streaming hitch). */
async function warmupShaders(){
  if(SOFTWARE_GL){await nextFrame();return;}
  try{
    if(renderer.compileAsync){
      await Promise.race([renderer.compileAsync(scene,camera),
        new Promise(function(r){setTimeout(r,1200);})]);
    }else if(!SOFTWARE_GL){
      renderer.compile(scene,camera);
    }
  }catch(e){}
  await nextFrame();
}
async function loadSet(names){
  var out={};
  var loaded=await Promise.all(names.map(function(n){
    return loadGLB('assets/models/'+n+'.glb');
  }));
  names.forEach(function(n,i){out[n]=loaded[i];});
  return out;
}

/* --- real 2D-to-3D heroes (Wade / Ember / Giant) ---
   Exact source files copied from the author's model source folder
   (sha256 recorded in assets/models/MODELS.md). These GLBs are the
   ONLY hero models allowed on screen: procedural rigs stay invisible
   until a validated GLB swaps in, and Enter stays locked until Wade
   is verified rendered. Load failure = explicit error + retry. */
function validateHeroGLB(glb,minVerts){
  if(!glb)return null;
  var best=null;
  glb.traverse(function(o){
    if(o.isMesh&&o.geometry&&o.geometry.attributes.position){
      var verts=o.geometry.attributes.position.count;
      var mat=Array.isArray(o.material)?o.material[0]:o.material;
      if(!best||verts>best.verts)
        best={mesh:o,verts:verts,hasMap:!!(mat&&mat.map),
          hasNormal:!!(mat&&mat.normalMap)};
    }
  });
  if(!best||best.verts<(minVerts||20000)||!best.hasMap)return null;
  return best;
}
/* Hero loads get NO timeout race: the old race abandoned slow loads
   at 22 s, retried in parallel against itself, then the gate timed
   out and let the player in wearing the procedural stand-in.
   Retry only on a real error; a slow load just keeps loading. */
async function loadHeroGLB(url,tries,onProgress){
  tries=tries||3;
  for(var attempt=0;attempt<tries;attempt++){
    try{
      /* attempt 1 normal, later attempts bypass every cache layer
         (Cache Storage purge + cb= + cache:'reload') so a corrupt
         cached Wade cannot fail identically forever */
      var scene=await fetchGLB(url,SOFTWARE_GL?20000:35000,onProgress,
        attempt>0);
      if(scene)return scene;
    }catch(e){
      if(window.console)console.warn('hero GLB retry',url,attempt+1,e&&e.message);
      if(attempt===tries-1){
        /* last resort: the plain loader path (different cache /
           credentials handling than fetch on some desktop setups) */
        try{
          var v=(window.AETHERIA_ASSET_V)||'';
          var r=await Promise.race([
            new THREE.GLTFLoader().loadAsync(url+v+'&cb='+Date.now()),
            new Promise(function(resolve,reject){
              setTimeout(function(){reject(new Error('hero fallback timeout'));},
                SOFTWARE_GL?20000:35000);
            })]);
          if(r&&r.scene)return r.scene;
        }catch(e2){
          if(window.console)console.warn('hero GLB fallback failed',url,
            e2&&e2.message);
        }
      }
    }
    if(attempt<tries-1)
      await new Promise(function(res){setTimeout(res,1200*(attempt+1));});
  }
  return null;
}
function heroLoadFailed(msg){
  /* Wade failing must never dead-end the game: Play opens with a
     labelled temporary stand-in, exact Wade keeps retrying in the
     background (cache-bypass) and swaps in when verified. */
  window.__wadeLoadFailed=true;
  if(window.__recordLoadError)
    window.__recordLoadError('wade-'+msg,'assets/models/wade.glb',
      new Error(window.__wadeVerifyDebug||msg));
  if(window.__releasePlayFallback)
    window.__releasePlayFallback('wade '+msg);
  var btn=document.getElementById('enterBtn');
  if(btn&&window.__modulesReady){
    btn.disabled=false;btn.textContent='Play';
  }
  var st=document.getElementById('loadStatus');
  if(st&&window.__modulesReady)
    st.textContent='Ready — Wade still loading (temporary stand-in)';
  if(typeof toast==='function'&&typeof started!=='undefined'&&started)
    toast('Wade','Model still loading — temporary stand-in for now');
  /* background retry loop, ~5 minutes, then one last long wait */
  if(!window.__wadeRetryLoop){
    window.__wadeRetryLoop=true;
    (async function(){
      for(var i=0;i<30&&!window.__realWadeVisible;i++){
        await new Promise(function(r){setTimeout(r,10000);});
        if(typeof window.__retryWadeLoad==='function')
          window.__retryWadeLoad();
        /* wait for that attempt to finish before the next */
        for(var w=0;w<40&&window.__wadeRetrying;w++)
          await new Promise(function(r){setTimeout(r,1000);});
      }
      window.__wadeRetryLoop=false;
    })();
  }
  if(window.console)console.warn('hero gate fallback:',msg,
    window.__wadeVerifyDebug||'');
}
/* Wade counts as "in" only when the real mesh is in the scene graph,
   visible, correctly sized, and has actually drawn: an isolated
   64x64 render of a clone sharing his geometry/material proves the
   draw + texture/geometry upload in 1 draw call. The old verify
   rendered the WHOLE title scene (~1341 draws, 6.9-9.6 s on
   software GL) just to prove one mesh draws — that was most of
   wade-verify. Upload time is reported separately. */
async function verifyWadeVisible(){
  var verifyStart=Date.now();
  var deadline=Date.now()+45000;
  while(Date.now()<deadline){
    await new Promise(function(r){setTimeout(r,40);});
    if(!window.__realWade||typeof player==='undefined'||!player.root)
      continue;
    if(!player.root.visible&&
       !(typeof started!=='undefined'&&started)){
      window.__wadeVerifyDebug='root hidden';continue;}
    var node=player.root,inScene=false;
    while(node){if(node===scene){inScene=true;break;}node=node.parent;}
    if(!inScene){window.__wadeVerifyDebug='not in scene';continue;}
    var wadeMesh=typeof deformRigs!=='undefined'&&deformRigs.wade&&
      deformRigs.wade.mesh;
    if(!wadeMesh){window.__wadeVerifyDebug='no wade mesh';continue;}
    /* matrixWorld is stale until the first title frame renders
       (after the last module): without this update the box read
       geometry-local height 1.0, failed the 1.3-2.4 check, and
       verify waited ~25 s for animation.js + a frame. */
    player.root.updateMatrixWorld(true);
    var box=new THREE.Box3().setFromObject(wadeMesh);
    var size=new THREE.Vector3();box.getSize(size);
    if(size.y<1.3||size.y>2.4){
      window.__wadeVerifyDebug='box '+size.y.toFixed(2);continue;}
    /* isolated proof render: clone shares geometry + material, so
       this uploads Wade's buffers/textures and compiles his
       shader; scissor keeps fragment cost at 64x64 */
    var uploadT=Date.now(),draws=0,tris=0;
    try{
      var vScene=new THREE.Scene();
      vScene.add(new THREE.AmbientLight(0xffffff,1.2));
      var clone=new THREE.Mesh(wadeMesh.geometry,wadeMesh.material);
      clone.frustumCulled=false;
      vScene.add(clone);
      var vCam=new THREE.PerspectiveCamera(40,1,0.1,10);
      vCam.position.set(0,0,2.2);vCam.lookAt(0,0,0);
      var prevScissor=renderer.getScissorTest();
      var prevViewport=new THREE.Vector4();
      renderer.getViewport(prevViewport);
      renderer.setScissorTest(true);
      renderer.setScissor(0,0,64,64);
      renderer.setViewport(0,0,64,64);
      if(renderer.info)renderer.info.reset();
      renderer.render(vScene,vCam);
      if(renderer.info){
        draws=renderer.info.render.calls;
        tris=renderer.info.render.triangles;
      }
      renderer.setScissorTest(prevScissor);
      renderer.setViewport(prevViewport);
    }catch(e){
      window.__wadeVerifyDebug='render threw '+(e&&e.message);
      continue;
    }
    var uploadMs=Date.now()-uploadT;
    if(window.__wadeProfile){
      window.__wadeProfile.uploadMs=uploadMs;
      window.__wadeProfile.verifyMs=Date.now()-verifyStart;
      window.__wadeProfile.verifyDraws=draws;
      window.__wadeProfile.verifyTris=tris;
    }
    window.__wadeVerifyDebug='box '+size.x.toFixed(2)+'x'+
      size.y.toFixed(2)+'x'+size.z.toFixed(2)+
      ' isolated draws '+draws+' tris '+tris+
      ' upload '+uploadMs+'ms';
    if(draws<1||tris<10000)continue;
    window.__wadeBox={x:+size.x.toFixed(2),y:+size.y.toFixed(2),
      z:+size.z.toFixed(2)};
    window.__realWadeVisible=true;
    return true;
  }
  if(window.console)console.warn('Wade verify failed:',
    window.__wadeVerifyDebug);
  return false;
}
function releaseHeroGate(){
  /* hard gate: only a verified-on-screen real Wade releases Enter */
  if(!window.__realWadeVisible)return;
  window.__heroesPending=false;
  var wasFallback=window.__wadeFallback;
  window.__wadeFallback=false;
  if(wasFallback&&typeof toast==='function'&&
     typeof started!=='undefined'&&started)
    toast('Wade','The real Wade has arrived');
  if(!window.__readyAt)window.__readyAt=Date.now();
  if(window.console)console.info('Aetheria ready; Wade load ms',
    window.__wadeLoadMs);
  window.__wadeLoadFailed=false;
  var btn=document.getElementById('enterBtn');
  /* Wade may verify while later modules still build: only the
     loader's ready() (modules in) may show Ready/100%/Play. */
  if(!window.__modulesReady)return;
  if(window.__markReady){window.__markReady();return;}
  if(btn&&btn.disabled&&typeof started!=='undefined'&&!started){
    btn.disabled=false;btn.textContent='Play';
  }
  var st=document.getElementById('loadStatus');
  if(st)st.textContent='Ready';
}
(async function loadModels(){try{
  window.__modelsStreaming=true;
  if(THREE.GLTFLoader){
    /* Staged loading: heroes first (the player sees them at spawn),
       then forest, then buildings/props. The old all-at-once load
       parsed ~14 MB of GLBs in one burst — on phones that memory
       spike plus the full-res composer could kill the GPU context
       (black view). Each stage yields frames so the scene keeps
       rendering and the start screen stays alive. */
    var M={};
    /* Upgrade Dustfall & Homestead NPCs to lightweight articulated nova.glb
       clones (13k tris vs 89k wade.glb = -228k tris/frame on phones!) with
       real joint nodes so NPCs actually walk, swing arms, wave, and duck. */
    function upgradeNPCsWithArticulated(templateGlb){
      if(!templateGlb||typeof npcs==='undefined'||!npcs.length)return;
      var tints=[0xffdfc8,0xc8dced,0xe8d0b8,0xd0e4cc,0xe2d0e8];
      npcs.forEach(function(np,idx){
        try{
          var clone=templateGlb.clone(true);
          var tint=new THREE.Color(tints[idx%tints.length]);
          clone.traverse(function(o){
            if(o.isMesh){
              o.castShadow=!SOFTWARE_GL;
              if(o.material){
                o.material=o.material.clone();
                if(o.material.color)o.material.color.multiply(tint);
              }
            }
          });
          var rigN=charRigFromGLB(clone);
          rigN.root.name='npc-real-'+idx;
          rigN.root.userData.streamLive=true;
          rigN.root.userData.streamDist=IS_DESKTOP?100:65;
          rigN.root.position.set(np.x,heightAt(np.x,np.z),np.z);
          rigN.root.rotation.y=np.ry;
          if(np.c&&np.c.root)scene.remove(np.c.root);
          scene.add(rigN.root);
          np.c=rigN;np.heroClone=null;np.realGLB=true;
        }catch(e){}
      });
      window.__realNPCs=true;
      window.__heroNPCs=false;
    }
    window.__upgradeNPCsWithHero=upgradeNPCsWithArticulated;
    function swapWade(glb){
      if(window.__realWade)return true;
      if(!validateHeroGLB(glb,20000))return false;
      /* real image-to-3D Wade (single-mesh, unrigged): dummy joints +
         GPU vertex deformation, see assets/js/deform.js */
      var wu=makeUniforms(['uLegL','uLegR','uKneeL','uKneeR','uLegZL','uLegZR','uAnkL','uAnkR','uPelvisYaw',
        'uArmL','uArmR','uElbL','uElbR','uArmZL','uArmZR','uTwist','uLean','uTorsoRoll',
        'uShLiftL','uShLiftR','uHeadYaw','uHeadPitch','uHeadRoll',
        'uBreath','uCoat','uCoatSway','uSway','uMount']);
      var wrapped=wrapRealModel(glb,{kind:'wade',uniforms:wu,scale:1.82,
        rotY:-Math.PI/2,yOff:0.91,env:0.65});
      if(!wrapped)return false;
      /* full-detail material: verify the baked colour/normal/ORM
         maps actually arrived, keep them at full anisotropy so
         face + coat read close-up on desktop */
      var wm=wrapped.mesh.material;
      if(wm){
        if(wm.map){wm.map.colorSpace=THREE.SRGBColorSpace;
          wm.map.anisotropy=MAX_ANISO;}
        if(wm.normalMap){wm.normalMap.anisotropy=MAX_ANISO;
          if(wm.normalScale)wm.normalScale.set(1.25,1.25);}
        wm.roughness=Math.min(wm.roughness==null?1:wm.roughness,0.82);
        wm.metalness=0;
        if(wm.color)wm.color.setRGB(1.04,1.02,1.0);
      }
      window.__wadeModel={
        verts:wrapped.mesh.geometry.attributes.position.count,
        hasMap:!!(wm&&wm.map),hasNormal:!!(wm&&wm.normalMap),
        hasRough:!!(wm&&wm.roughnessMap),
        mapSize:wm&&wm.map&&wm.map.image?
          wm.map.image.width+'x'+wm.map.image.height:null};
      var rig=dummyCharRig();
      rig.root.add(wrapped.bob);
      rig.root.position.copy(player.root.position);
      rig.root.rotation.copy(player.root.rotation);
      scene.remove(player.root);rig.root.visible=true;
      scene.add(rig.root);player=rig;
      deformRigs.wade=wrapped;
      window.__realWade=true;
      if(window.console)console.info('Wade GLB in:',window.__wadeModel);
      return true;
    }
    function swapHorse(glb){
      if(window.__realHorse)return true;
      if(!validateHeroGLB(glb,20000))return false;
      /* real image-to-3D Ember (single-mesh, unrigged, saddle baked in):
         dummy joints + GPU vertex deformation, see assets/js/deform.js */
      var hu=makeUniforms(['uNeckPitch','uHeadPitch','uHeadYaw','uTailSway',
        'uTailLift','uEarL','uEarR','uBreath','uSpine','uTurnBend','uGallop','uLeap']);
      hu.uHips={value:new THREE.Vector4()};hu.uKnees={value:new THREE.Vector4()};
      hu.uFets={value:new THREE.Vector4()};
      var hwrapped=wrapRealModel(glb,{kind:'horse',uniforms:hu,scale:2.55,
        rotY:0,yOff:0.956,env:0.55});
      if(hwrapped){
        var hrig=dummyHorseRig();
        hrig.g.add(hwrapped.bob);
        hrig.g.position.copy(horse.g.position);
        hrig.g.rotation.copy(horse.g.rotation);
        scene.remove(horse.g);hrig.g.visible=true;
        scene.add(hrig.g);horse=hrig;
        deformRigs.horse=hwrapped;
        riderLift=0.68;
        window.__realHorse=true;
        return true;
      }
      return false;
    }
    /* Wade FIRST, alone: no parallel GLB downloads competing with
       the one model the player is waiting for. Enter unlocks only
       after verifyWadeVisible() proves the real mesh rendered. */
    var wadeRetrying=false;
    async function loadWadeAndVerify(){
      var btn=document.getElementById('enterBtn');
      /* background retries after fallback must not re-lock Play */
      if(btn&&!window.__wadeFallback&&
         !(typeof started!=='undefined'&&started)){
        btn.disabled=true;btn.textContent='Play';
      }
      if(window.__loadProgressReset&&!window.__wadeFallback)
        window.__loadProgressReset(84);
      window.__wadeLoadFailed=false;
      var wadeT=Date.now();
      /* Load user's OWN Wade rigged onto 49 real Mixamo bones in Blender
         (assets/models/wade-rigged.glb — 30.3k tris vs 89k unrigged,
         embedded Wade PBR maps, real Idle/Walk/Run skeletal clips). */
      var riggedOK=false;
      if(!window.__realWade&&!window.__heroRigged&&THREE.GLTFLoader){
        try{
          var rUrl='assets/models/wade-rigged.glb'+(window.AETHERIA_ASSET_V||'');
          var rGltf=await Promise.race([
            new Promise(function(res,rej){
              new THREE.GLTFLoader().load(rUrl,res,function(ev){
                if(ev&&ev.total&&window.__loadProgress)
                  window.__loadProgress(84+(ev.loaded/ev.total)*14,'Loading rigged Wade');
              },rej);
            }),
            new Promise(function(_,rej){
              setTimeout(function(){rej(new Error('wade-rigged timeout'));},20000);
            })
          ]);
          if(rGltf&&rGltf.scene&&rGltf.animations&&rGltf.animations.length){
            var hs=rGltf.scene;
            hs.traverse(function(o){
              if(o.isMesh){
                o.castShadow=!SOFTWARE_GL;o.receiveShadow=true;
                o.frustumCulled=false;
                var wm=o.material;
                if(wm){
                  if(wm.map){wm.map.anisotropy=MAX_ANISO;wm.map.colorSpace=THREE.SRGBColorSpace;}
                  if(wm.normalMap){wm.normalMap.anisotropy=MAX_ANISO;if(wm.normalScale)wm.normalScale.set(1.25,1.25);}
                  wm.roughness=Math.min(wm.roughness==null?1:wm.roughness,0.82);
                  wm.metalness=0;
                  if(wm.color)wm.color.setRGB(1.04,1.02,1.0);
                  wm.envMapIntensity=0.65;
                }
              }
            });
            /* Wade faces +Y in Blender -> -Z in glTF -> rotate PI so Wade faces +Z forward */
            hs.rotation.y=Math.PI;
            hs.scale.setScalar(1.0);
            var hMixer=new THREE.AnimationMixer(hs);
            var hActs={};
            var ONCE={sword_light_a:1,sword_light_b:1,sword_light_c:1,sword_light_d:1,
              sword_heavy:1,sword_aerial:1,dodge_roll:1,jump_start:1,jump_land:1,
              hit:1,death:1,pistol_shoot:1,emote:1};
            rGltf.animations.forEach(function(clip){
              var k=String(clip.name||'').toLowerCase();
              var act=hMixer.clipAction(clip);
              if(ONCE[k]){act.setLoop(THREE.LoopOnce,1);act.clampWhenFinished=true;}
              hActs[k]=act;
            });
            if(hActs.idle){hActs.idle.play();window.__heroActiveAnim='idle';}
            window.__heroMixer=hMixer;
            window.__heroActions=hActs;
            window.__heroHasCombatClips=!!(hActs.sword_light_a&&hActs.dodge_roll);
            window.__heroRigged=true;
            window.__realWade=true;
            var rigH=dummyCharRig();
            rigH.root.name='wade-rigged-root';
            rigH.root.add(hs);
            rigH.root.position.copy(player.root.position);
            rigH.root.rotation.copy(player.root.rotation);
            scene.remove(player.root);rigH.root.visible=true;
            scene.add(rigH.root);player=rigH;
            riggedOK=true;
            if(window.console)console.info('Wade 58-bone rigged GLB in ('+rGltf.animations.length+' CC0 clips):',Object.keys(hActs));
          }
        }catch(re){if(window.console)console.warn('wade-rigged fallback to wade.glb',re&&re.message);}
      }
      var glb=(riggedOK||window.__realWade)?true:
        await loadHeroGLB('assets/models/wade.glb',3,function(f){
        if(window.__loadProgress)window.__loadProgress(84+f*14,'Loading Wade');
      });
      window.__wadeLoadMs=Date.now()-wadeT;
      if(window.__loadStageDone)
        window.__loadStageDone('wade-gate-wait',wadeT);
      var swapT=Date.now();
      if(glb!==true&&!swapWade(glb)){
        heroLoadFailed('download');
        return false;
      }
      if(window.__loadStageDone)
        window.__loadStageDone('wade-swap',swapT);
      if(window.__loadProgress)window.__loadProgress(98,'Checking hero');
      var verifyT=Date.now();
      var verified=riggedOK?true:await verifyWadeVisible();
      if(window.__loadStageDone)
        window.__loadStageDone('wade-verify',verifyT);
      if(!verified){
        heroLoadFailed('verify');
        return false;
      }
      releaseHeroGate();
      return true;
    }
    window.__retryWadeLoad=function(){
      if(wadeRetrying||window.__realWadeVisible)return;
      wadeRetrying=true;window.__wadeRetrying=true;
      loadWadeAndVerify().then(
        function(){wadeRetrying=false;window.__wadeRetrying=false;},
        function(){wadeRetrying=false;window.__wadeRetrying=false;});
    };
    var wadeOK=await loadWadeAndVerify();
    /* Ember next, same rule: real GLB or invisible + error — but
       her 2.7 MB download/parse waits until the critical modules
       are in, so she never competes with Wade/module execution
       on the way to Ready (mobile especially). She streams in
       right after Ready, before/while the player taps Play. */
    for(var hw=0;hw<240&&!window.__modulesReady;hw++)
      await new Promise(function(r){setTimeout(r,250);});
    await new Promise(function(r){setTimeout(r,450);});
    if(!swapHorse(await loadHeroGLB('assets/models/horse.glb',3))){
      if(typeof showError==='function')
        showError('Ember is still on her way…');
      (async function retryHorse(){
        for(var i=0;i<24&&!window.__realHorse;i++){
          await new Promise(function(r){setTimeout(r,6000);});
          if(swapHorse(await loadHeroGLB('assets/models/horse.glb',1))){
            if(typeof toast==='function')toast('Ember','She is ready to ride');
            break;
          }
        }
        if(!window.__realHorse&&typeof showError==='function')
          showError('Ember could not load — reload to retry.');
      })();
    }
    /* Everything past Ember is non-essential for spawn: stream it
       after Play (or 6 s after Ready if the player lingers on the
       title) so its downloads/parses never compete with loading. */
    await (async function waitToStream(){
      /* Software GL: GLB parses below are synchronous chunks that
         blocked the main thread >30 s in the audit right after
         Play, competing with hero-water seeding. Non-essential
         models (Nova/car/trees/buildings) wait for a quieter
         window there; real GPUs stream smoothly after Play. */
      var until=Date.now()+(SOFTWARE_GL?120000:14000);
      var startedAt=0;
      while(Date.now()<until){
        if(typeof started!=='undefined'&&started){
          if(!startedAt)startedAt=Date.now();
          if(IS_DESKTOP||(!SOFTWARE_GL&&Date.now()-startedAt>1800)||Date.now()-startedAt>25000)return;
        }
        if(window.__readyAt&&Date.now()-window.__readyAt>
           (SOFTWARE_GL?60000:(IS_DESKTOP?1800:5000)))return;
        await new Promise(function(r){setTimeout(r,200);});
      }
    })();
    function swapNova(glb){
      if(window.__realNova)return true;
      if(!glb||!validateHeroGLB(glb,3000))return false;
      var npcTpl=glb.clone(true);
      var rig2=charRigFromGLB(glb);
      rig2.root.position.copy(cityChar.root.position);
      rig2.root.rotation.copy(cityChar.root.rotation);
      scene.remove(cityChar.root);scene.add(rig2.root);cityChar=rig2;
      window.__realNova=true;
      upgradeNPCsWithArticulated(npcTpl);
      return true;
    }
    if(!swapNova(await loadGLB('assets/models/nova.glb'))){
      (async function retryNova(){
        for(var i=0;i<12&&!window.__realNova;i++){
          await new Promise(function(r){setTimeout(r,8000);});
          if(swapNova(await loadGLB('assets/models/nova.glb',1)))break;
        }
      })();
    }
    M['supercar-gt']=await loadGLB('assets/models/supercar-gt.glb');
    M['supercar-coupe']=await loadGLB('assets/models/supercar.glb');
    M.supercar=M['supercar-gt']||M['supercar-coupe'];
    window.__gtCar=!!M['supercar-gt'];
    await nextFrame();
    /* --- swap supercar body, keep lights/cones/reflection --- */
    if(M.supercar){
      prepModel(M.supercar,1.85);
      if(M['supercar-coupe'])prepModel(M['supercar-coupe'],1.85);
      /* Flush widebody wheel stance + larger meaty tires/rims + crisp PBR materials
         so wheels are never hidden inside the fenders or flattened into dull grey. */
      function enhanceCarWheelsAndPBR(root,isGT){
        if(!root||root.userData.__wheelsEnhanced)return;
        root.userData.__wheelsEnhanced=true;
        var frontX=isGT?0.99:0.96, rearX=isGT?1.015:0.985;
        var sx=isGT?1.24:1.18, sr=isGT?1.09:1.07;
        var dy=isGT?0.033:0.026;
        ['wheelFL','wheelFR','wheelRL','wheelRR'].forEach(function(wn){
          var isLeft=wn.indexOf('L')>=0,isFront=wn.indexOf('F')>=0;
          var targetX=(isLeft?-1:1)*(isFront?frontX:rearX);
          var piv=nodeByName(root,wn+'_suspension')||nodeByName(root,wn+'_steer');
          if(piv){
            piv.position.x=targetX;
            piv.position.y+=dy;
            piv.userData.baseY=piv.position.y;
          }
          var sp=nodeByName(root,wn+'_spin');
          if(sp)sp.scale.set(sx,sr,sr);
        });
        root.traverse(function(o){
          if(!o.isMesh)return;
          o.castShadow=!SOFTWARE_GL;
          o.receiveShadow=true;
          var mats=Array.isArray(o.material)?o.material:[o.material];
          mats.forEach(function(m){
            if(!m)return;
            if(m.map)m.map.anisotropy=MAX_ANISO;
            if(m.name==='Tire'){
              m.color.setHex(0x282a2e);m.roughness=0.90;m.metalness=0.02;m.envMapIntensity=0.45;
            }else if(m.name==='RimDark'){
              m.color.setHex(0x98a2b0);m.roughness=0.18;m.metalness=0.96;m.envMapIntensity=2.35;
            }else if(m.name==='Chrome'){
              m.color.setHex(0xf0f4f8);m.roughness=0.08;m.metalness=1.0;m.envMapIntensity=2.7;
            }else if(m.name==='BrakeDisc'){
              m.color.setHex(0xcbd2da);m.roughness=0.28;m.metalness=0.92;m.envMapIntensity=1.9;
            }else if(m.name==='Caliper'){
              m.color.setHex(0xe82128);m.roughness=0.30;m.metalness=0.45;m.envMapIntensity=1.6;
            }else if(m.name==='MirrorGlass'){
              m.roughness=0.02;m.metalness=1.0;m.envMapIntensity=2.9;
            }else if(m.name==='TailLight'){
              m.emissiveIntensity=Math.max(m.emissiveIntensity||0,2.8);
            }else if(m.name==='HeadLight'){
              m.emissiveIntensity=Math.max(m.emissiveIntensity||0,1.25);
            }else if(m.name==='Paint'){
              m.envMapIntensity=2.45;
              if('clearcoat' in m){m.clearcoat=1;m.clearcoatRoughness=0.03;}
              m.roughness=0.15;m.metalness=0.78;
            }else if(m.name==='Glass'){
              m.envMapIntensity=2.8;m.roughness=0.04;
            }
          });
        });
      }
      enhanceCarWheelsAndPBR(M.supercar,!!M['supercar-gt']);
      if(M['supercar-coupe']&&M['supercar-coupe']!==M.supercar)
        enhanceCarWheelsAndPBR(M['supercar-coupe'],false);
      /* hide the WHOLE procedural car, wheel pivot groups included */
      carGroup.children.slice().forEach(function(ch){
        if(carLightCones.indexOf(ch)>=0||carFlames.indexOf(ch)>=0||
           ch.name==='carStreak'||ch.name==='carTailGlow'||
           ch.isLight||ch===carHeadlight.target)return;
        ch.visible=false;
      });
      window.__gtCarModel=M.supercar;
      carGroup.add(M.supercar);
      if(M['supercar-coupe']&&M['supercar-coupe']!==M.supercar){
        M['supercar-coupe'].visible=false;
        window.__coupeCarModel=M['supercar-coupe'];
        carGroup.add(M['supercar-coupe']);
      }
      if(typeof window.__spawnRealParkedFleet==='function'){
        window.__spawnRealParkedFleet(M['supercar-gt']||M.supercar,M['supercar-coupe']);
      }
      if(typeof window.setActiveVehicle==='function')
        window.setActiveVehicle(window.__activeVehicle||'gt',false);
      if(typeof window.__mergeCarGT==='function')
        window.__mergeCarGT(M.supercar);
      else if(typeof mergeStaticGroup==='function')
        mergeStaticGroup(M.supercar);
      carWheels=['wheelFL','wheelFR','wheelRL','wheelRR'].map(function(n){
        return nodeByName(M.supercar,n+'_spin');}).filter(Boolean);
      carSteerWheels=['wheelFL','wheelFR'].map(function(n){
        return nodeByName(M.supercar,n+'_steer');}).filter(Boolean);
      window.__carRig={
        suspension:['wheelFL','wheelFR','wheelRL','wheelRR'].map(function(n){
          var nd=nodeByName(M.supercar,n+'_suspension');
          if(nd)nd.userData.baseY=nd.position.y;
          return nd;}).filter(Boolean),
        doorL:nodeByName(M.supercar,'doorL'),
        doorR:nodeByName(M.supercar,'doorR'),
        hood:nodeByName(M.supercar,'hood'),
        interior:nodeByName(M.supercar,'interior'),
        paintMats:[]};
      window.__carDoorsOpen=false;window.__carHoodOpen=false;
      M.supercar.traverse(function(o){
        if(o.isMesh){
          var mats=Array.isArray(o.material)?o.material:[o.material];
          mats.forEach(function(m){
            if(m.name==='TailLight'){carTailMat=m;
              m.emissiveIntensity=Math.max(m.emissiveIntensity||0,2.8);}
            if(m.name==='HeadLight')carHeadMat=m;
            if(m.name==='Paint'){m.envMapIntensity=2.45;
              if('clearcoat' in m){m.clearcoat=1;m.clearcoatRoughness=0.03;}
              m.roughness=0.15;
              if(window.__carRig&&window.__carRig.paintMats.indexOf(m)<0)
                window.__carRig.paintMats.push(m);}
            if(m.name==='Glass'){m.envMapIntensity=2.8;
              m.roughness=Math.min(m.roughness==null?0.08:m.roughness,0.04);}
          });
        }
      });
      /* adjustable paint / dust / wear (toolbar + console) */
      window.AETHERIA_GT={
        paint:'#c8121f',dust:0,wear:0,
        apply:function(){
          var base=new THREE.Color(this.paint);
          var dusty=new THREE.Color(0x9a8468);
          var col=base.clone().lerp(dusty,this.dust*0.55);
          (window.__carRig?window.__carRig.paintMats:[]).forEach(function(m){
            m.color.copy(col);
            m.roughness=0.15+this.dust*0.5+this.wear*0.25;
            if('clearcoat' in m){
              m.clearcoat=Math.max(0,1-this.dust*0.8-this.wear*0.5);
              m.clearcoatRoughness=0.03+this.wear*0.3;}
          }.bind(this));
        },
        setPaint:function(hex){this.paint=hex;this.apply();},
        setDust:function(v){this.dust=clamp(v,0,1);this.apply();},
        setWear:function(v){this.wear=clamp(v,0,1);this.apply();}
      };
      window.AETHERIA_GT.apply();
    }
    if(IS_DESKTOP)await warmupShaders();
    /* Twiggy-EQUIVALENT species templates (assets/js/twiggy.js —
       seeded growth rules, geometric leaves, roots, bark, vertex
       wind; NOT an actual Twiggy GLB export, it has no API).
       Two seed variants per species so the forest is not one
       repeated silhouette. */
    var species=['twig-oak','twig-beech','twig-birch','twig-willow',
      'twig-pine','twig-spruce','twig-shrub'];
    for(var ki=0;ki<species.length;ki++){
      var k=species[ki],spName=k.slice(5);
      M[k]=makeTwiggyTree(spName,1000+ki*733);
      M[k+'-b']=makeTwiggyTree(spName,5000+ki*911);
      if(!IS_DESKTOP)await nextFrame();
    }
    await nextFrame();
    /* Per-species real proportions. The GLBs are ~9-10 m tall with
       7-15 m canopies; the old uniform 0.8-1.55 scale made every
       tree a giant identical blob. Each species now gets its own
       height range, canopy width factor and leaf tint family, and
       every instance varies in height, width, lean, rotation and
       hue so the same model reads as many different trees. */
    var SPECIES={
      'twig-oak':   {h:[8.5,12.5],w:0.95,tint:[1.0,1.02,0.94]},
      'twig-beech': {h:[9,13],    w:0.85,tint:[0.98,1.03,0.95]},
      'twig-birch': {h:[8,11.5],  w:0.72,tint:[1.04,1.05,0.98]},
      'twig-willow':{h:[6.5,9.5], w:1.05,tint:[1.0,1.04,0.92]},
      'twig-pine':  {h:[10,15],   w:0.78,tint:[0.96,1.0,0.94]},
      'twig-spruce':{h:[11,16],   w:0.62,tint:[0.94,1.0,0.96]},
      'twig-shrub': {h:[1.6,2.8], w:1.1, tint:[1.0,1.03,0.94]}
    };
    var placements={};species.forEach(function(s){placements[s]=[];});
    var litterList=[];
    var treeTries=0;
    var treeMaxTries=SOFTWARE_GL?400:(IS_DESKTOP?18000:5200);
    var treeTarget=SOFTWARE_GL?24:(IS_DESKTOP?430:120);
    while(modelStats.trees<treeTarget&&treeTries++<treeMaxTries){
      var ta=rr(0,6.283),trad=22+Math.pow(rnd(),0.62)*260;
      var tx=Math.cos(ta)*trad,tz=Math.sin(ta)*trad;
      var th=heightAt(tx,tz);
      if(th<0.45||th>26)continue;
      if(Math.hypot(tx-145,tz-95)<84)continue;
      if(window.__isClearOfVehicles&&!window.__isClearOfVehicles(tx,tz,6.8))continue;
      if(Math.abs(tx-riverX(tz))<9.5)continue;
      if(pathDist(tx,tz)<6.2)continue;
      var td2=Math.hypot(tx-TOWN.x,tz-TOWN.z);
      if(td2<24)continue;
      var slopeT=Math.max(Math.abs(heightAt(tx+2,tz)-th),Math.abs(heightAt(tx,tz+2)-th))/2;
      if(slopeT>0.58)continue;
      /* spacing: no two trunks inside 4.5 m (merged canopies read
         as one blob and colliders stack) */
      var tooClose=false;
      for(var tpi=Math.max(0,treePts.length-260);tpi<treePts.length;tpi++){
        var tp0=treePts[tpi];
        if(Math.abs(tp0.x-tx)<4.5&&Math.abs(tp0.z-tz)<4.5&&
           Math.hypot(tp0.x-tx,tp0.z-tz)<4.5){tooClose=true;break;}
      }
      if(tooClose)continue;
      /* biome scatter: moisture (river/lake distance) + elevation
         + slope choose the species, Twiggy-style */
      var riverD=Math.abs(tx-riverX(tz));
      var lakeD=(typeof lakeDist==='function')?lakeDist(tx,tz):999;
      var moisture=Math.exp(-Math.pow(Math.min(riverD,lakeD+14)/24,2));
      var roll=rnd(),sp;
      if(moisture>0.45&&th<12&&roll<0.72)sp='twig-willow';
      else if(th>17)sp=roll<0.55?'twig-spruce':'twig-pine';
      else if(th>11)sp=roll<0.42?'twig-pine':(roll<0.72?'twig-spruce':'twig-birch');
      else if(slopeT>0.42)sp=roll<0.6?'twig-pine':'twig-shrub';
      else if(td2<75&&roll<0.4)sp=roll<0.2?'twig-beech':'twig-oak';
      else if(roll<0.30)sp='twig-oak';
      else if(roll<0.50)sp='twig-beech';
      else if(roll<0.64)sp='twig-birch';
      else if(roll<0.76)sp='twig-pine';
      else if(roll<0.84)sp=moisture>0.25?'twig-willow':'twig-oak';
      else if(roll<0.93)sp='twig-shrub';
      else sp='twig-spruce';
      var spec=SPECIES[sp];
      var targetH=rr(spec.h[0],spec.h[1]);
      placements[sp].push({x:tx,z:tz,y:th-0.36-slopeT*0.85,ry:rr(0,6.283),
        targetH:targetH,wob:rr(0.85,1.18),wob2:rr(0.85,1.18),
        lean:rr(-0.04,0.04),lean2:rr(-0.04,0.04),
        bright:rr(0.95,1.28),hueJit:rr(-0.09,0.09)});
      colliders.push({x:tx,z:tz,r:0.42+targetH*0.028});
      treePts.push({x:tx,z:tz,s:targetH/9,hs:1.15,ry:0,lean:0,hue:rnd()});
      /* leaf-litter / contact disc under every GLB tree */
      litterList.push({x:tx,z:tz,y:th+0.045,r:targetH*0.2*spec.w,
        c:[rr(0.32,0.5),rr(0.3,0.42),rr(0.16,0.24)]});
      modelStats.trees++;
      var zone=(tz<0?'N':'S')+(tx<0?'W':'E')+(trad>150?'-far':'-near');
      modelStats.zones[zone]=(modelStats.zones[zone]||0)+1;
    }
    /* showcase grove near spawn: one of each species at readable
       distance so the biome variety is visible immediately */
    [['twig-oak',15,-17],['twig-beech',-17,-13],['twig-birch',21,3],
     ['twig-willow',-21,7],['twig-pine',11,-29],['twig-spruce',-13,-31],
     ['twig-shrub',8,-11],['twig-shrub',-9,-9]].forEach(function(g){
      var gx=g[1],gz=58+g[2],gh=heightAt(gx,gz);
      if(gh<0.45||pathDist(gx,gz)<4.6)return;
      if(window.__isClearOfVehicles&&!window.__isClearOfVehicles(gx,gz,6.8))return;
      var gspec=SPECIES[g[0]];
      placements[g[0]].push({x:gx,z:gz,y:gh-0.15,ry:rr(0,6.283),
        targetH:rr(gspec.h[0],gspec.h[1])*0.92,wob:1,wob2:1,
        lean:0,lean2:0,bright:1.18,hueJit:0});
      colliders.push({x:gx,z:gz,r:0.55});
      treePts.push({x:gx,z:gz,s:1.1,hs:1.15,ry:0,lean:0,hue:rnd()});
    });
    for(var spi=0;spi<species.length;spi++){
     for(var variant=0;variant<2;variant++){
      var sp=species[spi];
      var tpl=M[sp+(variant?'-b':'')];
      var list=placements[sp].filter(function(_,idx){return idx%2===variant;});
      if(!tpl||!list.length)continue;
      prepModel(tpl,0.3);
      var spec=SPECIES[sp];
      var srcMeshes=[];
      tpl.traverse(function(o){if(o.isMesh)srcMeshes.push(o);});
      /* measure the model so scale = real metres, not guesswork */
      var bbox=new THREE.Box3().setFromObject(tpl);
      var geoH=Math.max(1,bbox.max.y-bbox.min.y);
      /* leaf material: wind sway + slight translucency feel +
         alpha-tested depth so shadows dapple through the canopy */
      srcMeshes.forEach(function(src){
        var mats=Array.isArray(src.material)?src.material:[src.material];
        mats.forEach(function(m){
          if(!m)return;
          if(m.alphaTest>0||/leaf|leaves|canopy|needle/i.test(m.name||'')){
            /* leaf-cluster cards: crisper alpha edge + mipmaps/aniso 4 + wind + translucency */
            if(m.map){
              m.alphaTest=Math.max(m.alphaTest,0.34);
              m.map.generateMipmaps=true;
              m.map.minFilter=THREE.LinearMipmapLinearFilter;
              m.map.magFilter=THREE.LinearFilter;
              m.map.anisotropy=Math.min(4,MAX_ANISO||4);
              m.map.needsUpdate=true;
            }
            patchLeafWind(m,IS_DESKTOP?0.16:0.11,geoH);
            m.side=THREE.DoubleSide;
            if(m.map&&!m.emissiveMap){
              m.emissive=new THREE.Color(0x1c2c12);
              m.emissiveMap=m.map;m.emissiveIntensity=0.15;
            }
            m.roughness=0.72;m.envMapIntensity=0.52;
          }else{
            m.roughness=0.84; /* bark catches soft sky/side sheen */
            m.envMapIntensity=0.42;
            if(m.map)m.map.anisotropy=MAX_ANISO;
            /* scanned-bark detail over the GLB bark albedo */
            if(window.SCAN_PBR&&!m.userData.scanPBR)
              window.SCAN_PBR.applyPBR(m,
                {normalMap:window.SCAN_PBR.bark.normalMap,
                 ormMap:window.SCAN_PBR.bark.ormMap},0.55,0.65);
          }
        });
      });
      /* 85 m grid-cell chunks: frustum + shadow + distance culling
         (the old 8 sectors still submitted ~half the forest) */
      var chunks={};
      list.forEach(function(pl){
        var key=Math.floor(pl.x/85)+','+Math.floor(pl.z/85);
        (chunks[key]=chunks[key]||[]).push(pl);
      });
      Object.keys(chunks).forEach(function(key){
        var items=chunks[key];
        srcMeshes.forEach(function(src){
          var geo=src.geometry;
          var groups=geo.groups&&geo.groups.length?geo.groups:[{start:0,count:Infinity,materialIndex:0}];
          groups.forEach(function(gr){
            var mat=Array.isArray(src.material)?src.material[gr.materialIndex]:src.material;
            var gUse=geo;
            if(gr.count!==Infinity){
              gUse=geo.clone();
              gUse.setDrawRange(gr.start,gr.count);
            }
            var im=new THREE.InstancedMesh(gUse,mat,items.length);
            var d=new THREE.Object3D(),col=new THREE.Color();
            items.forEach(function(pl,i){
              var sy=pl.targetH/geoH;
              d.position.set(pl.x,pl.y,pl.z);
              d.rotation.set(pl.lean,pl.ry,pl.lean2);
              d.scale.set(sy*spec.w*pl.wob,sy,sy*spec.w*pl.wob2);
              d.updateMatrix();
              im.setMatrixAt(i,d.matrix);
              var b=pl.bright;
              col.setRGB(
                clamp(spec.tint[0]*b+pl.hueJit,0.2,1.35),
                clamp(spec.tint[1]*b,0.2,1.35),
                clamp(spec.tint[2]*b-pl.hueJit*0.6,0.2,1.35));
              im.setColorAt(i,col);
            });
            im.castShadow=!SOFTWARE_GL;im.receiveShadow=true;
            if(mat&&mat.alphaTest>0&&mat.map){
              var depth=new THREE.MeshDepthMaterial({
                depthPacking:THREE.RGBADepthPacking,
                map:mat.map,alphaTest:mat.alphaTest});
              patchLeafWind(depth,IS_DESKTOP?0.16:0.11,geoH);
              im.customDepthMaterial=depth;
            }
            im.computeBoundingSphere();
            if(typeof registerChunk==='function')
              registerChunk(im,im.boundingSphere.center.x,
                im.boundingSphere.center.z,im.boundingSphere.radius,
                {maxDist:IS_DESKTOP?340:230,castDist:IS_DESKTOP?100:64});
            scene.add(im);
          });
        });
      });
      await nextFrame(); /* yield between species: no long task */
     }
    }
    if(IS_DESKTOP)await warmupShaders();
    /* litter discs: soft dark ground contact under the forest */
    if(litterList.length&&typeof texAO!=='undefined'){
      var litterGeo=new THREE.CircleGeometry(1,20);
      litterGeo.rotateX(-Math.PI/2);
      var litterMat=new THREE.MeshBasicMaterial({map:texAO,transparent:true,
        opacity:0.2,depthWrite:false});
      var litter=instanced(litterGeo,litterMat,litterList.map(function(it){
        return{p:new THREE.Vector3(it.x,it.y,it.z),ry:rr(0,6.28),
          s:new THREE.Vector3(it.r,1,it.r*rr(0.8,1)),
          c:new THREE.Color(it.c[0],it.c[1],it.c[2])};
      }),false,{maxDist:240});
      litter.renderOrder=1;litter.receiveShadow=false;
    }
    await nextFrame();
    var buildingModels=await loadSet(['cabin','barn','storefront','house','church',
      'prop-barrel','prop-crate','prop-lantern','prop-boulder','prop-fence','prop-signpost']);
    Object.keys(buildingModels).forEach(function(k){M[k]=buildingModels[k];});
    await nextFrame();
    /* --- buildings across the map: hamlets, farmsteads, suburbs --- */
    ['cabin','barn','storefront','house','church'].forEach(function(k){
      if(M[k]){prepModel(M[k],0.4);M[k]=mergeTemplate(M[k]);}
    });
    function hamlet(cx,cz,name,sub){
      var spot=findSpot(cx,cz);
      if(!spot)return;
      var hx=spot[0],hz=spot[1],baseRy=rr(0,6.283);
      var kinds=SOFTWARE_GL?['storefront','cabin','church']:
        ['storefront','cabin','house','church','cabin'];
      kinds.forEach(function(kind,i){
        if(!M[kind])return;
        var a=baseRy+i/kinds.length*6.283;
        var bx=hx+Math.cos(a)*rr(11,16),bz=hz+Math.sin(a)*rr(11,16);
        var bs=findSpot(bx,bz);
        if(!bs)return;
        placeBuilding(M[kind],kind,bs[0],bs[1],Math.atan2(hx-bs[0],hz-bs[1]),rr(0.92,1.08));
        if(rnd()<0.8)barrel(bs[0]+rr(-5,5),bs[1]+rr(-5,5));
        if(rnd()<0.7)crate(bs[0]+rr(-5,5),bs[1]+rr(-5,5),rr(0,3));
      });
      if(typeof fenceRunGated==='function'){
        fenceRunGated(hx-18,hz+18,hx+18,hz+18,0.5,4.8);
        fenceRun(hx+18,hz+18,hx+18,hz-18);
        fenceRunGated(hx-18,hz-18,hx+18,hz-18,0.5,4.8);
        fenceRun(hx-18,hz-18,hx-18,hz+18);
      }else{
        fenceRun(hx-14,hz+14,hx+14,hz+14);
        fenceRun(hx+14,hz+14,hx+14,hz-6);
      }
      landmarks.push({x:hx,z:hz,r:30,name:name,sub:sub,found:false});
    }
    hamlet(-155,-72,'Pinefall Hamlet','A frontier village in the west pines');
    hamlet(84,-178,'Southfork','Storefronts and a white church');
    hamlet(-188,88,'Willow Bend','Cherry trees by the western fields');
    hamlet(-72,188,'Northgate Farm Village','Barns, fences and quiet lanes');
    hamlet(192,-58,'Eastwatch','The last stop before the high rim');
    hamlet(98,198,'Lakeshore Houses','Suburb homes north of Neon City');
    hamlet(-228,-168,'Far Pine Camp','Log cabins at the cold western rim');
    hamlet(224,196,'Sunrise Terrace','Houses catching first light past the city');
    hamlet(-196,214,'Mesa View','A church and storefronts under the high rim');
    /* town upgrades */
    if(M.church)placeBuilding(M.church,'church',-60,-16,Math.PI/2,1);
    if(M.storefront)placeBuilding(M.storefront,'storefront',-25,-36,0.4,1);
    /* scattered farmsteads in every direction */
    var farmTries=0,farms=0;
    var farmTarget=SOFTWARE_GL?6:(IS_DESKTOP?26:14);
    while(farms<farmTarget&&farmTries++<700){
      var fa=rr(0,6.283),frad=70+Math.pow(rnd(),0.8)*195;
      var fx=Math.cos(fa)*frad,fz=Math.sin(fa)*frad;
      if(!flatSpot(fx,fz,0.3))continue;
      if(Math.hypot(fx-TOWN.x,fz-TOWN.z)<55)continue;
      var fry=rr(0,6.283);
      if(M.barn)placeBuilding(M.barn,'barn',fx,fz,fry,rr(0.9,1.1));
      var hx2=fx+Math.cos(fry+1.2)*15,hz2=fz+Math.sin(fry+1.2)*15;
      if(flatSpot(hx2,hz2,0.3)&&M.cabin)placeBuilding(M.cabin,'cabin',hx2,hz2,fry+rr(-0.4,0.4),1);
      if(typeof fenceRunGated==='function'){
        fenceRunGated(fx-12,fz+12,fx+12,fz+12,0.5,4.2);
        fenceRun(fx+12,fz+12,fx+12,fz-12);
        fenceRun(fx-12,fz-12,fx+12,fz-12);
        fenceRun(fx-12,fz-12,fx-12,fz+12);
      }else{
        fenceRun(fx-11,fz+11,fx+11,fz+11);
        fenceRun(fx+11,fz+11,fx+11,fz-9);
      }
      barrel(fx+rr(-6,6),fz+rr(-6,6));
      crate(fx+rr(-6,6),fz+rr(-6,6),rr(0,3));
      farms++;
    }
    /* Neon City suburbs outside ALL road corridors: real GLB buildings */
    if(M.house||M.storefront||M.cabin){
      var subCount=IS_DESKTOP?16:8;
      for(var hi=0;hi<subCount;hi++){
        var ha=hi/subCount*6.283;
        var rad=rr(102,124);
        var hxx=145+Math.cos(ha)*rad,hzz=95+Math.sin(ha)*rad;
        if(Math.abs(hxx)>275||Math.abs(hzz)>275)continue;
        if(Math.abs(hxx-riverX(hzz))<12)continue;
        /* Keep every Neon City road & exit corridor completely clear */
        if(Math.abs(hxx-145)<18||Math.abs(hzz-95)<18)continue;
        if(Math.abs(hxx-105)<14||Math.abs(hxx-185)<14)continue;
        if(Math.abs(hzz-55)<14||Math.abs(hzz-135)<14)continue;
        if(!flatSpot(hxx,hzz,0.45)&&heightAt(hxx,hzz)>14)continue;
        var kind=rad<108&&M.storefront?'storefront':(M.house?'house':'cabin');
        if(!M[kind])continue;
        placeBuilding(M[kind],kind,hxx,hzz,Math.atan2(145-hxx,95-hzz)+Math.PI,rr(0.95,1.10));
      }
    }
    /* far props so the rim is not empty: rocks, bushes, logs */
    var farRocks=[],farBushes=[],farLogs=[];
    for(var fi=0;fi<(SOFTWARE_GL?120:(IS_DESKTOP?980:480));fi++){
      var pa=rr(0,6.283),prad=120+Math.pow(rnd(),0.7)*165;
      var px=Math.cos(pa)*prad,pz=Math.sin(pa)*prad,ph=heightAt(px,pz);
      if(ph<0.4||ph>34||Math.hypot(px-145,pz-95)<84)continue;
      if(window.__isClearOfVehicles&&!window.__isClearOfVehicles(px,pz,6.0))continue;
      if(fi%3===0){
        var frx=rr(0.7,2.6),fry=rr(0.5,1.6),frz=rr(0.7,2.2);
        farRocks.push({p:new THREE.Vector3(px,ph-0.3,pz),ry:rr(0,6.28),
          rx:rr(-0.3,0.3),s:new THREE.Vector3(frx,fry,frz),
          c:tmpCol.setHSL(0.08,rr(0.03,0.1),rr(0.42,0.62)).clone()});
        var fRad=Math.max(frx,frz)*0.72;
        if(fRad>=0.55)colliders.push({x:px,z:pz,r:fRad});
      }else if(fi%3===1)farBushes.push({p:new THREE.Vector3(px,ph+0.3,pz),ry:rr(0,6.28),
        s:new THREE.Vector3(rr(0.8,1.9),rr(0.55,1.1),rr(0.8,1.9)),
        c:tmpCol.setHSL(0.24+rnd()*0.06,rr(0.28,0.44),rr(0.42,0.58)).clone()});
      else farLogs.push({p:new THREE.Vector3(px,ph+0.18,pz),ry:rr(0,6.28),rz:Math.PI/2,
        s:new THREE.Vector3(rr(0.9,1.6),rr(0.9,1.7),rr(0.9,1.6))});
    }
    if(farRocks.length)instanced(window.SCAN_ROCK.lod1,MAT.scanRock,farRocks,true,{maxDist:320});
    if(farBushes.length)instanced(smoothGeo(new THREE.IcosahedronGeometry(0.85,1)),MAT.leaf,farBushes,false,{maxDist:270});
    if(farLogs.length)instanced(new THREE.CylinderGeometry(0.17,0.22,2.6,8),MAT.trunk,farLogs,true,{maxDist:260});
    /* Infinigen-style procedural principles (Infinigen itself is a
       Blender pipeline and was not run here): biome rules drive scatter
       - moisture near river -> ferns/bushes, slope -> boulder clusters,
       elevation -> sparse hardy bushes; children cluster around parents
       with log-normal-ish size variation and material tint variation. */
    var biomeBush=[],biomeRock=[],biomeFern=[];
    var biomeN=SOFTWARE_GL?60:(IS_DESKTOP?820:380);
    for(var bi2=0;bi2<biomeN;bi2++){
      var ba=rr(0,6.283),brad=18+Math.pow(rnd(),0.75)*258;
      var bx3=Math.cos(ba)*brad,bz3=Math.sin(ba)*brad,bh=heightAt(bx3,bz3);
      if(bh<0.35||bh>32||Math.hypot(bx3-145,bz3-95)<84||pathDist(bx3,bz3)<2.6)continue;
      if(window.__isClearOfVehicles&&!window.__isClearOfVehicles(bx3,bz3,6.0))continue;
      var moisture=Math.exp(-Math.pow(Math.abs(bx3-riverX(bz3))/26,2));
      var slopeB=Math.max(Math.abs(heightAt(bx3+2,bz3)-bh),Math.abs(heightAt(bx3,bz3+2)-bh))/2;
      var kids=1+Math.floor(rnd()*3);
      for(var ki=0;ki<kids;ki++){
        var kx=bx3+rr(-2.6,2.6),kz=bz3+rr(-2.6,2.6),kh=heightAt(kx,kz);
        if(kh<0.3)continue;
        var sizeK=Math.exp(rr(-0.45,0.55));
        if(slopeB>0.42&&rnd()<0.75){
          var brx=sizeK*rr(0.7,1.7),bry=sizeK*rr(0.5,1.1),brz=sizeK*rr(0.7,1.5);
          biomeRock.push({p:new THREE.Vector3(kx,kh-0.25*sizeK,kz),ry:rr(0,6.28),rx:rr(-0.35,0.35),
            s:new THREE.Vector3(brx,bry,brz),
            c:tmpCol.setHSL(0.08,rr(0.02,0.09),rr(0.4,0.64)).clone()});
          var bRad=Math.max(brx,brz)*0.72;
          if(bRad>=0.55)colliders.push({x:kx,z:kz,r:bRad});
        }else if(moisture>0.45&&rnd()<0.7){
          biomeFern.push({p:new THREE.Vector3(kx,kh-0.02,kz),ry:rr(0,6.28),
            s:new THREE.Vector3(sizeK*rr(0.9,1.6),sizeK*rr(0.8,1.5),1),
            c:tmpCol.setHSL(0.25+rnd()*0.05,rr(0.30,0.46),rr(0.42,0.58)).clone()});
        }else{
          biomeBush.push({p:new THREE.Vector3(kx,kh+0.3*sizeK,kz),ry:rr(0,6.28),
            s:new THREE.Vector3(sizeK*rr(0.7,1.5),sizeK*rr(0.5,0.95),sizeK*rr(0.7,1.5)),
            c:tmpCol.setHSL(0.23+rnd()*0.07,rr(0.28,0.44),rr(0.42,0.58)).clone()});
        }
      }
    }
    if(biomeRock.length)instanced(window.SCAN_ROCK.lod1,MAT.scanRock,biomeRock,true,{maxDist:300});
    if(biomeBush.length)instanced(smoothGeo(new THREE.IcosahedronGeometry(0.85,1)),MAT.leaf,biomeBush,false,{maxDist:260});
    if(biomeFern.length){
      var fernGeo2=new THREE.PlaneGeometry(1.5,1.05);fernGeo2.translate(0,0.48,0);
      var fernMat2=new THREE.MeshStandardMaterial({map:texGrassBlade,alphaTest:0.4,
        side:THREE.DoubleSide,roughness:0.95,color:0xa9c48e});
      instanced(fernGeo2,fernMat2,biomeFern,false,{maxDist:150,cell:60});
      instanced(fernGeo2,fernMat2,biomeFern.map(function(f){
        return{p:f.p,ry:f.ry+Math.PI/2,s:f.s,c:f.c};}),false,
        {maxDist:150,cell:60});
    }
    /* --- GLB props placed from assets/maps/frontier.json propSpots --- */
    (MAP_FRONTIER.propSpots||[]).forEach(function(sp){
      var tpl=M[sp.model];if(!tpl)return;
      var p=mergeTemplate(tpl.clone(true));prepModel(p,0.5);
      if(sp.model==='prop-boulder'&&window.SCAN_PBR){
        p.traverse(function(o){
          if(o.isMesh&&o.material&&!o.material.userData.scanPBR)
            window.SCAN_PBR.applyPBR(o.material,
              {normalMap:window.SCAN_PBR.rock.normalMap,
               ormMap:window.SCAN_PBR.rock.ormMap},0.8,0.8);
        });
      }
      p.position.set(sp.x,heightAt(sp.x,sp.z)+(sp.y||0)-((typeof slopeAt==='function')?slopeAt(sp.x,sp.z)*0.3:0),sp.z);
      p.rotation.y=sp.ry||0;scene.add(p);
      p.userData.streamDist=IS_DESKTOP?140:115;
      if(typeof registerStreamable==='function')registerStreamable(p);
      else (window.__pendingStreamables=window.__pendingStreamables||[]).push(p);
      colliders.push({x:sp.x,z:sp.z,r:sp.model==='prop-boulder'?0.9:0.45});
    });
    /* --- Reuse ALL 7 sculpted tree GLBs & 6 prop GLBs across the world
       via InstancedMesh: zero extra storage, low draw calls, crisp shadows! --- */
    if(!SOFTWARE_GL){
      var glbTreeNames=['tree-oak','tree-pine','tree-cherry','tree-maple','tree-birch','tree-willow','tree-dead'];
      var glbTreeSet=await loadSet(glbTreeNames);
      await nextFrame();
      var forestLodSet={};
      try{forestLodSet=await loadSet(['tree-pine-lod','tree-oak-lod','tree-willow-lod']);}catch(_fl){}
      if(typeof window.__installForestGLBs==='function'){
        window.__installForestGLBs(Object.assign({},glbTreeSet,forestLodSet));
      }
      if(typeof window.__upgradeCityTrees==='function')window.__upgradeCityTrees(Object.assign({},glbTreeSet,forestLodSet));
      var glbTreePlacements={};
      glbTreeNames.forEach(function(n){glbTreePlacements[n]=[];});
      /* Lush City->Forest transition ring of real GLB trees around Neon City */
      var ctKinds=['tree-oak','tree-maple','tree-birch','tree-pine','tree-cherry'];
      var ctCount=IS_DESKTOP?34:18;
      for(var cti=0;cti<ctCount;cti++){
        var ca=(cti/ctCount)*6.283+rr(-0.08,0.08);
        var cr=rr(92,118);
        var ctx=145+Math.cos(ca)*cr,ctz=95+Math.sin(ca)*cr;
        var ch=heightAt(ctx,ctz);
        if(ch<0.4||pathDist(ctx,ctz)<5.5||Math.abs(ctx-riverX(ctz))<8.5)continue;
        var ck=ctKinds[cti%ctKinds.length];
        glbTreePlacements[ck].push({x:ctx,y:ch-0.25,z:ctz,ry:rr(0,6.283),s:rr(0.95,1.42)});
      }
      var arenaX=(typeof ARENA!=='undefined'?ARENA.x:-132),arenaZ=(typeof ARENA!=='undefined'?ARENA.z:-2),arenaR=(typeof ARENA!=='undefined'?ARENA.r:34);
      /* Haunting dead trees ringing the Emberfall Boss Arena */
      for(var ati=0;ati<(IS_DESKTOP?18:12);ati++){
        var aa=(ati/(IS_DESKTOP?18:12))*6.283+rr(-0.1,0.1);
        var ax=arenaX+Math.cos(aa)*(arenaR+rr(5,11)),az=arenaZ+Math.sin(aa)*(arenaR+rr(5,11));
        glbTreePlacements['tree-dead'].push({x:ax,y:heightAt(ax,az)-0.25,z:az,ry:rr(0,6.283),s:rr(0.95,1.45)});
      }
      /* Curated cherry, oak, maple, birch, pine & willow groves near spawn, Dustfall, roads & lake */
      var groveAnchors=[
        [18,46,'tree-cherry',4],[ -16,42,'tree-maple',4],[26,18,'tree-oak',5],
        [-28,22,'tree-birch',5],[-48,-4,'tree-cherry',4],[-32,-28,'tree-maple',5],
        [14,-22,'tree-pine',6],[-58,28,'tree-oak',5],[-42,96,'tree-willow',5],
        [34,42,'tree-willow',4],[62,-18,'tree-pine',6],[-86,-12,'tree-dead',4],
        [96,-48,'tree-maple',5],[-145,-62,'tree-pine',6],[84,-168,'tree-cherry',4],
        [-176,84,'tree-cherry',5],[-64,178,'tree-oak',5],[182,-48,'tree-birch',5]
      ];
      for(var gai=0;gai<groveAnchors.length;gai++){
        var ga=groveAnchors[gai],gx0=ga[0],gz0=ga[1],gn=ga[2],gcnt=IS_DESKTOP?ga[3]:Math.max(2,Math.ceil(ga[3]*0.65));
        for(var gi=0;gi<gcnt;gi++){
          var gr=rr(3,15),gang=rr(0,6.283);
          var gtx=gx0+Math.cos(gang)*gr,gtz=gz0+Math.sin(gang)*gr;
          var gh=heightAt(gtx,gtz);
          if(gh<0.4||pathDist(gtx,gtz)<4.8||Math.abs(gtx-riverX(gtz))<7.5)continue;
          glbTreePlacements[gn].push({x:gtx,y:gh-0.25,z:gtz,ry:rr(0,6.283),s:rr(0.88,1.32)});
        }
      }
      var _idDummy=new THREE.Object3D();
      for(var gti=0;gti<glbTreeNames.length;gti++){
        var tn=glbTreeNames[gti],tplT=glbTreeSet[tn],listT=glbTreePlacements[tn];
        if(!tplT||!listT.length)continue;
        prepModel(tplT,0.28);
        tplT.updateMatrixWorld(true);
        var tMeshes=[];
        tplT.traverse(function(o){if(o.isMesh)tMeshes.push(o);});
        tMeshes.forEach(function(src){
          var mat=Array.isArray(src.material)?src.material[0]:src.material;
          if(mat){
            if(mat.alphaTest>0||/leaf|leaves|canopy|blossom|needle/i.test(mat.name||'')){
              mat.alphaTest=Math.max(mat.alphaTest||0,0.35);
              mat.side=THREE.DoubleSide;
              if(typeof patchLeafWind==='function')patchLeafWind(mat,0.12,9);
            }
            mat.roughness=Math.min(mat.roughness||0.78,0.82);
            mat.envMapIntensity=0.48;
          }
          var gClone=src.geometry.clone();
          gClone.applyMatrix4(src.matrixWorld);
          var imT=new THREE.InstancedMesh(gClone,mat,listT.length);
          for(var ii=0;ii<listT.length;ii++){
            var it=listT[ii];
            _idDummy.position.set(it.x,it.y,it.z);
            _idDummy.rotation.set(0,it.ry,0);
            _idDummy.scale.setScalar(it.s);
            _idDummy.updateMatrix();
            imT.setMatrixAt(ii,_idDummy.matrix);
          }
          imT.castShadow=!SOFTWARE_GL;
          imT.receiveShadow=true;
          imT.computeBoundingSphere();
          imT.name='glb-'+tn;
          scene.add(imT);
          if(typeof registerChunk==='function')
            registerChunk(imT,imT.boundingSphere.center.x,
              imT.boundingSphere.center.z,imT.boundingSphere.radius,
              {maxDist:IS_DESKTOP?420:300,castDist:IS_DESKTOP?120:72});
        });
        await nextFrame();
      }
      /* Scatter rich reusable prop clusters (barrels/crates/lanterns/boulders)
         at spawn, Dustfall, bridge ends, lake dock, and all 9 hamlets */
      var propDefs=['prop-barrel','prop-crate','prop-lantern','prop-boulder'];
      var propLists={'prop-barrel':[],'prop-crate':[],'prop-lantern':[],'prop-boulder':[]};
      var propHubs=[[0,58],[-40,-14],[riverX(0)-18,0],[riverX(0)+18,0],[-36,102],
        [-155,-72],[84,-178],[-188,88],[-72,188],[192,-58],[98,198]];
      propHubs.forEach(function(hb){
        var bx=hb[0],bz=hb[1];
        for(var k=0;k<3;k++){
          var a1=rr(0,6.283),r1=rr(4,15);
          var px1=bx+Math.cos(a1)*r1,pz1=bz+Math.sin(a1)*r1;
          var ph1=heightAt(px1,pz1);
          if(ph1<0.35||pathDist(px1,pz1)<2.5)continue;
          var pk=k===0?'prop-barrel':k===1?'prop-crate':'prop-lantern';
          propLists[pk].push({x:px1,y:ph1,z:pz1,ry:rr(0,6.283),s:rr(0.92,1.16)});
        }
        for(var b=0;b<2;b++){
          var ab=rr(0,6.283),rb=rr(8,24);
          var pxb=bx+Math.cos(ab)*rb,pzb=bz+Math.sin(ab)*rb;
          var phb=heightAt(pxb,pzb);
          if(phb<0.35||pathDist(pxb,pzb)<3.2)continue;
          propLists['prop-boulder'].push({x:pxb,y:phb-0.18,z:pzb,ry:rr(0,6.283),s:rr(0.85,1.85)});
        }
      });
      propDefs.forEach(function(pn){
        var tplP=M[pn],listP=propLists[pn];
        if(!tplP||!listP.length)return;
        var mergedP=mergeTemplate(tplP.clone(true));
        prepModel(mergedP,0.45);
        mergedP.updateMatrixWorld(true);
        mergedP.traverse(function(o){
          if(!o.isMesh)return;
          var pg=o.geometry.clone();pg.applyMatrix4(o.matrixWorld);
          var imP=new THREE.InstancedMesh(pg,o.material,listP.length);
          for(var pi=0;pi<listP.length;pi++){
            var itp=listP[pi];
            _idDummy.position.set(itp.x,itp.y,itp.z);
            _idDummy.rotation.set(0,itp.ry,0);
            _idDummy.scale.setScalar(itp.s);
            _idDummy.updateMatrix();
            imP.setMatrixAt(pi,_idDummy.matrix);
          }
          imP.castShadow=pn==='prop-boulder';
          imP.receiveShadow=true;
          imP.computeBoundingSphere();
          imP.name='inst-'+pn;
          scene.add(imP);
          if(typeof registerChunk==='function')
            registerChunk(imP,imP.boundingSphere.center.x,
              imP.boundingSphere.center.z,imP.boundingSphere.radius,
              {maxDist:200,castDist:60});
        });
      });
      window.__glbTreesPlaced=glbTreeNames.reduce(function(acc,n){return acc+glbTreePlacements[n].length;},0);
    }
    window.__modelStats=modelStats;
    if(IS_DESKTOP)await warmupShaders();
    /* placement audit is QA, not gameplay: idle-time only, so its
       synchronous heightAt loops never hitch a frame */
    if(typeof runPlacementAudit==='function'){
      if(window.requestIdleCallback)
        requestIdleCallback(function(){runPlacementAudit();});
      else setTimeout(runPlacementAudit,8000);
    }
  }
}catch(e){if(window.console)console.warn('model load',e);
    if(!window.__realWadeVisible)
      heroLoadFailed('download');}
  window.__modelsStreaming=false;
  /* no releaseHeroGate() here: only verified Wade releases Enter */
})();

