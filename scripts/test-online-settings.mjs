const durable=r=>({...r,members:r.members.map(({connection,...m})=>m)});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
import {createRoomService} from '../src/games/weedopolis/multiplayer/room-service.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-settings-'));
try{
 let clock=1000;const store=createFileRoomStore(dir),service=createRoomService(store,{now:()=>clock});
 const a=await service.create('Host',2),code=a.room.code,b=await service.join(code,'Guest');let r=await service.read(code,a.id,a.token);
 assert.deepEqual(r.settings,{turnSeconds:120,auctionSeconds:60,tradeSeconds:60});
 const q={turnSeconds:45,auctionSeconds:20,tradeSeconds:30};
 await assert.rejects(service.configure(code,b.id,b.token,r.version,q),e=>e.status===403);
 await assert.rejects(service.configure(code,a.id,a.token,r.version,{...q,turnSeconds:0}),e=>e.status===400);
 for(const p of [a,b])r=await service.ready(code,p.id,p.token,r.version,true);
 r=await service.configure(code,a.id,a.token,r.version,q);assert.deepEqual(r.settings,q);assert.ok(r.members.every(p=>!p.ready));
 await assert.rejects(service.start(code,a.id,a.token,r.version),e=>e.status===409);
 for(const p of [a,b])r=await service.ready(code,p.id,p.token,r.version,true);
 r=await service.start(code,a.id,a.token,r.version);assert.equal(r.deadlineAt,46000);
 await assert.rejects(service.configure(code,a.id,a.token,r.version,q),e=>e.status===409);
 const resumed=createRoomService(createFileRoomStore(dir),{now:()=>clock});assert.deepEqual(durable(await resumed.read(code,b.id,b.token)),durable(r));
 await store.transact(code,room=>{room.match.game.phase='action';room.match.game.pending={type:'buy',spaceIndex:1};return {room,value:null};});
 r=await service.action(code,a.id,a.token,r.version,{type:'decline'});assert.equal(r.deadlineAt,21000);
 clock=21000;r=await service.read(code,b.id,b.token);assert.equal(r.match.auction,null);
 console.log('PASS host-only deadline settings, ready reset, locked active match, restart persistence and custom auction expiry');
}finally{await fs.rm(dir,{recursive:true,force:true});}
