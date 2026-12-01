const durable=r=>({...r,members:r.members.map(({connection,...m})=>m)});
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createMultiplayerServer} from '../src/games/weedopolis/multiplayer/http-service.mjs';
const directory=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-test-'));let server;
async function boot(){server=createMultiplayerServer({directory,origin:'https://dtfseeds.com'});await new Promise(r=>server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+server.address().port;}
let base;
async function request(route,body,credentials,status=200){const response=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(credentials?{'X-Weedopolis-Player':credentials.id,'X-Weedopolis-Token':credentials.token}:{})},body:body===undefined?undefined:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;}
try{
 base=await boot();const host=await request('/rooms',{name:'Host',maxPlayers:2},null,201);const route='/rooms/'+host.room.code;
 const guest=await request(route+'/join',{name:'Guest'},null,201);
 await request(route+'/join',{name:'Extra'},null,409);await request(route,undefined,null,403);
 let room=await request(route,undefined,host);assert.equal(room.members.length,2);assert.ok(!JSON.stringify(room).includes('token'));
 await request(route+'/start',{version:room.version},guest,403);
 room=await request(route+'/ready',{version:room.version,ready:true},host);
 room=await request(route+'/ready',{version:room.version,ready:true},guest);
 room=await request(route+'/start',{version:room.version},host);assert.equal(room.match.game.spaces.length,40);
 await request(route+'/action',{version:room.version,action:{type:'roll'}},guest,409);
 const version=room.version;const outcomes=await Promise.all([1,2].map(async()=>{const r=await fetch(base+route+'/action',{method:'POST',headers:{'Content-Type':'application/json','X-Weedopolis-Player':host.id,'X-Weedopolis-Token':host.token},body:JSON.stringify({version,action:{type:'roll'}})});return r.status;}));assert.deepEqual(outcomes.sort(),[200,409]);
 room=await request(route,undefined,guest);assert.equal(room.match.game.rollSequence,1);assert.equal(room.match.game.decks,undefined);
 await new Promise(r=>server.close(r));base=await boot();const restored=await request(route,undefined,host);assert.deepEqual(durable(restored),durable(room));
 console.log('PASS real HTTP multiplayer room, authentication, simultaneous action rejection and restart persistence');
}finally{if(server?.listening)await new Promise(r=>server.close(r));await fs.rm(directory,{recursive:true,force:true});}
