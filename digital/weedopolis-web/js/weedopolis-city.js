import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { boardPoint, routePoints, sampleRoute } from './city-layout.js';
// OrbitControls setup adapted from Bizangel/MonopolyClone CameraController.tsx.
// Copyright (c) 2022 Luis De Ávila; see licenses/monopolyclone-MIT.txt.
const Game=window.WeedopolisGame, DATA=window.WEEDOPOLIS_EDITION;
const host=document.getElementById('cityViewport'),toggle=document.getElementById('cityToggle');
const title=document.getElementById('cityLocation'),overview=document.getElementById('cityOverview');
const follow=document.getElementById('cityFollow'),labels=document.getElementById('cityLabels');
let scene,renderer,camera,controls,observer,frame=0,active=false,following=true;
let lastState=null,previousMovement=null,walk=null;
const plots=[],actors=new Map(),palette=[0xe9b749,0xe45d53,0x42a1d3,0x9b69d4,0x65c889,0xf4a263,0xeeeeee,0xd472ae];
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const mesh=(geometry,color)=>new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.7}));
const box=(w,h,d,color,x,y,z,parent)=>{const m=mesh(new THREE.BoxGeometry(w,h,d),color);m.position.set(x,y,z);parent.add(m);return m;};
function actor(player){
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);
 box(.55,.68,.36,palette[player.id%8],0,.78,0,body);
 const head=mesh(new THREE.SphereGeometry(.25,12,8),0xe7bb91);head.position.y=1.35;body.add(head);
 const legs=[],arms=[];
 for(const side of [-1,1]){
   const leg=new THREE.Group();leg.position.set(side*.15,.48,0);box(.22,.45,.24,0x283b42,0,-.22,0,leg);body.add(leg);legs.push(leg);
   const arm=new THREE.Group();arm.position.set(side*.37,1,0);box(.17,.42,.18,palette[player.id%8],0,-.19,0,arm);body.add(arm);arms.push(arm);
 }
 scene.add(root);return {root,body,legs,arms};
}
function positionActor(a,p){const pt=boardPoint(p.position);a.root.position.set(pt.x+(p.id%3-1)*.55,.23,pt.z+(Math.floor(p.id/3)-1)*.48);}
function createPlot(space){
 const pt=boardPoint(space.index),root=new THREE.Group();root.position.set(pt.x,0,pt.z);scene.add(root);
 const base=box(3.05,.22,3.05,0xc9c2a2,0,.1,0,root);
 const inward=new THREE.Vector3(-pt.x,0,-pt.z);
 if(Math.abs(pt.x)>Math.abs(pt.z))inward.z=0;else inward.x=0;
 inward.normalize();
 const building=new THREE.Group();building.position.copy(inward.multiplyScalar(.72));root.add(building);
 const color=space.color||'#859670',height=.8+(space.index%4)*.28;
 box(1.38,height,1.25,color,0,height/2+.22,0,building);
 box(1.58,.17,1.45,0x344a36,0,height+.31,0,building);
 for(const side of [-1,1])box(.35,.4,.035,0xb9e5e4,side*.36,.65,.64,building);
 const roof=mesh(new THREE.ConeGeometry(1.02,.6,4),color);roof.rotation.y=Math.PI/4;roof.position.y=height+.7;building.add(roof);
 const developments=new THREE.Group();root.add(developments);
 for(let i=0;i<5;i++){const m=box(.37,.45,.37,i===4?0xd6b359:0x69a65b,-1.08+i*.48,.46,-1.06,developments);m.visible=false;}
 const label=document.createElement('button');label.type='button';label.className='city-label';label.dataset.cityIndex=String(space.index);label.textContent=space.name+(space.price?' · '+space.price+' BB':'');label.addEventListener('click',()=>{focusPlot(space.index);document.querySelector('#board [data-space-index="'+space.index+'"]')?.click();});labels.append(label);
 return {root,base,building,developments,label,space};
}
function focusPlot(index){if(!camera)return;following=false;const p=boardPoint(index);controls.target.set(p.x,1,p.z);camera.position.set(p.x+7,10,p.z+8);controls.update();}
function resetCamera(){if(!camera)return;following=false;controls.target.set(0,0,0);camera.position.set(36,48,38);controls.update();}
function sync(state){
 lastState=state;if(!active)return;
 const movement=state?.lastMovement;
 if(movement&&movement!==previousMovement&&actors.has(movement.playerId)&&!reduced()){
   const points=routePoints(movement);
   if(points.length>1&&state.players.find(p=>p.id===movement.playerId)?.position===movement.to){walk={id:movement.playerId,points,start:performance.now(),duration:Math.min(1700,points.length*130)};following=true;}
 }
 previousMovement=movement;
 for(const p of state?.players||[]){
   if(!actors.has(p.id))actors.set(p.id,actor(p));
   const a=actors.get(p.id);a.root.visible=!p.bankrupt;
   if(walk?.id!==p.id)positionActor(a,p);
 }
 for(const [id,a] of actors)if(!state?.players.some(p=>p.id===id))a.root.visible=false;
 for(const plot of plots){
   const s=state?.spaces[plot.space.index]||plot.space;
   plot.base.material.color.set(s.owner==null?0xc9c2a2:palette[s.owner%8]);
   plot.developments.children.forEach((m,i)=>m.visible=s.upgrades===5?i===4:i<(s.upgrades||0));
 }
 const current=state?.players[state.turn],space=current&&state.spaces[current.position];
 title.textContent=space?current.name+' · '+space.name+(space.price?' · '+space.price+' BB':''):'Strain City · 40 locations';
}
function resize(){if(!renderer)return;const w=host.clientWidth,h=host.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}}
function tick(now){
 if(!active)return;frame=requestAnimationFrame(tick);
 if(document.hidden)return;
 if(walk){
   const a=actors.get(walk.id),t=Math.min(1,(now-walk.start)/walk.duration),p=sampleRoute(walk.points,t);
   a.root.position.set(p.x,.23,p.z);a.root.rotation.y=p.yaw;
   const gait=Math.sin(now*.018)*.55*(1-t*.25);a.legs.forEach((l,i)=>l.rotation.x=gait*(i?1:-1));a.arms.forEach((l,i)=>l.rotation.x=-gait*(i?1:-1));
   if(following){const target=new THREE.Vector3(p.x,1,p.z);const delta=target.clone().sub(controls.target).multiplyScalar(.12);controls.target.add(delta);camera.position.add(delta);}
   if(t===1){a.legs.forEach(l=>l.rotation.x=0);a.arms.forEach(l=>l.rotation.x=0);walk=null;sync(lastState);}
 }
 controls.update();camera.updateMatrixWorld();
 const w=host.clientWidth,h=host.clientHeight,point=new THREE.Vector3();
 for(const p of plots){point.set(p.root.position.x,2.1,p.root.position.z).project(camera);p.label.hidden=point.z>1||point.z< -1||Math.abs(point.x)>1||Math.abs(point.y)>1;p.label.style.transform='translate('+((point.x+1)*w/2)+'px,'+((1-point.y)*h/2)+'px) translate(-50%,-50%)';}
 renderer.render(scene,camera);
}
function open(){
 if(!renderer){
   renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;
   renderer.domElement.setAttribute('aria-label','Interactive 3D Strain City');host.prepend(renderer.domElement);
   scene=new THREE.Scene();scene.background=new THREE.Color(0xc4dccc);
   camera=new THREE.PerspectiveCamera(45,1,.1,180);
   controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=5;controls.maxDistance=90;controls.maxPolarAngle=Math.PI*.47;controls.screenSpacePanning=false;
   scene.add(new THREE.HemisphereLight(0xfff5db,0x3e6351,2.1));
   const sun=new THREE.DirectionalLight(0xffecd0,2.4);sun.position.set(15,30,12);scene.add(sun);
   box(36,.5,36,0x395944,0,-.25,0,scene);box(28,.1,28,0x708c68,0,.02,0,scene);
   for(const space of DATA.spaces)plots.push(createPlot(space));
   renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();close();toggle.textContent='3D unavailable';toggle.disabled=true;});
   observer=new ResizeObserver(resize);observer.observe(host);
 }
 host.hidden=false;document.body.classList.add('city-open');active=true;toggle.textContent='Exit 3D';toggle.setAttribute('aria-pressed','true');resetCamera();previousMovement=lastState?.lastMovement;sync(Game.state);resize();frame=requestAnimationFrame(tick);
}
function close(){active=false;cancelAnimationFrame(frame);walk=null;host.hidden=true;document.body.classList.remove('city-open');toggle.textContent='3D City';toggle.setAttribute('aria-pressed','false');}
toggle.addEventListener('click',()=>{if(active){close();return;}try{open();}catch(error){close();title.textContent='3D is unavailable on this device';toggle.textContent='3D unavailable';toggle.disabled=true;console.warn('3D renderer unavailable',error);}});
overview.addEventListener('click',resetCamera);follow.addEventListener('click',()=>{const p=Game.state?.players[Game.state.turn];if(p){focusPlot(p.position);following=true;}});
Game.onChange(sync);lastState=Game.state;
