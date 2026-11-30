import {createWordPressRestClient} from './wordpress-rest-client.js';
import {subscribeWordPressRoom} from './wordpress-polling.js';
// Credentials are scoped to one invite code and never sent in a URL.
export function createLobbySession({storage,fetchImpl,rootUrl,onError=()=>{}}={}){
 let session=null,subscription=null;
 const request=createWordPressRestClient({rootUrl,fetchImpl,getCredentials:()=>session?.player});
 const key=code=>'weedopolis:room:'+code;
 const normalize=code=>{const value=String(code||'').trim().toUpperCase();if(!/^[A-Z0-9]{4,16}$/.test(value))throw Error('Invalid invite code');return value;};
 function remember(result){
  const code=normalize(result.room?.invite_code),player=result.player;
  if(!player?.player_id||!player?.player_token)throw Error('Missing server credentials');
  subscription?.unsubscribe();session={code,player};try{storage?.setItem(key(code),JSON.stringify(session));}catch{}return {room:result.room,playerId:player.player_id};
 }
 const requireSession=()=>{if(!session)throw Error('Join a room first');return session;};
 return {
  async create(hostName,maxPlayers=6){return remember(await request('/rooms',{method:'POST',body:JSON.stringify({hostName,maxPlayers})}));},
  async join(code,name){return remember(await request('/rooms/'+normalize(code)+'/join',{method:'POST',body:JSON.stringify({player:{display_name:name}})}));},
  async restore(code){code=normalize(code);let saved;try{saved=JSON.parse(storage?.getItem(key(code))||'null');}catch{}if(saved?.code!==code||!saved.player?.player_id||!saved.player?.player_token)return null;subscription?.unsubscribe();session=saved;try{return await request('/rooms/'+code);}catch(e){session=null;if([401,403,404,410].includes(e.status)){try{storage?.removeItem(key(code));}catch{}}throw e;}},
  snapshot(){return request('/rooms/'+requireSession().code);},
  ready(value){if(typeof value!=='boolean')throw Error('Ready must be boolean');return request('/rooms/'+requireSession().code+'/ready',{method:'POST',body:JSON.stringify({ready:value})});},
  start(){return request('/rooms/'+requireSession().code+'/start',{method:'POST',body:'{}'});},
  subscribe(onChange,intervalMs){subscription?.unsubscribe();subscription=subscribeWordPressRoom({request,roomId:requireSession().code,onChange,onError,intervalMs});return subscription;},
  disconnect(){subscription?.unsubscribe();subscription=null;session=null;},
  forget(){const code=session?.code;this.disconnect();if(code)try{storage?.removeItem(key(code));}catch{}}
 };
}
