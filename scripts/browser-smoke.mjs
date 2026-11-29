import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root=resolve('dist/weedopolis');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer(async(req,res)=>{
  try{
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    const file=path===root?resolve(root,'index.html'):path;
    if(!file.startsWith(root+sep)) {res.writeHead(403);res.end();return;}
    const bytes=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({headless:true});
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    const page=await browser.newPage({viewport,reducedMotion:'reduce'});
    const failures=[];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('response',response=>{if(response.status()>=400 && /\.(js|css|webp|png)(\?|$)/.test(response.url()))failures.push(response.status()+' '+response.url());});
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await page.locator('.session-guide summary').click();
    assert.equal(await page.locator('.session-guide').getAttribute('open'),'');
    await page.locator('#playerNameGrid select').nth(0).selectOption('solo');
    await page.locator('#playerNameGrid select').nth(1).selectOption('2');
    await page.locator('#playerNameGrid select').nth(2).selectOption('standard');
    await page.locator('#startGameBtn').click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players.length),3);
    assert.equal(await page.locator('#board .tile').count(),40);
    assert.equal(await page.locator('.portfolio-stats').count(),3);
    assert.match(await page.locator('.portfolio-stats').first().innerText(),/Complete groups/i);
    assert.ok(await page.locator('.turn-guidance').isVisible());
    // Seed the normal engine stream before rolling to make this UI path repeatable.
    await page.evaluate(()=>{window.WeedopolisGame.state.seedState=123;});
    await page.locator('#turnPanel button').getByText('Roll Dice',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.rollSequence),1);
    const phase=await page.evaluate(()=>window.WeedopolisGame.state.phase);
    if(phase==='action'){
      await page.locator('#turnPanel button').filter({hasText:/^Buy /}).click();
    }
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.phase),'end');
    const holding=page.locator('.portfolio-holdings').first();
    if(await holding.count()){await holding.locator('summary').click();const link=holding.locator('.portfolio-deed-link').first();const name=await link.textContent();await link.click();assert.equal(await page.locator('.runtime-deed .deed-header strong').textContent(),name);}
    await page.locator('#board .tile[data-space-index="1"]').click();
    assert.ok(await page.locator('.runtime-deed').isVisible());
    const deed=await page.locator('.runtime-deed').innerText();
    assert.match(deed,/Acapulco Gold/i);
    assert.match(deed,/60 BB/);
    assert.match(deed,/250 BB/);
    assert.match(deed,/33 BB/);
    // Inspect all ownership spaces using the real board controls.
    const ownable=await page.evaluate(()=>window.WeedopolisGame.state.spaces.filter(s=>['property','category','utility'].includes(s.type)).map(s=>({index:s.index,name:s.name,price:s.price})));
    assert.equal(ownable.length,28);
    for(const space of ownable){
      await page.locator('#board .tile[data-space-index="'+space.index+'"]').click();
      const actual=await page.locator('.runtime-deed .deed-header strong').textContent();
      assert.equal(actual,space.name);
      assert.ok((await page.locator('.runtime-deed .deed-details').textContent()).includes(space.price.toLocaleString('en-US')+' BB'));
    }
    await page.locator('#turnPanel button').getByText('End Turn',{exact:true}).click();
    await page.waitForFunction(()=>window.WeedopolisGame.state.players[window.WeedopolisGame.state.turn].computer);
    await page.waitForFunction(()=>window.WeedopolisGame.state.rollSequence>1,{},{timeout:15000});
    await page.reload();
    for(const id of ['loadGameBtn','newGameTopBtn','soundToggleBtn']) assert.ok(await page.locator('#'+id).isVisible(),id+' must remain reachable on mobile');
    await page.locator('#loadGameBtn').click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players.length),3);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'No page-level horizontal overflow');
    assert.deepEqual(failures,[],'Browser runtime/resource failures');
    await page.close();
    console.log('PASS Weedopolis browser smoke '+viewport.width+'x'+viewport.height);
  }
  // Complete a reproducible match with the shipped browser engine and UI
  // subscribed throughout. Engine-driven actions accelerate the match; this
  // complements, rather than replaces, the interactive smoke tests above.
  const match=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[];
  match.on('pageerror',error=>errors.push(error.message));
  await match.goto('http://127.0.0.1:'+server.address().port+'/');
  const result=await match.evaluate(()=>{
    const game=window.WeedopolisGame;
    game.newGame(['Bot A','Bot B'],{seed:1,computerSeats:[0,1]});
    let steps=0;
    while(game.state.phase!=='finished'&&steps<3000){
      if(!game.stepComputer())throw Error('Unsupported browser match phase '+game.state.phase);
      steps++;
    }
    return {steps,phase:game.state.phase,winner:game.activePlayers()[0]?.name,
      active:game.activePlayers().length,tiles:document.querySelectorAll('#board .tile').length,
      winnerText:document.querySelector('#turnPanel').textContent};
  });
  assert.equal(result.phase,'finished','Browser engine match must finish');
  assert.equal(result.active,1,'Exactly one solvent winner');
  assert.equal(result.tiles,40);
  assert.ok(result.winnerText.includes(result.winner+' wins Weedopolis'));
  assert.deepEqual(errors,[]);
  await match.close();
  console.log('PASS Weedopolis full browser-engine match: '+JSON.stringify(result));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
