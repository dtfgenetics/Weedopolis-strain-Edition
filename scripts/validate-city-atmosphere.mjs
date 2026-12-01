import assert from 'node:assert/strict';
import * as T from 'three';
import {createCityAtmosphere,resolveQuality,pedestrianPoint} from '../digital/weedopolis-web/js/city-atmosphere.js';
import {createCityLighting} from '../digital/weedopolis-web/js/city-lighting.js';
assert.equal(resolveQuality('auto',390,3).mode,'low');
assert.equal(resolveQuality('auto',1440,3).mode,'medium');
assert.equal(resolveQuality('high',1440,3).pixelRatio,1.75);
for(let i=0;i<24;i++)for(const t of [0,10000,200000]){const [x,z,yaw]=pedestrianPoint(i,t);assert.ok(Math.abs(x)<=10&&Math.abs(z)<=10&&Number.isFinite(yaw));}
const scene=new T.Scene(),a=createCityAtmosphere(T,scene),lighting=createCityLighting(T,scene,{});
for(const mode of ['low','medium','high']){const q=resolveQuality(mode,1440,2);a.setQuality(q);a.setWeather('rain');a.update(1000);assert.equal(a.root.children[0].count,q.pedestrians);assert.equal(a.root.children[2].geometry.drawRange.count,q.particles*2);assert.ok(a.root.children[2].geometry.attributes.position.array.every(Number.isFinite));a.update(1000,true);assert.equal(a.root.children[2].visible,false);}
lighting.setWeather('mist');assert.equal(scene.fog.far,55);lighting.apply('night');assert.equal(scene.fog.far,55);lighting.setWeather('clear');assert.equal(scene.fog.far,145);
console.log('PASS cosmetic weather, bounded instanced pedestrian and rain budgets, adaptive quality and reduced motion');
