import {recordFinishedMatch,publicHistory} from './match-history.mjs';
import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {createMatch,applyAction,publicSnapshot,expirePending} from './authoritative-engine.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const error=(status,message)=>Object.assign(new Error(message),{status});
const guard=(ok,status,message)=>{if(!ok)throw error(status,message);};
const normalize=code=>{guard(typeof code==='string'&&/^[A-Z0-9]{12}$/.test(code),400,'Invalid room code');return code;};
const nameOf=name=>{guard(typeof name==='string'&&name.trim().length>=1&&name.trim().length<=120,400,'Invalid player name');return name.trim();};
export function createRoomService(store,{now=Date.now,ttl=86400000,turnMs=120000,auctionMs=60000,offerMs=60000}={}){
 // Presence is ephemeral and deliberately does not change action versions or write to disk.
 const presence=new Map();
 function touch(room,id){const t=now();for(const [code,entry] of presence)if(entry.expiresAt<=t)presence.delete(code);let entry=presence.get(room.code);if(!entry){entry={expiresAt:0,seats:new Map()};presence.set(room.code,entry);}entry.expiresAt=t+600000;entry.seats.set(id,t);}
 function connection(room,id){const last=presence.get(room.code)?.seats.get(id);return last===undefined?'unknown':now()-last<=10000?'online':now()-last<=30000?'away':'disconnected';}
 function member(name){const token=randomBytes(32).toString('hex');return {record:{id:randomUUID(),name:nameOf(name),tokenHash:digest(token),ready:false},token};}
 function authenticate(room,id,token){const m=room.members.find(m=>m.id===id);guard(m&&typeof token==='string'&&token.length===64&&timingSafeEqual(Buffer.from(m.tokenHash,'hex'),Buffer.from(digest(token),'hex')),403,'Invalid room credentials');return m;}
 function live(room){guard(room,404,'Room not found');guard(!room.closed&&room.expiresAt>now(),410,'Room expired');return room;}
 function settings(room){return room.settings??{turnSeconds:turnMs/1000,auctionSeconds:auctionMs/1000,tradeSeconds:offerMs/1000};}
 function snapshot(room){return {code:room.code,host:room.host,maxPlayers:room.maxPlayers,version:room.version,members:room.members.map(({id,name,ready,characterStyle})=>({id,name,ready,characterStyle:characterStyle??null,connection:connection(room,id)})),settings:settings(room),...publicHistory(room),rematchVotes:room.rematchVotes??[],round:room.round??1,deadlineAt:room.deadlineAt??null,match:room.match?publicSnapshot(room.match):null};}
 function phaseKey(match){return match?JSON.stringify([match.game.turn,match.game.phase,match.offer?.id??null,Boolean(match.auction)]):null;}
 function deadline(room){const m=room.match,q=settings(room);room.deadlineAt=!m||m.game.phase==='finished'?null:now()+1000*(m.offer?q.tradeSeconds:m.auction?q.auctionSeconds:q.turnSeconds);}
 // Persist expired transitions before rejecting stale client actions. Only an
 // authenticated request advances a dormant room, at most one phase per request.
 async function refresh(code,id,token){
  return store.transact(normalize(code),existing=>{
   const room=live(existing);authenticate(room,id,token);touch(room,id);
   if(!room.match||room.match.game.phase==='finished'){const recorded=recordFinishedMatch(room,now());if(recorded)room.version++;return {room,value:snapshot(room),unchanged:!recorded};}
   if(room.deadlineAt==null){deadline(room);room.version++;return {room,value:snapshot(room)};}
   if(room.deadlineAt>now())return {room,value:snapshot(room),unchanged:true};
   const next=expirePending(room.match);
   if(next===room.match)return {room,value:snapshot(room),unchanged:true};
   room.match=next;recordFinishedMatch(room,now());room.version++;room.expiresAt=now()+ttl;deadline(room);return {room,value:snapshot(room)};
  });
 }
 async function change(code,id,token,version,mutate){
  await refresh(code,id,token);
  return store.transact(normalize(code),existing=>{
   const room=live(existing),m=authenticate(room,id,token);
   guard(Number.isSafeInteger(version)&&version===room.version,409,'Stale room version');
   guard(room.deadlineAt==null||room.deadlineAt>now(),409,'Action deadline elapsed; refresh room');
   const previous=phaseKey(room.match);mutate(room,m);recordFinishedMatch(room,now());
   room.version++;room.expiresAt=now()+ttl;
   if(previous!==phaseKey(room.match))deadline(room);
   return {room,value:snapshot(room)};
  });
 }
 return {
 async create(name,maxPlayers=6){guard(Number.isInteger(maxPlayers)&&maxPlayers>=2&&maxPlayers<=8,400,'Invalid capacity');const {record,token}=member(name);const code=randomBytes(6).toString('hex').toUpperCase();const room={code,host:record.id,maxPlayers,version:1,expiresAt:now()+ttl,members:[record],match:null};return store.transact(code,existing=>{guard(!existing,409,'Room collision; retry');touch(room,record.id);return {room,value:{room:snapshot(room),id:record.id,token}};});},
 async join(code,name){const {record,token}=member(name);return store.transact(normalize(code),existing=>{const room=live(existing);guard(!room.match&&room.members.length<room.maxPlayers,409,'Room full or started');room.members.push(record);touch(room,record.id);room.version++;room.expiresAt=now()+ttl;return {room,value:{room:snapshot(room),id:record.id,token}};});},
 async read(code,id,token){return refresh(code,id,token);},
 leave(code,id,token,version){return change(code,id,token,version,(room,m)=>{guard(!room.match,409,'Active matches must be resumed, not left');room.members=room.members.filter(x=>x.id!==m.id);if(room.host===m.id)room.host=room.members[0]?.id??null;if(!room.members.length)room.closed=true;});},
 ready(code,id,token,version,ready){return change(code,id,token,version,(room,m)=>{guard(!room.match&&typeof ready==='boolean',409,'Readiness unavailable');m.ready=ready;});},
 start(code,id,token,version){return change(code,id,token,version,(room,m)=>{guard(m.id===room.host,403,'Host only');guard(!room.match&&room.members.length>=2&&room.members.every(m=>m.ready),409,'All players must be ready');room.match=createMatch(room.members);room.round=1;room.rematchVotes=[];});},
 configure(code,id,token,version,config){return change(code,id,token,version,(room,m)=>{
  guard(m.id===room.host,403,'Host only');guard(!room.match,409,'Settings are locked after starting');
  guard(config&&typeof config==='object'&&!Array.isArray(config)&&Object.keys(config).length===3,400,'Invalid settings');
  const {turnSeconds,auctionSeconds,tradeSeconds}=config;
  guard([turnSeconds,auctionSeconds,tradeSeconds].every(Number.isSafeInteger)&&turnSeconds>=30&&turnSeconds<=300&&auctionSeconds>=15&&auctionSeconds<=180&&tradeSeconds>=15&&tradeSeconds<=180,400,'Deadline outside allowed range');
  const next={turnSeconds,auctionSeconds,tradeSeconds};
  if(JSON.stringify(settings(room))!==JSON.stringify(next)){room.settings=next;for(const p of room.members)p.ready=false;}
 });},
 character(code,id,token,version,style){return change(code,id,token,version,(room,m)=>{guard(!room.match,409,'Character selection is available before starting');guard(Number.isInteger(style)&&style>=0&&style<8,400,'Invalid character style');m.characterStyle=style;});},
 rematch(code,id,token,version,vote){return change(code,id,token,version,(room,m)=>{guard(room.match?.game.phase==='finished',409,'Match has not finished');guard(typeof vote==='boolean',400,'Invalid rematch vote');const votes=new Set(room.rematchVotes??[]);if(vote)votes.add(m.id);else votes.delete(m.id);room.rematchVotes=[...votes];if(room.members.every(p=>votes.has(p.id))){const prior=room.match.version;room.match=createMatch(room.members);room.match.version=prior+1;room.round=(room.round??1)+1;room.rematchVotes=[];}});},
 action(code,id,token,version,action){return change(code,id,token,version,(room,m)=>{guard(room.match,409,'Game not started');try{room.match=applyAction(room.match,m.id,room.match.version,action);}catch(e){throw error(409,e.message);}});}
 };
}
