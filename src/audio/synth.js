const masterLevel=.22;
const bass=[48,44,51,46];
const melody=[60,0,67,72,0,67,63,0,58,0,65,70,0,65,62,0];
export class Synth {
  constructor(){this.muted=false;this.beat=0;this.next=0;}
  unlock(){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(!this.ctx){
      // Keep one shared audio context so mobile browsers can unlock it on a tap.
      this.ctx=new AC();this.master=this.ctx.createGain();this.master.gain.value=masterLevel;this.master.connect(this.ctx.destination);
      // Fixed voices are reused for notes, engine cues and pickups.
      this.voices=Array.from({length:8},(_,i)=>{
        const osc=this.ctx.createOscillator(),gain=this.ctx.createGain(),pan=this.ctx.createPanner();
        pan.panningModel='equalpower';pan.refDistance=1.8;osc.type=i%2?'triangle':'square';
        osc.connect(gain);gain.connect(pan);pan.connect(this.master);gain.gain.value=.0001;osc.start();
        return {osc,gain,pan};
      });this.index=0;
    }
    if(!this.band){
      // Music stays centered on both speakers; only world effects use distance attenuation.
      this.band=['triangle','triangle','sine'].map(type=>{
        const osc=this.ctx.createOscillator(),gain=this.ctx.createGain();
        osc.type=type;gain.gain.value=0;osc.connect(gain);gain.connect(this.master);osc.start();
        return {osc,gain};
      });
    }
    if(!this.cry){
      this.cry=this.ctx.createOscillator();this.cry.type="triangle";
      this.cryGain=this.ctx.createGain();this.cryGain.gain.value=0;
      this.cry.connect(this.cryGain);this.cryGain.connect(this.master);this.cry.start();this.nextCry=0;
    }
    if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
  }
  toggle(){this.muted=!this.muted;if(this.master)this.master.gain.value=this.muted?0:masterLevel;}
  note(midi,duration,x=0,z=0,volume=.32){
    if(!this.ctx||this.muted)return;
    const v=this.voices[this.index++%8],t=this.ctx.currentTime;
    v.pan.setPosition(x,.8,-z);v.osc.frequency.setValueAtTime(440*2**((midi-69)/12),t);
    const gain=v.gain.gain;gain.cancelScheduledValues(t);gain.setValueAtTime(.0001,t);
    gain.exponentialRampToValueAtTime(volume,t+.008);gain.exponentialRampToValueAtTime(.0001,t+duration);
  }
  wood(x,z){
    // Short, inharmonic resonances give the impact a hollow wooden knock.
    const pitch=53+Math.floor(Math.random()*3);
    this.note(pitch,.092,x,z,.24);
    this.note(pitch+19,.032,x,z,.11);
  }
  update(game,heading){
    if(!this.ctx)return;
    this.ctx.listener.setPosition(game.x,game.height,-game.z);
    this.ctx.listener.setOrientation(Math.sin(heading),0,-Math.cos(heading),0,1,0);
    const now=this.ctx.currentTime;
    if(game.phase==='play' && game.kitten==='waiting' && Math.hypot(game.x-game.rescueX,game.z-game.rescueZ)<3.4 && now>=this.nextCry){
      this.nextCry=now+3;
      const pitch=this.cry.frequency,gain=this.cryGain.gain;
      pitch.setValueAtTime(630,now);pitch.exponentialRampToValueAtTime(710,now+.09);
      pitch.exponentialRampToValueAtTime(335,now+.62);
      gain.setValueAtTime(.0001,now);gain.exponentialRampToValueAtTime(.14,now+.06);
      gain.exponentialRampToValueAtTime(.0001,now+.67);
    }

  }
  music(){
    if(!this.ctx||this.muted||this.ctx.state!=='running')return;
    const now=this.ctx.currentTime;
    if(this.next<now)this.next=now;
    // Schedule a short look-ahead window to avoid gaps between animation frames.
    while(this.next<now+.08){
      const step=this.beat++,t=this.next;
      this.next+=.15;
      const lead=melody[step%melody.length];
      if(lead)this.tone(0,lead+12,t,.19,.15);
      if(step%2===0)this.tone(1,bass[Math.floor(step/8)%4]+(step%4===2?7:0),t,.23,.105);
      if(step%4===0)this.tone(2,56,t,.10,.12);
      else if(step%4===2)this.tone(2,79,t,.045,.065);
    }
  }
  tone(index,midi,t,length,volume){
    const {osc,gain}=this.band[index];
    osc.frequency.setValueAtTime(440*2**((midi-69)/12),t);
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(volume,t+.012);
    gain.gain.linearRampToValueAtTime(volume*.50,t+length*.62);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  }
}
