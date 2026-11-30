import assert from 'node:assert/strict';
import {createMatch,applyAction,publicSnapshot} from '../src/games/weedopolis/multiplayer/authoritative-engine.mjs';
const members=[{id:'host',name:'Host'},{id:'guest',name:'Guest'}];
let state=createMatch(members);
assert.equal(state.game.spaces.length,40);assert.equal(state.game.players[0].money,1500);
const act=(id,action)=>{state=applyAction(state,id,state.version,action);};
const rejected=(id,action,code,version=state.version)=>{const before=JSON.stringify(state);assert.throws(()=>applyAction(state,id,version,action),e=>e.code===code);assert.equal(JSON.stringify(state),before);};
rejected('intruder',{type:'roll'},'member');rejected('guest',{type:'roll'},'turn');rejected('host',{type:'roll',dice:[6,6]},'action');rejected('host',{type:'roll'},'version',0);
act('host',{type:'roll'});assert.ok(state.game.dice.every(n=>n>=1&&n<=6));assert.equal(state.version,2);
assert.equal(publicSnapshot(state).game.decks,undefined);
// Trusted fixture positions a player at an unowned property.
state=createMatch(members);state.game.phase='action';state.game.pending={type:'buy',spaceIndex:1};state.game.players[0].position=1;
act('host',{type:'buy'});assert.equal(state.game.spaces[1].owner,0);assert.equal(state.game.players[0].money,1440);
act('host',{type:'end'});assert.equal(state.game.turn,1);rejected('host',{type:'roll'},'turn');
state=createMatch(members);state.game.phase='action';state.game.pending={type:'buy',spaceIndex:1};act('host',{type:'decline'});
rejected('guest',{type:'bid',amount:1501},'amount');act('guest',{type:'bid',amount:80});assert.deepEqual(publicSnapshot(state).auction,{submitted:[1]});rejected('guest',{type:'bid',amount:90},'duplicate');act('host',{type:'bid',amount:70});assert.equal(state.game.spaces[1].owner,1);assert.equal(state.game.players[1].money,1420);
state=createMatch(members);state.game.spaces[1].owner=0;state.game.spaces[3].owner=1;
act('host',{type:'offerTrade',targetPlayerId:1,offerSpaceIndex:1,requestSpaceIndex:3,offerCash:100,requestCash:0});
assert.equal(state.game.spaces[1].owner,0);const offerId=state.offer.id;
rejected('host',{type:'respondTrade',offerId,accept:true},'offer');act('guest',{type:'respondTrade',offerId,accept:true});assert.equal(state.game.spaces[1].owner,1);assert.equal(state.game.spaces[3].owner,0);assert.equal(state.game.players[0].money,1400);assert.equal(state.game.players[1].money,1600);rejected('guest',{type:'respondTrade',offerId,accept:true},'offer');
state=createMatch(members);state.game.spaces[1].owner=0;state.game.spaces[3].owner=0;act('host',{type:'upgrade',index:1});assert.equal(state.game.spaces[1].upgrades,1);rejected('host',{type:'upgrade',index:1},'property');
act('host',{type:'upgrade',index:3});assert.equal(state.game.spaces[3].upgrades,1);
console.log('PASS authoritative game actions, independent auction bids, authenticated trade consent and rule enforcement');

state=createMatch(members);state.game.spaces[1].owner=0;act('host',{type:'offerTrade',targetPlayerId:1,offerSpaceIndex:1,offerCash:0,requestCash:50});const cancelled=state.offer.id;rejected('guest',{type:'cancelTrade',offerId:cancelled},'offer');act('host',{type:'cancelTrade',offerId:cancelled});assert.equal(state.offer,null);assert.equal(state.game.spaces[1].owner,0);rejected('guest',{type:'respondTrade',offerId:cancelled,accept:true},'offer');
