import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createMultiplayerServer} from '../src/games/weedopolis/multiplayer/http-service.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-capacity-'));
const server=createMultiplayerServer({directory:dir,origin:'https://dtfseeds.com'});
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const post=async(route,body,status=201)=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,status);return r.json();};
 const host=await post('/rooms',{name:'Host',maxPlayers:8}),route='/rooms/'+host.room.code,seats=[host];
 for(let i=1;i<8;i++)seats.push(await post(route+'/join',{name:'Player '+i}));
 // Forty polls per seat represent one minute at the default 1.5s cadence.
 for(let i=0;i<40;i++){const responses=await Promise.all(seats.map(p=>fetch(base+route,{headers:{'X-Weedopolis-Player':p.id,'X-Weedopolis-Token':p.token}})));for(const r of responses){assert.equal(r.status,200);const snapshot=await r.json();assert.equal(snapshot.members.length,8);}}
 for(let i=0;i<22;i++)await post(route+'/join?attempt='+i,{name:'Extra'},409);
 const limited=await fetch(base+route+'/join?attempt=last',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Extra'})});assert.equal(limited.status,429);assert.ok(Number(limited.headers.get('retry-after'))>0);
 const normal=await fetch(base+route,{headers:{'X-Weedopolis-Player':host.id,'X-Weedopolis-Token':host.token}});assert.equal(normal.status,200);
 console.log('PASS eight seats behind one IP: 320 authenticated polls, separate admission limit and Retry-After');
}finally{await new Promise(r=>server.close(r));await fs.rm(dir,{recursive:true,force:true});}
