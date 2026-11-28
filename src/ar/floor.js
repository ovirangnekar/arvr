import { Matrix4, Quaternion, Vector3 } from 'three';
import { measureBelow, projectOnSurface } from './surfaces.js';

const DOWN = { x: 0, y: -1, z: 0, w: 0 };
const back = new Vector3(), right = new Vector3();
const direction = new Vector3(), projected = new Vector3(), delta = new Vector3();
const REQUIRED_SAMPLES = 6;
const MAX_SAMPLE_GAP_MS = 1200;
const TAP_GRACE_MS = 350;
const SAME_AIM = 0.08; // Less than the radius of the visible ring, in metres.
const GUIDE_RADIUS = 2; // Limit the provisional guide to the neighbourhood of an actual reading.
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
    this.firstPoint = new Vector3();
    this.firstNormal = new Vector3();
    this.lastPoint = new Vector3();
    this.lastNormal = new Vector3();
    this.reset();
  }

  setup(session, space, viewerSpace = null) {
    this.viewerSpace = viewerSpace;
    this.reset();
    this.session = session;
    this.space = space;
    const granted = session.enabledFeatures;
    this.canHit = (viewerSpace != null || typeof XRRay !== 'undefined') && typeof session.requestHitTestSource === 'function' &&
      (granted?.includes('hit-test') ?? true);
    this.canReadPlanes = granted?.includes('plane-detection') ??
      ('detectedPlanes' in (globalThis.XRFrame?.prototype ?? {}));
    this.canAnchor = granted?.includes('anchors') ?? true;
    if (!this.canHit && !this.canReadPlanes) {
      throw Error('This session cannot measure surfaces. Open the game in Android Chrome with AR enabled.');
    }
  }

  get locked() { return this.placement != null; }
  get offerRescan() { return !this.viewerSpace || this.locked || Boolean(this.probe?.failed); }

  get diagnostic() {
    const probe = this.probe;
    if (!probe) return this.label;
    const name = this.viewerSpace ? 'Aim ray' : 'Down ray';
    let ray = name + ' starting';
    if (probe.source) ray = name + ' hits ' + probe.hitCount;
    else if (!this.canHit || probe.failed) ray = name + ' unavailable';
    return ray + ' · ' + (this.canReadPlanes ? 'Detected planes ' + probe.planeCount : 'Plane polygons unavailable') +
      ' · Floor readings ' + this.samples + '/' + REQUIRED_SAMPLES;
  }

  invalidate(message) {
    this.samples = 0;
    this.valid = false;
    this.previewVisible = false;
    this.lastHitAt = -Infinity;
    this.pendingPlacement = null;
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
    this.invalidate(this.viewerSpace ? 'Aim at the floor where you want to start.' : 'Hold the phone over the starting spot.');
  }

  dispose() {
    this.reset();
    this.session = null;
    this.space = null;
  }

  // The viewer subscription follows the aim. The optional gravity ray keeps its initial origin.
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

  scan(frame, viewer, confirm, now = performance.now()) {
    if (this.locked) return;
    if (!viewer || viewer.emulatedPosition) {
      this.invalidate('Waiting for camera tracking.');
      return;
    }
    if (this.viewerSpace && confirm && this.valid && now - this.lastHitAt <= TAP_GRACE_MS) {
      // Remember the measured ring the player actually saw. Only a live reading
      // at that spot can finish the tap, including after a short blank frame.
      this.pendingPlacement = this.matrix.clone();
    }
    if (now - this.lastHitAt > TAP_GRACE_MS) this.pendingPlacement = null;
    if (!this.probe) {
      this.probe = { origin: new Vector3().copy(viewer.transform.position) };
      if (this.canHit) this.startRay(this.probe);
    }
    const probe = this.probe;
    const hits = probe.source ? frame.getHitTestResults(probe.source) : [];
    const planes = this.canReadPlanes ? frame.detectedPlanes : null;
    probe.hitCount = hits.length;
    probe.planeCount = planes?.size ?? 0;
    const origin = this.viewerSpace ? viewer.transform.position : probe.origin;
    const aim = this.viewerSpace ? direction.fromArray(viewer.transform.matrix, 8).negate().normalize() : null;
    const { surface, nativeHit, missing, reason } = measureBelow(frame, this.space, origin, hits, planes, aim);
    if (!surface) {
      if (probe.failed && !this.canReadPlanes) this.invalidate('Surface scan unavailable. Tap Rescan floor to retry.');
      else if (aim && missing && Number.isFinite(this.lastHitAt)) this.previewGap(viewer, aim, now);
      else this.invalidate(reason);
      return;
    }

    const { point, normal } = surface;
    const heightChange = Math.abs(delta.copy(point).sub(this.firstPoint).dot(this.firstNormal));
    if (!this.samples || now - this.lastHitAt > MAX_SAMPLE_GAP_MS || heightChange > 0.025 || normal.dot(this.firstNormal) < 0.996) {
      this.samples = 0;
      this.pendingPlacement = null;
      this.firstPoint.copy(point);
      this.firstNormal.copy(normal);
    }
    this.samples = Math.min(this.samples + 1, REQUIRED_SAMPLES);
    this.lastHitAt = now;
    this.lastPoint.copy(point);
    this.lastNormal.copy(normal);
    this.valid = this.samples === REQUIRED_SAMPLES;
    this.previewVisible = this.valid || Boolean(aim);
    this.setRing(viewer, point, normal);
    this.label = this.valid ? 'Aim the amber ring, then place your start.' : 'Checking the floor at this spot…';

    if (this.pendingPlacement) {
      const selected = this.pendingPlacement;
      this.pendingPlacement = null;
      if (this.valid && delta.setFromMatrixPosition(selected).distanceTo(point) <= SAME_AIM) {
        this.matrix.copy(selected);
        this.lock(frame, nativeHit);
      }
    } else if (!aim && confirm && this.valid) {
      this.lock(frame, nativeHit);
    }
  }

  previewGap(viewer, aim, now) {
    const age = now - this.lastHitAt;
    if (age > MAX_SAMPLE_GAP_MS) this.samples = 0;
    const point = projectOnSurface(viewer.transform.position, aim, this.lastPoint, this.lastNormal, projected);
    const distance = point ? point.distanceTo(this.lastPoint) : Infinity;
    this.previewVisible = distance <= GUIDE_RADIUS;
    this.valid = this.samples === REQUIRED_SAMPLES && age <= TAP_GRACE_MS && distance <= SAME_AIM;
    if (!this.valid) this.pendingPlacement = null;
    if (this.previewVisible) this.setRing(viewer, this.valid ? this.lastPoint : point, this.lastNormal);
    if (this.pendingPlacement) this.label = 'Confirming this spot…';
    else if (this.valid) this.label = 'Aim the amber ring, then place your start.';
    else this.label = 'Move the phone slowly sideways to check this spot.';
  }

  setRing(viewer, point, normal) {
    // Keep the measured tangent plane. Heading chooses the course direction only.
    const m = viewer.transform.matrix;
    back.set(m[8], m[9], m[10]).projectOnPlane(normal);
    if (back.lengthSq() < 0.015) back.set(-m[4], -m[5], -m[6]).projectOnPlane(normal);
    back.normalize();
    right.crossVectors(normal, back).normalize();
    this.matrix.makeBasis(right, normal, back).setPosition(point.x, point.y, point.z);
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
