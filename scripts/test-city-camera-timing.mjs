import assert from 'node:assert/strict';
import {frameDelta,cameraBlend} from '../digital/weedopolis-web/js/city-camera-timing.js';
assert.equal(frameDelta(null,0),1/60);
assert.equal(frameDelta(0,5000),0.1);
assert.equal(frameDelta(100,90),0);
assert.equal(frameDelta(NaN,20),1/60);
assert.ok(Math.abs(cameraBlend(1/60)-0.12)<1e-12);
assert.equal(cameraBlend(0),0);
assert.equal(cameraBlend(1/60,true),1);
for(const hz of [30,60,120,144]){
 let residual=1;
 for(let i=0;i<hz;i++)residual*=1-cameraBlend(1/hz);
 assert.ok(Math.abs(residual-Math.pow(0.88,60))<1e-12);
}
console.log('PASS time-based city camera smoothing at 30–144 Hz');
