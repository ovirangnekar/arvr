import * as T from 'three';
import {END} from './rules.js';
const sides=[-1,1],stripes=[-.25,0,.25],edges=[-.46,.46];
const laneThickness=.022;
const ink=0x34454c,cream=0xfff9df,gold=0xffc444,teal=0x73c8ba;
const temp=new T.Object3D(),color=new T.Color();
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
    g.clearRect(0,0,width,height);g.fillStyle='#263c42';g.fillRect(2,2,width-4,height-4);
    g.fillStyle=accent;g.fillRect(2,2,5,height-4);g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#ffffff';g.font='bold '+Math.min(25,Math.floor(width/(title.length*.65)))+'px monospace';
    g.fillText(title,width/2,detail?height*.38:height*.52);g.font='bold 11px monospace';g.fillStyle=accent;
    g.fillText(detail,width/2,height*.75);tex.needsUpdate=true;
  };
  return mesh;
}
export class Art {
  constructor(root,debug){
    this.root=root;this.debug=debug;this.leg=-1;
    this.mat=new T.MeshLambertMaterial({flatShading:true});
    this.fixed=new Batch(root,600,this.mat);this.moving=new Batch(root,400,this.mat);
    this.pet=new Batch(root,30,this.mat);this.pet.mesh.layers.set(3);
    this.capsule=new T.Mesh(new T.CapsuleGeometry(.16,1,3,8),new T.MeshBasicMaterial({wireframe:true,color:0x18e5e8}));
    root.add(this.capsule);this.capsule.visible=debug;
    this.debugBatch=new Batch(root,30,new T.MeshBasicMaterial({wireframe:true,transparent:true,opacity:.85}));
    const shadowMat=new T.MeshBasicMaterial({color:0x21172e,transparent:true,opacity:.25,depthWrite:false});
    this.shadows=new Batch(root,24,shadowMat);
    this.particles=Array.from({length:24},()=>({life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0}));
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
    for(let i=0;i<5;i++){
      const l=game.lanes[i],z=l.z;
      if(l.kind==='safe'){
        b.box(0,-laneThickness/2,z,10.9,laneThickness,1.4,0x9bd56d);
        for(const side of sides){
          for(let n=0;n<3;n++){
            const x=side*(3.1+n*.9);
            b.box(x,.32,z,.19,.64,.20,0x997657);
            b.box(x,.84,z,.68,.65,.66,n%2?0x6dab61:0x79b969);
            b.box(x,.009,z+.39,.28,.016,.16,0xb2e684);
          }
          b.box(side*2.75,.12,z-.4,.38,.24,.30,0xa9b7a2);
        }
        if(l.gate){
          const top=game.rest-.14;
          b.box(0,top+.17,z,1,.34,.30,ink);b.box(0,top+.17,z-.01,.94,.28,.31,gold);
          for(const x of stripes)b.box(x,top+.17,z-.17,.08,.13,.02,cream);
        }
      }else if(l.kind==='road'){
        // Box origins are at their centres. Put the visible top on local Y=0.
        b.box(0,-laneThickness/2,z,10.9,laneThickness,.98,0x596873);
        for(let n=-7;n<=7;n++)b.box(n*.7,.001,z,.33,.002,.027,cream);
        for(const edge of edges)b.box(0,.001,z+edge,10.9,.002,.018,cream);
      }else{
        b.box(0,-laneThickness/2,z,10.9,laneThickness,.98,0x65b9d5);
        for(let n=-12;n<=12;n++)b.box(n*.42,.001,z+Math.sin(n*7)*.32,.16,.002,.025,0xa6e1e8);
      }
    }
    b.finish();this.leg=game.leg;this.rest=game.rest;
  }
  draw(game,dt,eye){
    if(this.leg!==game.leg||this.rest!==game.rest)this.stage(game);
    const b=this.moving,s=this.shadows,d=this.debugBatch;
    for(let i=0;i<5;i++){
      const l=game.lanes[i],z=l.z;
      if(l.coin){
        const spin=game.t*2.8+i,y=.86+.07*Math.sin(spin);
        b.box(l.coinX,y+.04,z,.17,.22,.17,0xff963f,spin);
        b.box(l.coinX,y-.12,z,.10,.12,.10,0xf47b32,spin);
        b.box(l.coinX-.045,y+.23,z,.055,.17,.055,0x64ad58,spin,-.25);
        b.box(l.coinX+.045,y+.21,z,.055,.15,.055,0x85c766,spin,.25);
        s.box(l.coinX,.006,z,.25,.005,.14,0xffffff);
      }
      if(l.kind==='safe')continue;
      for(let k=0;k<3;k++){
        const x=game.mover(l,k),w=game.width(l,k),dir=l.speed>0?1:-1;
        if(l.kind==='river'){
          b.box(x,.11,z,w,.20,.83,0x936b4d);b.box(x,.219,z,w-.12,.024,.72,0xbc9564);
          for(const side of sides)b.box(x+side*(w/2-.19),.14,z,.10,.23,.85,0xe6b774);
        }else{
          const paint=k===0?0xf27b70:k===1?0xf5d56b:teal;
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
    const pet=this.pet;
    pet.box(x,y+.23,z,.34/stretch,.39*stretch,.29,0xf3f3e8);
    pet.box(x,y+.47,z+.06,.32,.26,.28,0xffffff);
    for(const side of sides){
      pet.box(x+side*.103,y+.72,z+.05,.083,.30,.09,0xfffdf4,0,-side*.10);
      pet.box(x+side*.103,y+.73,z+.10,.045,.20,.014,0xeeb5b0);
      pet.box(x+side*.10,y+.48,z+.206,.048,.06,.014,ink);
      pet.box(x+side*.115,y+.07,z+.07,.13,.11,.24,0xe9e8dc);
    }
    pet.box(x,y+.43,z+.214,.06,.045,.025,0xeeb5b0);
    pet.box(x,y+.21,z-.20,.14,.14,.14,0xffffff);
    s.box(x,.008,z,.36,.006,.30,0xffffff);
    if(this.debug){
      const height=Math.max(.32,game.height);
      this.capsule.position.set(x,height/2+game.air,-z);this.capsule.scale.y=height/1.32;
      for(let i=0;i<5;i++){const lane=game.lanes[i];if(lane.gate)d.box(0,game.rest+.03,lane.z,1,.34,.30,0xff2277);}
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
  const b=new Batch(group,100,new T.MeshLambertMaterial({flatShading:true}));
  b.box(0,-.055,2,32,.09,30,0x9bd56d);
  for(let i=0;i<32;i++){
    const x=((i*7)%29)-14,z=((i*11)%27)-11;
    if(Math.abs(x)<6 && z>-.8 && z<END+.8)continue;
    b.box(x,-.005,z,.32,.012,.14,i%2?0xb0df83:0x88c65d);
  }
  b.finish();return group;
}
