export function subscribeWordPressRoom({request,roomId,onChange,onError=()=>{},intervalMs=1500}){
 let active=true,lastSignature=null,timer=null,controller=null,failures=0;
 async function tick(){
  if(!active)return;
  controller=new AbortController();
  try{
   const room=await request('/rooms/'+encodeURIComponent(roomId),{signal:controller.signal});
   if(!active)return;
   const signature=JSON.stringify([room.room?.status,room.state?.state_version,room.players?.map(p=>[p.player_id,p.display_name,p.ready,p.connected])]);
   if(signature!==lastSignature){lastSignature=signature;onChange(room);}
   failures=0;
  }catch(error){if(!active)return;failures++;onError(error);if([401,403,404,410].includes(error.status)){active=false;return;}}
  finally{if(active)timer=setTimeout(tick,Math.min(15000,intervalMs*2**Math.min(failures,4)));}
 }
 tick();return {unsubscribe(){active=false;clearTimeout(timer);controller?.abort();}};
}
