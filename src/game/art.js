import * as T from 'three';
import {END,PIVOT,ARM,BOB,swingAngle} from './rules.js';
const sides=[-1,1],postX=[-2.72,2.72],edges=[-.46,.46];
const laneThickness=.022;
const ink=0x252038,cream=0xffeab9,gold=0xffb832,teal=0x38ceb3;
const temp=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0);
function pixels(){
  const c=document.createElement('canvas');c.width=c.height=16;
  const g=c.getContext('2d');g.fillStyle='#ffffff';g.fillRect(0,0,16,16);
  g.fillStyle='#dedce2';for(let i=0;i<7;i++)g.fillRect((i*7)%14,(i*11)%15,2,1);
  g.fillStyle='#78717e';g.strokeRect(.5,.5,15,15);
  const tex=new T.CanvasTexture(c);tex.magFilter=T.NearestFilter;tex.colorSpace=T.SRGBColorSpace;return tex;
}
// A single box geometry carries the texture, silhouettes, glass, eyes and markings.
// Preallocated instances are repainted in place; the simulation never spawns meshes.
class Batch {
  constructor(parent,n,material){
    this.mesh=new T.InstancedMesh(new T.BoxGeometry(),material,n);this.mesh.frustumCulled=false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(this.mesh);this.count=0;
    this.mesh.setColorAt(0,color.setHex(ink));
  }
  box(x,y,z,w,h,d,c,ry=0,rz=0){
    temp.position.set(x,y,-z);temp.rotation.set(0,ry,rz);temp.scale.set(w,h,d);temp.updateMatrix();
    this.mesh.setMatrixAt(this.count,temp.matrix);this.mesh.setColorAt(this.count++,color.setHex(c));
  }
  finish(){this.mesh.count=this.count;this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor.needsUpdate=true;this.count=0;}
}
export function board(width=256,height=72){
  const c=document.createElement('canvas');c.width=width;c.height=height;
  const g=c.getContext('2d'),tex=new T.CanvasTexture(c);tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter;tex.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(width/120,height/120),new T.MeshBasicMaterial({map:tex,transparent:true,side:T.DoubleSide,depthWrite:false}));
  mesh.userData.write=(title,detail='',accent='#ffc044')=>{
    // Paint large letters into a small nearest-filtered bitmap for pixel edges.
    g.clearRect(0,0,width,height);g.fillStyle='#201c30';g.fillRect(2,2,width-4,height-4);
    g.fillStyle=accent;g.fillRect(2,2,5,height-4);g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#fff0d3';g.font='bold '+Math.min(25,Math.floor(width/(title.length*.65)))+'px monospace';
    g.fillText(title,width/2,detail?height*.38:height*.52);g.font='bold 11px monospace';g.fillStyle=accent;
    g.fillText(detail,width/2,height*.75);tex.needsUpdate=true;
  };
  return mesh;
}
// The shaft and wings share a silhouette across rescue signs and jump pickups.
function arrow(batch,x,y,z,direction){
  const red=0xff394c;
  batch.box(x,y,z,.055,.19,.06,red);
  for(const side of sides)batch.box(x+side*.052,y+direction*.055,z,.155,.054,.065,red,0,-direction*side*.72);
}
function kitten(batch,x,y,z,sad=false){
  const fur=0xffb968;
  batch.box(x,y+.15,z,.28,.25,.36,fur);
  batch.box(x,y+.35,z-.10,.32,.25,.26,fur);
  for(const side of sides){
    batch.box(x+side*.108,y+.51,z-.10,.092,.12,.10,fur,0,-side*.18);
    if(sad){
      batch.box(x+side*.075,y+.408,z-.245,.079,.018,.026,ink,0,-side*.35);
      batch.box(x+side*.084,y+.322,z-.244,.027,.052,.022,0x78daff);
    }
    batch.box(x+side*.075,y+.37,z-.24,.041,.055,.024,ink);
  }
  batch.box(x,y+.31,z-.24,.047,.035,.025,0xff8295);
  batch.box(x+.12,y+.26,z+.2,.07,.25,.08,fur,0,-.28);
}
export class Art {
  constructor(root,debug){
    this.root=root;this.debug=debug;this.stageStart=-1;
    this.mat=new T.MeshLambertMaterial({map:pixels(),flatShading:true});
    this.fixed=new Batch(root,700,this.mat);this.moving=new Batch(root,500,this.mat);
    this.pet=new Batch(root,30,this.mat);this.pet.mesh.layers.set(3);
    this.capsule=new T.Mesh(new T.CapsuleGeometry(.16,1,3,8),new T.MeshBasicMaterial({wireframe:true,color:0x18e5e8}));
    root.add(this.capsule);this.capsule.visible=debug;
    this.debugBatch=new Batch(root,48,new T.MeshBasicMaterial({wireframe:true,transparent:true,opacity:.85}));
    const shadowMat=new T.MeshBasicMaterial({color:0x21172e,transparent:true,opacity:.25,depthWrite:false});
    this.shadows=new Batch(root,48,shadowMat);
    this.particles=Array.from({length:24},()=>({life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0}));
    this.rescueSigns=['pick up crying kitten','put kitten in basket'].map((title)=>{
      const sign=board(240,42);sign.scale.setScalar(.75);
      sign.userData.write(title,'','#ff6673');root.add(sign);return sign;
    });
    this.popup=board(110,32);root.add(this.popup);this.popup.visible=false;this.popTime=0;
  }
  burst(x,y,z,win){
    for(let i=0;i<this.particles.length;i++){
      const p=this.particles[i],a=i*2.4;p.x=x;p.y=y;p.z=z;p.life=.65;
      p.vx=Math.cos(a)*(.35+i%4*.13);p.vz=Math.sin(a)*.65;p.vy=.65+i%5*.24;
    }
    this.popup.position.set(x,y+.22,-z);this.popup.userData.write(win);this.popTime=.8;
  }
  stage(game){
    const b=this.fixed;
    this.stageStart=Math.max(0,Math.min(game.lanes.length-11,Math.floor(game.z/game.gap)-2));
    for(let i=this.stageStart;i<Math.min(game.lanes.length,this.stageStart+11);i++){
      const l=game.lanes[i],z=l.z;
      if(l.kind==='safe'){
        // Nothing is drawn beneath the player on safe lanes.
        for(const x of postX){
          b.box(x,.62,z,.30,1.24,.30,teal);b.box(x,1.24,z,.4,.15,.4,ink);
          b.box(x,1.34,z,.31,.08,.31,gold);
        }
      }else if(l.kind==='pendulum'){
        for(const x of postX)b.box(x,PIVOT/2,z,.16,PIVOT,.16,teal);
        b.box(0,PIVOT,z,5.6,.16,.17,ink);
        for(let n=-5;n<=5;n++)b.box(n*.47,.005,z,.24,.01,.05,gold);
      }else if(l.kind==='road'){
        // Box origins are at their centres. Put the visible top on local Y=0.
        b.box(0,-laneThickness/2,z,10.9,laneThickness,.98,0x444354);
        for(let n=-7;n<=7;n++)b.box(n*.7,.001,z,.33,.002,.027,cream);
        for(const edge of edges)b.box(0,.001,z+edge,10.9,.002,.018,gold);
      }else{
        b.box(0,-laneThickness/2,z,10.9,laneThickness,.98,0x278eae);
        for(let n=-12;n<=12;n++)b.box(n*.42,.001,z+Math.sin(n*7)*.32,.16,.002,.025,0x91e4e1);
      }
    }
    b.finish();this.gap=game.gap;this.rest=game.rest;
  }
  draw(game,dt,eye){
    if(this.gap!==game.gap||this.stageStart!==Math.max(0,Math.min(game.lanes.length-11,Math.floor(game.z/game.gap)-2))||this.rest!==game.rest)this.stage(game);
    const b=this.moving,s=this.shadows,d=this.debugBatch;
    const rz=game.rescueZ,bz=game.basketZ,near=Math.abs(game.z-rz)<11,basketNear=Math.abs(game.z-bz)<11;
    for(let i=0;i<2;i++){
      const sign=this.rescueSigns[i],x=i?game.basketX:game.rescueX,z=i?bz:rz;
      sign.visible=(i?basketNear:near)&&(i?game.kitten!=='home':game.kitten==='waiting');
      if(sign.visible){
        sign.position.set(x,1.17,-z);
        arrow(b,x,.85+.045*Math.sin(game.t*4),z,-1);
      }
    }
    if(near){
      const x=game.rescueX;
      // An L-shaped curb marks the dead end; the inboard approach stays open.
      b.box(x+.25,.16,rz,.09,.32,.64,0x514054);
      b.box(x,.16,rz+.28,.58,.32,.09,0x514054);
      if(game.kitten==='waiting')kitten(b,x,.015,rz,true);
    }
    if(basketNear){
      b.box(game.basketX,.09,bz,.56,.16,.42,0xaa633a);
      for(const side of sides){
        b.box(game.basketX+side*.26,.20,bz,.07,.22,.46,gold);
        b.box(game.basketX,.20,bz+side*.20,.54,.22,.06,0xe6a55d);
      }
      if(game.kitten==='home')kitten(b,game.basketX,.16,bz);
    }
    if(game.kitten==='carrying')kitten(b,game.x+.25,.67,game.z+.36);
    for(let i=this.stageStart;i<Math.min(game.lanes.length,this.stageStart+11);i++){
      const l=game.lanes[i],z=l.z;
      if(l.coin){
        const spin=game.t*2.8+i,y=(l.jumpCoin?game.rest+.16:.86)+.07*Math.sin(spin);
        b.box(l.coinX,y,z,.27,.32,.09,ink,spin);b.box(l.coinX,y,z,.24,.27,.115,gold,spin);
        b.box(l.coinX,y,z,.065,.17,.13,cream,spin);
        if(l.jumpCoin)arrow(b,l.coinX,y-.36,z,1);
        s.box(l.coinX,.006,z,.25,.005,.14,0xffffff);
      }
      if(l.kind==='safe')continue;
      if(l.kind==='pendulum'){
        const angle=swingAngle(game.t),x=ARM*Math.sin(angle),y=PIVOT-ARM*Math.cos(angle);
        b.box(x/2,(PIVOT+y)/2,z,.07,ARM,.07,cream,0,angle);
        b.box(x,y,z,2*BOB,2*BOB,2*BOB,0xe95a40);
        b.box(x,y,z,2*BOB+.01,.12,2*BOB+.01,gold);
        s.box(x,.004,z,.78,.002,.78,0xffffff);
        if(this.debug)d.box(x,y,z,2*BOB,2*BOB,2*BOB,0xff2277);
        continue;
      }
      for(let k=0;k<game.moverCount(l);k++){
        const x=game.mover(l,k),w=game.width(l,k),dir=l.speed>0?1:-1;
        if(l.kind==='river'){
          b.box(x,.11,z,w,.20,.83,0x80432e);b.box(x,.219,z,w-.12,.024,.72,0xbd7849);
          for(const side of sides)b.box(x+side*(w/2-.19),.14,z,.10,.23,.85,0xe6b774);
          if(l.spiked===k)for(let spike=-1;spike<=1;spike++)b.box(x+spike*.42,.32,z,.16,.25,.28,0xef7056);
        }else{
          const paint=k===0?0xe95a40:k===1?0xffbc40:teal;
          b.box(x,.34,z,w,.38,.66,paint);b.box(x,.19,z,w+.015,.075,.67,ink);
          b.box(x+dir*(k===1?w*.31:-.03),.61,z,.75,.38,.57,0x8ecbd2);
          b.box(x+dir*(k===1?w*.31:-.03),.82,z,.78,.08,.59,paint);
          if(k===1){
            b.box(x-dir*.41,.85,z,1.5,.91,.70,0xf6dcc4);
            b.box(x-dir*.41,.84,z,1.5,.12,.715,0xda6451);
          }
          for(const side of sides){
            for(const axle of sides){
              b.box(x+axle*w*.31,.155,z+side*.32,.31,.31,.12,ink);
              b.box(x+axle*w*.31,.155,z+side*.384,.13,.13,.016,cream);
            }
            b.box(x+dir*w*.5,.36,z+side*.22,.02,.09,.14,0xfff1af);
          }
          s.box(x,.004,z,w*.98,.002,.73,0xffffff);
        }
        if(this.debug)d.box(x,l.kind==='road'?.47:.13,z,w,l.kind==='road'?.94:.26,l.kind==='road'?.66:.96,0xff2277);
      }
    }
    const bounce=game.air+.07*Math.abs(Math.sin(game.motion*10)),stretch=1+Math.min(.22,bounce*.5);
    const x=game.x,z=game.z,y=bounce+(game.contact>=0?.22:0);
    const pet=this.pet; // Mica, a cobalt jerboa with twin amber ears and a striped tail.
    pet.box(x,y+.23,z,.34/stretch,.39*stretch,.29,0x447fd0);
    pet.box(x,y+.47,z+.06,.32,.26,.28,0x609de6);
    for(const side of sides){
      pet.box(x+side*.103,y+.69,z+.05,.083,.24,.09,gold,0,-side*.14);
      pet.box(x+side*.10,y+.48,z+.206,.048,.06,.014,ink);
      pet.box(x+side*.115,y+.07,z+.07,.13,.11,.24,cream);
    }
    pet.box(x,y+.16,z-.23,.1,.1,.26,0x477bb7);pet.box(x,y+.20,z-.37,.11,.12,.10,gold);
    s.box(x,.008,z,.36,.006,.30,0xffffff);
    if(this.debug){
      const height=Math.max(.32,game.height);
      this.capsule.position.set(x,height/2+game.air,-z);this.capsule.scale.y=height/1.32;
    }
    for(const p of this.particles){
      if(p.life<=0)continue;p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=3.4*dt;
      b.box(p.x,p.y,p.z,.045,.05,.045,gold,p.life*7);
    }
    this.popTime-=dt;this.popup.visible=this.popTime>0;
    if(this.popup.visible){this.popup.position.y+=dt*.35;this.popup.lookAt(eye);}
    b.finish();s.finish();pet.finish();d.finish();
  }
}
export function room(scene){
  const group=new T.Group();scene.add(group);
  const b=new Batch(group,250,new T.MeshLambertMaterial({flatShading:true}));
  b.box(0,-.05,END/2,25,.09,END+8,0xd4c3af);
  for(let x=-12;x<=12;x++)b.box(x,-.001,END/2,.009,.002,END+8,0xa69d99);
  for(let z=0;z<=END+2;z++)b.box(0,-.001,z,25,.002,.009,0xa69d99);
  b.finish();return group;
}
