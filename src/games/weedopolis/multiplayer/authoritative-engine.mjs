// Trusted server-only adapter around the exact production browser rules.
// Accept only server-stored state and authenticated seat IDs; never client snapshots.
import fs from 'node:fs';
import vm from 'node:vm';
import {randomInt,randomUUID} from 'node:crypto';
const names=['weedopolis-edition.js','weedopolis-master-overrides.js','weedopolis-engine.js','weedopolis-solvency.js','weedopolis-trading.js','weedopolis-approved-decks.js'];
const sources=names.map(name=>new vm.Script(fs.readFileSync(new URL('../../../../digital/weedopolis-web/js/'+name,import.meta.url),'utf8'),{filename:name}));
const copy=value=>JSON.parse(JSON.stringify(value));
function fail(code,message){throw Object.assign(new Error(message),{code});}
function requireRule(condition,code,message){if(!condition)fail(code,message);}
function runtime(){
 const window={};
 const context=vm.createContext({window});
 // Do not expose host objects or accept dynamically evaluated source.
 vm.runInContext('Math.random = () => { throw new Error("Server randomness not installed"); };',context);
 // The original engine uses its own Math.random during ordinary games.
 // Inject only a primitive cryptographically generated integer for each random draw.
 context.serverRandom=()=>randomInt(0,4294967296)/4294967296;
 vm.runInContext('Math.random = () => serverRandom();',context);
 for(const script of sources)script.runInContext(context,{timeout:1000});
 return window.WeedopolisGame;
}
function checkMembers(members){
 requireRule(Array.isArray(members)&&members.length>=2&&members.length<=8,'members','Require two to eight players');
 requireRule(members.every(m=>typeof m.id==='string'&&m.id.length>0&&m.id.length<=64&&typeof m.name==='string'&&m.name.trim().length>0&&m.name.length<=120),'members','Invalid member');
 requireRule(new Set(members.map(m=>m.id)).size===members.length,'members','Duplicate member');
}
export function createMatch(members){
 checkMembers(members);const game=runtime();game.newGame(members.map(m=>m.name),{characterStyles:members.map((m,i)=>Number.isInteger(m.characterStyle)&&m.characterStyle>=0&&m.characterStyle<8?m.characterStyle:i)});
 return {version:1,seats:members.map(m=>m.id),game:copy(game.state),auction:null,offer:null};
}
export function publicSnapshot(match){
 const result=copy(match);
 delete result.game.seedState;delete result.game.decks;delete result.game.discard;
 if(result.auction)result.auction={submitted:Object.keys(result.auction.bids).map(Number)};
 return result;
}
function indexOf(value){requireRule(Number.isInteger(value)&&value>=0&&value<40,'property','Invalid property index');return value;}
function money(value){requireRule(Number.isSafeInteger(value)&&value>=0,'amount','Invalid whole Bud Bucks amount');return value;}
function exactKeys(action,allowed){requireRule(Object.keys(action).every(k=>allowed.includes(k)),'action','Unexpected action fields');}
export function applyAction(match,memberId,expectedVersion,action){
 requireRule(Number.isSafeInteger(expectedVersion)&&expectedVersion===match.version,'version','Stale state');
 const seat=match.seats.indexOf(memberId);
 requireRule(seat>=0,'member','Not a room member');
 requireRule(action&&typeof action==='object'&&!Array.isArray(action)&&typeof action.type==='string','action','Invalid action');
 const next=copy(match),g=runtime();g.state=next.game;const s=g.state,p=s.players[seat];
 requireRule(s.phase!=='finished'&&(!p.bankrupt||(action.type==='end'&&s.turn===seat&&s.phase==='end')),'phase','Player or game inactive');
 const ownTurn=()=>requireRule(s.turn===seat,'turn','Not your turn');
 const phase=(...values)=>requireRule(values.includes(s.phase),'phase','Action unavailable in current phase');
 const noPending=()=>requireRule(!next.offer&&!next.auction,'pending','Resolve pending action first');
 if(action.type==='bid'){
  exactKeys(action,['type','amount']);phase('auction');requireRule(next.auction,'auction','No active auction');
  const amount=money(action.amount);requireRule(amount<=p.money,'amount','Bid exceeds balance');
  requireRule(!Object.hasOwn(next.auction.bids,seat),'duplicate','Bid already submitted');
  next.auction.bids[seat]=amount;
  if(s.players.filter(x=>!x.bankrupt).every(x=>Object.hasOwn(next.auction.bids,x.id))){g.auctionCurrent(next.auction.bids);next.auction=null;}
 }else if(action.type==='cancelTrade'){
  exactKeys(action,['type','offerId']);requireRule(next.offer&&next.offer.fromPlayerId===seat&&next.offer.id===action.offerId,'offer','No matching outgoing offer');next.offer=null;
 }else if(action.type==='respondTrade'){
  exactKeys(action,['type','offerId','accept']);requireRule(next.offer&&next.offer.targetPlayerId===seat&&next.offer.id===action.offerId,'offer','No matching offer for player');
  requireRule(typeof action.accept==='boolean','offer','Invalid decision');
  if(action.accept){const {id,fromPlayerId,...terms}=next.offer;requireRule(s.turn===fromPlayerId,'turn','Offer no longer valid');const result=g.trade(terms);requireRule(result.ok,'trade',result.reason||'Trade rejected');}
  next.offer=null;
 }else{
  ownTurn();noPending();
  switch(action.type){
   case 'roll':exactKeys(action,['type']);phase('roll');g.rollDice();break;
   case 'buy':{exactKeys(action,['type']);phase('action');const space=s.spaces[s.pending?.spaceIndex];requireRule(s.pending?.type==='buy'&&space?.owner===null&&p.money>=space.price,'purchase','Cannot purchase');g.buyCurrent();break;}
   case 'decline':exactKeys(action,['type']);phase('action');requireRule(s.pending?.type==='buy','purchase','No pending purchase');g.declineCurrent();next.auction={bids:{}};break;
   case 'end':exactKeys(action,['type']);phase('end');g.nextTurn();break;
   case 'release':exactKeys(action,['type']);phase('roll');requireRule(p.inJail&&(p.jailFreeCards>0||p.money>=50),'jail','Cannot pay release');g.payToLeaveJail();break;
   case 'upgrade':case 'mortgage':case 'unmortgage':{exactKeys(action,['type','index']);phase('roll','end');const index=indexOf(action.index),before=JSON.stringify(s);g[action.type](index);requireRule(before!==JSON.stringify(s),'property','Property action rejected');break;}
   case 'offerTrade':{
    exactKeys(action,['type','targetPlayerId','offerSpaceIndex','requestSpaceIndex','offerCash','requestCash']);phase('roll','end');
    const target=action.targetPlayerId;requireRule(Number.isInteger(target)&&target!==seat&&s.players[target]&&!s.players[target].bankrupt,'trade','Invalid target');
    const terms={targetPlayerId:target,offerSpaceIndex:action.offerSpaceIndex==null?null:indexOf(action.offerSpaceIndex),requestSpaceIndex:action.requestSpaceIndex==null?null:indexOf(action.requestSpaceIndex),offerCash:money(action.offerCash??0),requestCash:money(action.requestCash??0)};
    // Validate the complete proposed exchange on an isolated copy, without transferring assets.
    const trial=runtime();trial.state=copy(s);const result=trial.trade(terms);requireRule(result.ok,'trade',result.reason||'Invalid offer');
    next.offer={...terms,id:randomUUID(),fromPlayerId:seat};break;
   }
   default:fail('action','Unsupported action');
  }
 }
 next.game=copy(g.state);next.version++;return next;
}

/** Trusted timeout transition. Never exposed as a client action. */
export function expirePending(match){
 const next=copy(match),g=runtime();g.state=next.game;
 if(next.offer){next.offer=null;g.log('Trade offer expired. No assets transferred.');}
 else if(next.auction){g.auctionCurrent(next.auction.bids);next.auction=null;g.log('Auction deadline reached; missing bids passed.');}
 else if(g.state.phase==='roll'){
  if(g.currentPlayer().bankrupt){g.nextTurn();}else{g.log('Turn deadline reached; dice rolled automatically.');g.rollDice();}
 }
 else if(g.state.phase==='action'&&g.state.pending?.type==='buy'){g.declineCurrent();next.auction={bids:{}};g.log('Purchase deadline reached; property sent to auction.');}
 else if(g.state.phase==='end'){g.log('Turn deadline reached; moving to next player.');g.nextTurn();}
 else return match;
 next.game=copy(g.state);next.version++;return next;
}
