import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-retention-'));
try{
 const store=createFileRoomStore(dir);
 const put=(code,expiresAt)=>store.transact(code,()=>({room:{code,expiresAt},value:null}));
 await put('AAAAAAAAAAAA',100);await put('BBBBBBBBBBBB',950);await put('CCCCCCCCCCCC',2000);
 await fs.writeFile(path.join(dir,'DDDDDDDDDDDD.json'),'{bad');
 await fs.writeFile(path.join(dir,'unrelated.json'),'{}');
 const r=await store.pruneExpired({now:1000,graceMs:100});assert.deepEqual(r,{removed:1,invalid:1});
 assert.equal(await store.read('AAAAAAAAAAAA'),null);assert.ok(await store.read('BBBBBBBBBBBB'));assert.ok(await store.read('CCCCCCCCCCCC'));
 assert.equal(await fs.readFile(path.join(dir,'DDDDDDDDDDDD.json'),'utf8'),'{bad');
 assert.equal(await fs.readFile(path.join(dir,'unrelated.json'),'utf8'),'{}');
 await put('EEEEEEEEEEEE',100);
 const renew=store.transact('EEEEEEEEEEEE',async room=>{room.expiresAt=3000;return {room,value:null};});
 await Promise.all([renew,store.pruneExpired({now:1000,graceMs:100})]);assert.equal((await store.read('EEEEEEEEEEEE')).expiresAt,3000);
 assert.equal((await fs.stat(path.join(dir,'EEEEEEEEEEEE.json'))).mode&0o777,0o600);
 assert.equal((await fs.readdir(dir)).some(n=>n.endsWith('.tmp')),false);
 console.log('PASS durable room writes, retention grace, corrupt-file preservation, concurrent renewal and private file permissions');
}finally{await fs.rm(dir,{recursive:true,force:true});}
