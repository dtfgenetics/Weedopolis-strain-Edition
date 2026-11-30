import assert from 'node:assert/strict';
import * as THREE from 'three';
import {profiles,buildLocation} from '../digital/weedopolis-web/js/city-buildings.js';
import {signatureStyles} from '../digital/weedopolis-web/js/city-signature-architecture.js';
assert.equal(Object.keys(profiles).length,22);
assert.equal(new Set(Object.keys(profiles).map(name=>signatureStyles[name])).size,22);
for(const [name,style] of Object.entries(signatureStyles)){
 const root=new THREE.Group();buildLocation(THREE,root,{name,type:profiles[name]?'property':'corner'});
 const signature=root.getObjectByName('architecture:'+style);assert.ok(signature,name);assert.ok(signature.children.length>=3,name);
 root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(signature);
 assert.ok(bounds.min.x>=-1.6&&bounds.max.x<=1.6&&bounds.min.z>=-1.6&&bounds.max.z<=1.6,'Plot boundary: '+name);
 assert.ok(bounds.max.y<=2.6,'Height: '+name);
 assert.ok(signature.children.length<=48,'Mesh budget: '+name);
}
console.log('PASS 22 unique strain architectures and special location geometry, bounds and mesh budgets');
