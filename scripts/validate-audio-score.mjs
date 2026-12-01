import assert from 'node:assert/strict';
import {scoreStep,midiFrequency,normalizeVolume} from '../digital/weedopolis-web/js/city-audio-score.js';
assert.equal(midiFrequency(69),440);assert.equal(normalizeVolume(2),1);assert.equal(normalizeVolume(-1),0);assert.equal(normalizeVolume(null,.25),.25);assert.equal(normalizeVolume('bad',.7),.7);
for(let i=0;i<32;i++){const n=scoreStep(i);assert.deepEqual(n,scoreStep(i+32));assert.ok(n.melody>100&&n.melody<1000);assert.ok(n.bass===null||n.bass>60);}
console.log('PASS original score loop and independent bounded volume settings');
