import { Matrix4, Quaternion, Vector3 } from 'three';
import { measureBelow } from './surfaces.js';

const DOWN = { x: 0, y: -1, z: 0, w: 0 };
const back = new Vector3(), right = new Vector3();
const REQUIRED_SAMPLES = 6;
const FIXED = 'Floor locked in room coordinates';

function cancelSource(source) {
  try { source?.cancel(); }
  catch (error) {
    // The session may have ended while a hit-test subscription was pending.
    if (error.name !== 'InvalidStateError') throw error;
  }
}

export class Floor {
  constructor() {
    this.matrix = new Matrix4();
    this.firstNormal = new Vector3();
    this.reset();
  }

  setup(session, space, viewerSpace = null) {
    this.viewerSpace = viewerSpace;
    this.reset();
    this.session = session;
    this.space = space;
    const granted = session.enabledFeatures;
    this.canHit = typeof XRRay !== 'undefined' && typeof session.requestHitTestSource === 'function' &&
      (granted?.includes('hit-test') ?? true);
    this.canReadPlanes = granted?.includes('plane-detection') ??
      ('detectedPlanes' in (globalThis.XRFrame?.prototype ?? {}));
    this.canAnchor = granted?.includes('anchors') ?? true;
    if (!this.canHit && !this.canReadPlanes) {
      throw Error('This session cannot measure surfaces. Open the game in Android Chrome with AR enabled.');
    }
  }

  get locked() { return this.placement != null; }

  get diagnostic() {
    const probe = this.probe;
    if (!probe) return this.label;
    let ray = 'Starting down ray';
    if (probe.source) ray = (this.viewerSpace ? 'Aim ray hits ' : 'Down ray hits ') + probe.hitCount;
    else if (!this.canHit || probe.failed) ray = 'Down ray unavailable';
    return ray + ' · ' + (this.canReadPlanes ? 'Detected planes ' + probe.planeCount : 'Plane polygons unavailable');
  }

  invalidate(message) {
    this.samples = 0;
    this.valid = false;
    this.label = message;
  }

  releaseProbe() {
    cancelSource(this.probe?.source);
    this.probe = null;
  }

  reset() {
    this.releaseProbe();
    this.placement?.anchor?.delete();
    this.placement = null;
    this.invalidate('Hold the phone over the starting spot.');
  }

  dispose() {
    this.reset();
    this.session = null;
    this.space = null;
  }

  // Capture the camera origin once per scan in gravity-aligned local space.
  // A fixed subscription survives camera movements made to map or inspect the spot.
  async startRay(probe) {
    try {
      const { x, y, z } = probe.origin;
      const source = await this.session.requestHitTestSource(this.viewerSpace ? { space: this.viewerSpace } : {
        space: this.space, entityTypes: ['plane'],
        offsetRay: new XRRay({ x, y, z, w: 1 }, DOWN),
      });
      if (this.probe === probe) probe.source = source;
      else cancelSource(source);
    } catch {
      probe.failed = true;
    }
  }

  scan(frame, viewer, confirm) {
    if (this.locked) return;
    if (!this.probe) {
      this.probe = { origin: new Vector3().copy(viewer.transform.position) };
      if (this.canHit) this.startRay(this.probe);
    }
    const probe = this.probe;
    const hits = probe.source ? frame.getHitTestResults(probe.source) : [];
    const planes = this.canReadPlanes ? frame.detectedPlanes : null;
    probe.hitCount = hits.length;
    probe.planeCount = planes?.size ?? 0;
    let origin = probe.origin;
    if (this.viewerSpace) {
      const target = hits[0]?.getPose(this.space);
      if (!target || target.emulatedPosition) {
        this.invalidate('Aim at bare floor and move the phone slowly sideways.');
        return;
      }
      const point = target.transform.position;
      origin = new Vector3(point.x, viewer.transform.position.y, point.z);
    }
    const { surface, nativeHit, reason } = measureBelow(frame, this.space, origin, hits, planes);
    if (!surface) {
      this.invalidate(probe.failed && !this.canReadPlanes ?
        'Downward hit test unavailable. Tap Rescan floor to retry.' : reason);
      return;
    }

    const { point, normal } = surface;
    if (!this.samples || Math.abs(point.y - this.firstY) > 0.025 || normal.dot(this.firstNormal) < 0.996) {
      this.samples = 0;
      this.firstY = point.y;
      this.firstNormal.copy(normal);
    }
    this.valid = ++this.samples >= REQUIRED_SAMPLES;
    if (!this.valid) {
      this.label = 'Checking surface stability…';
      return;
    }

    // Keep the measured tangent plane. Heading chooses the course direction only.
    const m = viewer.transform.matrix;
    back.set(m[8], m[9], m[10]).projectOnPlane(normal);
    if (back.lengthSq() < 0.015) back.set(-m[4], -m[5], -m[6]).projectOnPlane(normal);
    back.normalize();
    right.crossVectors(normal, back).normalize();
    this.matrix.makeBasis(right, normal, back).setPosition(point.x, point.y, point.z);
    this.label = 'Confirm the amber ring is on your floor.';
    if (confirm) this.lock(frame, nativeHit);
  }

  // Called only from scan(), so native hit results and the frame are still active.
  lock(frame, nativeHit) {
    const pin = { anchor: null, offset: new Matrix4(), label: FIXED };
    this.placement = pin;
    if (this.canAnchor) this.attachAnchor(pin, frame, nativeHit);
    this.label = pin.label;
    this.releaseProbe();
  }

  async attachAnchor(pin, frame, nativeHit) {
    const useHit = typeof nativeHit?.hit.createAnchor === 'function';
    if (!useHit && typeof frame.createAnchor !== 'function') return;
    pin.label = 'Placing floor anchor…';
    try {
      let request;
      if (useHit) {
        // A hit anchor has the surface's axes; retain the course heading and offset.
        pin.offset.fromArray(nativeHit.transform.matrix).invert().multiply(this.matrix);
        request = nativeHit.hit.createAnchor();
      } else {
        pin.offset.identity();
        const position = new Vector3().setFromMatrixPosition(this.matrix);
        const rotation = new Quaternion().setFromRotationMatrix(this.matrix);
        request = frame.createAnchor(new XRRigidTransform(position, rotation), this.space);
      }
      const anchor = await request;
      if (this.placement !== pin) anchor.delete();
      else pin.anchor = anchor;
    } catch {
      // A device may support free-standing anchors but reject a trackable anchor.
      // Try that alternative on the next active frame, then keep the measured room pose.
      pin.tryFrameAnchor = useHit;
      pin.label = FIXED;
    }
  }

  updateLock(frame) {
    const pin = this.placement;
    if (pin.tryFrameAnchor) {
      pin.tryFrameAnchor = false;
      this.attachAnchor(pin, frame);
    }
    if (!pin.anchor) {
      this.label = pin.label;
      return true;
    }
    const tracked = frame.trackedAnchors;
    const pose = (!tracked || tracked.has(pin.anchor)) && frame.getPose(pin.anchor.anchorSpace, this.space);
    if (!pose || pose.emulatedPosition) {
      this.label = 'Floor anchor tracking paused. Look at the starting spot or rescan.';
      return false;
    }
    this.matrix.fromArray(pose.transform.matrix).multiply(pin.offset);
    this.label = 'Floor locked to XR anchor';
    return true;
  }

  // A reset transform describes the NEW origin in the OLD coordinate system.
  // A native anchor supplies its own corrected pose on the next frame.
  preserveOnReset(transform) {
    if (!this.locked) return false;
    if (this.placement.anchor) return true;
    if (!transform) return false;
    this.matrix.premultiply(new Matrix4().fromArray(transform.inverse.matrix));
    return true;
  }
}
