// Server-derived room-scoped history. Retain 20 detailed matches and lifetime room totals.
export function recordFinishedMatch(room,now){
 const match=room.match,game=match?.game,round=room.round??1;
 if(game?.phase!=='finished'||(room.recordedRound??0)>=round)return false;
 const survivors=game.players.filter(p=>!p.bankrupt),winner=survivors.length===1?match.seats[survivors[0].id]:null;
 const players=game.players.map(p=>({id:match.seats[p.id],name:p.name,cash:p.money,bankrupt:!!p.bankrupt,properties:game.spaces.filter(s=>s.owner===p.id).length,tents:game.spaces.filter(s=>s.owner===p.id&&s.upgrades>0&&s.upgrades<5).reduce((n,s)=>n+s.upgrades,0),dispensaries:game.spaces.filter(s=>s.owner===p.id&&s.upgrades===5).length}));
 const record={round,finishedAt:new Date(now).toISOString(),winner,rolls:game.rollSequence||0,players};
 room.history=[...(room.history??[]),record].slice(-20);
 room.statistics??={};
 for(const p of players){
  const stats=room.statistics[p.id]??={played:0,wins:0,bankruptcies:0,bestCash:null,bestProperties:0,achievements:[]};
  stats.played++;if(p.id===winner)stats.wins++;if(p.bankrupt)stats.bankruptcies++;
  stats.bestCash=stats.bestCash===null?p.cash:Math.max(stats.bestCash,p.cash);
  stats.bestProperties=Math.max(stats.bestProperties,p.properties);
  const earned=new Set(stats.achievements);
  if(stats.wins>=1)earned.add('First victory');if(stats.wins>=5)earned.add('Five victories');
  if(p.dispensaries>=1)earned.add('Dispensary owner');if(p.properties>=8)earned.add('Property mogul');if(stats.played>=10)earned.add('City regular');
  stats.achievements=[...earned];
 }
 room.recordedRound=round;return true;
}
export function publicHistory(room){return {history:room.history??[],statistics:room.statistics??{}};}
