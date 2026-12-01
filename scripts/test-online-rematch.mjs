const durable=r=>({...r,members:r.members.map(({connection,...m})=>m)});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
import {createRoomService} from '../src/games/weedopolis/multiplayer/room-service.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-rematch-'));
try{
 const store=createFileRoomStore(dir),service=createRoomService(store);
 const a=await service.create('Host',2),code=a.room.code,b=await service.join(code,'Guest');let r=await service.read(code,a.id,a.token);
 await assert.rejects(service.character(code,a.id,a.token,r.version,8),e=>e.status===400);
 r=await service.character(code,a.id,a.token,r.version,6);r=await service.character(code,b.id,b.token,r.version,3);
 r=await service.ready(code,a.id,a.token,r.version,true);r=await service.ready(code,b.id,b.token,r.version,true);r=await service.start(code,a.id,a.token,r.version);
 assert.deepEqual(r.match.game.players.map(p=>p.characterStyle),[6,3]);
 await assert.rejects(service.rematch(code,a.id,a.token,r.version,true),e=>e.status===409);
 await store.transact(code,room=>{room.match.game.phase='finished';room.match.game.players[1].bankrupt=true;room.deadlineAt=null;return {room,value:null};});
 r=await service.read(code,a.id,a.token);const oldMatch=r.match.version;
 r=await service.rematch(code,a.id,a.token,r.version,true);assert.deepEqual(r.rematchVotes,[a.id]);assert.equal(r.match.game.phase,'finished');
 r=await service.rematch(code,a.id,a.token,r.version,false);assert.deepEqual(r.rematchVotes,[]);
 r=await service.rematch(code,b.id,b.token,r.version,true);const stale=r.version-1;
 await assert.rejects(service.rematch(code,a.id,a.token,stale,true),e=>e.status===409);
 r=await service.rematch(code,a.id,a.token,r.version,true);assert.equal(r.round,2);assert.equal(r.match.version,oldMatch+1);assert.equal(r.match.game.phase,'roll');assert.deepEqual(r.rematchVotes,[]);assert.deepEqual(r.match.game.players.map(p=>p.characterStyle),[6,3]);assert.equal(r.match.game.players[1].bankrupt,false);assert.ok(r.deadlineAt>Date.now());
 assert.deepEqual(durable(await createRoomService(createFileRoomStore(dir)).read(code,b.id,b.token)),durable(r));
 console.log('PASS authenticated online character selection and unanimous rematch, vote withdrawal, stale rejection and persistence');
}finally{await fs.rm(dir,{recursive:true,force:true});}
