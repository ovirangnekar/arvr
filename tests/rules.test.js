import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,STEP,GAP,END} from '../src/game/rules.js';
function start(){const g=new Run();g.begin();return g;}
test('a car ends the run and retry clears score',()=>{const g=start(),l=g.lanes[1];g.tick(g.mover(l,0),l.z,1.52,STEP);assert.equal(g.phase,'dead');g.reset();assert.equal(g.score,0);});
test('clear river water drowns, a supported rider drifts',()=>{
 const g=start(),l=g.lanes[3];l.seed=0;g.tick(0,l.z,1.52,STEP);assert.equal(g.contact,3);
 g.tick(g.x,l.z,1.52,STEP,true);assert.ok(g.x<0);
 g.tick(1.8,l.z,1.52,STEP);assert.equal(g.message,'Missed the log');
});
test('coin counts once and score retains furthest progress',()=>{
 const g=start();g.tick(.92,2*GAP,1.52,STEP);g.tick(.92,2*GAP,1.52,STEP);assert.equal(g.score,3);assert.equal(g.coins,1);
 g.tick(0,0,1.52,STEP);assert.equal(g.score,3);
});
test('middle island remains clear at standing height',()=>{
 const g=start();g.tick(0,2*GAP,1.52,STEP);assert.equal(g.phase,'play');
});
test('rounds reverse at the safe endpoint and can continue indefinitely',()=>{
 const g=start();for(let leg=0;leg<100;leg++){g.tick(0,leg%2?0:END,1.52,STEP);assert.equal(g.leg,leg+1);}
 assert.equal(g.furthest,400);
});
test('tap hop uses fixed gravity and returns to the floor',()=>{
 const g=start();g.hop();for(let i=0;i<15;i++)g.tick(0,0,1.52,STEP);assert.ok(g.air>.3);
 for(let i=0;i<100;i++)g.tick(0,0,1.52,STEP);assert.equal(g.air,0);
});

test('roads have larger gaps and faster traffic while rivers retain their spacing and speed',()=>{
 const g=start();
 for(let leg=0;leg<6;leg++){
  g.leg=leg;g.configure();g.t=0;
  for(let i=0;i<5;i++){
   const lane=g.lanes[i],logical=leg%2?4-i:i;
   if(lane.kind==='safe')continue;
   const originalSpeed=(logical===3?-.66:1.55)*(leg%2?-1:1)*(1+.07*leg);
   const road=lane.kind==='road';
   assert.equal(g.moverCount(lane),road?2:3);
   assert.ok(Math.abs(lane.speed-originalSpeed*(road?1.15:1))<1e-10);
   const spacing=((g.mover(lane,1)-g.mover(lane,0))%11+11)%11;
   assert.ok(Math.abs(spacing-(road?5.5:11/3))<1e-10);
   if(road){
    assert.ok(Math.abs(lane.speed)/spacing<Math.abs(originalSpeed)/(11/3));
    g.phase='play';g.tick(g.mover(lane,1),lane.z,1.52,STEP);
    assert.equal(g.phase,'dead');
    g.t=0;
   }
  }
 }
});
