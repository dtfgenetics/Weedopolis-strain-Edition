import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const scripts = ['weedopolis-edition.js','weedopolis-master-overrides.js','weedopolis-engine.js','weedopolis-solvency.js','weedopolis-trading.js','weedopolis-approved-decks.js'];
const sources = scripts.map(name => fs.readFileSync('digital/weedopolis-web/js/'+name,'utf8'));

function run(seed, seats) {
  const storage = new Map();
  const window = { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key,value) => storage.set(key,String(value)),
    removeItem: key => storage.delete(key)
  }};
  const context = vm.createContext({window,console});
  sources.forEach((source,index) => vm.runInContext(source,context,{filename:scripts[index]}));
  const game = window.WeedopolisGame;
  game.newGame(Array.from({length:seats},(_,i)=>'Bot '+i),{seed,computerSeats:Array.from({length:seats},(_,i)=>i)});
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
  return {seed,seats,steps,turns,trades,finished,winner:finished ? active[0]?.id ?? null : null,balances:state.players.map(p=>p.money),randomState:state.seedState};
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

const results = [];
for (const seats of [2,4]) {
  for (let seed=1;seed<=50;seed++) results.push(run(seed,seats));
}
assert.deepEqual(run(1,2),results[0], 'Identical seed must reproduce the same match');
console.log(JSON.stringify({matches:results.length,finished:results.filter(r=>r.finished).length,capped:results.filter(r=>!r.finished).length,results},null,2));
// Turn-cap outcomes are diagnostic rather than fabricated victories.
