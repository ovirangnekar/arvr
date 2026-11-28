import { Matrix4, Vector3 } from 'three';

// These tolerances compare sensor reports. Neither sets the height of the course.
const SAME_SURFACE = 0.025;
const RAY_ROUNDOFF = 0.001;
const MIN_UP = 0.96;
const down = new Vector3(0, -1, 0);
const planeFromWorld = new Matrix4();
const localPoint = new Vector3();

function contains(polygon, x, z) {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const cross = (x - a.x) * dz - (z - a.z) * dx;
    if (Math.abs(cross) <= 1e-6 * Math.hypot(dx, dz) &&
      (x - a.x) * (x - b.x) + (z - a.z) * (z - b.z) <= 0) return true;
    if ((a.z > z) !== (b.z > z) && x < a.x + dx * (z - a.z) / dz) inside = !inside;
  }
  return inside;
}

// Intersect a forward ray with a tangent plane. Callers decide which parts of
// that plane are measured and which can only be drawn as a provisional guide.
export function projectOnSurface(origin, direction, planePoint, normal, target) {
  const denominator = normal.dot(direction);
  if (Math.abs(denominator) < 1e-6) return null;
  const distance = target.copy(planePoint).sub(origin).dot(normal) / denominator;
  if (!(distance > 0)) return null;
  return target.copy(origin).addScaledVector(direction, distance);
}

function intersectPlane(origin, direction, plane, transform) {
  const normal = new Vector3().fromArray(transform.matrix, 4).normalize();
  const point = projectOnSurface(origin, direction, transform.position, normal, new Vector3());
  if (!point) return null;
  localPoint.copy(point).applyMatrix4(planeFromWorld.fromArray(transform.matrix).invert());
  if (!contains(plane.polygon, localPoint.x, localPoint.z)) return null;
  return { point, normal, label: plane.semanticLabel };
}

function isFloorLabel(contact) {
  return contact.label === 'floor' || contact.label === 'ground';
}

// Native results and bounded plane polygons are independent measurements on
// the same ray. A viewer-space subscription supplies its own centre-ray hits.
export function measureBelow(frame, space, origin, hits, planes, aimDirection = null) {
  const direction = aimDirection ?? down;
  if (direction.y >= 0) return { reason: 'Point the camera down at bare floor.' };
  const contacts = [];
  for (const plane of planes ?? []) {
    const pose = frame.getPose(plane.planeSpace, space);
    if (!pose || pose.emulatedPosition) continue;
    const contact = intersectPlane(origin, direction, plane, pose.transform);
    if (contact) contacts.push(contact);
  }
  for (const hit of hits) {
    const pose = hit.getPose(space);
    if (!pose || pose.emulatedPosition) continue;
    const measured = pose.transform.position;
    if (measured.y >= origin.y) continue;
    const normal = new Vector3().fromArray(pose.transform.matrix, 4).normalize();
    const point = new Vector3().copy(measured);
    if (!aimDirection) {
      const dx = origin.x - measured.x, dz = origin.z - measured.z;
      if (Math.hypot(dx, dz) > RAY_ROUNDOFF) continue;
      // Correct roundoff on the fixed vertical ray, preserving the measured tangent plane.
      if (normal.y >= MIN_UP) point.y -= (normal.x * dx + normal.z * dz) / normal.y;
      if (point.y >= origin.y) continue;
      point.x = origin.x;
      point.z = origin.z;
    }
    contacts.push({ point, normal, hit, transform: pose.transform });
  }
  if (!contacts.length) return {
    missing: true, reason: aimDirection
      ? 'Aim at bare floor and slowly move the phone sideways.'
      : 'Scan the floor below the starting spot. Move the phone slowly sideways.'
  };

  for (const contact of contacts) contact.distance = contact.point.distanceTo(origin);
  contacts.sort((a, b) => a.distance - b.distance);
  const tolerance = SAME_SURFACE / Math.max(-direction.y, 0.15);
  const top = contacts.filter(c => c.distance - contacts[0].distance <= tolerance);
  if (top.some(c => c.normal.y < MIN_UP || (c.label && !isFloorLabel(c)))) {
    return {
      reason: aimDirection ? 'An obstruction is in view. Aim at bare floor beside it.'
        : 'An obstruction is under the starting spot. Move over bare floor and rescan.'
    };
  }
  const floor = top.find(isFloorLabel);
  if (!floor && contacts.slice(top.length).some(c => c.normal.y >= MIN_UP && (!c.label || isFloorLabel(c)))) {
    return {
      reason: aimDirection ? 'Two surface heights here. Aim at a clear patch of floor.'
        : 'Two surface heights here. Move over clear floor and rescan.'
    };
  }
  const candidate = floor ?? top[0];

  for (const plane of planes ?? []) {
    if (plane.polygon?.length < 3 || !plane.polygon?.length) continue;
    if (plane.semanticLabel && !isFloorLabel({ label: plane.semanticLabel })) continue;

    const pose = frame.getPose(plane.planeSpace, space);
    if (!pose || pose.emulatedPosition) continue;

    const normal = new Vector3().fromArray(pose.transform.matrix, 4).normalize();
    if (normal.y < MIN_UP) continue;

    // Compare the two surfaces at the same horizontal position so separate
    // patches of one gently sloping floor don't reject each other.
    const p = pose.transform.position;
    const dx = candidate.point.x - p.x;
    const dz = candidate.point.z - p.z;
    const planeY = p.y - (normal.x * dx + normal.z * dz) / normal.y;

    if (candidate.point.y - planeY > SAME_SURFACE) {
      return { reason: 'A lower surface is mapped. Aim at exposed floor.' };
    }
  }

  return { surface: candidate, nativeHit: top.find(c => c.hit) };
}
