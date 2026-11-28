// Logical z increases forward. Each four-lane leg ends on a safe island.
// The next leg runs back through the same physical footprint.
export const GAP=1.2, END=4*GAP, HALF_WIDTH=2.4, RADIUS=.16, STEP=1/72;
const period=11;
export function wrap(x){return ((x+period/2)%period+period)%period-period/2;}
// Squared distance between the vertical capsule spine and an axis-aligned box.
// The top follows the tracked head; the foot rises on a detected or virtual hop.
function capsuleBox(x,z,bottom,top,cx,cz,halfX,halfZ,low,high){
  const dx=Math.max(0,Math.abs(x-cx)-halfX),dz=Math.max(0,Math.abs(z-cz)-halfZ);
  const radius=Math.min(RADIUS,(top-bottom)*.5);
  const dy=Math.max(0,low-(top-radius),bottom+radius-high);
  return dx*dx+dy*dy+dz*dz<radius*radius;
}
export class Run {
  constructor(){this.lanes=Array.from({length:5},()=>({}));this.reset();}
  reset(){
    this.leg=0;this.furthest=0;this.coins=0;this.t=0;this.phase='start';this.message='';
    this.air=0;this.velocity=0;this.duck=false;this.event='';this.contact=-1;
    this.x=0;this.z=0;this.height=1.52;this.rest=1.52;this.motion=0;this.coinAt=-1;
    this.configure();
  }
  configure(){
    for(let i=0;i<5;i++){
      const lane=this.lanes[i], logical=this.leg%2?4-i:i;
      lane.z=i*GAP;lane.kind=logical===1?(this.leg%3===2?'river':'road'):logical===3?(this.leg%3===2?'road':'river'):'safe';
      lane.speed=(logical===3?-.66:1.55)*(this.leg%2?-1:1)*(1+.07*Math.min(8,this.leg));
      lane.coin=logical>0 && lane.kind==='safe';lane.coinX=logical===2?.92:0;
      lane.gate=logical===2;lane.seed=(this.leg*2.31+i*1.47)%period;
    }
  }
  get score(){return this.furthest+this.coins;}
  mover(lane,slot){return wrap(lane.seed+slot*period/3+this.t*lane.speed);}
  width(lane,slot){return lane.kind==='river'?2.75:slot===1?2.45:1.78;}
  hop(){if(this.phase==='play' && this.air===0)this.velocity=3.2;}
  begin(){this.phase='play';this.rest=this.height;}
  die(reason){this.phase='dead';this.message=reason;this.event='dead';}
  tick(x,z,height,dt,carry=false){
    this.event='';if(this.phase!=='play')return;
    if(carry && this.contact>=0)x+=this.lanes[this.contact].speed*dt;
    this.contact=-1;this.t+=dt;
    this.motion+=Math.hypot(x-this.x,z-this.z);
    this.x=x;this.z=z;this.height=height;
    this.velocity-=9.8*dt;this.air=Math.max(0,this.air+this.velocity*dt);
    if(this.air===0)this.velocity=0;
    const lift=Math.max(this.air,height-this.rest,0);
    if(Math.abs(x)>HALF_WIDTH+.18 || z<-.65 || z>END+.65){this.die('Outside the crossing');return;}
    const row=Math.min(4,Math.max(0,Math.round(z/GAP))),lane=this.lanes[row];
    const head=Math.max(lift+.32,height+this.air);
    if(lane.gate && capsuleBox(x,z,lift,head,0,lane.z,.5,.15,this.rest-.14,this.rest+.20)){
      this.die('Duck under the lantern or pass beside it');return;
    }
    if(lane.kind==='road' && Math.abs(z-lane.z)<.33+RADIUS){
      for(let slot=0;slot<3;slot++){
        if(capsuleBox(x,z,lift,head,this.mover(lane,slot),lane.z,this.width(lane,slot)/2,.33,0,slot===1?1.31:.86)){
          this.die('Traffic collision');return;
        }
      }
    }
    if(lane.kind==='river' && Math.abs(z-lane.z)<.48 && lift<.09){
      for(let slot=0;slot<3;slot++){
        if(Math.abs(x-this.mover(lane,slot))<this.width(lane,slot)/2){this.contact=row;break;}
      }
      if(this.contact<0){this.die('Missed the log');return;}
    }
    if(lane.coin && Math.hypot(x-lane.coinX,z-lane.z)<.38){
      lane.coin=false;this.coins++;this.event='coin';this.coinAt=row;
    }
    const logical=this.leg%2?4-row:row;
    this.furthest=Math.max(this.furthest,this.leg*4+logical);
    if(logical===4 && Math.abs(z-lane.z)<.22){
      this.leg++;this.configure();this.event='turn';
    }
  }
}
