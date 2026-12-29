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
  browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const viewport of [{width:1440,height:900},{width:768,height:1024},{width:390,height:844}]){
    const page=await browser.newPage({viewport,reducedMotion:'reduce'});
    const failures=[];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('response',response=>{if(response.status()>=400 && /\.(js|css|webp|png)(\?|$)/.test(response.url()))failures.push(response.status()+' '+response.url());});
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    // Read computed styles from the shipped CSS cascade, not just the source rules.
    const setupColors=await page.locator('#setupPanel').evaluate(panel=>{
      const color=(el,pseudo)=>getComputedStyle(el,pseudo).color;
      const input=panel.querySelector('#playerNameGrid input');
      const label=panel.querySelector('#playerNameGrid .player-name-field span');
      const select=panel.querySelector('#playerNameGrid select');
      const inputStyle=getComputedStyle(input), selectStyle=getComputedStyle(select);
      const palette=getComputedStyle(document.documentElement);
      return {input:color(input),placeholder:color(input,'::placeholder'),label:color(label),select:color(select),inputBackground:inputStyle.backgroundColor,selectBackground:selectStyle.backgroundColor,parchment:palette.getPropertyValue('--weed-parchment').trim(),parchmentLight:palette.getPropertyValue('--weed-parchment-light').trim(),inputHeight:input.getBoundingClientRect().height,selectHeight:select.getBoundingClientRect().height};
    });
    const rgb=value=>value.startsWith('#')?value.slice(1).match(/../g).map(v=>parseInt(v,16)):value.match(/[\d.]+/g).slice(0,3).map(Number);
    const luminance=value=>rgb(value).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    assert.match(setupColors.inputBackground,/^rgb\(/,'Player fields need an opaque background for reliable contrast');
    assert.match(setupColors.selectBackground,/^rgb\(/,'Game-mode fields need an opaque background for reliable contrast');
    assert.ok(contrast(setupColors.input,setupColors.inputBackground)>=4.5,'Player names need readable contrast');
    assert.ok(contrast(setupColors.placeholder,setupColors.inputBackground)>=4.5,'Player placeholders need readable contrast');
    assert.ok(contrast(setupColors.select,setupColors.selectBackground)>=4.5,'Game-mode text needs readable contrast');
    for(const background of [setupColors.parchment,setupColors.parchmentLight]) assert.ok(contrast(setupColors.label,background)>=4.5,'Setup labels need readable contrast against both parchment colors');
    assert.ok(setupColors.inputHeight>=44 && setupColors.selectHeight>=44,'Setup controls need at least 44px touch targets');
    await page.locator('#playerNameGrid input').first().focus();
    await page.keyboard.press('Tab');
    const focus=await page.locator('#playerNameGrid input').nth(1).evaluate(el=>({active:document.activeElement===el,visible:el.matches(':focus-visible'),style:getComputedStyle(el).outlineStyle,width:parseFloat(getComputedStyle(el).outlineWidth)}));
    assert.ok(focus.active && focus.visible,'Tab must visibly focus the next player field');
    assert.notEqual(focus.style,'none','Keyboard focus must remain visible on setup controls');
    assert.ok(focus.width>=2,'Setup focus outline must be at least 2px');
    console.log('PASS Weedopolis readable setup controls '+viewport.width+'x'+viewport.height);
    await page.locator('#audioSettingsBtn').click();await page.locator('#audioSettings').waitFor({state:'visible'});await page.locator('#musicVolume').fill('40');await page.locator('#effectsVolume').fill('80');await page.locator('#audioSettingsClose').click();assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('weedopolis.audio.mix.v1'))),{effects:.8,music:.4});
    await page.locator('.session-guide summary').click();
    assert.equal(await page.locator('.session-guide').getAttribute('open'),'');
    await page.locator('#playerNameGrid select').nth(0).selectOption('solo');
    await page.locator('#playerNameGrid select').nth(1).selectOption('2');
    await page.locator('#playerNameGrid select').nth(2).selectOption('standard');
    await page.locator('.character-selection summary').click();await page.locator('#characterChoices select').first().selectOption('6');
    await page.locator('#startGameBtn').click();assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players[0].characterStyle),6);
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players.length),3);
    assert.equal(await page.locator('#board .tile').count(),40);
    // Explicit DOM metric checks include zero and a complete property group.
    assert.equal(await page.locator('.portfolio-stats').count(),3);
    const metrics=()=>page.locator('.player-card').first().locator('.portfolio-stats').evaluate(el=>Object.fromEntries([...el.querySelectorAll('dt')].map(dt=>[dt.textContent,dt.nextElementSibling.textContent])));
    assert.equal((await metrics())['Complete groups'],'0');
    assert.equal((await metrics())['Owned spaces'],'0');
    await page.evaluate(()=>{const g=window.WeedopolisGame;g.state.spaces[1].owner=0;g.state.spaces[3].owner=0;g.emit();});
    assert.equal((await metrics())['Complete groups'],'1');
    assert.equal((await metrics())['Owned spaces'],'2');
    const holdings=page.locator('.player-card').first().locator('.portfolio-holdings');
    await holdings.locator('summary').click();
    const link=holdings.locator('.portfolio-deed-link').first();
    const property=await link.textContent();await link.click();
    assert.equal(await page.locator('.runtime-deed .deed-header strong').textContent(),property);
    await page.evaluate(()=>{const g=window.WeedopolisGame;g.state.spaces[1].owner=null;g.state.spaces[3].owner=null;g.emit();});
    assert.equal((await metrics())['Complete groups'],'0');
    console.log('PASS Weedopolis player portfolio '+viewport.width+'x'+viewport.height);

    assert.ok(await page.locator('.turn-guidance').isVisible());
    await page.locator('#cityToggle').click();
    await page.locator('#cityViewport canvas').waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('.city-label').count(),40);
    assert.equal(await page.locator('#cityViewport').getAttribute('data-festival'),'ready');
    await page.locator('#cityQuality').click();assert.equal(await page.locator('#cityViewport').getAttribute('data-quality'),'low');
    await page.locator('#cityWeather').click();assert.equal(await page.locator('#cityViewport').getAttribute('data-weather'),'mist');
    await page.locator('#cityWeather').click();assert.equal(await page.locator('#cityViewport').getAttribute('data-weather'),'rain');
    await page.locator('#cityWeather').click();assert.equal(await page.locator('#cityViewport').getAttribute('data-weather'),'clear');
    assert.equal(await page.locator('#cityLocationPicker option').count(),41);
    await page.locator('#cityLocationPicker').selectOption('19');
    assert.equal(await page.locator('#cityPropertyInfo strong').textContent(),'Blue Dream');
    await page.locator('#cityLocationPicker').selectOption('39');
    assert.equal(await page.locator('#cityPropertyInfo strong').textContent(),'Permanent Marker');
    await page.locator('#cityOverview').click();
    await page.waitForFunction(()=>document.querySelectorAll('.city-label:not([hidden])').length>0);
    assert.ok(await page.locator('.city-label:not([hidden])').count()<=(viewport.width<600?8:18));
    console.log('PASS Weedopolis festival and location navigation '+viewport.width+'x'+viewport.height);

    assert.equal(await page.locator('.city-balance').count(),3);
    assert.equal(await page.locator('.city-label[data-city-index="1"]').textContent(),'Acapulco Gold · 60 BB');
    assert.equal(await page.locator('#cityViewport canvas').evaluate(c=>!!c.getContext('webgl2')),true);
    await page.locator('#cityTurnActions button').getByText('Roll Dice',{exact:true}).waitFor({state:'visible'});
    // Exercise real auction inputs in the 3D viewport with a controlled landing.
    await page.evaluate(()=>{
      const g=window.WeedopolisGame;
      g.currentPlayer().position=1;
      g.resolveLanding(g.currentPlayer());
    });
    await page.locator('#cityTurnActions button').getByText('Send to Auction',{exact:true}).click();
    const bid=page.locator('.city-auction-fields input').first();
    await bid.fill('60.5');
    await page.locator('#cityTurnActions button').getByText('Resolve Auction',{exact:true}).click();
    assert.match(await page.locator('#cityTurnActions [role="status"]').textContent(),/whole-number/);
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.phase),'auction');
    await bid.fill('1000');
    await page.locator('#cityTurnActions button').getByText('Resolve Auction',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.spaces[1].owner),0);
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players[0].money),500);
    // Mortgage and redeem the auction property through the 3D HUD.
    await page.locator('#cityDetails').click();
    assert.match(await page.locator('.city-deed').innerText(),/250 BB/);
    await page.locator('.city-manage-actions button').getByText('Mortgage · 30 BB',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players[0].money),530);
    assert.equal(await page.locator('.city-label[data-city-index="1"]').getAttribute('data-mortgaged'),'true');
    await page.locator('.city-manage-actions button').getByText('Redeem · 33 BB',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players[0].money),497);
    // Complete the brown group using a controlled fixture, then build via UI.
    await page.evaluate(()=>{const g=window.WeedopolisGame;g.state.spaces[3].owner=0;g.emit();});
    await page.locator('.city-manage-actions button').getByText('Add Grow Tent · 50 BB',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.players[0].money),447);
    assert.equal(await page.locator('.city-label[data-city-index="1"]').getAttribute('data-upgrades'),'1');
    assert.ok(await page.locator('.city-manage-actions button').getByText('Add Grow Tent · 50 BB',{exact:true}).isDisabled());
    await page.locator('select[aria-label="Manage owned property"]').selectOption('3');
    await page.locator('.city-manage-actions button').getByText('Add Grow Tent · 50 BB',{exact:true}).click();
    assert.equal(await page.locator('.city-label[data-city-index="3"]').getAttribute('data-upgrades'),'1');
    console.log('PASS Weedopolis city property management '+viewport.width+'x'+viewport.height);
    // Native trade: transfer an eligible property for cash, with explicit consent.
    await page.evaluate(()=>{
      const g=window.WeedopolisGame;
      g.newGame(['Player 1','Player 2']);
      g.state.spaces[1].owner=0;g.state.spaces[19].owner=1;g.emit();
    });
    await page.locator('#cityTradeToggle').click();
    const desk=page.locator('#cityTradeDesk');
    await desk.locator('select[aria-label="Player 1 property offered"]').selectOption('1');
    await desk.locator('select[aria-label="Requested property"]').selectOption('19');
    await desk.locator('input[aria-label="Player 1 Bud Bucks offered"]').fill('100');
    assert.ok(await desk.locator('.trade-execute').isDisabled());
    await desk.locator('.trade-consent input').check();
    await desk.locator('.trade-execute').click();
    assert.deepEqual(await page.evaluate(()=>{const s=window.WeedopolisGame.state;return [s.spaces[1].owner,s.spaces[19].owner,s.players[0].money,s.players[1].money];}),[1,0,1400,1600]);
    await page.locator('#cityTradeToggle').click();
    // Verify all 22 strain properties have unique thematic location names.
    const themed=await page.evaluate(()=>window.WeedopolisGame.state.spaces.filter(s=>s.type==='property').map(s=>document.querySelector('.city-label[data-city-index="'+s.index+'"]').dataset.landmark));
    assert.equal(themed.length,22);assert.equal(new Set(themed).size,22);
    assert.equal(await page.locator('.city-label[data-city-index="1"]').getAttribute('data-landmark'),'Golden Hacienda');
    console.log('PASS Weedopolis city trade and themed landmarks '+viewport.width+'x'+viewport.height);
    // Reset via the same engine entry point so the existing smoke scenario remains independent.
    await page.evaluate(()=>window.WeedopolisGame.newGame(['Player 1','Computer 1','Computer 2'],{computerSeats:[1,2]}));
    console.log('PASS Weedopolis native city auction '+viewport.width+'x'+viewport.height);
    for(const mode of ['sunset','night','day']){
      await page.locator('#cityLighting').click();
      assert.equal(await page.locator('#cityViewport').getAttribute('data-lighting'),mode);
      assert.equal(await page.locator('#cityLighting').textContent(),'Lighting: '+mode);
    }
    console.log('PASS Weedopolis city lighting '+viewport.width+'x'+viewport.height);
    await page.locator('#cityOverview').click();
    await page.locator('#cityExit').click();
    assert.equal(await page.locator('#cityViewport').isVisible(),false);
    console.log('PASS Weedopolis WebGL viewport '+viewport.width+'x'+viewport.height);

    // Seed the normal engine stream before rolling to make this UI path repeatable.
    await page.evaluate(()=>{window.WeedopolisGame.state.seedState=123;});
    await page.locator('#turnPanel button').getByText('Roll Dice',{exact:true}).click();
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.rollSequence),1);
    const phase=await page.evaluate(()=>window.WeedopolisGame.state.phase);
    if(phase==='action'){
      await page.locator('#turnPanel button').filter({hasText:/^Buy /}).click();
    }
    assert.equal(await page.evaluate(()=>window.WeedopolisGame.state.phase),'end');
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
  // Test a real normal-motion roll, rather than only reduced-motion smoke.
  const animated=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'});
  const animatedErrors=[];animated.on('pageerror',e=>animatedErrors.push(e.message));
  await animated.goto('http://127.0.0.1:'+server.address().port+'/');
  await animated.evaluate(()=>{const g=window.WeedopolisGame;g.newGame(['Player 1','Player 2'],{seed:123});g.state.seedState=123;});
  await animated.locator('#cityToggle').click();
  await animated.locator('#cityViewport canvas').waitFor({state:'visible'});
  await animated.locator('#cityTurnActions button').getByText('Roll Dice',{exact:true}).click();
  assert.equal(await animated.evaluate(()=>window.WeedopolisGame.state.rollSequence),1);
  assert.equal(await animated.locator('#cityViewport').getAttribute('data-cinematic'),'playing');
  assert.equal(await animated.locator('#cityTurnActions').evaluate(el=>el.inert),true);
  await animated.waitForFunction(()=>document.querySelector('#cityViewport').dataset.cinematic==='idle',{}, {timeout:15000});
  assert.equal(await animated.locator('#cityTurnActions').evaluate(el=>el.inert),false);
  const phase=await animated.evaluate(()=>window.WeedopolisGame.state.phase);
  if(phase==='action'){
    await animated.locator('#cityTurnActions button').filter({hasText:/^Buy /}).click();
    assert.match(await animated.locator('#cityTransaction').textContent(),/Player 1.*BB/);
  }
  assert.equal(await animated.evaluate(()=>window.WeedopolisGame.state.phase),'end');
  await animated.locator('#cityTurnActions button').getByText('End Turn',{exact:true}).click();
  assert.equal(await animated.evaluate(()=>window.WeedopolisGame.state.turn),1);
  assert.deepEqual(animatedErrors,[]);
  await animated.close();
  console.log('PASS Weedopolis normal-motion cinematic turn');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
