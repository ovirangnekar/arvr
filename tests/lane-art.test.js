import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Vector3} from 'three';
import {Art, VIEW_DISTANCE} from '../src/game/art.js';
import {Run, PERIOD, HALF_WIDTH} from '../src/game/rules.js';

test('sideways scenery covers the view and shares the moving lane instances', t => {
  const context={fillRect(){},strokeRect(){}};
  globalThis.document={createElement:()=>({getContext:()=>context})};
  t.after(()=>delete globalThis.document);
  const art=new Art(new Group(),false);
  const game=new Run(17);
  for(const row of [0,15,game.lanes.length-1]){
    game.z=game.lanes[row].z;
    art.draw(game,0,new Vector3());
    for(const strip of [art.fixed,art.moving]){
      const positions=strip.tiles.map(tile=>tile.position.x);
      assert.ok(positions[0]-PERIOD/2<=-VIEW_DISTANCE-HALF_WIDTH);
      assert.ok(positions.at(-1)+PERIOD/2>=VIEW_DISTANCE+HALF_WIDTH);
      assert.ok(strip.mesh.count>0 && strip.mesh.count<=strip.mesh.instanceMatrix.count);
      strip.tiles.forEach((tile,i)=>{
        assert.equal(tile.instanceMatrix,strip.mesh.instanceMatrix);
        assert.equal(tile.count,strip.mesh.count);
        assert.equal(tile.boundingSphere.center.z,strip.mesh.boundingSphere.center.z);
        if(i>0)assert.equal(positions[i]-positions[i-1],PERIOD);
      });
    }
    const visible=game.lanes.slice(art.stageStart,art.stageStart+11);
    assert.equal(art.effects.mesh.count,3*visible.filter(lane=>lane.coin).length);
    assert.equal(art.posts.mesh.count,6*visible.filter(lane=>lane.kind==='safe').length);
  }
});
