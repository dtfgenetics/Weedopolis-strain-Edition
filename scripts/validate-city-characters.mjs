import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCharacter,characterNames,poseCharacter} from '../digital/weedopolis-web/js/city-characters.js';
assert.equal(new Set(characterNames).size,8);
const scene=new THREE.Scene();
for(let i=0;i<8;i++){
 const a=createCharacter(THREE,scene,{id:i},0x99b870);
 assert.equal(a.root.name,characterNames[i]);assert.ok(a.root.getObjectByName('character-gear-'+i).children.length>0);
 for(const mode of ['idle','walk','victory'])for(const t of [0,33,100,600,5000]){
  poseCharacter(a,mode,t);a.root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(a.root);
  assert.ok(bounds.min.y>-.4&&bounds.max.y<2.6,'character bounds '+i+' '+mode);
  assert.ok(a.root.children.length<=3);
  a.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
 }
 poseCharacter(a,'walk',100);assert.notEqual(a.knees[0].rotation.x,a.knees[1].rotation.x);
 poseCharacter(a,'victory',500,true);assert.equal(a.body.position.y,0);assert.equal(a.arms[0].rotation.x,0);assert.equal(a.knees[1].rotation.x,0);assert.equal(a.halo.scale.x,1);
}
console.log('PASS eight original character rigs, distinct accessories, articulated poses, finite geometry and reduced-motion reset');
