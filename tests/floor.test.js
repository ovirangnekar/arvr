import {PERIOD} from '../src/game/rules.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { Floor } from '../src/ar/floor.js';
import { measureBelow } from '../src/ar/surfaces.js';
import { Run } from '../src/game/rules.js';
import { Art } from '../src/game/art.js';

const unit = new Vector3(1, 1, 1);
globalThis.XRRay = class {
  constructor(origin, direction) { this.origin = origin; this.direction = direction; }
};
globalThis.XRRigidTransform = class {
  constructor(position, rotation) {
    this.position = position;
    this.matrix = new Matrix4().compose(position, rotation, unit).toArray();
  }
};

function pose(x, y, z, pitch = 0, yaw = 0, roll = 0) {
  const rotation = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
  return { transform: new XRRigidTransform(new Vector3(x, y, z), rotation), emulatedPosition: false };
}
function hit(p) { return { getPose: () => p }; }
function plane(p, label) {
  return {
    planeSpace: p, semanticLabel: label,
    polygon: [{ x: -1, z: -1 }, { x: 1, z: -1 }, { x: 1, z: 1 }, { x: -1, z: 1 }],
  };
}
function device(features, viewerSpace = null) {
  const floor = new Floor(), space = {}, requests = [];
  const source = { cancelled: 0, cancel() { this.cancelled++; } };
  const session = { enabledFeatures: features, async requestHitTestSource(options) { requests.push(options); return source; } };
  const frame = {
    hits: [], detectedPlanes: new Set(), trackedAnchors: new Set(),
    getPose(p, base) { assert.equal(base, space); return p; },
    getHitTestResults(s) { assert.equal(s, source); assert.equal(s.cancelled, 0); return this.hits; },
  };
  floor.setup(session, space, viewerSpace);
  return { floor, space, session, frame, requests, source };
}
function scanFrames(device, viewer, count, confirm = false) {
  for (let i = 0; i < count; i++) device.floor.scan(device.frame, viewer, confirm);
}
function sameMatrix(actual, expected) {
  actual.elements.forEach((v, i) => assert.ok(Math.abs(v - expected.elements[i]) < 1e-6,
    'matrix[' + i + ']: ' + v + ' != ' + expected.elements[i]));
}
function anchorAt(p) {
  return { anchorSpace: p, deleted: false, delete() { this.deleted = true; } };
}

// A phone held at (0, 1.8, 0) looking at (0, .2, -distance).
function aimAtFloor(distance) {
  return pose(0, 1.8, 0, -Math.atan2(1.6, distance));
}

test('retarget toward the feet through a hit gap and place at the new measured spot', async () => {
  const viewerSpace = {}, d = device(['hit-test'], viewerSpace);
  const scan = (distance, time, confirm = false) => d.floor.scan(d.frame, aimAtFloor(distance), confirm, time);
  scan(1.4, 0);
  await Promise.resolve();
  assert.deepEqual(d.requests, [{ space: viewerSpace }]);
  d.frame.hits = [hit(pose(0, .2, -1.4))];
  for (let i = 1; i <= 6; i++) scan(1.4, 60 * i);
  assert.equal(d.floor.valid, true);
  d.frame.hits = [];
  scan(.35, 440, true); // The displayed ring and the new aim disagree. Discard the old tap.
  assert.equal(d.floor.previewVisible, true);
  assert.equal(d.floor.valid, false);
  assert.equal(d.floor.locked, false);
  assert.ok(Math.abs(d.floor.matrix.elements[14] + .35) < 1e-6);
  d.frame.hits = [hit(null), hit(pose(0, .2, -.18))];
  scan(.18, 590);
  assert.equal(d.floor.valid, true, 'same measured floor reacquires on the first real reading');
  scan(.18, 650, true);
  assert.equal(d.floor.locked, true);
  const placed = d.floor.matrix.clone();
  assert.ok(new Vector3().setFromMatrixPosition(placed).distanceTo(new Vector3(0, .2, -.18)) < 1e-6);
  d.floor.scan(d.frame, pose(1, 1.9, 2), false, 730);
  d.floor.updateLock(d.frame);
  sameMatrix(d.floor.matrix, placed);
});

test('a mapped floor polygon covers the near-foot target even with no native hit', async () => {
  const d = device(['hit-test', 'plane-detection'], {});
  d.floor.scan(d.frame, aimAtFloor(1.4), false, 0);
  await Promise.resolve();
  d.frame.hits = [hit(pose(0, .2, -1.4))];
  for (let i = 1; i <= 6; i++) d.floor.scan(d.frame, aimAtFloor(1.4), false, 50 * i);
  d.frame.hits = [];
  d.frame.detectedPlanes.add(plane(pose(0, .2, 0), 'floor'));
  d.floor.scan(d.frame, aimAtFloor(.12), false, 400);
  assert.equal(d.floor.valid, true);
  d.floor.scan(d.frame, aimAtFloor(.12), true, 480);
  assert.equal(d.floor.locked, true);
  assert.ok(Math.abs(d.floor.matrix.elements[14] + .12) < 1e-6);
});

test('a tap across a blank frame needs a fresh reading at the selected spot before it expires', async () => {
  for (const [nextDistance, nextTime, shouldLock] of [[.25, 450, true], [.85, 450, false], [.25, 810, false]]) {
    const d = device(['hit-test'], {});
    const near = aimAtFloor(.25);
    d.floor.scan(d.frame, near, false, 0);
    await Promise.resolve();
    d.frame.hits = [hit(pose(0, .2, -.25))];
    for (let i = 1; i <= 6; i++) d.floor.scan(d.frame, near, false, i * 50);
    d.frame.hits = [];
    d.floor.scan(d.frame, near, true, 370);
    assert.equal(d.floor.locked, false);
    d.frame.hits = [hit(pose(0, .2, -nextDistance))];
    d.floor.scan(d.frame, aimAtFloor(nextDistance), false, nextTime);
    assert.equal(d.floor.locked, shouldLock);
  }
});

test('a missing near-foot reading cannot place on an extended plane, even after a long pause', async () => {
  const d = device(['hit-test'], {});
  d.floor.scan(d.frame, aimAtFloor(1), false, 0);
  await Promise.resolve();
  d.frame.hits = [hit(pose(0, .2, -1))];
  for (let i = 1; i <= 6; i++) d.floor.scan(d.frame, aimAtFloor(1), false, i * 60);
  d.frame.hits = [];
  for (const ms of [440, 700, 2300]) {
    d.floor.scan(d.frame, aimAtFloor(.08), true, ms);
    assert.equal(d.floor.valid, false);
    assert.equal(d.floor.previewVisible, true);
    assert.equal(d.floor.locked, false);
  }
  d.frame.hits = [hit(pose(0, .2, -.08))];
  d.floor.scan(d.frame, aimAtFloor(.08), true, 2400);
  assert.equal(d.floor.samples, 1);
  d.floor.scan(d.frame, null, false, 2500);
  assert.equal(d.floor.previewVisible, false);
});

test('an obstruction blocks only when it actually crosses the slanted camera ray', () => {
  const d = device(['plane-detection'], {});
  const floor = plane(pose(0, .2, -1.6), 'floor');
  const table = plane(pose(0, 1, -1.6), 'table');
  table.polygon = table.polygon.map(({x,z}) => ({x:x*.2, z:z*.2}));
  d.frame.detectedPlanes = new Set([floor, table]);
  const viewer = aimAtFloor(1.6);
  scanFrames(d, viewer, 6);
  assert.equal(d.floor.valid, true, 'table above the target is off the slanted ray');
  table.planeSpace = pose(0, 1, -.8);
  d.floor.scan(d.frame, viewer, true);
  assert.equal(d.floor.locked, false);
  assert.equal(d.floor.previewVisible, false);
  assert.match(d.floor.label, /obstruction/);
  assert.equal(d.floor.offerRescan, false);
  d.frame.detectedPlanes.delete(table);
  scanFrames(d, viewer, 6);
  assert.equal(d.floor.valid, true);
});

test('one gravity ray from the sampled camera stays on the same spot as the phone tilts and translates', async () => {
  const d = device(['hit-test']);
  const start = pose(2, 3.5, -4, -.3, 1.2, .7);
  d.floor.scan(d.frame, start, false);
  await Promise.resolve();
  const [{ space, entityTypes, offsetRay }] = d.requests;
  assert.equal(space, d.space);
  assert.deepEqual(entityTypes, ['plane']);
  assert.deepEqual(offsetRay.origin, { x: 2, y: 3.5, z: -4, w: 1 });
  assert.deepEqual(offsetRay.direction, { x: 0, y: -1, z: 0, w: 0 });

  d.frame.hits = [hit(pose(2, 2.37, -4))];
  const moved = pose(3, 3.8, -2, -Math.PI / 2, .8);
  scanFrames(d, moved, 5, true);
  assert.equal(d.floor.locked, false);
  scanFrames(d, moved, 1, true);
  assert.equal(d.floor.locked, true);
  assert.deepEqual(new Vector3().setFromMatrixPosition(d.floor.matrix), new Vector3(2, 2.37, -4));
  assert.ok(Math.abs(d.floor.matrix.determinant() - 1) < 1e-6);

  const placed = d.floor.matrix.clone();
  scanFrames(d, pose(-1, 4, 2), 5);
  assert.equal(d.floor.updateLock(d.frame), true);
  sameMatrix(d.floor.matrix, placed);
  assert.equal(d.requests.length, 1);
  assert.equal(d.source.cancelled, 1);
});

test('plane-only session intersects a sloped, rotated polygon at the exact vertical projection', () => {
  const d = device(['plane-detection']);
  const p = pose(-4, -.48, 7, .12, 1.2);
  const surface = plane(p); // Semantics are optional on handheld devices.
  d.frame.detectedPlanes.add(surface);
  const pt = new Vector3(.7, 0, -.2).applyMatrix4(new Matrix4().fromArray(p.transform.matrix));
  scanFrames(d, pose(pt.x, pt.y + .37, pt.z), 6, true);
  assert.equal(d.floor.locked, true);
  assert.ok(pt.distanceTo(new Vector3().setFromMatrixPosition(d.floor.matrix)) < 1e-6);

  d.floor.reset();
  scanFrames(d, pose(pt.x + 5, pt.y + 1, pt.z), 10, true);
  assert.equal(d.floor.locked, false, 'infinite plane outside the measured polygon');
  assert.equal(d.requests.length, 0);
});

test('rejects a tabletop before a floor and ambiguous unlabelled layers, independent of report order', () => {
  const d = device(['hit-test', 'plane-detection']);
  const origin = new Vector3(0, 2, 0);
  const floor = plane(pose(0, 0, 0), 'floor'), table = plane(pose(0, .8, 0), 'table');
  const lower = hit(pose(0, 0, 0)), upper = hit(pose(0, .8, 0));
  const measure = (hits, planes) => measureBelow(d.frame, d.space, origin, hits, planes);
  assert.match(measure([lower, upper], [floor, table]).reason, /obstruction/);
  assert.match(measure([upper, lower], [floor]).reason, /Two surface heights/);
  assert.match(measure([upper], [table]).reason, /obstruction/);
  assert.equal(measure([lower], [floor]).surface.label, 'floor');
  assert.equal(measure([upper], []).nativeHit.hit, upper);
});

test('ignores off-ray, above-origin and emulated hits, and refuses a steep first contact', () => {
  const d = device(['hit-test', 'plane-detection']);
  const origin = new Vector3(0, 2, 0);
  const emulated = { ...pose(0, .4, 0), emulatedPosition: true };
  const rejected = [hit(pose(1, .5, 0)), hit(pose(0, 2.2, 0)), hit(emulated)];
  assert.equal(measureBelow(d.frame, d.space, origin, rejected, [plane(emulated, 'floor')]).surface, undefined);
  assert.match(measureBelow(d.frame, d.space, origin, [hit(pose(0, .8, 0, Math.PI / 2))], []).reason, /obstruction/);
});

test('submillimetre native pose roundoff leaves the placed point on the vertical ray', () => {
  const d = device(['hit-test']), origin = new Vector3(1, 2, 3);
  const p = pose(1.0004, .37, 3, 0, 0, .10);
  const { surface } = measureBelow(d.frame, d.space, origin, [hit(p)], []);
  assert.equal(surface.point.x, origin.x);
  assert.equal(surface.point.z, origin.z);
  const residual = surface.point.clone().sub(p.transform.position).dot(surface.normal);
  assert.ok(Math.abs(residual) < 1e-10);
});

test('missing or failed measurement APIs never supply a default floor', async () => {
  assert.throws(() => device([]), /cannot measure surfaces/);
  const d = device(['hit-test']), viewer = pose(0, 3, 0);
  d.session.requestHitTestSource = async () => { throw Error('unsupported'); };
  d.floor.scan(d.frame, viewer, false);
  await Promise.resolve();
  scanFrames(d, viewer, 12, true);
  assert.equal(d.floor.valid, false);
  assert.equal(d.floor.locked, false);
  assert.match(d.floor.diagnostic, /Down ray unavailable/);
});

test('placement requires consecutive stable measurements, including on the confirmation frame', async () => {
  const d = device(['hit-test']), viewer = pose(0, 2, 0);
  d.floor.scan(d.frame, viewer, false);
  await Promise.resolve();
  d.frame.hits = [hit(pose(0, 0, 0))];
  scanFrames(d, viewer, 5);
  d.frame.hits = [hit(pose(0, .13, 0))];
  scanFrames(d, viewer, 1, true);
  assert.equal(d.floor.valid, false);
  scanFrames(d, viewer, 5);
  assert.equal(d.floor.valid, true);
  d.frame.hits = [];
  scanFrames(d, viewer, 1, true);
  assert.equal(d.floor.locked, false);
  d.frame.hits = [hit(pose(0, .13, 0))];
  scanFrames(d, viewer, 4);
  d.floor.invalidate('Tracking interrupted');
  scanFrames(d, viewer, 5, true);
  assert.equal(d.floor.locked, false);
});

test('native hit anchor preserves course heading and resumes only from the original tracked anchor', async () => {
  const d = device(['hit-test', 'anchors']), viewer = pose(3, 2, 1, -.4, -.7);
  d.floor.scan(d.frame, viewer, false);
  await Promise.resolve();
  const contact = pose(3, .44, 1, 0, 1.7);
  const anchor = anchorAt(contact);
  let calls = 0;
  d.frame.hits = [{ ...hit(contact), createAnchor() { calls++; return Promise.resolve(anchor); } }];
  scanFrames(d, viewer, 6, true);
  const placed = d.floor.matrix.clone();
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(d.floor.updateLock(d.frame), false, 'untracked anchor');
  d.frame.trackedAnchors.add(anchor);
  assert.equal(d.floor.updateLock(d.frame), true);
  sameMatrix(d.floor.matrix, placed);

  const correction = new Matrix4().makeRotationY(.2).setPosition(.3, -.01, .1);
  const corrected = correction.clone().multiply(new Matrix4().fromArray(contact.transform.matrix));
  anchor.anchorSpace = { transform: { matrix: corrected.elements }, emulatedPosition: true };
  assert.equal(d.floor.updateLock(d.frame), false);
  anchor.anchorSpace.emulatedPosition = false;
  assert.equal(d.floor.preserveOnReset(null), true);
  assert.equal(d.floor.updateLock(d.frame), true);
  sameMatrix(d.floor.matrix, correction.multiply(placed));
  d.floor.dispose();
  assert.equal(anchor.deleted, true);
});

test('if hit attachment fails, a fresh frame can anchor the exact course pose', async () => {
  const d = device(['hit-test', 'anchors']), viewer = pose(0, 2, 0, -Math.PI / 2, .8);
  d.floor.scan(d.frame, viewer, false);
  await Promise.resolve();
  d.frame.hits = [{ ...hit(pose(0, .62, 0)), async createAnchor() { throw Error('unsupported trackable'); } }];
  scanFrames(d, viewer, 6, true);
  await Promise.resolve();
  let attached;
  d.frame.createAnchor = async (transform, space) => {
    assert.equal(space, d.space);
    attached = anchorAt({ transform });
    return attached;
  };
  d.floor.updateLock(d.frame);
  await Promise.resolve();
  const placed = d.floor.matrix.clone();
  assert.ok(attached);
  d.frame.trackedAnchors.add(attached);
  assert.equal(d.floor.updateLock(d.frame), true);
  sameMatrix(d.floor.matrix, placed);
});

test('fixed room pose compensates a known origin reset and requires rescan for an unknown reset', () => {
  const d = device(['plane-detection']), viewer = pose(1, 2, 1);
  d.frame.detectedPlanes.add(plane(pose(1, .7, 1), 'floor'));
  scanFrames(d, viewer, 6, true);
  const before = d.floor.matrix.clone();
  const oldFromNew = new Matrix4().makeRotationY(.4).setPosition(1.8, -.1, 2);
  assert.equal(d.floor.preserveOnReset({ inverse: { matrix: oldFromNew.clone().invert().elements } }), true);
  sameMatrix(oldFromNew.multiply(d.floor.matrix), before);
  assert.equal(d.floor.preserveOnReset(null), false);
});

test('late subscriptions and anchors are released when a scan is replaced or the session ends', async () => {
  const d = device(['hit-test', 'plane-detection', 'anchors']), viewer = pose(0, 2, 0);
  let giveSource, giveAnchor;
  d.session.requestHitTestSource = () => new Promise(resolve => { giveSource = resolve; });
  d.floor.scan(d.frame, viewer, false);
  d.floor.reset();
  giveSource(d.source);
  await Promise.resolve();
  assert.equal(d.source.cancelled, 1);
  d.frame.detectedPlanes.add(plane(pose(0, .7, 0), 'floor'));
  d.frame.createAnchor = () => new Promise(resolve => { giveAnchor = resolve; });
  scanFrames(d, viewer, 6, true);
  d.floor.dispose();
  const orphan = anchorAt(pose(0, .7, 0));
  giveAnchor(orphan);
  giveSource(d.source);
  await Promise.resolve();
  assert.equal(orphan.deleted, true);
  assert.equal(d.floor.locked, false);
  assert.equal(d.source.cancelled, 2);
});

test('the visible top of each road and river meets the measured floor', () => {
  const slabTops = [];
  const fixed = {
    box(x, y, z, width, height, depth) {
      if (width === PERIOD && depth === .98) slabTops.push(y + height / 2);
    },
    finish() {},
  };
  const posts={box(){},finish(){}};
  fixed.setRows=()=>{};
  Art.prototype.stage.call({fixed,posts,moving:fixed},new Run());
  assert.ok(slabTops.length>=2);
  assert.ok(slabTops.every(top=>top===0));
});

test('a mapped floor outside the camera aim blocks tabletop placement', () => {
  const d = device(['plane-detection'], {});
  const table = plane(pose(0, 0.8, -1));          // Unlabelled tabletop in view
  const floor = plane(pose(3, 0.2, -1), 'floor'); // Lower patch off to the side
  const viewer = aimAtFloor(1);

  d.frame.detectedPlanes.add(table);
  scanFrames(d, viewer, 6);
  assert.equal(d.floor.valid, true, 'reproduce the amber ring on the tabletop');

  d.frame.detectedPlanes.add(floor);
  d.floor.scan(d.frame, viewer, true); // Try to place while still aiming at the table
  assert.equal(d.floor.valid, false, 'the tabletop must lose its amber ring');
  assert.equal(d.floor.locked, false, 'the tap must not anchor the course there');

  scanFrames(d, pose(3, 1.8, 0, -Math.atan2(1.6, 1)), 6);
  assert.equal(d.floor.valid, true, 'aiming at the exposed floor must still work');
});
