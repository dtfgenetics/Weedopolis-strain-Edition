import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {createMultiplayerServer} from '../src/games/weedopolis/multiplayer/http-service.mjs';
const directory=await fs.mkdtemp(path.join(os.tmpdir(),'weedopolis-browser-'));
const root=path.resolve('dist/weedopolis');let api,browser,site;
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',r));
try{
 site=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}let body=await fs.readFile(file);const ext=path.extname(file);if(ext==='.html')body=body.toString().replace('name="weedopolis-multiplayer-endpoint" content=""','name="weedopolis-multiplayer-endpoint" content="http://127.0.0.1:'+api.address().port+'"');res.writeHead(200,{'Content-Type':({' .html':'text/html','.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'}[ext]||'application/octet-stream')});res.end(body);}catch{res.writeHead(404);res.end();}});
 await listen(site);const origin='http://127.0.0.1:'+site.address().port;api=createMultiplayerServer({directory,origin});await listen(api);
 browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const host=await browser.newPage({viewport:{width:1440,height:900}}),guest=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];for(const p of [host,guest])p.on('pageerror',e=>errors.push(e.message));
 await host.goto(origin);await host.locator('#onlineName').fill('Host');await host.locator('#onlineCapacity').selectOption('2');await host.locator('#onlineCreate').click();await host.waitForFunction(()=>document.getElementById('onlineInvite').textContent.length===12);const code=await host.locator('#onlineInvite').textContent();
 await guest.goto(origin+'/?game='+code);await guest.locator('#onlineName').fill('Guest');await guest.locator('#onlineJoin').click();await guest.locator('#onlineRoster li').nth(1).waitFor();
 await host.locator('#onlineRoster li').nth(1).waitFor();await host.locator('#onlineReady').click();await guest.waitForFunction(()=>document.getElementById('onlineRoster').textContent.includes('Host (Host) · Ready'));await guest.locator('#onlineReady').click();await host.waitForFunction(()=>!document.getElementById('onlineStart').disabled);await host.locator('#onlineStart').click();
 for(const p of [host,guest])await p.waitForFunction(()=>window.WeedopolisGame.state?.players.length===2);
 assert.equal(await guest.locator('#mobileRollBtn').isDisabled(),true);
 await host.locator('#cityToggle').click();await host.locator('#cityViewport canvas').waitFor({state:'visible'});await host.locator('#cityTurnActions').getByRole('button',{name:'Roll Dice',exact:true}).click();
 for(const p of [host,guest])await p.waitForFunction(()=>window.WeedopolisGame.state?.rollSequence===1);
 const state=p=>p.evaluate(()=>JSON.stringify(window.WeedopolisGame.state));
 assert.equal(await state(host),await state(guest));await guest.reload();await guest.waitForFunction(()=>window.WeedopolisGame.state?.rollSequence===1);assert.equal(await state(host),await state(guest));
 assert.equal(await guest.evaluate(()=>localStorage.getItem('weedopolis.strain.city.local.v1')),null);
 assert.deepEqual(errors,[]);console.log('PASS two independent desktop/mobile browser contexts: online lobby, 3D roll, remote snapshot, reconnect, local save isolation');
}finally{await browser?.close();if(api?.listening)await new Promise(r=>api.close(r));if(site?.listening)await new Promise(r=>site.close(r));await fs.rm(directory,{recursive:true,force:true});}
