const bass=[48,44,51,46];
const melody=[60,0,67,72,0,67,63,0,58,0,65,70,0,65,62,0];
export class Synth {
  constructor(){this.muted=false;this.beat=0;this.next=0;}
  unlock(){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(!this.ctx){
      this.ctx=new AC();this.master=this.ctx.createGain();this.master.gain.value=.15;this.master.connect(this.ctx.destination);
      // Fixed voices are reused for notes, engine cues and pickups.
      this.voices=Array.from({length:8},(_,i)=>{
        const osc=this.ctx.createOscillator(),gain=this.ctx.createGain(),pan=this.ctx.createPanner();
        pan.panningModel='equalpower';pan.refDistance=1.8;osc.type=i%2?'triangle':'square';
        osc.connect(gain);gain.connect(pan);pan.connect(this.master);gain.gain.value=.0001;osc.start();
        return {osc,gain,pan};
      });this.index=0;
    }
    if(!this.cry){
      this.cry=this.ctx.createOscillator();this.cry.type="triangle";
      this.cryGain=this.ctx.createGain();this.cryGain.gain.value=0;
      this.cry.connect(this.cryGain);this.cryGain.connect(this.master);this.cry.start();this.nextCry=0;
    }
    this.ctx.resume().catch(()=>{});
  }
  toggle(){this.muted=!this.muted;if(this.master)this.master.gain.value=this.muted?0:.15;}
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
    this.note(pitch,.092,x,z,.42);
    this.note(pitch+19,.032,x,z,.20);
  }
  update(game,heading){
    if(!this.ctx)return;
    this.ctx.listener.setPosition(game.x,game.height,-game.z);
    this.ctx.listener.setOrientation(Math.sin(heading),0,-Math.cos(heading),0,1,0);
    const now=this.ctx.currentTime;
    if(game.phase==='play' && game.kitten==='waiting' && Math.hypot(game.x+1,game.z-game.rescueZ)<3.4 && now>=this.nextCry){
      this.nextCry=now+3;
      const pitch=this.cry.frequency,gain=this.cryGain.gain;
      pitch.setValueAtTime(590,now);pitch.exponentialRampToValueAtTime(860,now+.10);
      pitch.exponentialRampToValueAtTime(440,now+.36);
      gain.setValueAtTime(.0001,now);gain.exponentialRampToValueAtTime(.23,now+.06);
      gain.exponentialRampToValueAtTime(.0001,now+.38);
    }

    if(now>=this.next){
      const key=melody[this.beat++%melody.length];this.next=now+.20;
      if(key)this.note(key,.14,game.x,game.z,.058);
      if(this.beat%4===0)this.note(bass[Math.floor((this.beat-1)/8)%4],.32,game.x,game.z,.075);
    }
  }
}
