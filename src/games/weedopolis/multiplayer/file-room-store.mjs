// Single-process persistent store. Deploy exactly one service replica per data directory.
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
export function createFileRoomStore(directory){
 const root=path.resolve(directory),locks=new Map();
 const filename=code=>{if(!/^[A-Z0-9]{12}$/.test(code))throw Error('Invalid code');return path.join(root,code+'.json');};
 async function read(code){try{return JSON.parse(await fs.readFile(filename(code),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
 async function transact(code,fn){
  const prior=locks.get(code)||Promise.resolve();
  const pending=prior.catch(()=>{}).then(async()=>{
   const {room,value,unchanged}=await fn(await read(code));
   if(unchanged)return value;
   await fs.mkdir(root,{recursive:true,mode:0o700});
   const target=filename(code),temp=target+'.'+randomUUID()+'.tmp';
   try{await fs.writeFile(temp,JSON.stringify(room),{mode:0o600,flag:'wx'});await fs.rename(temp,target);}finally{await fs.rm(temp,{force:true});}
   return value;
  });
  locks.set(code,pending);
  try{return await pending;}finally{if(locks.get(code)===pending)locks.delete(code);}
 }
 return {read,transact};
}
