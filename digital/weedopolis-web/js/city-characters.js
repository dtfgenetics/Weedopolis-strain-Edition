// Original adult city characters. Procedural meshes, no third-party character assets.
export const characterNames=['The Budtender','The Breeder','The Terp Collector','The Glass Artist','The Greenhouse Keeper','The Festival Regular','The Seed Archivist','The Chill Lounge Host'];
export function createCharacter(THREE,scene,player,color){
 const id=Number(player.id)||0,style=id%8;
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);root.name=characterNames[style];
 const skin=[0xc58e62,0x8c5639,0xe2b38c,0xa66e4a,0xf0c7a1,0x79513d,0xb87c53,0xd6a47c][style];
 const dark=0x263934;
 const add=(parent,geo,c,x,y,z)=>{const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:c,roughness:.78}));m.position.set(x,y,z);parent.add(m);return m;};
 const sphere=(parent,r,c,x,y,z)=>add(parent,new THREE.SphereGeometry(r,12,8),c,x,y,z);
 const box=(parent,w,h,d,c,x,y,z)=>add(parent,new THREE.BoxGeometry(w,h,d),c,x,y,z);
 const cylinder=(parent,a,b,h,c,x,y,z)=>add(parent,new THREE.CylinderGeometry(a,b,h,10),c,x,y,z);
 const torso=add(body,new THREE.CapsuleGeometry(.25,.32,4,10),color,0,.89,0);torso.scale.z=.72;
 box(body,.46,.12,.34,dark,0,.57,0);
 cylinder(body,.09,.1,.14,skin,0,1.22,0);
 const head=sphere(body,.245,skin,0,1.43,0);head.scale.set(.94,1.08,.91);
 for(const x of [-.24,.24])sphere(body,.065,skin,x,1.43,0);
 for(const x of [-.085,.085])sphere(body,.027,dark,x,1.48,.211);
 sphere(body,.05,skin,0,1.42,.22);box(body,.09,.018,.015,0x754b40,0,1.34,.21);
 const hair=add(body,new THREE.SphereGeometry(.25,12,8,0,Math.PI*2,0,Math.PI*.53),style%2?0x3c2921:0x544537,0,1.53,0);
 if(style===0||style===2||style===5){cylinder(body,.258,.258,.1,color,0,1.64,0);box(body,.37,.045,.27,color,0,1.61,.21);}
 if(style===1||style===4){cylinder(body,.27,.32,.18,dark,0,1.63,0);cylinder(body,.36,.36,.045,color,0,1.54,0);}
 if(style===3||style===7){for(const x of [-.087,.087])box(body,.14,.085,.03,dark,x,1.48,.225);box(body,.07,.025,.03,dark,0,1.48,.23);}
 if(style===6){box(body,.36,.45,.18,0x9d7950,0,.94,-.25);}
 // Original botanical chest emblem: seven radial leaflets.
 for(let i=-3;i<=3;i++){const l=sphere(body,.035,0xe9d792,Math.sin(i*.46)*.065,.93+Math.cos(i*.46)*.035,.184);l.scale.set(.6,1.7,.22);l.rotation.z=-i*.46;}
 const legs=[],arms=[];
 for(const side of [-1,1]){
  const leg=new THREE.Group();leg.position.set(side*.135,.56,0);body.add(leg);
  cylinder(leg,.105,.085,.38,dark,0,-.19,0);box(leg,.22,.12,.32,0xe9d9b3,0,-.43,.055);legs.push(leg);
  const arm=new THREE.Group();arm.position.set(side*.30,1.07,0);body.add(arm);
  cylinder(arm,.105,.09,.24,color,0,-.12,0);cylinder(arm,.075,.07,.18,skin,0,-.32,0);sphere(arm,.077,skin,0,-.43,0);arms.push(arm);
 }
 const halo=add(root,new THREE.TorusGeometry(.46,.035,6,24),color,0,.025,0);halo.rotation.x=-Math.PI/2;
 scene.add(root);return {root,body,legs,arms,halo};
}
