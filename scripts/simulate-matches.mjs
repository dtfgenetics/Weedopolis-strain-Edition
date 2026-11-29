import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const scripts = ['weedopolis-edition.js','weedopolis-master-overrides.js','weedopolis-engine.js','weedopolis-solvency.js','weedopolis-trading.js','weedopolis-approved-decks.js'];
const sources = scripts.map(name => fs.readFileSync('digital/weedopolis-web/js/'+name,'utf8'));

function run(seed, seats, difficulty = 'standard') {
  const storage = new Map();
  const window = { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key,value) => storage.set(key,String(value)),
    removeItem: key => storage.delete(key)
  }};
  const context = vm.createContext({window,console});
  sources.forEach((source,index) => vm.runInContext(source,context,{filename:scripts[index]}));
  const game = window.WeedopolisGame;
  game.newGame(Array.from({length:seats},(_,i)=>'Bot '+i),{seed,difficulty,computerSeats:Array.from({length:seats},(_,i)=>i)});
  const cap = 3000;
  let steps = 0;
  let turns = 0;
  let trades = 0;
  while (game.state.phase !== 'finished' && steps < cap) {
    const before = game.state.turn;
    if (game.computerDecision()?.type === 'trade') trades++;
    assert.ok(game.stepComputer(), 'Unsupported phase: '+game.state.phase+' seed '+seed);
    steps++;
    if (before !== game.state.turn) turns++;
    const state = game.state;
    assert.equal(state.spaces.length,40);
    assert.ok(state.turn >= 0 && state.turn < seats);
    for (const player of state.players) {
      assert.ok(Number.isFinite(player.money), 'Nonfinite balance seed '+seed);
      assert.ok(Number.isInteger(player.position) && player.position >= 0 && player.position < 40);
    }
    for (const space of state.spaces) {
      assert.ok(space.owner === null || state.players.some(p=>p.id===space.owner), 'Invalid owner seed '+seed);
      assert.ok(Number.isInteger(space.upgrades) && space.upgrades >= 0 && space.upgrades <= 5);
    }
  }
  const state = game.state;
  const finished = state.phase === 'finished';
  const active = game.activePlayers();
  if (finished) assert.ok(active.length <= 1, 'Invalid winner count');
  return {seed,seats,difficulty,steps,turns,trades,finished,winner:finished ? active[0]?.id ?? null : null,balances:state.players.map(p=>p.money),randomState:state.seedState};
}

// Exercise the same production scripts with mixed human/computer seats.
{
  const window = {};
  const context = vm.createContext({window,console});
  sources.forEach((source,index) => vm.runInContext(source,context,{filename:scripts[index]}));
  const game = window.WeedopolisGame;
  game.newGame(['Human','Computer'],{seed:1,computerSeats:[1]});
  const space = game.state.spaces.find(s=>s.type==='property');
  space.owner = 1;
  const human = game.state.players[0], computer = game.state.players[1];
  human.money = 2000;
  computer.money = 1000;
  const before = [human.money,computer.money,space.owner];
  const offer = {targetPlayerId:1,requestSpaceIndex:space.index,requestCash:0,offerCash:1};
  assert.equal(game.trade(offer).ok,false,'Computer rejects undervalued offer');
  assert.deepEqual([human.money,computer.money,space.owner],before,'Rejected trade does not mutate economic state');
  const price = Math.ceil(space.price*3);
  assert.equal(game.trade({...offer,offerCash:price}).ok,true,'Computer accepts sufficiently valuable offer');
  assert.equal(space.owner,0);
  assert.equal(human.money+computer.money,before[0]+before[1],'Trade conserves cash');
  assert.equal(human.money,before[0]-price);
  assert.equal(computer.money,before[1]+price);
}

// Human consent and pending-offer persistence use the actual browser engine.
{
  const storage = new Map();
  const window = {localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}};
  const context = vm.createContext({window,console});
  sources.forEach((source,index)=>vm.runInContext(source,context,{filename:scripts[index]}));
  const game = window.WeedopolisGame;
  function setup() {
    game.newGame(['Human','Computer'],{seed:3,computerSeats:[1]});
    game.state.turn=1;
    game.state.phase='end';
    const group=game.state.spaces.filter(s=>s.type==='property'&&s.colorGroup===game.state.spaces.find(p=>p.type==='property').colorGroup);
    group.forEach((s,i)=>{s.owner=i===0?0:1;});
    return group[0].index;
  }
  let index=setup();
  assert.equal(game.queueHumanTrade(),true,'Computer generates offer for human-owned group completion');
  assert.equal(game.state.spaces[index].owner,0,'Proposal does not transfer ownership');
  assert.equal(game.computerDecision(),null,'Computer pauses while awaiting consent');
  const offer=game.state.humanTrade;
  assert.equal(game.trade(offer).ok,false,'Direct transfer without consent rejected');
  game.nextTurn();
  assert.equal(game.state.turn,1,'Turn cannot advance before response');
  game.save();
  game.state=null;
  assert.equal(game.load(),true);
  assert.ok(game.state.humanTrade,'Pending offer survives reload');
  assert.equal(game.respondHumanTrade(false).declined,true);
  assert.equal(game.state.spaces[index].owner,0,'Decline preserves ownership');
  assert.equal(game.queueHumanTrade(),false,'No repeated proposals in same turn');
  index=setup();
  assert.equal(game.queueHumanTrade(),true);
  const cash=game.state.players.reduce((sum,p)=>sum+p.money,0);
  assert.equal(game.respondHumanTrade(true).ok,true);
  assert.equal(game.state.spaces[index].owner,1,'Accepted offer transfers ownership');
  assert.equal(game.state.players.reduce((sum,p)=>sum+p.money,0),cash,'Trade conserves cash');
  assert.equal(game.respondHumanTrade(true).ok,false,'Offer cannot be accepted twice');
  game.newGame(['Human',...Array.from({length:7},(_,i)=>'Computer '+(i+1))],{computerSeats:[1,2,3,4,5,6,7]});
  assert.equal(game.state.players.length,8);
  assert.equal(game.state.players.filter(p=>p.computer).length,7);
}

// Verify meaningful strategy differences and backwards-compatible saves.
{
  const storage=new Map();
  const window={localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}};
  const context=vm.createContext({window,console});
  sources.forEach((source,index)=>vm.runInContext(source,context,{filename:scripts[index]}));
  const game=window.WeedopolisGame;
  const bids=[];
  for (const difficulty of ['relaxed','standard','expert']) {
    game.newGame(['A','B'],{seed:1,difficulty,computerSeats:[0,1]});
    const space=game.state.spaces.find(s=>s.type==='property');
    const player=game.state.players[0];
    player.money=space.price+200;
    bids.push(game.computerBid(player,space));
    game.save();
    game.state=null;
    assert.equal(game.load(),true);
    assert.equal(game.state.difficulty,difficulty);
    game.rollDice();
    assert.equal(game.state.rollSequence,1);
  }
  assert.ok(bids[0]<bids[1],'Relaxed strategy preserves more purchase cash');
  assert.ok(bids[2]>=bids[1],'Expert strategy can commit more capital');
  game.newGame(['A','B'],{difficulty:'unknown'});
  assert.equal(game.state.difficulty,'standard');
  delete game.state.difficulty;
  game.save();
  game.state=null;
  assert.equal(game.load(),true);
  assert.equal(game.state.difficulty,'standard');
}

// Movement cards survive replacement of the pending purchase action.
{
  const storage=new Map();
  const window={localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}};
  const context=vm.createContext({window,console});
  sources.forEach((source,index)=>vm.runInContext(source,context,{filename:scripts[index]}));
  const game=window.WeedopolisGame;
  game.newGame(['A','B'],{seed:1});
  const card=game.state.decks.highChance.find(c=>c.approvedNumber===15);
  game.state.decks.highChance=game.state.decks.highChance.filter(c=>c!==card);
  game.state.decks.highChance.unshift(card);
  game.drawCard('highChance');
  assert.equal(game.state.pending.type,'buy');
  assert.equal(game.state.turnCards[0].approvedNumber,15);
  game.buyCurrent();
  assert.equal(game.state.turnCards.length,1);
  game.save();game.state=null;assert.equal(game.load(),true);
  assert.equal(game.state.turnCards[0].approvedNumber,15);
  game.nextTurn();assert.equal(game.state.turnCards.length,0);
}

const results = [];
for (const seats of [2,4]) {
  for (let seed=1;seed<=50;seed++) results.push(run(seed,seats));
}
assert.deepEqual(run(1,2),results[0], 'Identical seed must reproduce the same match');
console.log(JSON.stringify({matches:results.length,finished:results.filter(r=>r.finished).length,capped:results.filter(r=>!r.finished).length,results},null,2));
// Additional strategy samples are reported separately from the 100-match baseline.
const variants=[];
for (const difficulty of ['relaxed','expert']) for (const seats of [2,4,8]) for(let seed=1;seed<=5;seed++) variants.push(run(seed,seats,difficulty));
console.log(JSON.stringify({strategySamples:variants.length,finished:variants.filter(r=>r.finished).length,capped:variants.filter(r=>!r.finished).length,variants},null,2));
// Turn-cap outcomes are diagnostic rather than fabricated victories.
