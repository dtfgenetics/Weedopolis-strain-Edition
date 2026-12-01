// Single-process persistent store. Deploy exactly one service replica per data directory.
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
export function createFileRoomStore(directory){
 const root=path.resolve(directory),locks=new Map();
 const filename=code=>{if(!/^[A-Z0-9]{12}$/.test(code))throw Error('Invalid code');return path.join(root,code+'.json');};
 async function read(code){try{return JSON.parse(await fs.readFile(filename(code),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
 async function locked(code,fn){
  const prior=locks.get(code)||Promise.resolve();
  const pending=prior.catch(()=>{}).then(async()=>{
   return fn();
  });
  locks.set(code,pending);
  try{return await pending;}finally{if(locks.get(code)===pending)locks.delete(code);}
 }
 async function transact(code,fn){return locked(code,async()=>{
   const {room,value,unchanged}=await fn(await read(code));
   if(unchanged)return value;
   await fs.mkdir(root,{recursive:true,mode:0o700});
   const target=filename(code),temp=target+'.'+randomUUID()+'.tmp';
   try{const handle=await fs.open(temp,'wx',0o600);try{await handle.writeFile(JSON.stringify(room));await handle.sync();}finally{await handle.close();}await fs.rename(temp,target);const dir=await fs.open(root,'r');try{await dir.sync();}finally{await dir.close();}}finally{await fs.rm(temp,{force:true});}
   return value;
  });}
 async function pruneExpired({now=Date.now(),graceMs=86400000,limit=100}={}){
  if(!Number.isFinite(now)||!Number.isFinite(graceMs)||graceMs<0||!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid retention settings');
  let entries;try{entries=await fs.readdir(root,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return {removed:0,invalid:0};throw e;}
  let removed=0,invalid=0;
  for(const entry of entries){if(removed>=limit)break;if(!entry.isFile()||!/^([A-Z0-9]{12})\\.json$/.test(entry.name))continue;
   const code=entry.name.slice(0,12);
   await locked(code,async()=>{let room;try{room=await read(code);}catch(e){if(e instanceof SyntaxError){invalid++;return;}throw e;}
    if(!room)return;if(!Number.isFinite(room.expiresAt)){invalid++;return;}
    if(room.expiresAt<=now-graceMs){await fs.unlink(filename(code));removed++;}
   });
  }
  return {removed,invalid};
 }
 return {read,transact,pruneExpired};
}
