// Original lighting presets. No changes to game time or game rules.
export const cityLightingModes=['day','sunset','night'];
const presets={
 day:{sky:0xc4dccc,fog:0xc4dccc,sun:0xffecd0,ground:0x45604a,hemi:0xfff5db,sunPower:2.4,hemiPower:2.1,neon:.18},
 sunset:{sky:0xe0a883,fog:0xd8ac91,sun:0xffbc76,ground:0x665575,hemi:0xffd3bc,sunPower:2.0,hemiPower:1.6,neon:.85},
 night:{sky:0x17223b,fog:0x26354a,sun:0xb3c8ff,ground:0x38416c,hemi:0x9ab7f0,sunPower:.65,hemiPower:1.1,neon:1.65}
};
export function createCityLighting(THREE,scene,renderer){
 const sky=new THREE.Color(),fog=new THREE.Fog(0xc4dccc,68,145);scene.background=sky;scene.fog=fog;
 const hemi=new THREE.HemisphereLight(0xfff5db,0x45604a,2.1);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xffecd0,2.4);sun.position.set(15,30,12);scene.add(sun);
 const fill=new THREE.DirectionalLight(0xa7c6ff,.45);fill.position.set(-18,10,-15);scene.add(fill);
 const neonMaterials=new Set();let mode='day';
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
 function apply(next){if(!cityLightingModes.includes(next))return false;mode=next;const p=presets[mode];sky.setHex(p.sky);fog.color.setHex(p.fog);sun.color.setHex(p.sun);sun.intensity=p.sunPower;hemi.color.setHex(p.hemi);hemi.groundColor.setHex(p.ground);hemi.intensity=p.hemiPower;fill.intensity=mode==='night'?.85:.45;for(const m of neonMaterials)m.emissiveIntensity=p.neon;return true;}
 function register(m){neonMaterials.add(m);m.emissiveIntensity=presets[mode].neon;}
 apply('day');return {apply,register,get mode(){return mode;}};
}
