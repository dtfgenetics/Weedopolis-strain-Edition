export function createWordPressRestClient({rootUrl='/wp-json/weedopolis/v1',nonce='',fetchImpl=globalThis.fetch,getCredentials=()=>null}={}){
 return async function request(path,options={}){
  const credentials=getCredentials();
  const response=await fetchImpl(rootUrl+path,{...options,cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json',...(nonce?{'X-WP-Nonce':nonce}:{}),...(credentials?{'X-Weedopolis-Player':credentials.player_id,'X-Weedopolis-Token':credentials.player_token}:{}),...(options.headers||{})}});
  const data=await response.json().catch(()=>null);
  if(!response.ok){const error=new Error(data?.message||'WordPress request failed: '+response.status);error.status=response.status;error.code=data?.code;throw error;}
  return data;
 };
}
