/* Original synthesized gameplay cues. No external audio assets. */
(function(){
  'use strict';
  const Game=window.WeedopolisGame;
  const key='weedopolis.sound.enabled';
  const read=()=>{try{return window.localStorage?.getItem(key)==='true';}catch{return false;}};
  let enabled=read(), context=null, previous=null;
  function tone(freq,offset,duration,volume=.035){
    if(!enabled||context?.state!=='running'||document.hidden)return;
    const now=context.currentTime+offset;
    const osc=context.createOscillator(),gain=context.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(freq,now);
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(volume,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain);gain.connect(context.destination);osc.start(now);osc.stop(now+duration+.01);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  function cue(kind){
    if(kind==='roll'){tone(260,0,.09);tone(380,.075,.12);}
    if(kind==='purchase'){tone(523,0,.12);tone(659,.1,.15);}
    if(kind==='offer'){tone(440,0,.13);tone(587,.12,.17);}
    if(kind==='finish'){tone(392,0,.2);tone(523,.17,.2);tone(659,.34,.28);}
  }
  function snapshot(state){
    return state?{id:state.createdAt,roll:state.rollSequence,phase:state.phase,offer:Boolean(state.humanTrade),owners:state.spaces.map(s=>s.owner)}:null;
  }
  function onChange(state){
    const next=snapshot(state), prior=previous;previous=next;
    if(!next||!prior||next.id!==prior.id)return;
    if(next.phase==='finished'&&prior.phase!=='finished')cue('finish');
    else if(next.offer&&!prior.offer)cue('offer');
    else if(next.roll!==prior.roll&&state.lastDiceTotal)cue('roll');
    else if(next.owners.some((owner,i)=>owner!==null&&owner!==prior.owners[i]))cue('purchase');
  }
  window.addEventListener('DOMContentLoaded',()=>{
    const button=document.getElementById('soundToggleBtn');
    if(!button||!Game)return;
    const sync=()=>{button.textContent=enabled?'Sound on':'Sound off';button.setAttribute('aria-pressed',String(enabled));};
    sync();
    button.addEventListener('click',async()=>{
      enabled=!enabled;sync();
      try{
        if(enabled){
          const Audio=window.AudioContext||window.webkitAudioContext;
          if(!Audio)throw Error('Audio unavailable');
          context ||= new Audio();
          await context.resume();
          if(enabled)tone(523,0,.12);
        }else if(context?.state==='running')await context.suspend();
      }catch{enabled=false;sync();}
      try{window.localStorage?.setItem(key,String(enabled));}catch{}
    });
    // Restore preference, but unlock audio only from an actual user gesture.
    document.addEventListener('pointerdown',()=>{if(enabled&&!context){try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){context=new Audio();context.resume().catch(()=>{});}}catch{}}});
    previous=snapshot(Game.state);Game.onChange(onChange);
  });
})();
