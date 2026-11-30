import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {createMatch,applyAction,publicSnapshot} from './authoritative-engine.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const error=(status,message)=>Object.assign(new Error(message),{status});
const guard=(ok,status,message)=>{if(!ok)throw error(status,message);};
const normalize=code=>{guard(typeof code==='string'&&/^[A-Z0-9]{12}$/.test(code),400,'Invalid room code');return code;};
const nameOf=name=>{guard(typeof name==='string'&&name.trim().length>=1&&name.trim().length<=120,400,'Invalid player name');return name.trim();};
export function createRoomService(store,{now=Date.now,ttl=86400000}={}){
 function member(name){const token=randomBytes(32).toString('hex');return {record:{id:randomUUID(),name:nameOf(name),tokenHash:digest(token),ready:false},token};}
 function authenticate(room,id,token){const m=room.members.find(m=>m.id===id);guard(m&&typeof token==='string'&&token.length===64&&timingSafeEqual(Buffer.from(m.tokenHash,'hex'),Buffer.from(digest(token),'hex')),403,'Invalid room credentials');return m;}
 function live(room){guard(room,404,'Room not found');guard(room.expiresAt>now(),410,'Room expired');return room;}
 function snapshot(room){return {code:room.code,host:room.host,maxPlayers:room.maxPlayers,version:room.version,members:room.members.map(({id,name,ready})=>({id,name,ready})),match:room.match?publicSnapshot(room.match):null};}
 function change(code,id,token,version,mutate){return store.transact(normalize(code),existing=>{const room=live(existing),m=authenticate(room,id,token);guard(Number.isSafeInteger(version)&&version===room.version,409,'Stale room version');mutate(room,m);room.version++;return {room,value:snapshot(room)};});}
 return {
 async create(name,maxPlayers=6){guard(Number.isInteger(maxPlayers)&&maxPlayers>=2&&maxPlayers<=8,400,'Invalid capacity');const {record,token}=member(name);const code=randomBytes(6).toString('hex').toUpperCase();const room={code,host:record.id,maxPlayers,version:1,expiresAt:now()+ttl,members:[record],match:null};return store.transact(code,existing=>{guard(!existing,409,'Room collision; retry');return {room,value:{room:snapshot(room),id:record.id,token}};});},
 async join(code,name){const {record,token}=member(name);return store.transact(normalize(code),existing=>{const room=live(existing);guard(!room.match&&room.members.length<room.maxPlayers,409,'Room full or started');room.members.push(record);room.version++;return {room,value:{room:snapshot(room),id:record.id,token}};});},
 async read(code,id,token){const room=live(await store.read(normalize(code)));authenticate(room,id,token);return snapshot(room);},
 ready(code,id,token,version,ready){return change(code,id,token,version,(room,m)=>{guard(!room.match&&typeof ready==='boolean',409,'Readiness unavailable');m.ready=ready;});},
 start(code,id,token,version){return change(code,id,token,version,(room,m)=>{guard(m.id===room.host,403,'Host only');guard(!room.match&&room.members.length>=2&&room.members.every(m=>m.ready),409,'All players must be ready');room.match=createMatch(room.members);});},
 action(code,id,token,version,action){return change(code,id,token,version,(room,m)=>{guard(room.match,409,'Game not started');try{room.match=applyAction(room.match,m.id,room.match.version,action);}catch(e){throw error(409,e.message);}});}
 };
}
