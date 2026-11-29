import assert from 'node:assert/strict';
import {boardPoint,routePoints,sampleRoute} from '../digital/weedopolis-web/js/city-layout.js';
const points=Array.from({length:40},(_,i)=>boardPoint(i));
assert.equal(new Set(points.map(p=>p.x+','+p.z)).size,40);
for(let i=0;i<40;i++){const a=points[i],b=points[(i+1)%40];assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-3.2)<1e-8);}
assert.throws(()=>boardPoint(40),RangeError);
const route=routePoints({from:39,to:2,path:[0,1,2]});
assert.equal(route.length,4);
assert.equal(sampleRoute(route,1).x,points[2].x);
assert.equal(sampleRoute(route,0).z,points[39].z);
assert.deepEqual(routePoints({from:0,to:2,path:[1]}),[]);
console.log('PASS 40-space city layout and movement interpolation');
