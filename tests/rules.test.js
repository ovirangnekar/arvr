import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,STEP,GAP,AR_GAP,END,HALF_WIDTH} from '../src/game/rules.js';
function start(seed=42){const game=new Run(seed);game.begin();return game;}
test('crossing is a reproducible forward course with safe banks and finish',()=>{
 const a=start(),b=start();assert.equal(END,38.4);assert.deepEqual(a.lanes,b.lanes);
 assert.equal(a.lanes.length,17);assert.equal(a.lanes[0].kind,'safe');
 for(let i=8;i<a.lanes.length;i+=4)assert.equal(a.lanes[i].kind,'safe');
 a.tick(0,END,1.52,STEP);assert.equal(a.phase,'won');assert.equal(a.furthest,16);
 a.tick(0,END,1.52,STEP);assert.equal(a.event,'');
 a.reset();assert.equal(a.phase,'start');assert.equal(a.coins,0);
});
test('random road frequencies and speed vary without occupying the whole lane',()=>{
 const seen=new Set(),g=start();
 for(const lane of g.lanes.filter(l=>l.kind==='road')){
  seen.add(lane.count);
  assert.ok(Math.abs(lane.speed)>=.95);
  assert.ok(Math.abs(lane.speed)<2.3);
  const gap=11/lane.count-g.width(lane,1);
  assert.ok(gap>=1.2);
 }
 assert.deepEqual([...seen].sort(),[2,3]);
});
test('every river always has two unspiked logs, and spikes are lethal',()=>{
 const g=start();
 for(const lane of g.lanes.filter(l=>l.kind==='river')){
  assert.ok(lane.count===3||lane.count===4);
  assert.ok(lane.count-Number(lane.spiked>=0)>=3);
  const safe=[0,1].map(slot=>g.mover(lane,slot));
  assert.ok(safe.every(x=>Number.isFinite(x)));
 }
 const river=g.lanes.find(l=>l.kind==='river'&&l.spiked>=0);
 river.seed=-river.spiked*11/river.count;
 g.tick(0,river.z,1.52,STEP);
 assert.equal(g.message,'Spiked log');
 const safe=start();
 const same=safe.lanes[river.z/GAP];
 same.seed=-(same.spiked===0?1:0)*11/same.count;safe.tick(0,same.z,1.52,STEP);
 assert.equal(safe.phase,'play');assert.equal(safe.contact,river.z/GAP);
});
test('traffic contact, coin pickup and boundary still work',()=>{
 const g=start(),road=g.lanes.find(l=>l.kind==='road');
 g.tick(g.mover(road,0),road.z,1.52,STEP);assert.equal(g.message,'Traffic collision');
 const pickup=start(),bank=pickup.lanes.find(l=>l.coin);
 pickup.tick(bank.coinX,bank.z,1.52,STEP);pickup.tick(bank.coinX,bank.z,1.52,STEP);
 assert.equal(pickup.coins,1);
 const bounds=start();bounds.tick(HALF_WIDTH+1,0,1.52,STEP);assert.equal(bounds.phase,'dead');
});
test('virtual hop retains gravity',()=>{
 const g=start();g.hop();for(let i=0;i<15;i++)g.tick(0,0,1.52,STEP);assert.ok(g.air>.3);
 for(let i=0;i<100;i++)g.tick(0,0,1.52,STEP);assert.equal(g.air,0);
});

test('AR has wider banks through retry and keeps the same finish',()=>{
 const g=start();g.reset(AR_GAP);g.reset();
 assert.equal(g.lanes[1].z,2.4);
 assert.ok(Math.abs(g.lanes.at(-1).z-END)<1e-8);
 assert.equal(g.lanes[2].spiked,-1);
 g.begin();g.tick(0,END,1.52,STEP);assert.equal(g.phase,'won');
 g.reset(GAP);assert.equal(g.lanes[1].z,2.4);
});

test('opening order, safe logs and swinging gap stay readable across seeds',()=>{
 for(let seed=0;seed<80;seed++){
  const g=start(seed);
  assert.deepEqual(g.lanes.slice(0,8).map(l=>l.kind),['safe','road','river','river','river','river','safe','pendulum']);
  for(const l of g.lanes.slice(3,6)){assert.equal(l.count,4);assert.ok(l.spiked>=0&&l.spiked<4);}
 }
 const g=start(),z=g.lanes[7].z;
 g.tick(0,z,1.52,STEP);assert.equal(g.message,'Swinging weight');
 const clear=start();clear.t=Math.PI/(2*1.12);clear.tick(0,z,1.52,STEP);assert.equal(clear.phase,'play');
});
test('wood sounds on contact and re-entry only',()=>{
 const g=start(),l=g.lanes[2];l.seed=0;
 g.tick(0,l.z,1.52,STEP);assert.equal(g.event,'wood');
 g.tick(0,l.z,1.52,STEP);assert.equal(g.event,'');
 g.tick(0,l.z-.52,1.52,STEP);g.tick(0,l.z,1.52,STEP);assert.equal(g.event,'wood');
});

test('AR waiting strips tolerate half a metre of sway throughout a hazard cycle',()=>{
 const g=new Run(42);g.reset(AR_GAP);g.begin();
 for(let row=1;row<g.lanes.length-1;row++){
  const middle=(g.lanes[row].z+g.lanes[row+1].z)/2;
  for(let frame=0;frame<30/STEP;frame++){
   g.tick(0,middle+.5*Math.sin(frame*STEP),1.52,STEP);
   assert.equal(g.phase,'play');
  }
 }
});

test('alternate coin spawns require lift even if earlier coins were skipped',()=>{
 for(const gap of [GAP,AR_GAP]){
  const g=start();g.reset(gap);g.begin();
  const coins=g.lanes.filter(l=>l.coin);
  assert.ok(coins.length>=3);
  coins.forEach((l,i)=>assert.equal(l.jumpCoin,i%2===1));
  const high=coins[1];
  g.tick(high.coinX,high.z,g.rest+.08,STEP);assert.equal(g.coins,0);
  g.tick(high.coinX,high.z,g.rest+.20,STEP);assert.equal(g.coins,1);
  g.tick(high.coinX,high.z,g.rest+.22,STEP);assert.equal(g.coins,1);
  g.reset();g.begin();g.hop();
  for(let i=0;i<8;i++)g.tick(high.coinX,high.z,g.rest,STEP);
  assert.equal(g.coins,1);
 }
});

test('rescue uses the dry bank in both modes, with pickup before delivery',()=>{
 for(const gap of [GAP,AR_GAP]){
  const g=new Run();g.reset(gap);g.begin();
  assert.ok(g.rescueX>2 && g.basketX< -2);
  assert.ok(Math.abs(g.basketZ-g.rescueZ-4*gap)<1e-8);
  for(const [x,z,state,event] of [[-1,g.rescueZ,'waiting',''],[g.rescueX,g.rescueZ,'carrying','rescue'],[g.basketX,g.rescueZ+gap,'carrying',''],[1,g.basketZ,'carrying',''],[g.basketX,g.basketZ,'home','home'],[g.basketX,g.basketZ,'home','']]){
   g.tick(x,z,1.52,STEP);
   assert.equal(g.phase,'play');assert.equal(g.kitten,state);assert.equal(g.event,event);
  }
  g.reset();assert.equal(g.kitten,'waiting');
 }
});
