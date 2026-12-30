/* AETHERIA — Twin Worlds · assets/js/collectibles.js — gold nuggets & landmarks (map-driven).
   Classic script, loaded in order by assets/js/loader.js after the
   map JSON files (assets/maps/) and textures are fetched. Modules
   share one global scope; do not reorder. */
/* ---------- gold nuggets & landmarks ---------- */
var goldSpots=MAP_FRONTIER.goldSpots||[{x:-9,z:33,label:'the old trail'}];
var nuggets=[];
goldSpots.forEach(function(s,i){
  var g=new THREE.Group();
  var y=s.bridge?bridgeDeckY(s.x)+0.85:heightAt(s.x,s.z)+0.75;
  g.position.set(s.x,y,s.z);
  for(var k=0;k<4;k++){
    var n=new THREE.Mesh(new THREE.IcosahedronGeometry(0.17-k*0.025,0),MAT.gold);
    n.position.set(rr(-0.16,0.16),rr(-0.08,0.14),rr(-0.16,0.16));
    n.rotation.set(rr(0,3),rr(0,3),rr(0,3));n.castShadow=true;g.add(n);
  }
  var glow=new THREE.Sprite(new THREE.SpriteMaterial({map:texPuff,color:0xffcf5e,transparent:true,opacity:0.5,depthWrite:false}));
  glow.scale.set(1.7,1.7,1);g.add(glow);
  var beam=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.16,7,10,1,true),
    new THREE.MeshBasicMaterial({color:0xffd75e,transparent:true,opacity:0.16,depthWrite:false,side:THREE.DoubleSide}));
  beam.position.y=3.4;g.add(beam);
  scene.add(g);
  nuggets.push({g:g,x:s.x,z:s.z,y:y,label:s.label,taken:false,phase:i*1.3});
});
var landmarks=(MAP_FRONTIER.landmarks||[{x:TOWN.x,z:TOWN.z,r:26,name:'Dustfall Town',sub:'Frontier settlement'}]).map(function(l){return{x:l.x,z:l.z,r:l.r,name:l.name,sub:l.sub,found:false};});
landmarks.forEach(function(l){l.found=false;});


