import http from 'node:http';
import {createFileRoomStore} from './file-room-store.mjs';
import {createRoomService} from './room-service.mjs';
export function createMultiplayerServer({directory,origin,roomOptions}){
 const rooms=createRoomService(createFileRoomStore(directory),roomOptions);
 const rate=new Map();
 const server=http.createServer(async(req,res)=>{
  const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(origin&&req.headers.origin===origin?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{})});res.end(JSON.stringify(value));};
  try{
   if(req.headers.origin&&req.headers.origin!==origin)return send(403,{error:'Origin rejected'});
   if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':origin||'null','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Weedopolis-Player, X-Weedopolis-Token','Vary':'Origin'});return res.end();}
   const address=req.socket.remoteAddress||'unknown',now=Date.now();for(const [k,v] of rate)if(v.until<=now)rate.delete(k);
   const pathname=new URL(req.url,'http://localhost').pathname;
   const admission=req.method==='POST'&&(/^\/rooms\/?$/.test(pathname)||/^\/rooms\/[A-Z0-9]{12}\/join\/?$/.test(pathname));
   // Eight seats behind one IP poll about 320 times/minute. Give general
   // traffic a bounded shared budget, with a separate strict admission budget.
   // Do not trust arbitrary client forwarding headers.
   const key=address+(admission?':admission':':general');
   const bucket=rate.get(key)||{count:0,until:now+60000};
   if(++bucket.count>(admission?30:900)){res.setHeader('Retry-After',String(Math.max(1,Math.ceil((bucket.until-now)/1000))));return send(429,{error:'Retry later'});}
   rate.set(key,bucket);
   const url=new URL(req.url,'http://localhost'),parts=url.pathname.split('/').filter(Boolean);
   if(parts[0]!=='rooms'||parts.length>3)return send(404,{error:'Not found'});
   let body={};
   if(req.method==='POST'){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(415,{error:'JSON required'});let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384){return send(413,{error:'Request too large'});}chunks.push(chunk);}try{body=JSON.parse(Buffer.concat(chunks));}catch{return send(400,{error:'Invalid JSON'});}if(!body||typeof body!=='object'||Array.isArray(body))return send(400,{error:'Invalid body'});}
   const [,code,action]=parts,id=req.headers['x-weedopolis-player'],token=req.headers['x-weedopolis-token'];
   if(req.method==='POST'&&!code)return send(201,await rooms.create(body.name,body.maxPlayers));
   if(req.method==='POST'&&action==='join')return send(201,await rooms.join(code,body.name));
   if(req.method==='GET'&&code&&!action)return send(200,await rooms.read(code,id,token));
   if(req.method==='POST'&&action==='ready')return send(200,await rooms.ready(code,id,token,body.version,body.ready));
   if(req.method==='POST'&&action==='leave')return send(200,await rooms.leave(code,id,token,body.version));
   if(req.method==='POST'&&action==='settings')return send(200,await rooms.configure(code,id,token,body.version,body.settings));
   if(req.method==='POST'&&action==='character')return send(200,await rooms.character(code,id,token,body.version,body.style));
   if(req.method==='POST'&&action==='rematch')return send(200,await rooms.rematch(code,id,token,body.version,body.vote));
   if(req.method==='POST'&&action==='start')return send(200,await rooms.start(code,id,token,body.version));
   if(req.method==='POST'&&action==='action')return send(200,await rooms.action(code,id,token,body.version,body.action));
   return send(404,{error:'Not found'});
  }catch(e){return send(e.status||500,{error:e.status?e.message:'Server error'});}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;return server;
}
