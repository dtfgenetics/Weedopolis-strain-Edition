import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
import {createRoomService} from '../src/games/weedopolis/multiplayer/room-service.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-deadlines-'));
let time=1000;const store=createFileRoomStore(dir),service=createRoomService(store,{now:()=>time,turnMs:100,auctionMs:50,offerMs:40});
try{
 const host=await service.create('Host',3),code=host.room.code,guest=await service.join(code,'Guest'),extra=await service.join(code,'Extra');
 let room=await service.read(code,host.id,host.token);
 await service.leave(code,host.id,host.token,room.version);
 room=await service.read(code,guest.id,guest.token);assert.equal(room.host,guest.id);assert.equal(room.members.length,2);
 await assert.rejects(service.read(code,host.id,host.token),e=>e.status===403);
 room=await service.ready(code,guest.id,guest.token,room.version,true);room=await service.ready(code,extra.id,extra.token,room.version,true);room=await service.start(code,guest.id,guest.token,room.version);
 assert.equal(room.deadlineAt,1100);const old=room.version;time=1100;
 await assert.rejects(service.action(code,guest.id,guest.token,old,{type:'roll'}),e=>e.status===409);
 room=await service.read(code,extra.id,extra.token);assert.equal(room.match.game.rollSequence,1);assert.equal(room.version,old+1);
 // Arrange a trusted fixture for deterministic auction deadline coverage.
 await store.transact(code,r=>{r.match.game.phase='action';r.match.game.turn=0;r.match.game.pending={type:'buy',spaceIndex:1};r.match.game.spaces[1].owner=null;r.match.game.players[0].money=1500;r.match.game.players[0].bankrupt=false;r.match.game.players[1].bankrupt=false;r.match.game.players[1].money=1500;return {room:r,value:null};});
 room=await service.read(code,guest.id,guest.token);room=await service.action(code,guest.id,guest.token,room.version,{type:'decline'});assert.equal(room.deadlineAt,time+50);
 time+=10;room=await service.action(code,extra.id,extra.token,room.version,{type:'bid',amount:90});assert.equal(room.deadlineAt,1150);
 time=1150;room=await service.read(code,guest.id,guest.token);assert.equal(room.match.auction,null);assert.equal(room.match.game.spaces[1].owner,1);
 await store.transact(code,r=>{r.match.game.phase='end';r.match.game.turn=0;r.match.game.spaces[3].owner=0;return {room:r,value:null};});
 room=await service.read(code,guest.id,guest.token);room=await service.action(code,guest.id,guest.token,room.version,{type:'offerTrade',targetPlayerId:1,offerSpaceIndex:3,requestCash:50});assert.equal(room.deadlineAt,time+40);time+=40;
 room=await service.read(code,extra.id,extra.token);assert.equal(room.match.offer,null);assert.equal(room.match.game.spaces[3].owner,0);
 await assert.rejects(service.leave(code,extra.id,extra.token,room.version),e=>e.status===409);
 console.log('PASS host reassignment, timed rolls, sealed auction expiry, trade expiry and stale action rejection');
}finally{await fs.rm(dir,{recursive:true,force:true});}
