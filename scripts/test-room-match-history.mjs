const durable=r=>({...r,members:r.members.map(({connection,...m})=>m)});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
import {createRoomService} from '../src/games/weedopolis/multiplayer/room-service.mjs';
import {recordFinishedMatch} from '../src/games/weedopolis/multiplayer/match-history.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-history-'));
try{
 const store=createFileRoomStore(dir),service=createRoomService(store);
 const a=await service.create('Host',2),code=a.room.code,b=await service.join(code,'Guest');let r=await service.read(code,a.id,a.token);
 for(const p of [a,b])r=await service.ready(code,p.id,p.token,r.version,true);
 r=await service.start(code,a.id,a.token,r.version);
 await store.transact(code,room=>{room.match.game.phase='finished';room.match.game.players[1].bankrupt=true;room.deadlineAt=null;return {room,value:null};});
 r=await service.read(code,a.id,a.token);assert.equal(r.history.length,1);assert.equal(r.statistics[a.id].wins,1);assert.equal(r.statistics[b.id].bankruptcies,1);assert.deepEqual(r.statistics[a.id].achievements,['First victory']);
 const again=await service.read(code,b.id,b.token);assert.deepEqual(again,r);
 await assert.rejects(service.read(code,b.id,a.token),e=>e.status===403);
 r=await service.rematch(code,a.id,a.token,r.version,true);r=await service.rematch(code,b.id,b.token,r.version,true);assert.equal(r.round,2);assert.equal(r.history.length,1);
 const restarted=createRoomService(createFileRoomStore(dir));assert.deepEqual(durable(await restarted.read(code,b.id,b.token)),durable(r));
 await store.transact(code,room=>{room.match.game.phase='finished';room.match.game.players[0].bankrupt=true;room.deadlineAt=null;return {room,value:null};});
 r=await restarted.read(code,b.id,b.token);assert.equal(r.history.length,2);assert.equal(r.statistics[a.id].played,2);assert.equal(r.statistics[b.id].wins,1);
 assert.ok(!JSON.stringify(r.history).includes(a.token));assert.equal(r.history[1].winner,b.id);
 const raw=await store.read(code);for(let i=3;i<=25;i++){raw.round=i;assert.equal(recordFinishedMatch(raw,Date.now()),true);assert.equal(recordFinishedMatch(raw,Date.now()),false);}assert.equal(raw.history.length,20);assert.equal(raw.statistics[b.id].played,25);assert.ok(raw.statistics[b.id].achievements.includes('Five victories'));
 console.log('PASS room history, idempotent results, authenticated reads, rematch continuity, restart persistence, bounded history and achievements');
}finally{await fs.rm(dir,{recursive:true,force:true});}
