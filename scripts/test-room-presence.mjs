import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
import {createRoomService} from '../src/games/weedopolis/multiplayer/room-service.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-presence-'));
try{
 let t=1000;const store=createFileRoomStore(dir),service=createRoomService(store,{now:()=>t});
 const a=await service.create('Host',2),code=a.room.code,b=await service.join(code,'Guest');
 let r=await service.read(code,a.id,a.token),version=r.version;
 assert.deepEqual(r.members.map(m=>m.connection),['online','online']);
 const before=await fs.readFile(path.join(dir,code+'.json'),'utf8');
 t+=11000;r=await service.read(code,a.id,a.token);assert.deepEqual(r.members.map(m=>m.connection),['online','away']);assert.equal(r.version,version);
 t+=20000;r=await service.read(code,a.id,a.token);assert.equal(r.members[1].connection,'disconnected');assert.equal(r.version,version);
 assert.equal(await fs.readFile(path.join(dir,code+'.json'),'utf8'),before);
 await assert.rejects(service.read(code,b.id,a.token),e=>e.status===403);
 r=await service.read(code,a.id,a.token);assert.equal(r.members[1].connection,'disconnected');
 r=await service.read(code,b.id,b.token);assert.equal(r.members[1].connection,'online');
 const restarted=createRoomService(createFileRoomStore(dir),{now:()=>t});r=await restarted.read(code,a.id,a.token);assert.equal(r.members[1].connection,'unknown');assert.equal(r.version,version);
 console.log('PASS authenticated room presence, offline detection, reconnect, no version churn or disk writes');
}finally{await fs.rm(dir,{recursive:true,force:true});}
