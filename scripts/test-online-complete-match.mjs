const durable=r=>({...r,members:r.members.map(({connection,...m})=>m)});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
import {createRoomService} from '../src/games/weedopolis/multiplayer/room-service.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-match-'));
const store=createFileRoomStore(dir),service=createRoomService(store);
try{
 const host=await service.create('Host',2),code=host.room.code,guest=await service.join(code,'Guest');
 const seats=[host,guest];let room=await service.read(code,host.id,host.token);
 for(const p of seats)room=await service.ready(code,p.id,p.token,room.version,true);
 room=await service.start(code,host.id,host.token,room.version);
 const act=async(seat,action)=>{const p=seats[seat],before=room.version;room=await service.action(code,p.id,p.token,before,action);assert.equal(room.version,before+1);};
 const fixture=async(fn)=>{await store.transact(code,r=>{fn(r.match.game);return {room:r,value:null};});room=await service.read(code,host.id,host.token);};
 // Controlled landing scenarios exercise the real persisted transaction path.
 await fixture(g=>{g.phase='action';g.pending={type:'buy',spaceIndex:1};g.players[0].position=1;});
 await act(0,{type:'buy'});assert.equal(room.match.game.spaces[1].owner,0);assert.equal(room.match.game.players[0].money,1440);
 await act(0,{type:'end'});assert.equal(room.match.game.turn,1);
 await fixture(g=>{g.phase='action';g.pending={type:'buy',spaceIndex:3};g.players[1].position=3;});
 await act(1,{type:'decline'});await act(0,{type:'bid',amount:80});assert.deepEqual(room.match.auction.submitted,[0]);assert.equal(room.match.auction.bids,undefined);
 await act(1,{type:'bid',amount:100});assert.equal(room.match.game.spaces[3].owner,1);assert.equal(room.match.game.players[1].money,1400);
 await act(1,{type:'offerTrade',targetPlayerId:0,offerSpaceIndex:3,requestCash:120});
 const offer=room.match.offer.id;await act(0,{type:'respondTrade',offerId:offer,accept:true});
 assert.equal(room.match.game.spaces[3].owner,0);assert.equal(room.match.game.players[0].money,1320);assert.equal(room.match.game.players[1].money,1520);
 await act(1,{type:'end'});await act(0,{type:'upgrade',index:1});assert.equal(room.match.game.spaces[1].upgrades,1);await act(0,{type:'upgrade',index:3});assert.equal(room.match.game.spaces[3].upgrades,1);
 const restarted=createRoomService(createFileRoomStore(dir));assert.deepEqual(durable(await restarted.read(code,guest.id,guest.token)),durable(room));
 // Force a terminal insolvency scenario without relying on random dice.
 await fixture(g=>{g.turn=1;g.phase='end';g.players[1].money=-1;g.players[1].bankrupt=true;});
 await act(1,{type:'end'});assert.equal(room.match.game.phase,'finished');assert.equal(room.match.game.players.filter(p=>!p.bankrupt).length,1);assert.equal(room.deadlineAt,null);
 await assert.rejects(service.action(code,host.id,host.token,room.version,{type:'roll'}),e=>e.status===409);
 assert.deepEqual(durable(await restarted.read(code,host.id,host.token)),durable(room));
 console.log('PASS persisted multiplayer purchase, auction, trade, development, restart, bankruptcy and victory scenarios');
}finally{await fs.rm(dir,{recursive:true,force:true});}
