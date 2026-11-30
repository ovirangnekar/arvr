// A forward-only course. Hazards repeat in bounded patterns with a safe bank
// between crossings, so the player can stop, observe, and choose a clear gap.
export const GAP=1.2, END=32*GAP, HALF_WIDTH=2.4, RADIUS=.16, STEP=1/72;
export const AR_GAP=2.4;
const PERIOD=11;
const opening=['safe','road','river','river','river','river','safe','pendulum'];
export const PIVOT=2.45, ARM=1.72, BOB=.40;
export function swingAngle(time){return 1.05*Math.sin(time*1.12);}

export function wrap(x){return ((x+PERIOD/2)%PERIOD+PERIOD)%PERIOD-PERIOD/2;}
function capsuleBox(x,z,bottom,top,cx,cz,halfX,halfZ,low,high){
  const dx=Math.max(0,Math.abs(x-cx)-halfX),dz=Math.max(0,Math.abs(z-cz)-halfZ);
  const radius=Math.min(RADIUS,(top-bottom)*.5);
  const dy=Math.max(0,low-(top-radius),bottom+radius-high);
  return dx*dx+dy*dy+dz*dz<radius*radius;
}
export class Run {
  constructor(seed=Math.floor(Math.random()*0x7fffffff)){
    this.seed=seed;this.lanes=[];this.reset();
  }
  reset(gap=this.gap??GAP){
    // Keep the finish at the same physical distance in both modes.
    this.gap=gap;
    // Keep both targets reachable from inside the course boundary.
    this.rescueX=-HALF_WIDTH+.18;
    this.basketX=-this.rescueX;
    this.rescueZ=2.5*gap;
    this.basketZ=this.rescueZ+4*gap;
    this.kitten='waiting';
    const rows=Math.round(END/gap)+1;
    if(this.lanes.length!==rows)this.lanes=Array.from({length:rows},()=>({}));
    this.furthest=0;this.coins=0;this.t=0;this.phase='start';this.message='';
    this.air=0;this.velocity=0;this.event='';this.contact=-1;
    this.x=0;this.z=0;this.height=1.52;this.rest=1.52;this.motion=0;
    let coinSpawns=0;
    for(let i=0;i<this.lanes.length;i++){
      const lane=this.lanes[i],section=Math.floor(i/4);
      const r=(n)=>{let x=(this.seed+i*374761393+n*668265263)|0;x=Math.imul(x^(x>>>13),1274126177);return ((x^(x>>>16))>>>0)/4294967296;};
      lane.z=i*this.gap;
      lane.kind=opening[i]??(i%4===0?'safe':i%4===2?'river':r(1)<.24?'river':'road');
      lane.speed=lane.kind==='river'?(r(2)<.5?-1:1)*(.38+r(3)*.20):
        (r(2)<.5?-1:1)*(.95+r(3)*.65)*(1+Math.min(section,10)*.018);
      lane.count=lane.kind==='road'?(r(4)<.38?3:2):3;
      lane.seed=r(5)*PERIOD;
      lane.coin=lane.kind==='safe'&&i>0&&i<this.lanes.length-1;
      // Count spawns so skipping a coin never changes the next pickup.
      lane.jumpCoin=lane.coin && ++coinSpawns%2===0;
      lane.coinX=r(6)<.5?-.85:.85;
      // Beginner rivers are all safe logs. Later, only four-log sets can have a spike.
      if(lane.kind==='river')lane.count=r(8)<.5?3:4;
      const redRun=i>=3&&i<=5;
      if(redRun)lane.count=4;
      lane.spiked=redRun?Math.floor(r(9)*4):lane.kind==='river'&&section>=2&&lane.count===4&&r(7)<.5?Math.floor(r(9)*4):-1;
    }
  }
  get score(){return this.furthest+this.coins;}
  moverCount(lane){return lane.count;}
  mover(lane,slot){return wrap(lane.seed+slot*PERIOD/lane.count+this.t*lane.speed);}
  width(lane,slot){return lane.kind==='river'?(lane.count===4?2.20:2.75):slot===1?2.45:1.78;}
  hop(){if(this.phase==='play'&&this.air===0)this.velocity=3.2;}
  begin(){this.phase='play';this.rest=this.height;}
  die(reason){this.phase='dead';this.message=reason;this.event='dead';}
  tick(x,z,height,dt,carry=false){
    this.event='';if(this.phase!=='play')return;
    if(carry&&this.contact>=0)x+=this.lanes[this.contact].speed*dt;
    const previousContact=this.contact;
    this.contact=-1;this.t+=dt;this.motion+=Math.hypot(x-this.x,z-this.z);
    this.x=x;this.z=z;this.height=height;
    this.velocity-=9.8*dt;this.air=Math.max(0,this.air+this.velocity*dt);
    if(this.air===0)this.velocity=0;
    const lift=Math.max(this.air,height-this.rest,0);
    if(Math.abs(x)>HALF_WIDTH+.18||z<-.65||z>END+.65){this.die('Outside the crossing');return;}
    const row=Math.min(this.lanes.length-1,Math.max(0,Math.round(z/this.gap))),lane=this.lanes[row];
    const head=Math.max(lift+.32,height+this.air);
    if(lane.kind==='pendulum'){
      const angle=swingAngle(this.t),cx=ARM*Math.sin(angle),cy=PIVOT-ARM*Math.cos(angle);
      if(capsuleBox(x,z,lift,head,cx,lane.z,BOB,BOB,cy-BOB,cy+BOB)){
        this.die('Swinging weight');return;
      }
    }
    if(lane.kind==='road'&&Math.abs(z-lane.z)<.33+RADIUS){
      for(let slot=0;slot<lane.count;slot++){
        if(capsuleBox(x,z,lift,head,this.mover(lane,slot),lane.z,this.width(lane,slot)/2,.33,0,slot===1?1.31:.86)){
          this.die('Traffic collision');return;
        }
      }
    }
    if(lane.kind==='river'&&Math.abs(z-lane.z)<.48&&lift<.09){
      for(let slot=0;slot<lane.count;slot++){
        if(Math.abs(x-this.mover(lane,slot))<this.width(lane,slot)/2){
          if(lane.spiked===slot){this.die('Spiked log');return;}
          this.contact=row;
          if(previousContact!==row)this.event='wood';
          break;
        }
      }
      if(this.contact<0){this.die('Missed the log');return;}
    }
    const objectiveZ=this.kitten==='carrying'?this.basketZ:this.rescueZ;
    if(Math.abs(z-objectiveZ)<Math.min(.35,this.gap/2-.48)){
      if(this.kitten==='waiting' && Math.abs(x-this.rescueX)<.38){
        this.kitten='carrying';this.event='rescue';
      }else if(this.kitten==='carrying' && Math.abs(x-this.basketX)<.38){
        this.kitten='home';this.event='home';
      }
    }
    if(lane.coin&&(!lane.jumpCoin||lift>=.16)&&Math.hypot(x-lane.coinX,z-lane.z)<.38){
      lane.coin=false;this.coins++;this.event='coin';
    }
    this.furthest=Math.max(this.furthest,row);
    if(row===this.lanes.length-1&&Math.abs(z-END)<.22){
      this.phase='won';this.event='win';this.message='Course complete';
    }
  }
}
